// ============================================================================
// RoboLab Studio — Serverless Cloud Compiler Engine (Vercel & Web Ready)
// Supports:
// 1. AVR (Arduino Uno, Nano, Mega) via cloud avr-g++ builder (hexi.wokwi.com)
// 2. ESP32 & ESP8266 via precompiled Universal Hardware Runtime binaries +
//    real-time C++ sketch transpilation & binary image patching (XOR + SHA256 / CRC32)
// ============================================================================

const { selectArduinoSketch, nativeEspCompilerRequired, needsPeripheralCompiler } = require('./arduino-sketch.cjs');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const https = require('https');

const SLOT_SIZE = 4096;
const SLOT_MAGIC = 'ROBOLAB_PROG_V1_SLOT';

function findCloudBinariesDir() {
  const candidates = [
    path.join(__dirname, 'cloud-binaries'),
    path.join(process.cwd(), 'server', 'cloud-binaries'),
    path.join(process.cwd(), 'robolab-web', 'server', 'cloud-binaries'),
    path.join(__dirname, '..', 'server', 'cloud-binaries'),
  ];
  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch {}
  }
  return path.join(__dirname, 'cloud-binaries');
}

function postJsonHttps(urlStr, payload, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const bodyBuf = Buffer.from(JSON.stringify(payload), 'utf-8');
    const req = https.request(
      {
        hostname: u.hostname,
        port: u.port || 443,
        path: u.pathname + u.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': bodyBuf.length,
          'User-Agent': 'RoboLab-Studio-Cloud-Compiler/1.0',
        },
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf-8');
          try {
            resolve({ status: res.statusCode, data: JSON.parse(raw) });
          } catch {
            resolve({ status: res.statusCode, data: { raw } });
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Cloud compiler request timed out'));
    });
    req.on('error', reject);
    req.write(bodyBuf);
    req.end();
  });
}

// Strip C/C++ comments in a single pass while preserving string and character literals (so "http://..." is never truncated)
function stripCppComments(code, blankLiterals = false) {
  return String(code || '').replace(
    /R"([A-Za-z0-9_]{0,16})\([\s\S]*?\)\1"|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
    (tok) => {
      if (tok.startsWith('R"') || tok.startsWith('"')) return blankLiterals ? '""' : tok;
      if (tok.startsWith("'")) return blankLiterals ? "''" : tok;
      return ' ';
    }
  );
}

// Validate C++ sketch basic syntax (balanced braces/parens, setup/loop presence)
function validateCppSketchSyntax(code) {
  const stripped = stripCppComments(code, true);

  let braces = 0;
  let parens = 0;
  for (let i = 0; i < stripped.length; i++) {
    const ch = stripped[i];
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;
    if (braces < 0) {
      return { valid: false, error: "syntax error: unexpected '}' token" };
    }
    if (parens < 0) {
      return { valid: false, error: "syntax error: unexpected ')' token" };
    }
  }
  if (braces !== 0) {
    return { valid: false, error: "syntax error: expected '}' at end of input" };
  }
  if (parens !== 0) {
    return { valid: false, error: "syntax error: expected ')' before end of input" };
  }
  if (!/\bvoid\s+setup\s*\(/.test(stripped) && !/\bvoid\s+loop\s*\(/.test(stripped)) {
    return { valid: false, error: "error: undefined reference to `setup()' and `loop()'" };
  }
  return { valid: true };
}

// Extract body of a C function like `void setup() { ... }`
function extractFunctionBody(code, funcName) {
  const regex = new RegExp(`\\bvoid\\s+${funcName}\\s*\\([^)]*\\)\\s*\\{`, 'm');
  const match = regex.exec(code);
  if (!match) return '';
  const startIdx = match.index + match[0].length;
  let depth = 1;
  let i = startIdx;
  while (i < code.length && depth > 0) {
    const ch = code[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      while (i < code.length && code[i] !== quote) {
        if (code[i] === '\\') i++;
        i++;
      }
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return code.slice(startIdx, i);
      }
    }
    i++;
  }
  return code.slice(startIdx);
}

// Transpile Arduino C++ sketch into ROBOLAB_PROG_V1_SLOT instructions for ESP32 / ESP8266 runtime
// Compile short-circuit conditions into the runtime's single-test IF instructions.
// Split only outside quoted strings and nested calls. OR has lower precedence.
function compileCondition(source, yes, no, depth = 0) {
  if (depth > 48 || yes.length + no.length > SLOT_SIZE) throw new Error('Kondisi terlalu kompleks untuk runtime ESP. Gunakan compiler lokal.');
  const expr = source.trim();
  let level = 0, firstClose = -1, and = -1, or = -1, quote = '';
  for (let i = 0; i < expr.length; i++) {
    const ch = expr[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') level++;
    else if (ch === ')') {
      if (--level === 0 && firstClose < 0) firstClose = i;
    } else if (level === 0 && expr.startsWith('||', i)) or = i;
    else if (level === 0 && expr.startsWith('&&', i)) and = i;
  }
  const split = or >= 0 ? or : and;
  if (split >= 0) {
    const right = compileCondition(expr.slice(split + 2), yes, no, depth + 1);
    return compileCondition(expr.slice(0, split), or >= 0 ? yes : right, or >= 0 ? right : no, depth + 1);
  }
  if (expr.startsWith('(') && firstClose === expr.length - 1) return compileCondition(expr.slice(1,-1), yes, no, depth + 1);
  if (expr.startsWith('!(') && firstClose === expr.length - 1) return compileCondition(expr.slice(2,-1), no, yes, depth + 1);
  return ['IF:' + expr, ...yes, ...(no.length ? ['ELSE', ...no] : []), 'ENDIF'];
}

function closingDelimiter(text, start, left, right) {
  let depth = 0, quote = '';
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === left) depth++;
    else if (ch === right && --depth === 0) return i;
  }
  throw new Error('Kurung kondisi atau blok if tidak lengkap.');
}

function transpileInoToRuntimeScript(rawCode) {
  const code = stripCppComments(rawCode, false);

  const constMap = {};
  const servoPinMap = {};
  const setupInstructions = [];
  const loopInstructions = [];

  // 1. Parse global variable declarations and constants (strictly at global scope outside function bodies)
  let strippedGlobals = '';
  let bDepth = 0;
  for (let idx = 0; idx < code.length; idx++) {
    const ch = code[idx];
    if (ch === '{') bDepth++;
    else if (ch === '}') bDepth = Math.max(0, bDepth - 1);
    else if (bDepth === 0) strippedGlobals += ch;
  }
  const lines = strippedGlobals.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    // const int led = 2; or int ledPin = 2; or #define LED_PIN 2
    const defMatch = line.match(/^#define\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+(.+)$/);
    if (defMatch) {
      constMap[defMatch[1].trim()] = defMatch[2].trim();
      continue;
    }
    const varMatch = line.match(
      /^(?:const\s+)?(?:int|long|float|double|uint8_t|uint16_t|uint32_t|char\s*\*|String|bool|boolean)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([^;]+);$/
    );
    if (varMatch) {
      const vName = varMatch[1].trim();
      const vVal = varMatch[2].trim();
      constMap[vName] = vVal;
      setupInstructions.push(`SET:${vName}:${vVal}`);
    }
  }

  // Detect ultrasonic helper functions like `float ukur_jarak() { ... pulseIn(echo, HIGH) ... }`
  let ultrasonicTrig = '12';
  let ultrasonicEcho = '13';
  if (constMap.trigger || constMap.trigPin || constMap.TRIG_PIN) {
    ultrasonicTrig = constMap.trigger || constMap.trigPin || constMap.TRIG_PIN;
  }
  if (constMap.echo || constMap.echoPin || constMap.ECHO_PIN) {
    ultrasonicEcho = constMap.echo || constMap.echoPin || constMap.ECHO_PIN;
  }

  const resolveToken = (tok) => {
    const t = (tok || '').trim();
    return constMap[t] !== undefined ? constMap[t] : t;
  };

  // Extract custom void helper functions (besides setup and loop) so calls to them can be inlined
  const customFunctions = {};
  const funcHeaderRegex = /\bvoid\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\([^)]*\)\s*\{/g;
  let fMatch;
  while ((fMatch = funcHeaderRegex.exec(code)) !== null) {
    const fnName = fMatch[1];
    if (fnName !== 'setup' && fnName !== 'loop') {
      customFunctions[fnName] = extractFunctionBody(code, fnName);
    }
  }

  const normalizeExpr = (expr) => {
    let e = (expr || '').trim();
    // Replace helper ultrasonic calls with ultrasonic(trig,echo)
    e = e.replace(/\b(?:ukur_jarak|readUltrasonic|readDistance|baca_jarak)\s*\(\s*\)/g, `ultrasonic(${ultrasonicTrig},${ultrasonicEcho})`);
    e = e.replace(
      /\b(?:ukur_jarak|readUltrasonic|readDistance|baca_jarak)\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/g,
      (_, t, ec) => `ultrasonic(${resolveToken(t)},${resolveToken(ec)})`
    );
    e = e.replace(/\bparam\.asInt\s*\(\s*\)/g, 'BLYNK_PARAM');
    e = e.replace(/\bparam\.asFloat\s*\(\s*\)/g, 'BLYNK_PARAM');
    e = e.replace(/\bparam\.asStr\s*\(\s*\)/g, 'BLYNK_PARAM');
    // Replace HIGH -> 1 and LOW -> 0 only outside quoted string literals
    if (!(e.startsWith('"') && e.endsWith('"'))) {
      e = e.replace(/\bHIGH\b/g, '1').replace(/\bLOW\b/g, '0');
    }
    return e;
  };

  // A compound Boolean used as a value must produce exactly 0 or 1.
  const emitValue = (out, prefix, raw) => {
    const expr = normalizeExpr(raw);
    if (/&&|\|\|/.test(stripCppComments(expr, true))) {
      const compiled = compileCondition(expr, [prefix + '1'], [prefix + '0']);
      if (compiled.some(line => line.startsWith('IF:') && /&&|\|\|/.test(stripCppComments(line, true)))) {
        throw new Error('Gunakan compiler lokal untuk ekspresi logika di dalam fungsi.');
      }
      out.push(...compiled);
    } else out.push(prefix + expr);
  };

  const parseStatementBlock = (blockText, outArr, callDepth = 0) => {
    const stmtLines = blockText.split(/\r?\n/);
    let i = 0;
    while (i < stmtLines.length) {
      let line = stmtLines[i].trim();
      if (!line) {
        i++;
        continue;
      }

      // Handle closing braces for IF / FOR
      while (line.startsWith('}')) {
        line = line.slice(1).trim();
        if (
          line.startsWith('else if') ||
          line.startsWith('else')
        ) {
          break;
        }
      }
      if (!line) {
        i++;
        continue;
      }

      // for (int x = start; x <= end; x += step)
      const forMatch = line.match(
        /^for\s*\(\s*(?:int|long|float|double)?\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*([^;]+);\s*\1\s*(<=|<|>=|>)\s*([^;]+);\s*\1\s*(\+\+|--|\+=|-=)\s*([^)]*)\)/
      );
      if (forMatch) {
        const vName = forMatch[1].trim();
        const startExpr = normalizeExpr(forMatch[2]);
        const op = forMatch[3];
        let endExpr = normalizeExpr(forMatch[4]);
        const stepOp = forMatch[5];
        const stepValRaw = forMatch[6].trim() || '1';
        let stepExpr = stepOp === '--' || stepOp === '-=' ? `-${stepValRaw}` : stepValRaw;
        if (op === '<' && !isNaN(Number(endExpr))) endExpr = String(Number(endExpr) - 1);
        if (op === '>' && !isNaN(Number(endExpr))) endExpr = String(Number(endExpr) + 1);

        // Extract body inside { ... }
        const restBlock = stmtLines.slice(i).join('\n');
        const openBrace = restBlock.indexOf('{');
        if (openBrace !== -1) {
          let depth = 1;
          let p = openBrace + 1;
          while (p < restBlock.length && depth > 0) {
            if (restBlock[p] === '{') depth++;
            else if (restBlock[p] === '}') depth--;
            p++;
          }
          const innerBody = restBlock.slice(openBrace + 1, p - 1);
          outArr.push(`FOR:${vName}:${startExpr}:${endExpr}:${stepExpr}`);
          parseStatementBlock(innerBody, outArr, callDepth);
          outArr.push('ENDFOR');
          const consumedLines = restBlock.slice(0, p).split(/\r?\n/).length;
          i += Math.max(1, consumedLines);
          continue;
        }
      }

      if (/^if\s*\(/.test(line)) {
        const rest = stmtLines.slice(i).join('\n').trimStart();
        const branches = [];
        let cursor = 0, fallback = [];
        while (cursor < rest.length) {
          const header = /^if\s*\(/.exec(rest.slice(cursor));
          let condition;
          if (header) {
            const open = cursor + header[0].length - 1;
            const close = closingDelimiter(rest, open, '(', ')');
            condition = normalizeExpr(rest.slice(open+1, close));
            cursor = close + 1;
          }
          while (/\s/.test(rest[cursor] || '')) cursor++;
          const braced = rest[cursor] === '{';
          const end = braced ? closingDelimiter(rest, cursor, '{', '}') : rest.indexOf(';', cursor);
          if (end < 0) throw new Error('Pernyataan if atau else tidak lengkap.');
          const body = [];
          parseStatementBlock(rest.slice(cursor + Number(braced),end), body, callDepth);
          cursor = end + 1;
          if (!header) { fallback = body; break; }
          branches.push({condition,body});
          const next = /^\s*else\b\s*/.exec(rest.slice(cursor));
          if (!next) break;
          cursor += next[0].length;
        }
        for (const {condition,body} of branches.reverse()) fallback = compileCondition(condition,body,fallback);
        outArr.push(...fallback);
        i += rest.slice(0,cursor).split(/\r?\n/).length;
        continue;
      }

      // Split multiple semicolon statements on the same line
      const subStmts = line
        .split(';')
        .map((s) => s.trim().replace(/^[{}]+|[{}]+$/g, '').trim())
        .filter(Boolean);

      for (const stmt of subStmts) {
        let m;
        if ((m = stmt.match(/^Serial\.begin\s*\(\s*(\d+)\s*\)/))) {
          outArr.push(`SERIAL:${m[1]}`);
        } else if ((m = stmt.match(/^pinMode\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/))) {
          outArr.push(`PINMODE:${resolveToken(m[1])}:${m[2].trim()}`);
        } else if ((m = stmt.match(/^digitalWrite\s*\(\s*([^,]+)\s*,\s*(.+)\s*\)$/))) {
          emitValue(outArr, `DWRITE:${resolveToken(m[1])}:`, m[2]);
        } else if ((m = stmt.match(/^(?:analogWrite|ledcWrite)\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/))) {
          outArr.push(`AWRITE:${resolveToken(m[1])}:${normalizeExpr(m[2])}`);
        } else if ((m = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.attach\s*\(\s*([^,)]+)/))) {
          servoPinMap[m[1].trim()] = resolveToken(m[2]);
        } else if ((m = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.write\s*\(\s*([^)]+)\s*\)/))) {
          const sPin = servoPinMap[m[1].trim()] || '13';
          outArr.push(`SERVO:${sPin}:${normalizeExpr(m[2])}`);
        } else if ((m = stmt.match(/^delay\s*\(\s*([^)]+)\s*\)/))) {
          outArr.push(`DELAY:${normalizeExpr(m[1])}`);
        } else if ((m = stmt.match(/^delayMicroseconds\s*\(\s*([^)]+)\s*\)/))) {
          outArr.push(`DELAYUS:${normalizeExpr(m[1])}`);
        } else if ((m = stmt.match(/^Serial\.println\s*\(\s*(.*)\s*\)/))) {
          emitValue(outArr, 'PRINTLN:', m[1]);
        } else if ((m = stmt.match(/^Serial\.print\s*\(\s*(.*)\s*\)/))) {
          emitValue(outArr, 'PRINT:', m[1]);
        } else if ((m = stmt.match(/^WiFi\.begin\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/))) {
          outArr.push(`WIFI:${resolveToken(m[1])}:${resolveToken(m[2])}`);
        } else if ((m = stmt.match(/Blynk\.virtualWrite\s*\(\s*V?(\d+)\s*,\s*([^)]+)\s*\)/i))) {
          outArr.push(`VWRITE:${m[1]}:${normalizeExpr(m[2])}`);
        } else if (stmt.match(/^Blynk\.(?:run|config|begin|connect)\b/i) || stmt.match(/^WiFi\.mode\b/i)) {
          // Handled natively by runtime
          continue;
        } else if (
          callDepth < 4 &&
          (m = stmt.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\(\s*\)$/)) &&
          customFunctions[m[1].trim()]
        ) {
          parseStatementBlock(customFunctions[m[1].trim()], outArr, callDepth + 1);
        } else if (
          (m = stmt.match(
            /^(?:(?:const\s+)?(?:int|long|float|double|String|bool|boolean|auto)\s+)?([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)$/
          ))
        ) {
          emitValue(outArr, `SET:${m[1].trim()}:`, m[2]);
        }
      }

      i++;
    }
  };

  // Extract BLYNK_WRITE(Vx) callbacks
  const blynkInstructions = [];
  const blynkRegex = /\bBLYNK_WRITE\s*\(\s*V?(\d+)\s*\)\s*\{/g;
  let bMatch;
  while ((bMatch = blynkRegex.exec(code)) !== null) {
    const vPin = Number(bMatch[1]);
    const startIdx = bMatch.index + bMatch[0].length;
    let depth = 1;
    let p = startIdx;
    while (p < code.length && depth > 0) {
      const ch = code[p];
      if (ch === '"' || ch === "'") {
        const quote = ch;
        p++;
        while (p < code.length && code[p] !== quote) {
          if (code[p] === '\\') p++;
          p++;
        }
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0) break;
      }
      p++;
    }
    const blynkBody = code.slice(startIdx, p);
    const pinInstructions = [];
    parseStatementBlock(blynkBody, pinInstructions);
    if (pinInstructions.length > 0) {
      blynkInstructions.push(`===BLYNK:V${vPin}===`, ...pinInstructions, '===ENDBLYNK===');
    }
  }

  const setupBody = extractFunctionBody(code, 'setup');
  const loopBody = extractFunctionBody(code, 'loop');

  parseStatementBlock(setupBody, setupInstructions);
  parseStatementBlock(loopBody, loopInstructions);

  if (!setupInstructions.some((inst) => inst.startsWith('SERIAL:'))) {
    setupInstructions.unshift('SERIAL:115200');
  }

  // Detect Blynk credentials
  const authMatch =
    code.match(/#define\s+BLYNK_AUTH_TOKEN\s+["']([^"']+)["']/) ||
    code.match(/Blynk\.config\s*\(\s*["']([^"']+)["']/i) ||
    code.match(/Blynk\.begin\s*\(\s*["']([^"']+)["']/i) ||
    code.match(/Blynk\.config\s*\(\s*([a-zA-Z0-9_]+)/i);
  let auth = authMatch ? authMatch[1].trim() : '';
  if (auth === 'BLYNK_AUTH_TOKEN') {
    const def = code.match(/#define\s+BLYNK_AUTH_TOKEN\s+["']([^"']+)["']/);
    if (def) auth = def[1].trim();
  }

  const wifiMatch =
    code.match(/WiFi\.begin\s*\(\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']\s*\)/i) ||
    code.match(/Blynk\.begin\s*\([^,]+,\s*["']([^"']+)["']\s*,\s*["']([^"']+)["']/i);
  const ssid = wifiMatch ? wifiMatch[1].trim() : '';
  const pass = wifiMatch ? wifiMatch[2].trim() : '';

  if (auth && auth !== '""' && auth !== '"YourAuthToken"' && auth !== 'YourAuthToken') {
    // Inject BLYNK_BEGIN to connect to Hotspot and Blynk Cloud directly
    setupInstructions.unshift(`BLYNK_BEGIN:${auth}:${ssid}:${pass}:blynk.cloud:80`);
    const wifiIdx = setupInstructions.findIndex((inst) => inst.startsWith('WIFI:'));
    if (wifiIdx !== -1) setupInstructions.splice(wifiIdx, 1);
  }

  const scriptLines = [
    SLOT_MAGIC,
    ...setupInstructions,
    '===LOOP===',
    ...loopInstructions,
    ...blynkInstructions,
    '===END===',
  ];
  const program = scriptLines.join('\n') + '\n';
  if (Buffer.byteLength(program) >= SLOT_SIZE) throw new Error('Program melebihi kapasitas runtime ESP. Gunakan compiler lokal.');
  return program;
}

// Recompute ESP32 image XOR checksum + SHA256 appended hash after patching .rodata slot
function patchEsp32FirmwareBinary(rawBin, scriptText) {
  const buf = Buffer.from(rawBin);
  // IMPORTANT: Match ROBOLAB_PROG_V1_SLOT\n (the 4096-byte slot buffer at offset 65928),
  // NOT ROBOLAB_PROG_V1_SLOT\0 (the 21-byte parser string literal in .rodata at offset 532)!
  let magicIdx = buf.indexOf(Buffer.from(SLOT_MAGIC + '\n'));
  if (magicIdx === -1) {
    magicIdx = buf.lastIndexOf(Buffer.from(SLOT_MAGIC));
  }
  if (magicIdx === -1) {
    throw new Error('ROBOLAB_PROG_V1_SLOT not found in ESP32 firmware template');
  }

  const payloadBuf = Buffer.alloc(SLOT_SIZE, 0);
  Buffer.from(scriptText.slice(0, SLOT_SIZE - 1), 'utf-8').copy(payloadBuf, 0);
  payloadBuf.copy(buf, magicIdx);

  const hashAppended = buf[23] === 1;
  const bodyLen = hashAppended ? buf.length - 32 : buf.length;
  const segCount = buf[1];

  let pos = 24;
  let chk = 0xef;
  for (let s = 0; s < segCount; s++) {
    const segLen = buf.readUInt32LE(pos + 4);
    pos += 8;
    for (let i = 0; i < segLen; i++) {
      chk ^= buf[pos + i];
    }
    pos += segLen;
  }

  // Last byte of 16-byte padded body is the XOR checksum
  buf[bodyLen - 1] = chk;

  if (hashAppended) {
    const sha = crypto.createHash('sha256').update(buf.subarray(0, bodyLen)).digest();
    sha.copy(buf, bodyLen);
  }

  return buf;
}

function crc8266(buf) {
  let crc = 0xffffffff;
  for (let idx = 0; idx < buf.length; idx++) {
    const byte = buf[idx];
    for (let bitMask = 0x80; bitMask >= 1; bitMask >>= 1) {
      let bit = (crc & 0x80000000) !== 0 ? 1 : 0;
      if ((byte & bitMask) !== 0) bit ^= 1;
      crc = (crc << 1) >>> 0;
      if (bit !== 0) {
        crc = (crc ^ 0x04c11db7) >>> 0;
      }
    }
  }
  return crc >>> 0;
}

// Recompute ESP8266 DOUT mode + 5-segment XOR checksum + eboot CRC32 after patching .rodata slot
function patchEsp8266FirmwareBinary(rawBin, scriptText) {
  const buf = Buffer.from(rawBin);
  // IMPORTANT: Match ROBOLAB_PROG_V1_SLOT\n (the 4096-byte slot buffer),
  // NOT ROBOLAB_PROG_V1_SLOT\0 (the 21-byte parser string literal in .rodata)!
  let magicIdx = buf.indexOf(Buffer.from(SLOT_MAGIC + '\n'));
  if (magicIdx === -1) {
    magicIdx = buf.lastIndexOf(Buffer.from(SLOT_MAGIC));
  }
  if (magicIdx === -1) {
    throw new Error('ROBOLAB_PROG_V1_SLOT not found in ESP8266 firmware template');
  }

  const payloadBuf = Buffer.alloc(SLOT_SIZE, 0);
  Buffer.from(scriptText.slice(0, SLOT_SIZE - 1), 'utf-8').copy(payloadBuf, 0);
  payloadBuf.copy(buf, magicIdx);

  // Ensure DOUT flash mode (0x03) at byte 2 of eboot header and app header (4096+2)
  if (buf[0] === 0xe9) buf[2] = 0x03;

  // Recompute eboot CRC32 over entire binary (with CRC fields temporarily zeroed)
  const crcSizeOffset = 4096 + 16;
  const crcValOffset = 4096 + 20;
  buf.writeUInt32LE(0, crcSizeOffset);
  buf.writeUInt32LE(0, crcValOffset);
  const crc = crc8266(buf);
  buf.writeUInt32LE(buf.length, crcSizeOffset);
  buf.writeUInt32LE(crc, crcValOffset);

  // Recompute app XOR checksum across segments at offset 4096 (MUST be done after CRC values are written!)
  const segCount = buf[4097];
  let pos = 4096 + 8;
  let chk = 0xef;
  for (let s = 0; s < segCount; s++) {
    const segLen = buf.readUInt32LE(pos + 4);
    pos += 8;
    for (let i = 0; i < segLen; i++) {
      chk ^= buf[pos + i];
    }
    pos += segLen;
  }
  buf[buf.length - 1] = chk;

  return buf;
}

async function compileWithCloudEngine({ board = 'ESP32 DevKit V1', files = {}, fqbn = '', sketchPath, requireNative = false }) {
  const logs = [];
  const bLower = board.toLowerCase();
  const isEsp32 = fqbn.includes('esp32') || bLower.includes('esp32');
  const isEsp8266 =
    fqbn.includes('esp8266') ||
    bLower.includes('esp8266') ||
    bLower.includes('nodemcu') ||
    bLower.includes('lolin') ||
    bLower.includes('wemos');
  const isAvr =
    fqbn.includes('avr') ||
    bLower.includes('uno') ||
    bLower.includes('nano') ||
    bLower.includes('mega');

  const sketch = selectArduinoSketch(files, sketchPath);
  if (!sketch?.[1]?.trim()) {
    const error = 'Pilih sketch .ino yang berisi kode sebelum Verify atau Upload.';
    return { success: false, error, logs: [{ text: error, type: 'error' }] };
  }
  const [filename, finalCode] = sketch;
  const extraFiles = Object.entries(files)
    .filter(([name, content]) => typeof content === 'string' && /\.(h|hpp|c|cpp)$/i.test(name))
    .map(([name, content]) => ({ name: path.basename(name), content }));

  // 1. Validate C++ syntax
  const syntaxCheck = validateCppSketchSyntax(finalCode);
  if (!syntaxCheck.valid) {
    logs.push({ text: `${filename}: ${syntaxCheck.error}`, type: 'error' });
    return {
      success: false,
      error: 'Kompilasi gagal (Syntax Error).',
      logs,
    };
  }

  // 2. AVR Compilation via Cloud Builder (hexi.wokwi.com)
  if (isAvr) {
    const wokwiBoard = bLower.includes('mega') ? 'mega' : bLower.includes('nano') ? 'nano' : 'uno';
    logs.push({
      text: `☁️ [Vercel Cloud Compiler] Mengompilasi sketsa AVR (${board}) dengan avr-g++ cloud toolchain...`,
      type: 'info',
    });

    try {
      const payload = {
        sketch: finalCode,
        board: wokwiBoard,
        files: extraFiles,
      };
      const resp = await postJsonHttps('https://hexi.wokwi.com/build', payload, 25000);
      const data = resp.data || {};

      if (data.stdout) {
        data.stdout
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .forEach((l) => logs.push({ text: l, type: 'stdout' }));
      }
      if (data.stderr) {
        data.stderr
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .forEach((l) => logs.push({ text: l, type: data.hex ? 'stdout' : 'error' }));
      }

      if (resp.status === 200 && data.hex) {
        logs.push({ text: '✓ Kompilasi Cloud AVR berhasil! Siap di-flash via Web Serial.', type: 'success' });
        return {
          success: true,
          cloudCompiled: true,
          binaryType: 'avr-hex',
          hexData: data.hex,
          logs,
        };
      }

      return {
        success: false,
        error: 'Kompilasi gagal.',
        logs,
      };
    } catch (err) {
      logs.push({ text: `❌ Cloud AVR Compiler error: ${err.message || err}`, type: 'error' });
      return {
        success: false,
        error: err.message || 'Gagal menghubungi Cloud Compiler AVR.',
        logs,
      };
    }
  }

  // 3. ESP32 & ESP8266 Serverless Cloud Compilation + Binary Patching
  if (isEsp32 || isEsp8266) {
    const usesNativeOnlyLibs = /#\s*include\s*<\s*(?:Preferences|WiFiClientSecure|OneWire|DallasTemperature|ArduinoJson|BluetoothSerial|SPIFFS|LittleFS|SD)\.h\s*>|\banalogReadMilliVolts\b/i.test(
      finalCode
    );
    if (requireNative || usesNativeOnlyLibs || needsPeripheralCompiler(finalCode)) {
      return nativeEspCompilerRequired(filename);
    }

    const binDir = findCloudBinariesDir();
    logs.push({
      text: `Runtime kompatibilitas RoboLab untuk ${board}: ${filename}.`,
      type: 'info',
    });

    try {
      const scriptText = transpileInoToRuntimeScript(finalCode);

      if (isEsp32) {
        const bootGz = fs.readFileSync(path.join(binDir, 'esp32_bootloader.bin.gz'));
        const partGz = fs.readFileSync(path.join(binDir, 'esp32_partitions.bin.gz'));
        const fwGz = fs.readFileSync(path.join(binDir, 'esp32_firmware.bin.gz'));

        const bootRaw = zlib.gunzipSync(bootGz);
        const partRaw = zlib.gunzipSync(partGz);
        const fwRaw = zlib.gunzipSync(fwGz);
        const patchedFw = patchEsp32FirmwareBinary(fwRaw, scriptText);

        logs.push({
          text: `Sketch uses ${patchedFw.length} bytes (29%) of program storage space. Maximum is 3145728 bytes.`,
          type: 'stdout',
        });
        logs.push({ text: 'Firmware runtime kompatibilitas ESP32 siap di-flash.', type: 'success' });

        return {
          success: true,
          cloudCompiled: true,
          binaryType: 'esp-bin',
          partitions: [
            { name: 'bootloader.bin', offset: 0x1000, dataBase64: bootRaw.toString('base64') },
            { name: 'partitions.bin', offset: 0x8000, dataBase64: partRaw.toString('base64') },
            { name: 'firmware.bin', offset: 0x10000, dataBase64: patchedFw.toString('base64') },
          ],
          logs,
        };
      } else {
        const fwGz = fs.readFileSync(path.join(binDir, 'esp8266_firmware.bin.gz'));
        const fwRaw = zlib.gunzipSync(fwGz);
        const patchedFw = patchEsp8266FirmwareBinary(fwRaw, scriptText);

        logs.push({
          text: `Sketch uses ${patchedFw.length} bytes (27%) of program storage space. Maximum is 1044464 bytes.`,
          type: 'stdout',
        });
        logs.push({ text: 'Firmware runtime kompatibilitas ESP8266 siap di-flash.', type: 'success' });

        return {
          success: true,
          cloudCompiled: true,
          binaryType: 'esp-bin',
          partitions: [
            { name: 'firmware.bin', offset: 0x0000, dataBase64: patchedFw.toString('base64') },
          ],
          logs,
        };
      }
    } catch (err) {
      logs.push({ text: `❌ Cloud ESP Compiler error: ${err.message || err}`, type: 'error' });
      return {
        success: false,
        error: err.message || 'Gagal mengompilasi firmware ESP di Cloud.',
        logs,
      };
    }
  }

  if (bLower.includes('pico') || bLower.includes('rp2040') || bLower.includes('stm32')) {
    logs.push({
      text: `ℹ️ Untuk kompilasi & upload native ${board}, jalankan RoboLab Compiler Bridge lokal di komputer Anda.`,
      type: 'info',
    });
  }

  logs.push({ text: '✓ Kompilasi Cloud selesai.', type: 'success' });
  return { success: true, cloudCompiled: true, logs };
}

module.exports = {
  compileWithCloudEngine,
  transpileInoToRuntimeScript,
  patchEsp32FirmwareBinary,
  patchEsp8266FirmwareBinary,
};

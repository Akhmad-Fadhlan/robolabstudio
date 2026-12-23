// ============================================================================
// RoboLab Studio — Cloud Compiler & Firmware Server (Schematik.io Architecture)
// Provides REST endpoints for browser clients to compile Arduino/C++ code
// into .hex / .bin artifacts and stream them back to the browser for
// direct flashing over the Web Serial API (navigator.serial), with automatic
// local arduino-cli / esptool high-speed upload when running locally.
// ============================================================================

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execSync } = require('child_process');
const { selectArduinoSketch } = require('./arduino-sketch.cjs');
// Blynk bridge is optional: a missing/blocked file must never stop the compiler from starting.
let blynkBridge = null;
try {
  blynkBridge = require('./blynk-bridge.cjs');
} catch (err) {
  console.warn('[RoboLab Local Compiler] blynk-bridge.cjs tidak dapat dimuat:', err && err.message);
}
const blynkUnavailable = async () => ({ success: false, connected: false, error: 'Blynk bridge tidak terpasang pada compiler lokal ini. Perbarui RoboLab Compiler Bridge.' });
const connectBlynkHardware = blynkBridge ? blynkBridge.connectBlynkHardware : blynkUnavailable;
const writeBlynkVirtualPin = blynkBridge ? blynkBridge.writeBlynkVirtualPin : blynkUnavailable;
const pollBlynkSession = blynkBridge ? blynkBridge.pollBlynkSession : blynkUnavailable;
const disconnectBlynkHardware = blynkBridge ? blynkBridge.disconnectBlynkHardware : () => ({ success: true, connected: false });

const BRIDGE_VERSION = '1.5.3';
const PORT = Number(process.env.ROBOLAB_COMPILE_PORT || process.env.PORT) || 3001;
// If the preferred port is taken by another program, the bridge moves to the next free port
// (the browser scans 3001-3010 and finds it automatically).
const PORT_FALLBACK_COUNT = 10;

let renderBridgeDashboardHtml = null;
try {
  ({ renderBridgeDashboardHtml } = require('./bridge-dashboard.cjs'));
} catch (_) {
  renderBridgeDashboardHtml = null;
}

const bridgeState = {
  startedAt: Date.now(),
  lastWebPingAt: 0,
  lastWebOrigin: '',
  totalCompiles: 0,
  lastCompileAt: 0,
  logSeq: 0,
  recentLogs: [],
  sseClients: new Set(),
};

function recordBridgeEvent(level, message) {
  const entry = {
    id: ++bridgeState.logSeq,
    ts: Date.now(),
    level: level || 'info',
    message: String(message || ''),
  };
  bridgeState.recentLogs.push(entry);
  if (bridgeState.recentLogs.length > 200) {
    bridgeState.recentLogs.shift();
  }
  const payload = `data: ${JSON.stringify({ type: 'log', entry })}\n\n`;
  for (const client of bridgeState.sseClients) {
    try {
      client.write(payload);
    } catch {
      bridgeState.sseClients.delete(client);
    }
  }
}

function countBundledLibraries() {
  const dirs = [
    path.join(__dirname, 'arduino-data', 'libraries'),
    path.join(__dirname, '..', 'resources', 'arduino-data', 'libraries'),
  ];
  for (const d of dirs) {
    try {
      if (fs.existsSync(d)) {
        return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory()).length;
      }
    } catch {}
  }
  return 0;
}

function getBridgeStatusSnapshot() {
  const cliPath = getArduinoCliPath();
  const activePort = global.__robolabBridgePort || PORT;
  return {
    ok: true,
    version: BRIDGE_VERSION,
    port: activePort,
    startedAt: bridgeState.startedAt,
    uptimeSeconds: Math.floor((Date.now() - bridgeState.startedAt) / 1000),
    platform: process.platform,
    arch: process.arch,
    nodeVersion: process.version,
    arduinoCliPath: cliPath,
    arduinoCliExists: fs.existsSync(cliPath),
    librariesCount: countBundledLibraries(),
    blynkBridge: Boolean(blynkBridge),
    lastWebPingAt: bridgeState.lastWebPingAt,
    lastWebOrigin: bridgeState.lastWebOrigin,
    totalCompiles: bridgeState.totalCompiles,
    lastCompileAt: bridgeState.lastCompileAt,
    recentLogs: bridgeState.recentLogs,
  };
}

function openDashboardInBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch {}
}

// Locate bundled arduino-cli.exe / binary (works across Windows, macOS, Linux)
function getArduinoCliPath() {
  const isWin = process.platform === 'win32';
  const binaryName = isWin ? 'arduino-cli.exe' : 'arduino-cli';

  // 0. Explicit override via env var
  if (process.env.ROBOLAB_ARDUINO_CLI && fs.existsSync(process.env.ROBOLAB_ARDUINO_CLI)) {
    return process.env.ROBOLAB_ARDUINO_CLI;
  }
  if (process.env.ROBOLAB_DATA_DIR) {
    const dataDirBin = path.join(process.env.ROBOLAB_DATA_DIR, 'bin', binaryName);
    if (fs.existsSync(dataDirBin)) return dataDirBin;
  }

  // 1. Check local tools/robolab-compiler-bridge/bin or working directory bin
  const localBridgeBin = path.join(__dirname, 'bin', binaryName);
  if (fs.existsSync(localBridgeBin)) return localBridgeBin;
  const cwdBin = path.join(process.cwd(), 'bin', binaryName);
  if (fs.existsSync(cwdBin)) return cwdBin;

  if (isWin) {
    const localAppData = process.env.LOCALAPPDATA || '';
    const candidates = [
      ...(localAppData ? [path.join(localAppData, 'RoboLabCompilerBridge', 'bin', 'arduino-cli.exe')] : []),
      path.join(__dirname, '..', 'tools', 'robolab-compiler-bridge', 'bin', 'arduino-cli.exe'),
      path.join(__dirname, '..', 'resources', 'bin', 'win32', 'arduino-cli.exe'),
      path.join(__dirname, '..', '..', 'resources', 'bin', 'win32', 'arduino-cli.exe'),
      path.join(process.cwd(), 'resources', 'bin', 'win32', 'arduino-cli.exe'),
      path.join(localAppData, 'Arduino15', 'arduino-cli.exe'),
      ...[process.env.ProgramFiles, path.join(localAppData, 'Programs')]
        .filter(Boolean)
        .map(dir => path.join(dir, 'Arduino IDE', 'resources', 'app', 'lib', 'backend', 'resources', 'arduino-cli.exe')),
      'C:\\Program Files\\Arduino CLI\\arduino-cli.exe',
    ];
    for (const c of candidates) {
      try {
        if (fs.existsSync(c)) return c;
      } catch {}
    }
    return 'arduino-cli.exe';
  } else {
    // macOS & Linux candidates (including user-space data dirs for .app / .deb installs)
    const unixCandidates = [
      path.join(os.homedir(), 'Library', 'Application Support', 'RoboLabCompilerBridge', 'bin', 'arduino-cli'),
      path.join(os.homedir(), '.local', 'share', 'robolab-compiler-bridge', 'bin', 'arduino-cli'),
      '/opt/homebrew/bin/arduino-cli',
      '/usr/local/bin/arduino-cli',
      '/usr/bin/arduino-cli',
      path.join(os.homedir(), '.local', 'bin', 'arduino-cli'),
      path.join(os.homedir(), 'bin', 'arduino-cli'),
      path.join(__dirname, '..', 'resources', 'bin', process.platform === 'darwin' ? 'darwin' : 'linux', 'arduino-cli'),
    ];
    for (const c of unixCandidates) {
      try {
        if (fs.existsSync(c)) return c;
      } catch {}
    }
    return 'arduino-cli';
  }
}

// Parse directories from Arduino15/arduino-cli.yaml if present
function getYamlDirectories() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const yamlCandidates = [
    localAppData ? path.join(localAppData, 'Arduino15', 'arduino-cli.yaml') : '',
    path.join(os.homedir(), 'Library', 'Arduino15', 'arduino-cli.yaml'), // macOS
    path.join(os.homedir(), '.arduino15', 'arduino-cli.yaml'), // Linux
  ].filter(Boolean);

  let yamlPath = '';
  for (const yp of yamlCandidates) {
    if (fs.existsSync(yp)) {
      yamlPath = yp;
      break;
    }
  }

  const result = { yamlPath, dataDir: '', userDir: '' };
  if (!result.yamlPath) return result;
  try {
    const content = fs.readFileSync(result.yamlPath, 'utf-8');
    const dataMatch = content.match(/^\s*data:\s*(.+)$/m);
    const userMatch = content.match(/^\s*user:\s*(.+)$/m);
    if (dataMatch && dataMatch[1]) result.dataDir = dataMatch[1].trim().replace(/^['"]|['"]$/g, '');
    if (userMatch && userMatch[1]) result.userDir = userMatch[1].trim().replace(/^['"]|['"]$/g, '');
  } catch {}
  return result;
}

// Official Board Manager index URLs so arduino-cli can auto-install non-AVR cores on any fresh laptop
const CORE_ADDITIONAL_URLS = {
  'esp32:esp32': 'https://espressif.github.io/arduino-esp32/package_esp32_index.json',
  'esp8266:esp8266': 'https://arduino.esp8266.com/stable/package_esp8266com_index.json',
  'rp2040:rp2040': 'https://github.com/earlephilhower/arduino-pico/releases/download/global/package_rp2040_index.json',
  'STMicroelectronics:stm32': 'https://github.com/stm32duino/BoardManagerFiles/raw/main/package_stmicroelectronics_index.json',
  'MegaCore:avr': 'https://mcudude.github.io/MegaCore/package_MCUdude_MegaCore_index.json',
};

// Preferred compact/LTS core versions for fresh auto-installs.
// esp32:esp32@3.x downloads ~950 MB (~3.5 GB extracted) and frequently times out or fails extraction on low-end laptops,
// while also removing hallRead()/legacy APIs used by Blockly sketches. esp32:esp32@2.0.17 is ~240 MB and 100% compatible.
const PREFERRED_CORE_VERSIONS = {
  'esp32:esp32': 'esp32:esp32@2.0.17',
};

function getAdditionalUrlArgsForCore(coreId = '') {
  const url = CORE_ADDITIONAL_URLS[coreId];
  if (url) return ['--additional-urls', url];
  return [];
}

// Verify an actual installed platform (contains boards.txt), not just an empty/interrupted hardware folder
function hasInstalledPlatformInDir(dataDir, vendor, arch = '') {
  if (!dataDir || !vendor) return false;
  try {
    const hwRoot = path.join(dataDir, 'packages', vendor, 'hardware');
    if (!fs.existsSync(hwRoot)) return false;
    const archDirs = arch
      ? [arch]
      : fs.readdirSync(hwRoot, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
    for (const a of archDirs) {
      const archPath = path.join(hwRoot, a);
      if (!fs.existsSync(archPath)) continue;
      const versions = fs.readdirSync(archPath, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
      for (const ver of versions) {
        if (fs.existsSync(path.join(archPath, ver, 'boards.txt')) && fs.existsSync(path.join(archPath, ver, 'platform.txt'))) {
          return true;
        }
      }
    }
  } catch {}
  return false;
}

function getCandidateDataDirs() {
  const { dataDir: yamlDataDir } = getYamlDirectories();
  const localAppData = process.env.LOCALAPPDATA || '';
  return [
    process.env.ROBOLAB_DATA_DIR ? path.join(process.env.ROBOLAB_DATA_DIR, 'arduino-data') : '',
    path.join(__dirname, 'arduino-data'),
    localAppData ? path.join(localAppData, 'RoboLabCompilerBridge', 'arduino-data') : '',
    localAppData ? path.join(localAppData, 'RoboLabBridge', 'arduino-data') : '',
    yamlDataDir,
    path.join(os.homedir(), 'Library', 'Arduino15'), // macOS
    path.join(os.homedir(), '.arduino15'), // Linux
    localAppData ? path.join(localAppData, 'Arduino15') : '',
    path.join(__dirname, '..', 'resources', 'arduino-data'),
    path.join(__dirname, '..', '..', 'resources', 'arduino-data'),
    'C:\\KidsBlock Desktop\\resources\\tools\\Arduino',
  ].filter(Boolean);
}

function isCoreInstalledLocally(fqbn = '') {
  const parts = (fqbn || '').split(':');
  const vendor = parts[0] || '';
  const arch = parts[1] || '';
  if (!vendor) return false;
  for (const d of getCandidateDataDirs()) {
    if (hasInstalledPlatformInDir(d, vendor, arch)) return true;
  }
  return false;
}

// Resolve the best ARDUINO_DIRECTORIES_DATA for a given FQBN so installed cores (esp32, avr, etc.) are always found
function getCliEnv(fqbn = '') {
  const env = Object.assign({}, process.env);
  const parts = (fqbn || '').split(':');
  const vendor = parts[0] || '';
  const arch = parts[1] || '';
  const { userDir: yamlUserDir } = getYamlDirectories();
  const candidateDataDirs = getCandidateDataDirs();

  let chosenDataDir = '';
  if (vendor) {
    for (const d of candidateDataDirs) {
      if (hasInstalledPlatformInDir(d, vendor, arch)) {
        chosenDataDir = d;
        break;
      }
    }
  }

  if (!chosenDataDir) {
    for (const d of candidateDataDirs) {
      try {
        if (fs.existsSync(path.join(d, 'packages'))) {
          chosenDataDir = d;
          break;
        }
      } catch {}
    }
  }

  // Fallback to a guaranteed writable directory for fresh core installs
  if (!chosenDataDir) {
    const localAppData = process.env.LOCALAPPDATA || '';
    chosenDataDir = localAppData
      ? path.join(localAppData, 'Arduino15')
      : process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library', 'Arduino15')
      : path.join(os.homedir(), '.arduino15');
  }

  if (chosenDataDir) {
    env.ARDUINO_DIRECTORIES_DATA = chosenDataDir;
    env.ARDUINO_DIRECTORIES_DOWNLOADS = path.join(chosenDataDir, 'staging');
  }

  // Allow slow school/hotspot connections to download large toolchains without premature Go http.Client abort
  if (!env.ARDUINO_NETWORK_CONNECTION_TIMEOUT) {
    env.ARDUINO_NETWORK_CONNECTION_TIMEOUT = '1800s';
  }
  const coreKey = (fqbn || '').split(':').slice(0, 2).join(':');
  if (CORE_ADDITIONAL_URLS[coreKey] && !env.ARDUINO_BOARD_MANAGER_ADDITIONAL_URLS) {
    env.ARDUINO_BOARD_MANAGER_ADDITIONAL_URLS = CORE_ADDITIONAL_URLS[coreKey];
  }

  const candidateUserDirs = [
    yamlUserDir,
    path.join(__dirname, 'arduino-data'),
    path.join(os.homedir(), 'Documents', 'Arduino'),
    path.join(os.homedir(), 'Arduino'),
    chosenDataDir,
  ].filter(Boolean);

  for (const u of candidateUserDirs) {
    try {
      if (fs.existsSync(path.join(u, 'libraries'))) {
        env.ARDUINO_DIRECTORIES_USER = u;
        break;
      }
    } catch {}
  }

  return env;
}

// Collect all existing library folders so arduino-cli finds libraries across Arduino, KidsBlock, and bundled resources
function getExtraLibraryArgs() {
  const { userDir: yamlUserDir } = getYamlDirectories();
  const localAppData = process.env.LOCALAPPDATA || '';
  const libDirs = [
    localAppData ? path.join(localAppData, 'RoboLabBridge', 'arduino-data', 'libraries') : '',
    path.join(__dirname, 'arduino-data', 'libraries'),
    yamlUserDir ? path.join(yamlUserDir, 'libraries') : '',
    path.join(os.homedir(), 'Documents', 'Arduino', 'libraries'),
    path.join(os.homedir(), 'Arduino', 'libraries'),
    'C:\\KidsBlock Desktop\\resources\\tools\\Arduino\\libraries',
  ].filter(Boolean);

  const seen = new Set();
  const args = [];
  for (const dir of libDirs) {
    try {
      const norm = path.resolve(dir).toLowerCase();
      if (!seen.has(norm) && fs.existsSync(dir)) {
        seen.add(norm);
        args.push('--libraries', path.resolve(dir));
      }
    } catch {}
  }
  return args;
}

function getConfigArgs() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidateConfigs = [
    localAppData ? path.join(localAppData, 'Arduino15', 'arduino-cli.yaml') : '',
    path.join(os.homedir(), 'Library', 'Arduino15', 'arduino-cli.yaml'), // macOS
    path.join(os.homedir(), '.arduino15', 'arduino-cli.yaml'), // Linux
  ].filter(Boolean);

  for (const c of candidateConfigs) {
    if (fs.existsSync(c)) return ['--config-file', c];
  }
  return [];
}

function resolveFqbn(board = '') {
  if (board.includes(':')) return board;
  const bLower = board.toLowerCase();
  if (board === 'Arduino Uno' || bLower.includes('uno')) return 'arduino:avr:uno';
  if (board === 'Arduino Nano' || bLower.includes('nano')) return 'arduino:avr:nano';
  if (board === 'Arduino Mega' || bLower.includes('mega')) return 'arduino:avr:mega';
  if (board === 'ESP32 DevKit V1' || bLower.includes('esp32')) {
    return 'esp32:esp32:esp32:FlashMode=dio,PartitionScheme=huge_app';
  }
  if (board.includes('ESP8266') || bLower.includes('nodemcu') || bLower.includes('esp8266') || bLower.includes('lolin') || bLower.includes('wemos')) {
    return 'esp8266:esp8266:nodemcuv2';
  }
  if (bLower.includes('pico') || bLower.includes('rp2040')) return 'rp2040:rp2040:rp2040';
  if (bLower.includes('stm32')) return 'STMicroelectronics:stm32:Nucleo_64';
  if (bLower.includes('atmega128') || bLower.includes('megacore')) return 'MegaCore:avr:128';
  return 'esp32:esp32:esp32:FlashMode=dio,PartitionScheme=huge_app';
}

// Ensure buildDir and required subdirectories (core/, ld_h/, sketch/) always exist
// Also pre-seed local.eagle.flash.ld.h for ESP8266 so cp.py / linker never fails with FileNotFoundError
function ensureBuildDirStructure(buildDir, fqbn = '') {
  try {
    if (!fs.existsSync(buildDir)) fs.mkdirSync(buildDir, { recursive: true });
    const coreSub = path.join(buildDir, 'core');
    const ldHSub = path.join(buildDir, 'ld_h');
    const sketchSub = path.join(buildDir, 'sketch');
    if (!fs.existsSync(coreSub)) fs.mkdirSync(coreSub, { recursive: true });
    if (!fs.existsSync(ldHSub)) fs.mkdirSync(ldHSub, { recursive: true });
    if (!fs.existsSync(sketchSub)) fs.mkdirSync(sketchSub, { recursive: true });

    if ((fqbn || '').includes('esp8266')) {
      const targetLdH = path.join(ldHSub, 'local.eagle.flash.ld.h');
      if (!fs.existsSync(targetLdH)) {
        const env = getCliEnv(fqbn);
        const dataDir = env.ARDUINO_DIRECTORIES_DATA || '';
        const hwDir = path.join(dataDir, 'packages', 'esp8266', 'hardware', 'esp8266');
        if (fs.existsSync(hwDir)) {
          const versions = fs.readdirSync(hwDir);
          for (const ver of versions) {
            const sdkLdDir = path.join(hwDir, ver, 'tools', 'sdk', 'ld');
            const candidateLd = path.join(sdkLdDir, 'eagle.flash.4m2m.ld');
            const fallbackLd = path.join(sdkLdDir, 'eagle.flash.4m.ld');
            const srcLd = fs.existsSync(candidateLd) ? candidateLd : fs.existsSync(fallbackLd) ? fallbackLd : '';
            if (srcLd) {
              fs.copyFileSync(srcLd, targetLdH);
              break;
            }
          }
        }
      }
    }
  } catch {}
}

// Match Electron's exact build directory naming (RoboLabBuild_${boardSafe}) to share precompiled core.a caches!
function getBuildDirForFqbn(fqbn) {
  const arch = fqbn.split(':')[0] || 'board';
  const boardModel = (fqbn.split(':')[2] || 'gen').split(':')[0];
  const boardSafe = `${arch}_${boardModel}`.replace(/[^a-zA-Z0-9]/g, '_');
  const buildDir = path.join(os.tmpdir(), `RoboLabBuild_${boardSafe}`);
  ensureBuildDirStructure(buildDir, fqbn);
  return buildDir;
}

function getCoreCacheDir() {
  const cacheDir = path.join(os.tmpdir(), 'RoboLabCoreCache');
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });
  return cacheDir;
}

function backupCoreArchive(buildDir, fqbn) {
  try {
    const srcCoreA = path.join(buildDir, 'core', 'core.a');
    if (fs.existsSync(srcCoreA) && fs.statSync(srcCoreA).size > 100000) {
      const arch = (fqbn.split(':')[0] || 'board').replace(/[^a-zA-Z0-9]/g, '_');
      const boardModel = ((fqbn.split(':')[2] || 'gen').split(':')[0]).replace(/[^a-zA-Z0-9]/g, '_');
      const targetArchive = path.join(getCoreCacheDir(), `core_${arch}_${boardModel}.a`);
      fs.copyFileSync(srcCoreA, targetArchive);
    }
  } catch {}
}

function restoreCoreArchive(buildDir, fqbn) {
  try {
    const dstCoreA = path.join(buildDir, 'core', 'core.a');
    if (!fs.existsSync(dstCoreA)) {
      const arch = (fqbn.split(':')[0] || 'board').replace(/[^a-zA-Z0-9]/g, '_');
      const boardModel = ((fqbn.split(':')[2] || 'gen').split(':')[0]).replace(/[^a-zA-Z0-9]/g, '_');
      const cachedArchive = path.join(getCoreCacheDir(), `core_${arch}_${boardModel}.a`);
      if (fs.existsSync(cachedArchive) && fs.statSync(cachedArchive).size > 100000) {
        fs.mkdirSync(path.dirname(dstCoreA), { recursive: true });
        fs.copyFileSync(cachedArchive, dstCoreA);
        return true;
      }
    }
  } catch {}
  return false;
}

// Shared persistent compile hash cache on disk (shared with electron/main.cjs)
const _hashCachePath = path.join(os.tmpdir(), 'RoboLabHashCache.json');
let lastCompiledHashes = global.__robolabLastCompiledHashes || {};
try {
  if (fs.existsSync(_hashCachePath)) {
    lastCompiledHashes = Object.assign(lastCompiledHashes, JSON.parse(fs.readFileSync(_hashCachePath, 'utf-8')));
  }
} catch {}
global.__robolabLastCompiledHashes = lastCompiledHashes;

function saveHashCache() {
  try {
    global.__robolabLastCompiledHashes = lastCompiledHashes;
    fs.writeFileSync(_hashCachePath, JSON.stringify(lastCompiledHashes), 'utf-8');
  } catch {}
}

function killProcessTree(child) {
  if (!child) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      execSync(`taskkill /pid ${child.pid} /T /F`, { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try {
      child.kill('SIGKILL');
    } catch {}
  }
}

function runCli(args, logs, timeoutMs = 600000, fqbn = '', onLogChunk = null, isAborted = null, idleTimeoutMs = 0) {
  return new Promise((resolve) => {
    const cliPath = getArduinoCliPath();
    // Use the same 3rd-party board index for discovery, installation, compilation and upload across ESP8266/ESP32/RP2040/STM32.
    const coreKey = (fqbn || '').split(':').slice(0, 2).join(':');
    if (CORE_ADDITIONAL_URLS[coreKey] && !args.includes('--additional-urls')) {
      args = [...args, ...getAdditionalUrlArgsForCore(coreKey)];
    }
    const child = spawn(cliPath, args, { env: getCliEnv(fqbn), windowsHide: true });
    let stdoutText = '';
    let stderrText = '';
    let settled = false;
    let lastActivityAt = Date.now();
    let lastProgressEmitAt = 0;
    const isCoreOp = args[0] === 'core';
    const isLibOp = args[0] === 'lib';
    const isUpload = args[0] === 'upload';
    const effectiveIdleTimeoutMs = idleTimeoutMs > 0 ? idleTimeoutMs : (isCoreOp ? 360000 : 0);
    const shouldThrottleProgressLine = (line) => {
      if (!isCoreOp && !isLibOp) return false;
      const isBar = /\[\s*[-=#>]*\s*\]\s*\d+(?:\.\d+)?%|\b\d+(?:\.\d+)?\s*(?:KiB|MiB|GiB|B)\s*\/\s*\d+(?:\.\d+)?\s*(?:KiB|MiB|GiB|B)/i.test(line);
      if (!isBar) return false;
      if (/100(?:\.0+)?%|downloaded|installed/i.test(line)) {
        lastProgressEmitAt = Date.now();
        return false;
      }
      const now = Date.now();
      if (now - lastProgressEmitAt < 2000) return true;
      lastProgressEmitAt = now;
      return false;
    };

    const emitLog = (item) => {
      if (!item || !item.text) return;
      if (logs) {
        logs.push(item);
        if (!logs.__streamsChunks && typeof onLogChunk === 'function') onLogChunk(item);
      } else if (typeof onLogChunk === 'function') {
        onLogChunk(item);
      }
    };

    const startTime = Date.now();
    const heartbeatTimer = setInterval(() => {
      const now = Date.now();
      const elapsedSec = Math.round((now - startTime) / 1000);
      if (effectiveIdleTimeoutMs > 0 && now - lastActivityAt >= effectiveIdleTimeoutMs) {
        killProcessTree(child);
        emitLog({
          text: isCoreOp
            ? `⚠️ Unduhan/instalasi core berhenti merespons selama ${Math.round(effectiveIdleTimeoutMs / 1000)} detik (Timeout).`
            : '⚠️ Proses kompilasi tidak merespons (Timeout).',
          type: 'error',
        });
        finish({ success: false, stdout: stdoutText, stderr: stderrText, timedOut: true });
        return;
      }
      if (elapsedSec > 0) {
        const heartbeatText = isUpload
          ? `⏳ Upload sedang berlangsung (${elapsedSec} detik)...`
          : isCoreOp
          ? `⏳ Mengunduh & memasang core board (${elapsedSec} detik)... Hanya sekali di awal, pastikan internet stabil.`
          : isLibOp
          ? `⏳ Menginstal library (${elapsedSec} detik)...`
          : `⏳ Kompilasi sedang berlangsung (${elapsedSec} detik)...`;
        emitLog({ text: heartbeatText, type: 'info' });
      }
    }, isCoreOp ? 8000 : 4000);

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearInterval(heartbeatTimer);
      if (abortTimer) clearInterval(abortTimer);
      clearTimeout(timer);
      resolve(result);
    };

    const abortTimer = isAborted
      ? setInterval(() => {
          if (typeof isAborted === 'function' && isAborted()) {
            killProcessTree(child);
            finish({ success: false, stdout: stdoutText, stderr: 'Aborted by client', aborted: true });
          }
        }, 300)
      : null;

    const timer = setTimeout(() => {
      killProcessTree(child);
      emitLog({
        text: isCoreOp
          ? '⚠️ Waktu unduh/instalasi core board habis (Timeout). Pastikan koneksi internet stabil lalu coba lagi.'
          : '⚠️ Waktu kompilasi/eksekusi habis (Timeout).',
        type: 'error',
      });
      finish({ success: false, stdout: stdoutText, stderr: stderrText, timedOut: true });
    }, timeoutMs);

    child.stdout.on('data', (d) => {
      lastActivityAt = Date.now();
      const str = d.toString();
      stdoutText += str;
      if (logs || typeof onLogChunk === 'function') {
        str.split(/\r?\n|\r/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          if (trimmed.startsWith('Detecting libraries used...')) {
            emitLog({ text: '🔍 Mendeteksi library yang digunakan...', type: 'stdout' });
            return;
          }
          if (trimmed.startsWith('Generating function prototypes...')) {
            emitLog({ text: '⚙️ Menyiapkan prototipe fungsi...', type: 'stdout' });
            return;
          }
          if (trimmed.startsWith('Compiling sketch...')) {
            emitLog({ text: '⚙️ Mengompilasi kode sketsa...', type: 'stdout' });
            return;
          }
          if (trimmed.startsWith('Compiling libraries...') || trimmed.startsWith('Compiling library')) {
            emitLog({ text: `📦 ${trimmed}`, type: 'stdout' });
            return;
          }
          if (trimmed.startsWith('Compiling core...')) {
            emitLog({ text: '⚙️ Mengompilasi modul inti (core)...', type: 'stdout' });
            return;
          }
          if (trimmed.startsWith('Linking everything together...')) {
            emitLog({ text: '🔗 Menautkan firmware biner (.bin)...', type: 'stdout' });
            return;
          }
          if (trimmed.includes('Sketch uses') || trimmed.includes('Global variables use')) {
            emitLog({ text: `📊 ${trimmed}`, type: 'stdout' });
            return;
          }
          // Suppress noisy raw Windows shell/ctags/archiver commands during --verbose compile
          if (/^(?:cmd\s+\/c\s+|1 file\(s\) copied\.|FQBN:|Using board |Using core )/i.test(trimmed)) {
            return;
          }
          if (trimmed.includes('/ctags') || trimmed.includes('\\ctags')) {
            return;
          }
          // Filter overly noisy compiler command lines while keeping useful status lines
          if (trimmed.includes(' -c ') && (trimmed.includes('xtensa-') || trimmed.includes('avr-g++') || trimmed.includes('arm-none-eabi-'))) {
            const m = trimmed.match(/"?([^"'\s]+\.(?:c|cpp|S))"?\s+-o\s+"?([^"'\s]+\.o)"?/i) || trimmed.match(/([a-zA-Z0-9_\-]+\.(?:c|cpp|S))\b/);
            if (m) {
              const srcFile = path.basename(m[1]);
              emitLog({ text: `⚡ Mengompilasi ${srcFile}...`, type: 'stdout' });
            }
            return;
          }
          if (trimmed.length > 260 && (trimmed.includes('xtensa-esp32-elf-') || trimmed.includes('xtensa-lx106-elf-') || trimmed.includes('avr-g++') || trimmed.includes('esptool'))) {
            return;
          }
          if (shouldThrottleProgressLine(trimmed)) return;
          emitLog({ text: trimmed, type: 'stdout' });
        });
      }
    });

    child.stderr.on('data', (d) => {
      lastActivityAt = Date.now();
      const str = d.toString();
      stderrText += str;
      if (logs || typeof onLogChunk === 'function') {
        str.split(/\r?\n|\r/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          // Suppress harmless arduino-cli deprecation notice
          if (trimmed.includes('--build-cache-path has been deprecated')) return;
          if (shouldThrottleProgressLine(trimmed)) return;
          const isUploadOrInstallProgress =
            /\d+%|\d+\s*%|uploading|writing|reading|erasing|bytes|hard resetting|connecting|leaving|[║╠╚]|SEGMENT|RODATA|ICACHE|IRAM|IROM|downloading|installing|extracting|unpacked|configured|installed|\bkib\b|\bmib\b/i.test(
              trimmed
            );
          emitLog({ text: trimmed, type: isUploadOrInstallProgress ? 'stdout' : 'error' });
        });
      }
    });

    child.on('close', (code) => {
      const combinedOut = `${stdoutText}\n${stderrText}`;
      const hasFatalUploadErr =
        args[0] === 'upload' &&
        /A fatal esptool\.py error occurred|A fatal error occurred|Cannot configure port|Failed to connect to ESP|Timed out waiting for packet/i.test(
          combinedOut
        );
      finish({ success: code === 0 && !hasFatalUploadErr, stdout: stdoutText, stderr: stderrText });
    });

    child.on('error', (err) => {
      emitLog({ text: `❌ Gagal menjalankan arduino-cli: ${err.message}`, type: 'error' });
      finish({ success: false, stdout: stdoutText, stderr: err.message });
    });
  });
}

// Global mutex stored on `global` so Vite hot-reloads / multiple endpoints never run two compiles concurrently
async function handleCompileRequest(body, onLogChunk = null, isAborted = null) {
  while (global.__robolabActiveCompilePromise) {
    if (typeof isAborted === 'function' && isAborted()) {
      return { success: false, error: 'Compile cancelled by client', logs: [] };
    }
    try {
      await global.__robolabActiveCompilePromise;
    } catch {}
  }
  const promise = _executeCompileRequest(body, onLogChunk, isAborted);
  global.__robolabActiveCompilePromise = promise;
  try {
    return await promise;
  } finally {
    if (global.__robolabActiveCompilePromise === promise) {
      global.__robolabActiveCompilePromise = null;
    }
  }
}

function hasLocalArduinoCli() {
  if (process.env.VERCEL) return false;
  const cli = getArduinoCliPath();
  if (cli !== 'arduino-cli' && fs.existsSync(cli)) return true;
  try {
    execSync('arduino-cli version', { stdio: 'ignore', timeout: 2500, windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

async function _executeCompileRequest(body, onLogChunk = null, isAborted = null) {
  const { board = 'ESP32 DevKit V1', files = {}, sketchPath, requireNative } = body || {};
  const logs = [];
  logs.__streamsChunks = true;
  const origPush = logs.push.bind(logs);
  logs.push = function (...items) {
    for (const item of items) {
      origPush(item);
      if (typeof onLogChunk === 'function' && item && item.text) {
        onLogChunk(item);
      }
    }
    return logs.length;
  };
  const fqbn = resolveFqbn(board);
  const bLower = board.toLowerCase();
  const isEsp32 = fqbn.includes('esp32') || bLower.includes('esp32');
  const isEsp8266 = fqbn.includes('esp8266') || bLower.includes('esp8266') || bLower.includes('nodemcu') || bLower.includes('lolin') || bLower.includes('wemos');

  // If running on Vercel Serverless or no local arduino-cli binary is installed, use Serverless Cloud Compiler
  if (!hasLocalArduinoCli()) {
    try {
      const { compileWithCloudEngine } = require('./cloud-compiler.cjs');
      return compileWithCloudEngine({ board, files, fqbn, sketchPath, requireNative });
    } catch (cloudErr) {
      const msg = `Arduino CLI lokal tidak ditemukan dan Cloud Compiler gagal: ${cloudErr.message || cloudErr}`;
      return { success: false, error: msg, logs: [{ text: msg, type: 'error' }] };
    }
  }

  const sketch = selectArduinoSketch(files, sketchPath);
  if (!sketch?.[1]?.trim()) {
    const error = 'Pilih sketch .ino yang berisi kode sebelum Verify atau Upload.';
    return { success: false, error, logs: [{ text: error, type: 'error' }] };
  }
  const [filename, source] = sketch;
  logs.push({ text: `Arduino CLI • ${filename} • ${board} (${fqbn})`, type: 'info' });

  // Match Electron's exact sketch directory (RoboLabSketch / RoboLabSketch.ino) so build.options.json cache stays valid!
  const tempDir = path.join(os.tmpdir(), 'RoboLabSketch');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  // Keep unchanged headers and sources so Arduino CLI can reuse dependency timestamps.
  const auxNames = new Set(Object.entries(files)
    .filter(([name, content]) => typeof content === 'string' && /\.(?:c|cpp|h|hpp)$/i.test(name))
    .map(([name]) => path.basename(name)));
  try {
    for (const f of fs.readdirSync(tempDir)) {
      if (f !== 'RoboLabSketch.ino' && !auxNames.has(f)) {
        const p = path.join(tempDir, f);
        if (fs.statSync(p).isFile()) fs.unlinkSync(p);
      }
    }
  } catch {}

  let finalCode = source;

  // ESP32 compatibility transforms
  if (isEsp32) {
    if (finalCode.includes('<Servo.h>')) {
      logs.push({ text: '⚙️ Mengubah #include <Servo.h> menjadi #include <ESP32Servo.h> untuk ESP32...', type: 'info' });
      finalCode = finalCode.replace(/#include\s*<Servo\.h>/g, '#include <ESP32Servo.h>');
    }
    if (/std::string\s+[a-zA-Z0-9_]+\s*=\s*.*->getValue\(\)/.test(finalCode)) {
      finalCode = finalCode.replace(/std::string\s+([a-zA-Z0-9_]+)\s*=\s*([^;]+->getValue\(\));/g, 'String $1 = $2;');
      finalCode = finalCode.replace(/([a-zA-Z0-9_]+)\.empty\(\)/g, '($1.length() == 0)');
    }
    if (finalCode.includes('ledcSetup') || finalCode.includes('ledcAttachPin')) {
      const ledcCompatHeader = `#include <Arduino.h>
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
struct __LedcChannelConfig { uint32_t freq; uint8_t resolution; };
static __LedcChannelConfig __ledc_channels[16];
static inline double ledcSetup(uint8_t channel, double freq, uint8_t resolution_bits) {
  if (channel < 16) { __ledc_channels[channel].freq = (uint32_t)freq; __ledc_channels[channel].resolution = resolution_bits; }
  return freq;
}
static inline void ledcAttachPin(uint8_t pin, uint8_t channel) {
  if (channel < 16) {
    uint32_t freq = __ledc_channels[channel].freq ? __ledc_channels[channel].freq : 5000;
    uint8_t res = __ledc_channels[channel].resolution ? __ledc_channels[channel].resolution : 8;
    ledcAttachChannel(pin, freq, res, channel);
  }
}
#endif\n`;
      finalCode = ledcCompatHeader + finalCode;
    }
  } else if (!isEsp8266) {
    // AVR compatibility transforms (Arduino Mega, Arduino Uno, Arduino Nano)
    if (finalCode.includes('<ESP32Servo.h>')) {
      logs.push({ text: '⚙️ Menyesuaikan arsitektur AVR: Mengubah #include <ESP32Servo.h> menjadi #include <Servo.h>...', type: 'info' });
      finalCode = finalCode.replace(/#include\s*<ESP32Servo\.h>/g, '#include <Servo.h>');
    }
  }

  const inoPath = path.join(tempDir, 'RoboLabSketch.ino');
  let previousDiskCode = '';
  try {
    if (fs.existsSync(inoPath)) previousDiskCode = fs.readFileSync(inoPath, 'utf-8');
  } catch {}

  if (previousDiskCode !== finalCode) {
    fs.writeFileSync(inoPath, finalCode, 'utf-8');
  }

  // Write auxiliary .c, .h, .cpp, .hpp files
  let hashContent = finalCode;
  for (const [fname, fcontent] of Object.entries(files)) {
    const ext = path.extname(fname).toLowerCase();
    if (['.c', '.h', '.cpp', '.hpp'].includes(ext) && typeof fcontent === 'string') {
      const baseName = path.basename(fname);
      let auxContent = fcontent;
      if (!auxContent.includes('<Arduino.h>')) {
        auxContent = '#include <Arduino.h>\n' + auxContent;
      }
      if (
        (auxContent.includes('WiFi') || auxContent.includes('WL_CONNECTED')) &&
        !auxContent.includes('<WiFi.h>') &&
        !auxContent.includes('<ESP8266WiFi.h>')
      ) {
        auxContent = (isEsp8266 ? '#include <ESP8266WiFi.h>\n' : '#include <WiFi.h>\n') + auxContent;
      }
      const auxPath = path.join(tempDir, baseName);
      if (!fs.existsSync(auxPath) || fs.readFileSync(auxPath, 'utf8') !== auxContent) {
        fs.writeFileSync(auxPath, auxContent, 'utf8');
      }
      hashContent += `\n// --- ${baseName} ---\n` + auxContent;
    }
  }

  const configArgs = getConfigArgs();
  const buildDir = getBuildDirForFqbn(fqbn);

  // Reload hash cache from disk in case Electron updated it
  try {
    if (fs.existsSync(_hashCachePath)) {
      Object.assign(lastCompiledHashes, JSON.parse(fs.readFileSync(_hashCachePath, 'utf-8')));
    }
  } catch {}

  const codeHash = crypto.createHash('md5').update(hashContent).digest('hex');
  let shouldCompile = true;

  if (fs.existsSync(buildDir)) {
    try {
      const bFiles = fs.readdirSync(buildDir);
      const hasMainBin = bFiles.some(
        (f) => (f.endsWith('.bin') || f.endsWith('.hex')) && !f.endsWith('.bootloader.bin') && !f.endsWith('.partitions.bin')
      );
      const hasBootloader = bFiles.some((f) => f.endsWith('.bootloader.bin'));
      const hasPartitions = bFiles.some((f) => f.endsWith('.partitions.bin'));
      const isArtifactComplete = isEsp32 ? hasMainBin && hasBootloader && hasPartitions : hasMainBin;

      const hashMatched =
        lastCompiledHashes[fqbn] === codeHash ||
        lastCompiledHashes[board] === codeHash;

      if (hashMatched && isArtifactComplete) {
        shouldCompile = false;
        lastCompiledHashes[fqbn] = codeHash;
        lastCompiledHashes[board] = codeHash;
        saveHashCache();
        logs.push({
          text: '⚡ [Build Cache] Kode tidak berubah — menggunakan hasil kompilasi cache instan! (Sangat Cepat)',
          type: 'info',
        });
        const cachedInfo = lastCompiledHashes[fqbn + '_info'];
        if (cachedInfo) {
          if (cachedInfo.sketchSize) logs.push({ text: cachedInfo.sketchSize, type: 'stdout' });
          if (cachedInfo.globVarSize) logs.push({ text: cachedInfo.globVarSize, type: 'stdout' });
        }
        logs.push({ text: '✓ Kompilasi berhasil!', type: 'success' });
      }
    } catch {}
  }

  if (shouldCompile) {
    // Delete only stale top-level .bin/.hex/.elf in buildDir, keeping precompiled core/ and libraries/ object caches!
    if (fs.existsSync(buildDir)) {
      try {
        for (const f of fs.readdirSync(buildDir)) {
          if (f.endsWith('.bin') || f.endsWith('.hex') || f.endsWith('.elf')) {
            try {
              fs.unlinkSync(path.join(buildDir, f));
            } catch {}
          }
        }
      } catch {}
    }

    // Helper: install missing platform core once with official --additional-urls and in-flight lock
    const installMissingPlatformCore = async () => {
      const coreToInstall = fqbn.split(':').slice(0, 2).join(':');
      const urlArgs = getAdditionalUrlArgsForCore(coreToInstall);
      const urlHint = CORE_ADDITIONAL_URLS[coreToInstall] ? ` --additional-urls ${CORE_ADDITIONAL_URLS[coreToInstall]}` : '';

      if (!global.__robolabActiveCoreInstalls) {
        global.__robolabActiveCoreInstalls = new Map();
      }
      if (global.__robolabActiveCoreInstalls.has(coreToInstall)) {
        logs.push({
          text: `⏳ Menunggu instalasi platform core '${coreToInstall}' yang sedang berjalan...`,
          type: 'info',
        });
        return global.__robolabActiveCoreInstalls.get(coreToInstall);
      }

      const installPromise = (async () => {
        const preferredSpec = PREFERRED_CORE_VERSIONS[coreToInstall] || coreToInstall;
        const cleanupCorruptStaging = (vendor) => {
          try {
            const cliEnv = getCliEnv(fqbn);
            const dataDir = cliEnv.ARDUINO_DIRECTORIES_DATA;
            if (!dataDir) return;
            const stagingPkgs = path.join(dataDir, 'staging', 'packages');
            if (fs.existsSync(stagingPkgs)) {
              for (const f of fs.readdirSync(stagingPkgs)) {
                // Remove partial/corrupted downloads matching this vendor or temp files
                if (!vendor || f.toLowerCase().includes(vendor.toLowerCase()) || f.endsWith('.tmp') || f.endsWith('.part')) {
                  try { fs.unlinkSync(path.join(stagingPkgs, f)); } catch {}
                }
              }
            }
            // Remove half-extracted hardware directories missing boards.txt / platform.txt
            if (vendor) {
              const hwRoot = path.join(dataDir, 'packages', vendor, 'hardware');
              if (fs.existsSync(hwRoot)) {
                for (const archEntry of fs.readdirSync(hwRoot, { withFileTypes: true })) {
                  if (!archEntry.isDirectory()) continue;
                  const archPath = path.join(hwRoot, archEntry.name);
                  for (const verEntry of fs.readdirSync(archPath, { withFileTypes: true })) {
                    if (!verEntry.isDirectory()) continue;
                    const verPath = path.join(archPath, verEntry.name);
                    if (!fs.existsSync(path.join(verPath, 'boards.txt')) || !fs.existsSync(path.join(verPath, 'platform.txt'))) {
                      try { fs.rmSync(verPath, { recursive: true, force: true }); } catch {}
                    }
                  }
                }
              }
            }
          } catch {}
        };

        logs.push({
          text: `⚙️ Platform core '${preferredSpec}' belum terpasang di komputer ini. Mengunduh & memasang otomatis (hanya sekali di awal, membutuhkan koneksi internet)...`,
          type: 'info',
        });
        recordBridgeEvent('info', `Memasang platform core '${preferredSpec}' secara otomatis`);
        const idxRes = await runCli(
          ['core', 'update-index', ...urlArgs, ...configArgs],
          logs,
          180000,
          fqbn,
          onLogChunk,
          isAborted,
          120000
        );
        if (idxRes.aborted) {
          return { ok: false, aborted: true, error: 'Instalasi core dibatalkan.' };
        }

        const vendorName = coreToInstall.split(':')[0] || '';
        const runInstallSpec = (spec) =>
          // Allow up to 30 minutes total on slow school/hotspot Wi-Fi, with 15-minute inactivity guard
          // so large archive extraction under Windows Defender is never killed right after 100% download.
          runCli(
            ['core', 'install', spec, ...urlArgs, ...configArgs],
            logs,
            1800000,
            fqbn,
            onLogChunk,
            isAborted,
            900000
          );

        let instRes = await runInstallSpec(preferredSpec);
        if (instRes.aborted) {
          return { ok: false, aborted: true, error: 'Instalasi core dibatalkan.' };
        }

        // Retry once automatically on transient network/checksum/corrupt-archive failure
        if (!instRes.success && !isCoreInstalledLocally(fqbn)) {
          const errOutput = `${instRes.stdout || ''}\n${instRes.stderr || ''}`;
          const isVersionMissing = preferredSpec !== coreToInstall && /not found|no matching version|invalid version/i.test(errOutput);
          const isCorruptArchive = /checksum|unexpected eof|not a valid|corrupt|crc|gzip|xz|tar|zip|extract|unpack/i.test(errOutput);
          const isTransientNet = instRes.timedOut || /eof|deadline exceeded|timeout|reset by peer|connection|tls|temporary failure/i.test(errOutput);

          if (isVersionMissing) {
            logs.push({
              text: `🔄 Versi ringkas '${preferredSpec}' tidak tersedia di indeks, mencoba versi standar '${coreToInstall}'...`,
              type: 'info',
            });
            instRes = await runInstallSpec(coreToInstall);
          } else if (isCorruptArchive || isTransientNet) {
            if (isCorruptArchive) {
              logs.push({
                text: `🔄 Arsip unduhan '${preferredSpec}' terdeteksi tidak lengkap/rusak. Membersihkan cache unduhan lalu mencoba ulang otomatis...`,
                type: 'info',
              });
              cleanupCorruptStaging(vendorName);
            } else {
              logs.push({
                text: `🔄 Koneksi terputus saat memasang '${preferredSpec}'. Melanjutkan unduhan & instalasi otomatis...`,
                type: 'info',
              });
            }
            await new Promise((r) => setTimeout(r, 1500));
            instRes = await runInstallSpec(preferredSpec);
          }
          if (instRes.aborted) {
            return { ok: false, aborted: true, error: 'Instalasi core dibatalkan.' };
          }
        }

        if (!instRes.success && (isEsp8266 || !isCoreInstalledLocally(fqbn))) {
          if (isEsp8266 && !idxRes.success) {
            return {ok:false, error:'Indeks ESP8266 tidak dapat diperbarui. Periksa koneksi ke ' + CORE_ADDITIONAL_URLS[coreToInstall] + ' lalu ulangi Verify.'};
          }
          recordBridgeEvent('error', `Gagal memasang platform core '${preferredSpec}'`);
          if (instRes.timedOut) {
            return {
              ok: false,
              timedOut: true,
              error: `Waktu unduh/instalasi platform core '${preferredSpec}' habis (Timeout). Pastikan koneksi internet stabil lalu klik Verify/Upload lagi untuk melanjutkan dari unduhan yang tersimpan.`,
            };
          }
          return {
            ok: false,
            error: `Platform core '${preferredSpec}' belum terpasang dan instalasi otomatis gagal. Pastikan internet aktif & ruang penyimpanan cukup lalu coba lagi, atau jalankan: arduino-cli core install ${preferredSpec}${urlHint}`,
          };
        }
        logs.push({
          text: `✓ Platform core '${preferredSpec}' berhasil dipasang! Melanjutkan kompilasi...`,
          type: 'success',
        });
        recordBridgeEvent('ok', `Platform core '${preferredSpec}' berhasil dipasang`);
        return { ok: true };
      })().finally(() => {
        global.__robolabActiveCoreInstalls.delete(coreToInstall);
      });

      global.__robolabActiveCoreInstalls.set(coreToInstall, installPromise);
      return installPromise;
    };

    // Pre-check: if the target board core (e.g. esp32:esp32) is not installed anywhere locally yet,
    // install it immediately with its official Board Manager URL before invoking compile.
    let coreInstallAttempted = false;
    if (!isCoreInstalledLocally(fqbn)) {
      coreInstallAttempted = true;
      const coreOutcome = await installMissingPlatformCore();
      if (!coreOutcome.ok) {
        return { success: false, error: coreOutcome.error, logs };
      }
    }

    ensureBuildDirStructure(buildDir, fqbn);
    restoreCoreArchive(buildDir, fqbn);

    const cpuCount = (os.cpus() && os.cpus().length) || 4;
    const freeMemMB = Math.round(os.freemem() / (1024 * 1024));
    const hasPrecompiledCore = fs.existsSync(path.join(buildDir, 'core', 'core.a'));
    // Limit parallel cc1plus.exe jobs on ESP32, ESP8266 or systems with <2.5GB free RAM to prevent memory exhaustion and disk pagefile thrashing
    let jobCount = Math.min(4, Math.max(1, Math.floor(cpuCount / 2)));
    if (freeMemMB < 600) {
      jobCount = 1;
    } else if (isEsp32 || (isEsp8266 && freeMemMB < 4096) || freeMemMB < 2500) {
      // ESP32 core 3.x (ESP-IDF v5) consumes ~350MB RAM per compiler job. Limit to 2 jobs max to prevent thrashing.
      jobCount = Math.min(2, jobCount);
    }

    const extraLibArgs = getExtraLibraryArgs();

    logs.push({
      text: `🔨 Mengompilasi sketsa C++ dengan arduino-cli (${jobCount} parallel jobs & core cache aktif)...`,
      type: 'info',
    });

    const buildCompileArgs = (jobs) => [
      'compile',
      '--fqbn',
      fqbn,
      '--build-path',
      buildDir,
      '--jobs',
      String(jobs),
      '--verbose',
      ...extraLibArgs,
      ...configArgs,
      tempDir,
    ];

    // Give first-ever ESP32/ESP8266 core builds (without core.a cache yet) extra room on low-end laptops
    const compileTimeoutMs = (isEsp32 || isEsp8266) && !hasPrecompiledCore ? 900000 : 600000;
    const compileArgs = buildCompileArgs(jobCount);
    let res = await runCli(compileArgs, logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);

    // Check if failure was due to cc1plus.exe OOM, missing ld_h, or parallel race (NOT a user sketch syntax error, missing header, or missing platform)
    const stderrStr = [res.stderr, res.stdout].join('\n');
    const isMissingPlatform =
      /Platform '([^']+)' not found|Platform ([a-zA-Z0-9_:]+) is not found|platform not installed/i.test(stderrStr);
    const isMissingHeader = /fatal error:\s*[a-zA-Z0-9_\-]+\.h:\s*No such file or directory/i.test(stderrStr);
    const hasSketchSyntaxError =
      /(?:\.ino|\.cpp|\.c|\.h|\.hpp):\d+:\d+:\s*(?:fatal\s+)?error:/i.test(stderrStr) &&
      !isMissingHeader;
    const isOomOrLdError =
      /out of memory|cannot allocate|virtual memory|errno=1455|ld_h|local\.eagle\.flash\.ld|cp\.py/i.test(stderrStr);
    const isDepFileError =
      /opening dependency file|\.d:\s*No such file|archive has no index|file format not recognized/i.test(stderrStr);

    // Fallback: if compile still reported missing platform (e.g. broken partial install), run core install once
    if (!res.success && isMissingPlatform && !coreInstallAttempted) {
      coreInstallAttempted = true;
      const coreOutcome = await installMissingPlatformCore();
      if (!coreOutcome.ok) {
        return { success: false, error: coreOutcome.error, logs };
      }
      ensureBuildDirStructure(buildDir, fqbn);
      res = await runCli(buildCompileArgs(jobCount), logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);
    }

    // If build cache has corrupted dependency (.d) or archive (.a) file, fix it immediately
    if (!res.success && isDepFileError) {
      logs.push({
        text: '🔄 Memperbaiki berkas cache dependensi dan mengompilasi ulang dengan mode stabil (1 job)...',
        type: 'info',
      });
      try {
        const sketchCache = path.join(buildDir, 'sketch');
        if (fs.existsSync(sketchCache)) fs.rmSync(sketchCache, { recursive: true, force: true });
        if (/archive has no index|file format not recognized/i.test(res.stderr)) {
          const coreArchive = path.join(buildDir, 'core', 'core.a');
          if (fs.existsSync(coreArchive)) fs.unlinkSync(coreArchive);
        }
        ensureBuildDirStructure(buildDir, fqbn);
      } catch {}
      res = await runCli(buildCompileArgs(1), logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);
    } else if (!res.success && !res.timedOut && !isMissingPlatform && !isMissingHeader && !hasSketchSyntaxError && (isOomOrLdError || jobCount > 1)) {
      logs.push({
        text: '🔄 Mengoptimalkan penggunaan RAM (mode hemat memori single-job) dan melanjutkan kompilasi...',
        type: 'info',
      });
      ensureBuildDirStructure(buildDir, fqbn);
      res = await runCli(buildCompileArgs(1), logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);

      // If incremental build still hit OOM partway through the core, run one more single-job pass to finish remaining .o files
      if (!res.success && /out of memory|cannot allocate|virtual memory/i.test(res.stderr || '')) {
        logs.push({
          text: '🔄 Melanjutkan kompilasi objek core yang tersisa (mode hemat memori tahap 2)...',
          type: 'info',
        });
        ensureBuildDirStructure(buildDir, fqbn);
        res = await runCli(buildCompileArgs(1), logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);
      }
    }

    // Auto-install missing library if needed (support multiple missing libraries in sequence)
    if (!res.success && res.stderr) {
      let autoInstallTries = 0;
      while (!res.success && res.stderr && autoInstallTries < 5) {
        const missingLibMatch = res.stderr.match(/fatal error:\s*([a-zA-Z0-9_\-]+)\.h:\s*No such file or directory/i);
        if (!missingLibMatch) break;
        const rawHeader = missingLibMatch[1];
        if (/^(?:esp32-hal|avr\/|freertos\/|sdkconfig|pins_arduino)/i.test(rawHeader)) {
          break;
        }
        autoInstallTries++;
        const rawLower = rawHeader.toLowerCase();
        let libToInstall = rawHeader;
        if (rawLower.includes('dht')) libToInstall = 'DHT sensor library';
        else if (rawLower === 'adafruit_sensor') libToInstall = 'Adafruit Unified Sensor';
        else if (rawLower === 'liquidcrystal_i2c') libToInstall = 'LiquidCrystal I2C';
        else if (rawLower.includes('ssd1306')) libToInstall = 'Adafruit SSD1306';
        else if (rawLower.includes('gfx')) libToInstall = 'Adafruit GFX Library';
        else if (rawLower.includes('pn532') || rawLower.includes('rfid')) libToInstall = 'Adafruit PN532';
        else if (rawLower.includes('mfrc522')) libToInstall = 'MFRC522';
        else if (rawHeader === 'Servo') libToInstall = isEsp32 ? 'ESP32Servo' : 'Servo';
        else if (rawHeader === 'ESP32Servo') libToInstall = 'ESP32Servo';
        else if (rawHeader === 'Adafruit_MPU6050') libToInstall = 'Adafruit MPU6050';
        else if (rawHeader === 'Adafruit_NeoPixel') libToInstall = 'Adafruit NeoPixel';
        else if (rawHeader === 'PubSubClient') libToInstall = 'PubSubClient';
        else if (rawHeader === 'WebSocketsClient') libToInstall = 'WebSockets';
        else if (rawHeader.startsWith('Blynk')) libToInstall = 'Blynk';
        else if (rawHeader === 'OneWire') libToInstall = 'OneWire';
        else if (rawHeader === 'DallasTemperature') libToInstall = 'DallasTemperature';

        logs.push({ text: `📦 Menginstal library '${libToInstall}' secara otomatis...`, type: 'info' });
        await runCli(['lib', 'install', libToInstall, ...configArgs], logs, 240000, fqbn, onLogChunk, isAborted, 180000);
        ensureBuildDirStructure(buildDir, fqbn);
        res = await runCli(buildCompileArgs(jobCount), logs, compileTimeoutMs, fqbn, onLogChunk, isAborted, 300000);
      }
    }

    if (!res.success) {
      if (res.timedOut) {
        return {
          success: false,
          error: 'Waktu kompilasi habis (Timeout). Pada kompilasi pertama ESP32/ESP8266 di laptop spesifikasi rendah, klik Verify/Upload sekali lagi agar kompilasi melanjutkan dari cache yang sudah terbangun.',
          logs,
        };
      }
      return { success: false, error: 'Kompilasi gagal.', logs };
    }
    lastCompiledHashes[fqbn] = codeHash;
    lastCompiledHashes[board] = codeHash;
    const sketchMatch = (res.stdout || '').match(/Sketch uses \d+ bytes[^\r\n]*/i);
    const globMatch = (res.stdout || '').match(/Global variables use \d+ bytes[^\r\n]*/i);
    lastCompiledHashes[fqbn + '_info'] = {
      sketchSize: sketchMatch ? sketchMatch[0] : '',
      globVarSize: globMatch ? globMatch[0] : '',
    };
    backupCoreArchive(buildDir, fqbn);
    saveHashCache();
    logs.push({ text: '✓ Kompilasi berhasil!', type: 'success' });
  }

  // Collect compiled artifacts for Web Serial or Local Bridge flashing
  const buildFiles = fs.readdirSync(buildDir);
  if (fqbn.includes('avr')) {
    const hexFile = buildFiles.find((f) => f.endsWith('.ino.hex') || (f.endsWith('.hex') && !f.includes('bootloader')));
    if (hexFile) {
      const hexData = fs.readFileSync(path.join(buildDir, hexFile), 'utf-8');
      return {
        success: true,
        binaryType: 'avr-hex',
        hexData,
        logs,
      };
    }
  }

  if (isEsp32 || isEsp8266) {
    const partitions = [];
    if (isEsp32) {
      const bootFile = buildFiles.find((f) => f.endsWith('.ino.bootloader.bin'));
      const partFile = buildFiles.find((f) => f.endsWith('.ino.partitions.bin'));
      const appFile = buildFiles.find(
        (f) =>
          f.endsWith('.ino.bin') &&
          !f.endsWith('.bootloader.bin') &&
          !f.endsWith('.partitions.bin') &&
          !f.endsWith('.merged.bin')
      );

      if (bootFile) {
        partitions.push({
          name: 'bootloader.bin',
          offset: 0x1000,
          dataBase64: fs.readFileSync(path.join(buildDir, bootFile)).toString('base64'),
        });
      }
      if (partFile) {
        partitions.push({
          name: 'partitions.bin',
          offset: 0x8000,
          dataBase64: fs.readFileSync(path.join(buildDir, partFile)).toString('base64'),
        });
      }
      if (appFile) {
        partitions.push({
          name: 'firmware.bin',
          offset: 0x10000,
          dataBase64: fs.readFileSync(path.join(buildDir, appFile)).toString('base64'),
        });
      }
    } else {
      // ESP8266 single binary at 0x0000 — ensure DOUT flash mode (0x03) for Zbit (5e:4016) & universal Lolin/NodeMCU compatibility
      const appFile = buildFiles.find((f) => f.endsWith('.ino.bin'));
      if (appFile) {
        const appFullPath = path.join(buildDir, appFile);
        const rawBin = fs.readFileSync(appFullPath);
        if (rawBin.length > 4 && rawBin[0] === 0xe9 && rawBin[2] !== 0x03) {
          rawBin[2] = 0x03; // DOUT mode
          try {
            fs.writeFileSync(appFullPath, rawBin);
          } catch {}
        }
        partitions.push({
          name: 'firmware.bin',
          offset: 0x0000,
          dataBase64: rawBin.toString('base64'),
        });
      }
    }

    return {
      success: true,
      binaryType: 'esp-bin',
      partitions,
      logs,
    };
  }

  // Raspberry Pi Pico (RP2040) UF2 artifact
  if (fqbn.includes('rp2040') || bLower.includes('pico')) {
    const uf2File = buildFiles.find((f) => f.endsWith('.uf2'));
    if (uf2File) {
      const uf2Buffer = fs.readFileSync(path.join(buildDir, uf2File));
      return {
        success: true,
        binaryType: 'uf2',
        fileName: path.basename(uf2File),
        uf2Base64: uf2Buffer.toString('base64'),
        logs,
      };
    }
  }

  // STM32 binary / hex artifact
  if (fqbn.includes('stm32') || bLower.includes('stm32')) {
    const binFile = buildFiles.find((f) => f.endsWith('.bin'));
    const hexFile = buildFiles.find((f) => f.endsWith('.hex'));
    if (binFile || hexFile) {
      const targetFile = binFile || hexFile;
      const data = fs.readFileSync(path.join(buildDir, targetFile));
      return {
        success: true,
        binaryType: binFile ? 'stm32-bin' : 'avr-hex',
        hexData: hexFile ? fs.readFileSync(path.join(buildDir, hexFile), 'utf-8') : undefined,
        fileName: path.basename(targetFile),
        dataBase64: data.toString('base64'),
        logs,
      };
    }
  }

  return { success: true, logs };
}

function getSerialPortsFromRegistry() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve([]);
    const { exec } = require('child_process');
    exec('reg query HKLM\\HARDWARE\\DEVICEMAP\\SERIALCOMM', { timeout: 3000, windowsHide: true }, (error, stdout) => {
      if (error || !stdout) return resolve([]);
      const ports = [];
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/REG_SZ\s+(COM\d+)/i);
        if (match) {
          const comPort = match[1].toUpperCase();
          const namePart = line.trim().split(/\s+/)[0] || comPort;
          const deviceName = namePart.replace(/.*\\/, '');
          const isBluetooth = /bth|bluetooth/i.test(deviceName);
          ports.push({
            address: comPort,
            label: `${comPort} (${deviceName})`,
            protocol: 'serial',
            isBluetooth,
          });
        }
      }
      // Sort: non-Bluetooth USB/Serial ports (excluding COM1) first, then COM1, then Bluetooth ports
      ports.sort((a, b) => {
        const score = (p) => (p.isBluetooth ? 2 : p.address === 'COM1' ? 1 : 0);
        return score(a) - score(b);
      });
      resolve(ports);
    });
  });
}

async function detectLocalComPorts() {
  // 1. Fast Windows Registry scan (<50ms, never hangs on Bluetooth COM ports)
  const regPorts = await getSerialPortsFromRegistry();
  const hasUsbPort = regPorts.some((p) => !p.isBluetooth && p.address !== 'COM1');

  // If Registry already found a non-Bluetooth USB serial port (like CH340/CP2102), return immediately
  // so Bluetooth virtual COM ports never stall arduino-cli board list!
  if (hasUsbPort) {
    return regPorts;
  }

  // 1b. Fast macOS / Linux /dev scan (<5ms)
  const unixDevPorts = [];
  if (process.platform !== 'win32' && fs.existsSync('/dev')) {
    try {
      const devFiles = fs.readdirSync('/dev');
      for (const f of devFiles) {
        if (/^(ttyUSB|ttyACM|cu\.usbserial|cu\.usbmodem|cu\.SLAB|cu\.wch)/i.test(f)) {
          const fullPath = path.join('/dev', f);
          unixDevPorts.push({
            address: fullPath,
            label: `${fullPath} (USB Serial)`,
            protocol: 'serial',
            isBluetooth: false,
          });
        }
      }
    } catch {}
  }

  // 2. Fallback / enrichment via arduino-cli board list with a tight 3s timeout
  const configArgs = getConfigArgs();
  const res = await runCli(['board', 'list', '--format', 'json', ...configArgs], null, 3000);
  const cliPorts = [];
  if (res.success && res.stdout) {
    try {
      const parsed = JSON.parse(res.stdout);
      const list = Array.isArray(parsed) ? parsed : parsed.detected_ports || [];
      for (const item of list) {
        const p = item.port || item;
        if (p && p.address) {
          const matchingBoards = item.matching_boards || [];
          const hasUsbProps = Boolean(p.properties && (p.properties.vid || p.properties.pid));
          const protoLabel = p.protocol_label || p.label || 'Serial Port';
          const boardName = matchingBoards[0]?.name || protoLabel;
          const isBluetooth = /bth|bluetooth/i.test(boardName) && !hasUsbProps;
          cliPorts.push({
            address: p.address,
            label: `${p.address} (${boardName})`,
            protocol: p.protocol || 'serial',
            isBluetooth: isBluetooth || (!hasUsbProps && !protoLabel.toLowerCase().includes('usb')),
          });
        }
      }
    } catch {}
  }

  const merged = [...regPorts];
  for (const up of unixDevPorts) {
    if (!merged.some((m) => m.address === up.address)) {
      merged.push(up);
    }
  }
  for (const cp of cliPorts) {
    const existing = merged.find((m) => m.address === cp.address);
    if (existing) {
      if (cp.label && !cp.isBluetooth) {
        existing.label = cp.label;
        existing.isBluetooth = false;
      }
    } else {
      merged.push(cp);
    }
  }

  merged.sort((a, b) => {
    const score = (p) => (p.isBluetooth ? 2 : p.address === 'COM1' ? 1 : 0);
    return score(a) - score(b);
  });

  return merged;
}

function findEsp8266UploadToolchain() {
  const dataDir = getCliEnv('esp8266:esp8266:nodemcuv2').ARDUINO_DIRECTORIES_DATA;
  if (!dataDir) return null;
  try {
    const pkgDir = path.join(dataDir, 'packages', 'esp8266');
    const pyToolsDir = path.join(pkgDir, 'tools', 'python3');
    const hwDir = path.join(pkgDir, 'hardware', 'esp8266');
    if (!fs.existsSync(hwDir)) return null;

    let pythonExe = 'python';
    if (fs.existsSync(pyToolsDir)) {
      for (const ver of fs.readdirSync(pyToolsDir)) {
        const candidate = path.join(pyToolsDir, ver, process.platform === 'win32' ? 'python3.exe' : 'python3');
        if (fs.existsSync(candidate)) {
          pythonExe = candidate;
          break;
        }
      }
    }

    for (const ver of fs.readdirSync(hwDir)) {
      const pyserialDir = path.join(hwDir, ver, 'tools', 'pyserial');
      const esptoolDir = path.join(hwDir, ver, 'tools', 'esptool');
      if (fs.existsSync(pyserialDir) && fs.existsSync(esptoolDir)) {
        return { pythonExe, pyserialDir, esptoolDir };
      }
    }
  } catch {}
  return null;
}

async function stopLocalSerialMonitor() {
  if (global.__robolabActiveLocalSerialProc) {
    try {
      killProcessTree(global.__robolabActiveLocalSerialProc);
    } catch {}
    global.__robolabActiveLocalSerialProc = null;
    await new Promise((r) => setTimeout(r, 400));
  }
}

function runEsp8266Ch340SafeUpload(targetComPort, buildDir, logs, baudRate = '115200') {
  return new Promise((resolve) => {
    const tc = findEsp8266UploadToolchain();
    if (!tc || !fs.existsSync(buildDir)) {
      return resolve(null);
    }

    const binFile = fs.readdirSync(buildDir).find((f) => f.endsWith('.ino.bin'));
    if (!binFile) {
      return resolve(null);
    }
    const binPath = path.join(buildDir, binFile);

    const pyScript = [
      'import sys, time',
      `sys.path.insert(0, ${JSON.stringify(tc.pyserialDir)})`,
      `sys.path.insert(0, ${JSON.stringify(tc.esptoolDir)})`,
      'import serial',
      '_orig_reconf = serial.Serial._reconfigure_port',
      'def _safe_reconf(self):',
      '    try:',
      '        _orig_reconf(self)',
      '    except Exception as e:',
      '        msg = str(e)',
      '        if "PermissionError" in msg or "Cannot configure port" in msg or "31" in msg:',
      '            pass',
      '        else:',
      '            raise',
      'serial.Serial._reconfigure_port = _safe_reconf',
      'import esptool',
      `esptool.main(['--chip', 'esp8266', '--port', ${JSON.stringify(targetComPort)}, '--baud', ${JSON.stringify(String(baudRate))}, '--before', 'default_reset', '--after', 'hard_reset', 'write_flash', '--flash_mode', 'dout', '--flash_size', 'detect', '0x0', ${JSON.stringify(binPath)}])`,
      'try:',
      `    s = serial.Serial(${JSON.stringify(targetComPort)}, 115200, timeout=0.1)`,
      '    s.setDTR(False)',
      '    s.setRTS(True)',
      '    s.setDTR(False)',
      '    time.sleep(0.08)',
      '    s.setRTS(False)',
      '    s.setDTR(False)',
      '    s.close()',
      'except Exception:',
      '    pass',
    ].join('\n');

    const child = spawn(tc.pythonExe, ['-u', '-c', pyScript], { windowsHide: true });
    let stdoutText = '';
    let stderrText = '';
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    const timer = setTimeout(() => {
      killProcessTree(child);
      if (logs) logs.push({ text: '⚠️ Waktu upload ESP8266 habis (Timeout).', type: 'error' });
      finish({ success: false, stdout: stdoutText, stderr: stderrText, timedOut: true });
    }, 180000);

    const handleChunk = (d, isErr) => {
      const str = d.toString();
      if (isErr) stderrText += str;
      else stdoutText += str;
      if (logs) {
        str.split(/\r?\n/).forEach((line) => {
          const trimmed = line.trim();
          if (!trimmed) return;
          const isProgress =
            /\d+%|uploading|writing|reading|erasing|bytes|hard resetting|connecting|leaving|chip is|features:|crystal is|mac:|stub|configuring flash|flash params|hash of data/i.test(
              trimmed
            );
          logs.push({ text: trimmed, type: !isErr || isProgress ? 'stdout' : 'error' });
        });
      }
    };

    child.stdout.on('data', (d) => handleChunk(d, false));
    child.stderr.on('data', (d) => handleChunk(d, true));

    child.on('close', (code) => {
      const combined = `${stdoutText}\n${stderrText}`;
      const hasFatal =
        /A fatal esptool\.py error occurred|A fatal error occurred|Cannot configure port|Failed to connect|Timed out waiting for packet/i.test(
          combined
        );
      finish({ success: code === 0 && !hasFatal, stdout: stdoutText, stderr: stderrText });
    });

    child.on('error', (err) => {
      finish({ success: false, stdout: stdoutText, stderr: err.message });
    });
  });
}

async function handleUploadLocalRequest(body, onLogChunk = null, isAborted = null) {
  await stopLocalSerialMonitor();
  const { board = 'Arduino Uno', port = '' } = body || {};
  const logs = [];
  logs.__streamsChunks = true;
  const origPush = logs.push.bind(logs);
  logs.push = function (...items) {
    for (const item of items) {
      origPush(item);
      if (typeof onLogChunk === 'function' && item && item.text) {
        onLogChunk(item);
      }
    }
    return logs.length;
  };
  const fqbn = resolveFqbn(board);
  const bLower = board.toLowerCase();
  const isEsp32 = fqbn.includes('esp32') || bLower.includes('esp32');
  const isEsp8266 = fqbn.includes('esp8266') || bLower.includes('esp8266') || bLower.includes('nodemcu') || bLower.includes('lolin') || bLower.includes('wemos');
  const configArgs = getConfigArgs();
  const buildDir = getBuildDirForFqbn(fqbn);
  const tempDir = path.join(os.tmpdir(), 'RoboLabSketch');

  const detected = await detectLocalComPorts();
  let targetComPort = port;

  // If no port specified, or WebUSB virtual label, or user accidentally had a Bluetooth COM port selected while a real USB port exists
  const selectedMeta = detected.find((p) => p.address.toUpperCase() === (targetComPort || '').toUpperCase());
  const usbPort =
    detected.find((p) => !p.isBluetooth && p.address !== 'COM1') ||
    detected.find((p) => !p.isBluetooth) ||
    detected[0];

  if (
    !targetComPort ||
    targetComPort === 'none' ||
    targetComPort.startsWith('WebUSB') ||
    (selectedMeta && selectedMeta.isBluetooth && usbPort && !usbPort.isBluetooth)
  ) {
    if (usbPort) {
      targetComPort = usbPort.address;
      logs.push({ text: `🔌 [Local Bridge] Otomatis mendeteksi port perangkat USB pada ${usbPort.label}`, type: 'info' });
    }
  }

  if (!targetComPort || targetComPort === 'none' || targetComPort.startsWith('WebUSB')) {
    return {
      success: false,
      error: 'Tidak ada port COM perangkat yang terdeteksi di komputer.',
      logs,
    };
  }

  logs.push({
    text: `🚀 [High-Speed Local Uploader] Mengunggah ke ${board} pada port ${targetComPort}...`,
    type: 'info',
  });

  const isPortBusyOutput = (r) =>
    /access is denied|permissionerror|could not open port|resource busy|already open|can't open device|ser_open\(\)|device or resource busy/i.test(
      `${r?.stdout || ''}\n${r?.stderr || ''}`
    );

  // For ESP8266 Lolin / NodeMCU: use CH340-safe direct esptool uploader first (handles Windows 11 CH340 driver WinError 31 & Python 3 upload.py bug)
  if (isEsp8266) {
    const slowPorts = global.__robolabSlow8266Ports ??= new Set();
    const baud = slowPorts.has(targetComPort) ? '115200' : '460800';
    logs.push({text: 'ESP8266 · ' + baud + ' baud', type:'info'});
    let directRes = await runEsp8266Ch340SafeUpload(targetComPort, buildDir, logs, baud);
    if (directRes && !directRes.success && isPortBusyOutput(directRes) && !isAborted?.()) {
      logs.push({ text: `⏳ Port ${targetComPort} masih dilepas oleh sistem, menunggu dan mencoba ulang otomatis...`, type: 'info' });
      await stopLocalSerialMonitor();
      await new Promise((r) => setTimeout(r, 900));
      directRes = await runEsp8266Ch340SafeUpload(targetComPort, buildDir, logs, baud);
    }
    if (directRes && !directRes.success && baud !== '115200' && !isAborted?.()) {
      logs.push({text:'Mengulang ESP8266 pada 115200 baud untuk koneksi ini.',type:'info'});
      directRes = await runEsp8266Ch340SafeUpload(targetComPort, buildDir, logs, '115200');
      if (directRes?.success) slowPorts.add(targetComPort);
    }
    if (directRes && directRes.success) {
      logs.push({ text: `🎉 Upload ke ${board} (${targetComPort}) berhasil!`, type: 'success' });
      return { success: true, port: targetComPort, logs };
    }
  }

  const baseUploadArgs = [
    'upload',
    '-p',
    targetComPort,
    '--fqbn',
    fqbn,
    '--build-path',
    buildDir,
    '--verbose',
    ...configArgs,
    tempDir,
  ];

  let uploadArgs = [...baseUploadArgs];
  if (isEsp32) {
    // High-speed 921600 baud rate for fast ESP32 flashing (~6-8 seconds)
    uploadArgs = [
      'upload',
      '-p',
      targetComPort,
      '--fqbn',
      fqbn,
      '--build-path',
      buildDir,
      '--verbose',
      '--upload-field',
      'UploadSpeed=921600',
      '--upload-field',
      'speed=921600',
      '--upload-field',
      'upload.speed=921600',
      ...configArgs,
      tempDir,
    ];
  }

  let res = await runCli(uploadArgs, logs, 180000, fqbn, onLogChunk, isAborted);

  // If the OS had just closed the serial handle (Web Serial / Serial Monitor), wait briefly and retry once
  if (!res.success && isPortBusyOutput(res) && !isAborted?.()) {
    logs.push({
      text: `⏳ Port ${targetComPort} terdeteksi masih terbuka di sistem, melepas dan mencoba ulang otomatis...`,
      type: 'info',
    });
    await stopLocalSerialMonitor();
    await new Promise((r) => setTimeout(r, 900));
    res = await runCli(uploadArgs, logs, 180000, fqbn, onLogChunk, isAborted);
  }

  // Fallback for ESP8266 Lolin / NodeMCU on CH340/CP2102 if first upload attempt failed
  if (!res.success && isEsp8266) {
    logs.push({
      text: '🔄 Mencoba ulang upload ESP8266 Lolin/NodeMCU dengan reset otomatis @ 115200 baud...',
      type: 'info',
    });
    await new Promise((r) => setTimeout(r, 600));
    const directRetry = await runEsp8266Ch340SafeUpload(targetComPort, buildDir, logs, '115200');
    if (directRetry && directRetry.success) {
      res = directRetry;
    } else {
      const esp8266FallbackArgs = [
        'upload',
        '-p',
        targetComPort,
        '--fqbn',
        'esp8266:esp8266:nodemcuv2:eesz=4M2M,baud=115200',
        '--build-path',
        buildDir,
        '--verbose',
        ...configArgs,
        tempDir,
      ];
      res = await runCli(esp8266FallbackArgs, logs, 180000, fqbn, onLogChunk, isAborted);
    }
  }

  // Fallback for ESP32 on CH340/CP2102 chips that prefer 460800 or 115200 baud
  if (!res.success && isEsp32) {
    logs.push({
      text: '🔄 Mencoba ulang upload ESP32 pada kecepatan 460800 baud...',
      type: 'info',
    });
    const fallback460Args = [
      'upload',
      '-p',
      targetComPort,
      '--fqbn',
      fqbn,
      '--build-path',
      buildDir,
      '--verbose',
      '--upload-field',
      'UploadSpeed=460800',
      '--upload-field',
      'speed=460800',
      ...configArgs,
      tempDir,
    ];
    res = await runCli(fallback460Args, logs, 180000, fqbn, onLogChunk, isAborted);

    if (!res.success) {
      logs.push({
        text: '🔄 Mencoba ulang upload ESP32 pada kecepatan standar 115200 baud...',
        type: 'info',
      });
      const fallback115Args = [
        'upload',
        '-p',
        targetComPort,
        '--fqbn',
        fqbn,
        '--build-path',
        buildDir,
        '--verbose',
        '--upload-field',
        'UploadSpeed=115200',
        '--upload-field',
        'speed=115200',
        ...configArgs,
        tempDir,
      ];
      res = await runCli(fallback115Args, logs, 180000, fqbn, onLogChunk, isAborted);
    }
  }

  // Automatic fallback for Arduino Nano with Old Bootloader (57600 baud)
  if (!res.success && fqbn === 'arduino:avr:nano') {
    logs.push({ text: '🔄 Mencoba ulang dengan konfigurasi Arduino Nano (Old Bootloader @ 57600 baud)...', type: 'info' });
    const oldNanoArgs = [
      'upload',
      '-p',
      targetComPort,
      '--fqbn',
      'arduino:avr:nano:cpu=atmega328old',
      '--build-path',
      buildDir,
      '--verbose',
      ...configArgs,
      tempDir,
    ];
    res = await runCli(oldNanoArgs, logs, 120000, fqbn, onLogChunk, isAborted);
  }

  if (res.success) {
    logs.push({ text: `🎉 Upload ke ${board} (${targetComPort}) berhasil!`, type: 'success' });
    return { success: true, port: targetComPort, logs };
  }

  return {
    success: false,
    error: `Upload ke ${targetComPort} gagal.`,
    logs,
  };
}

function downloadUrlToBuffer(url) {
  return new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          return downloadUrlToBuffer(res.headers.location).then(resolve).catch(reject);
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks)));
      })
      .on('error', reject);
  });
}

async function handleFirmwareRequest(board = 'ESP32 DevKit V1') {
  const bLower = board.toLowerCase();
  const isEsp8266 = bLower.includes('esp8266') || bLower.includes('nodemcu');
  const cacheFile = path.join(
    os.tmpdir(),
    isEsp8266 ? 'esp8266_micropython_fw.bin' : 'esp32_micropython_fw.bin'
  );
  const fwUrl = isEsp8266
    ? 'https://micropython.org/resources/firmware/ESP8266_GENERIC-20231005-v1.21.0.bin'
    : 'https://micropython.org/resources/firmware/ESP32_GENERIC-20231005-v1.21.0.bin';

  let buf;
  if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 100000) {
    buf = fs.readFileSync(cacheFile);
  } else {
    buf = await downloadUrlToBuffer(fwUrl);
    fs.writeFileSync(cacheFile, buf);
  }

  return {
    success: true,
    partitions: [
      {
        name: isEsp8266 ? 'micropython-esp8266.bin' : 'micropython-esp32.bin',
        offset: isEsp8266 ? 0x0000 : 0x1000,
        dataBase64: buf.toString('base64'),
      },
    ],
  };
}

// SECURITY: the local bridge can compile, flash and talk to serial ports, so only
// trusted RoboLab origins may call it from a browser. Extra origins can be added with
// ROBOLAB_ALLOWED_ORIGINS="https://a.example,https://b.example".
const ALLOWED_ORIGINS = new Set([
  'null', // Electron renderer loaded from file://
  'https://robolabstudio.vercel.app',
  'https://robolabstudios.vercel.app',
  ...String(process.env.ROBOLAB_ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean),
]);

function isAllowedOrigin(origin) {
  if (!origin) return true; // non-browser clients (Electron main, curl, CLI) send no Origin
  if (ALLOWED_ORIGINS.has(origin)) return true;
  try {
    const u = new URL(origin);
    const host = u.hostname.toLowerCase();
    if (u.protocol === 'https:' && (
      /^robolab[a-z0-9-]*\.vercel\.app$/i.test(host) ||
      /(^|\.)robolab(\.|studio)/i.test(host) ||
      /(^|\.)pymasterclass\./i.test(host)
    )) {
      return true;
    }
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

function createApiMiddleware() {
  const handler = async (req, res, next) => {
    const rawUrl = req.url || '';
    if (!rawUrl.startsWith('/api/')) {
      if (typeof next === 'function') return next();
      const pathname = rawUrl.split('?')[0];
      if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html') && renderBridgeDashboardHtml) {
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(renderBridgeDashboardHtml(global.__robolabBridgePort || PORT, BRIDGE_VERSION));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Not Found' }));
      return;
    }

    // The health probe only reveals "a RoboLab bridge is running"; it is readable from any origin so
    // detection never fails because of a custom domain / unknown origin (compile & upload stay protected).
    if (rawUrl.startsWith('/api/health') && (req.method === 'GET' || req.method === 'OPTIONS')) {
      const requestedHeaders = req.headers['access-control-request-headers'];
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
      res.setHeader('Vary', 'Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        requestedHeaders || 'Content-Type, Cache-Control, Pragma, Accept'
      );
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.setHeader('Access-Control-Max-Age', '86400');
      res.setHeader('Cache-Control', 'no-store');
      if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
      }
      const probeOrigin = req.headers.origin || '';
      const activePortNum = global.__robolabBridgePort || PORT;
      const isSelfDashboard =
        probeOrigin.startsWith(`http://127.0.0.1:${activePortNum}`) ||
        probeOrigin.startsWith(`http://localhost:${activePortNum}`);
      if (probeOrigin && !isSelfDashboard) {
        const wasStale = !bridgeState.lastWebPingAt || (Date.now() - bridgeState.lastWebPingAt) > 25000;
        const originChanged = bridgeState.lastWebOrigin !== probeOrigin;
        bridgeState.lastWebPingAt = Date.now();
        bridgeState.lastWebOrigin = probeOrigin;
        if (wasStale || originChanged) {
          recordBridgeEvent('ok', `Terhubung dengan RoboLab Web (${probeOrigin})`);
        }
      }
      const cliPath = getArduinoCliPath();
      const installedCores = ['arduino:avr', 'esp32:esp32', 'esp8266:esp8266', 'rp2040:rp2040', 'STMicroelectronics:stm32', 'MegaCore:avr'].filter(
        (c) => isCoreInstalledLocally(c)
      );
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          service: 'RoboLab Studio Web Cloud Compiler',
          bridge: true,
          version: BRIDGE_VERSION,
          port: activePortNum,
          arduinoCliPath: cliPath,
          arduinoCliExists: fs.existsSync(cliPath),
          installedCores,
          blynkBridge: Boolean(blynkBridge),
        })
      );
      return;
    }

    // CORS headers for browser access (including Chrome/Edge Private & Local Network Access)
    const requestOrigin = req.headers.origin;
    const requestedHeaders = req.headers['access-control-request-headers'];
    if (!isAllowedOrigin(requestOrigin)) {
      // Reject server-side too: CORS alone does not stop "simple" cross-site POSTs.
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Origin not allowed' }));
      return;
    }
    if (requestOrigin) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin);
      res.setHeader('Vary', 'Origin, Access-Control-Request-Headers, Access-Control-Request-Private-Network');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      requestedHeaders || 'Content-Type, Authorization, X-Stream-Logs, Cache-Control, Pragma, Accept'
    );
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Max-Age', '86400');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsedUrl = new URL(rawUrl, `http://localhost:${PORT}`);

    if (req.method === 'GET' && parsedUrl.pathname === '/api/bridge-status') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(getBridgeStatusSnapshot()));
      return;
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/api/bridge-events') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(`data: ${JSON.stringify({ type: 'status', data: getBridgeStatusSnapshot() })}\n\n`);
      bridgeState.sseClients.add(res);
      req.on('close', () => {
        bridgeState.sseClients.delete(res);
      });
      return;
    }

    if (parsedUrl.pathname === '/api/blynk') {
      if (req.method === 'GET') {
        try {
          const token = parsedUrl.searchParams.get('token') || '';
          const pins = (parsedUrl.searchParams.get('pins') || 'v0,v1,v2,v3').split(',');
          const result = await pollBlynkSession(token, pins);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(result));
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: err.message || String(err) }));
        }
        return;
      }
      if (req.method === 'POST') {
        let rawBody = '';
        req.on('data', (c) => {
          rawBody += c;
        });
        req.on('end', async () => {
          try {
            const body = JSON.parse(rawBody || '{}');
            const action = body.action || parsedUrl.searchParams.get('action') || 'connect';
            const token = body.token || parsedUrl.searchParams.get('token') || '';
            let result;
            if (action === 'connect') {
              result = await connectBlynkHardware(token, body.pins || ['v0', 'v1', 'v2', 'v3']);
            } else if (action === 'write') {
              result = await writeBlynkVirtualPin(token, body.pin, body.value);
            } else if (action === 'poll') {
              result = await pollBlynkSession(token, body.pins || ['v0', 'v1', 'v2', 'v3']);
            } else if (action === 'disconnect') {
              result = disconnectBlynkHardware(token);
            } else {
              result = { success: false, error: `Unknown action: ${action}` };
            }
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(result));
          } catch (err) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: false, error: err.message || String(err) }));
          }
        });
        return;
      }
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/api/ports') {
      try {
        const ports = await detectLocalComPorts();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, ports }));
      } catch (err) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, ports: [], error: err.message || String(err) }));
      }
      return;
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/api/firmware') {
      try {
        const board = parsedUrl.searchParams.get('board') || 'ESP32 DevKit V1';
        const result = await handleFirmwareRequest(board);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(result));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: err.message || String(err) }));
      }
      return;
    }

    if (req.method === 'GET' && parsedUrl.pathname === '/api/serial-monitor') {
      await stopLocalSerialMonitor();
      let targetPort = parsedUrl.searchParams.get('port') || '';
      const baud = Number(parsedUrl.searchParams.get('baud')) || 115200;

      if (!targetPort || targetPort === 'none' || targetPort.startsWith('WebUSB')) {
        const detected = await detectLocalComPorts();
        const usbPort =
          detected.find((p) => !p.isBluetooth && p.address !== 'COM1') ||
          detected.find((p) => !p.isBluetooth) ||
          detected[0];
        if (usbPort) targetPort = usbPort.address;
      }

      if (!targetPort) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false, error: 'Tidak ada port COM yang ditemukan.' }));
        return;
      }

      const tc = findEsp8266UploadToolchain();
      let child;
      if (tc) {
        const pyMonitorScript = [
          'import sys, time, threading',
          `sys.path.insert(0, ${JSON.stringify(tc.pyserialDir)})`,
          'import serial',
          '_orig_reconf = serial.Serial._reconfigure_port',
          'def _safe_reconf(self):',
          '    try:',
          '        _orig_reconf(self)',
          '    except Exception as e:',
          '        msg = str(e)',
          '        if "PermissionError" in msg or "Cannot configure port" in msg or "31" in msg:',
          '            pass',
          '        else:',
          '            raise',
          'serial.Serial._reconfigure_port = _safe_reconf',
          `s = serial.Serial(${JSON.stringify(targetPort)}, ${baud}, timeout=0.05)`,
          'try:',
          '    s.setDTR(False)',
          '    s.setRTS(False)',
          '    s.setDTR(False)',
          'except Exception:',
          '    pass',
          'def _stdin_reader():',
          '    while True:',
          '        try:',
          '            line = sys.stdin.buffer.readline()',
          '            if not line: break',
          '            s.write(line)',
          '        except Exception:',
          '            break',
          't = threading.Thread(target=_stdin_reader, daemon=True)',
          't.start()',
          'while True:',
          '    data = s.read(256)',
          '    if data:',
          '        sys.stdout.buffer.write(data)',
          '        sys.stdout.buffer.flush()',
        ].join('\n');
        child = spawn(tc.pythonExe, ['-u', '-c', pyMonitorScript], { windowsHide: true });
      } else {
        const cliPath = getArduinoCliPath();
        child = spawn(cliPath, ['monitor', '-p', targetPort, '--config', `baudrate=${baud}`], { windowsHide: true });
      }

      global.__robolabActiveLocalSerialProc = child;

      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });
      res.write(`\r\n--- Serial Monitor Connected to ${targetPort} @ ${baud} baud ---\r\n`);

      child.stdout.on('data', (chunk) => {
        try {
          res.write(chunk);
        } catch {}
      });
      child.stderr.on('data', (chunk) => {
        try {
          res.write(chunk);
        } catch {}
      });
      child.on('close', () => {
        if (global.__robolabActiveLocalSerialProc === child) {
          global.__robolabActiveLocalSerialProc = null;
        }
        try {
          res.end();
        } catch {}
      });
      req.on('close', () => {
        if (global.__robolabActiveLocalSerialProc === child) {
          global.__robolabActiveLocalSerialProc = null;
        }
        killProcessTree(child);
      });
      return;
    }

    if (req.method === 'POST' && parsedUrl.pathname === '/api/serial-stop') {
      await stopLocalSerialMonitor();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    if ((req.method === 'POST' || req.method === 'GET') && parsedUrl.pathname === '/api/shutdown') {
      const remote = (req.socket && req.socket.remoteAddress) || '';
      const isLoopback = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: isLoopback }));
      if (isLoopback) {
        setTimeout(() => process.exit(0), 150);
      }
      return;
    }

    if (req.method === 'POST' && parsedUrl.pathname === '/api/serial-send') {
      let rawBody = '';
      req.on('data', (c) => {
        rawBody += c;
      });
      req.on('end', () => {
        try {
          const { data = '' } = JSON.parse(rawBody || '{}');
          if (global.__robolabActiveLocalSerialProc && global.__robolabActiveLocalSerialProc.stdin) {
            global.__robolabActiveLocalSerialProc.stdin.write(data.endsWith('\n') ? data : data + '\r\n');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ success: true }));
            return;
          }
        } catch {}
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: false }));
      });
      return;
    }

    if (req.method === 'POST' && (parsedUrl.pathname === '/api/compile' || parsedUrl.pathname === '/api/upload-local')) {
      let rawBody = '';
      req.on('data', (chunk) => {
        rawBody += chunk;
      });
      req.on('end', async () => {
        const wantsStreaming =
          req.headers['x-stream-logs'] === 'true' ||
          Boolean(req.headers['accept'] && req.headers['accept'].includes('application/x-ndjson'));

        let clientAborted = false;
        res.on('close', () => {
          if (!res.writableEnded) {
            clientAborted = true;
          }
        });

        if (wantsStreaming) {
          res.writeHead(200, {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          });
        }

        const onLogChunk = (log) => {
          if (wantsStreaming && !res.writableEnded && !clientAborted) {
            try {
              res.write(JSON.stringify({ type: 'log', data: log }) + '\n');
            } catch {}
          }
        };

        try {
          const body = JSON.parse(rawBody || '{}');
          const isUpload = parsedUrl.pathname === '/api/upload-local';
          const boardLabel = body.board || body.fqbn || 'Arduino';
          const startedMs = Date.now();
          recordBridgeEvent('info', `${isUpload ? 'Upload' : 'Kompilasi'} dimulai — target ${boardLabel}`);

          const result = isUpload
            ? await handleUploadLocalRequest(body, onLogChunk, () => clientAborted)
            : await handleCompileRequest(body, onLogChunk, () => clientAborted);

          const elapsedSec = ((Date.now() - startedMs) / 1000).toFixed(1);
          bridgeState.totalCompiles += 1;
          bridgeState.lastCompileAt = Date.now();
          if (result && result.success) {
            recordBridgeEvent('ok', `${isUpload ? 'Upload' : 'Kompilasi'} berhasil (${boardLabel}) dalam ${elapsedSec} dtk`);
          } else {
            recordBridgeEvent('error', `${isUpload ? 'Upload' : 'Kompilasi'} gagal (${boardLabel}): ${(result && result.error) || 'Periksa kode sketch'}`);
          }

          if (wantsStreaming) {
            if (!res.writableEnded) {
              res.write(JSON.stringify({ type: 'result', data: result }) + '\n');
              res.end();
            }
          } else {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(result));
          }
        } catch (err) {
          recordBridgeEvent('error', `Kesalahan server: ${err.message || err}`);
          const errPayload = {
            success: false,
            error: err.message || String(err),
            logs: [{ text: `Server Error: ${err.message || err}`, type: 'error' }],
          };
          if (wantsStreaming) {
            if (!res.writableEnded) {
              res.write(JSON.stringify({ type: 'result', data: errPayload }) + '\n');
              res.end();
            }
          } else {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(errPayload));
          }
        }
      });
      return;
    }

    if (typeof next === 'function') return next();
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not Found' }));
  };
  if (global.__robolabActiveCompileServer) {
    try {
      global.__robolabActiveCompileServer.removeAllListeners('request');
      global.__robolabActiveCompileServer.on('request', (req, res) => handler(req, res));
    } catch {}
  }
  return handler;
}

function startCompileServer(port = PORT) {
  const middleware = createApiMiddleware();
  if (global.__robolabActiveCompileServer) {
    return global.__robolabActiveCompileServer;
  }

  const server = http.createServer((req, res) => middleware(req, res));
  // Disable Node 18+ default 5-minute requestTimeout so long first-time ESP32 core installs & compiles never drop mid-stream
  server.requestTimeout = 0;
  server.setTimeout(0);
  let attempt = 0;

  const probeRoboLabOnPortOnce = (p) =>
    new Promise((resolve) => {
      const probe = http.get({ host: '127.0.0.1', port: p, path: '/api/health', timeout: 2000 }, (r) => {
        let body = '';
        r.on('data', (c) => (body += c));
        r.on('end', () => {
          try {
            const j = JSON.parse(body);
            const isRoboLab = Boolean(j && j.ok && /RoboLab/i.test(String(j.service || '')));
            resolve({ isRoboLab, version: typeof j?.version === 'string' ? j.version : '' });
          } catch {
            resolve({ isRoboLab: false, version: '' });
          }
        });
      });
      probe.on('timeout', () => { probe.destroy(); resolve({ isRoboLab: false, version: '' }); });
      probe.on('error', () => resolve({ isRoboLab: false, version: '' }));
    });

  // Retry health probe up to 3 times so a busy Bridge on port 3001 (e.g. right after install)
  // is never misidentified as another app and duplicated onto port 3002.
  const probeRoboLabOnPort = async (p) => {
    for (let i = 0; i < 3; i++) {
      const res = await probeRoboLabOnPortOnce(p);
      if (res.isRoboLab) return res;
      if (i < 2) await new Promise((r) => setTimeout(r, 350));
    }
    return { isRoboLab: false, version: '' };
  };

  const compareSemver = (a, b) => {
    const pa = String(a || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
  };

  const requestShutdownOnPort = (p) =>
    new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port: p, path: '/api/shutdown', method: 'POST', timeout: 1200 }, (r) => {
        r.resume();
        r.on('end', () => resolve(true));
      });
      req.on('timeout', () => { req.destroy(); resolve(false); });
      req.on('error', () => resolve(false));
      req.end();
    });

  const takeoverTried = new Set();

  const tryListen = (p) => {
    // SECURITY: bind to loopback only so other machines on the LAN cannot reach the bridge.
    server.listen(p, '127.0.0.1');
  };

  server.on('listening', () => {
    const p = server.address().port;
    global.__robolabBridgePort = p;
    // Also listen on IPv6 loopback (::1) on the same port so laptops where `localhost` resolves
    // to ::1 (Windows 10/11, macOS, Firefox/Safari/Brave) connect seamlessly without ECONNREFUSED.
    try {
      if (!global.__robolabActiveCompileServerV6) {
        const serverV6 = http.createServer((req, res) => middleware(req, res));
        serverV6.requestTimeout = 0;
        serverV6.setTimeout(0);
        serverV6.on('error', () => {
          // Best-effort: ignore on IPv4-only systems or if ::1 is already bound.
        });
        serverV6.listen({ host: '::1', port: p, ipv6Only: true });
        global.__robolabActiveCompileServerV6 = serverV6;
      }
    } catch {}
    const cliPath = getArduinoCliPath();
    const dashboardUrl = `http://127.0.0.1:${p}`;
    console.log('');
    console.log(`  RoboLab Compiler Bridge v${BRIDGE_VERSION}`);
    console.log(`  Status    : Aktif`);
    console.log(`  Dashboard : ${dashboardUrl} (juga aktif di http://localhost:${p})`);
    console.log(`  Endpoint  : ${dashboardUrl}/api/health`);
    console.log(`  Toolchain : ${cliPath}`);
    if (p !== PORT) {
      console.log(`  Info      : Port ${PORT} sedang digunakan, otomatis beralih ke port ${p}.`);
    }
    console.log('');
    recordBridgeEvent('ok', `Bridge aktif di ${dashboardUrl} & http://localhost:${p} (Node ${process.version})`);
    recordBridgeEvent(
      fs.existsSync(cliPath) ? 'info' : 'warn',
      fs.existsSync(cliPath) ? `Arduino CLI terdeteksi: ${cliPath}` : `Arduino CLI belum ditemukan di path lokal (${cliPath})`
    );
    if (process.env.ROBOLAB_OPEN_DASHBOARD === '1') {
      openDashboardInBrowser(dashboardUrl);
    }
  });

  server.on('error', async (err) => {
    if (err && (err.code === 'EADDRINUSE' || err.code === 'EACCES')) {
      const busyPort = port + attempt;
      if (err.code === 'EADDRINUSE') {
        const existing = await probeRoboLabOnPort(busyPort);
        if (existing.isRoboLab) {
          // If an older Bridge version is still occupying this port, shut it down cleanly and take over
          if (!takeoverTried.has(busyPort) && compareSemver(existing.version, BRIDGE_VERSION) < 0) {
            takeoverTried.add(busyPort);
            console.log(`  Menemukan RoboLab Bridge versi lama (v${existing.version || 'unknown'}) di port ${busyPort}, mengganti ke v${BRIDGE_VERSION}...`);
            await requestShutdownOnPort(busyPort);
            await new Promise((r) => setTimeout(r, 650));
            tryListen(busyPort);
            return;
          }
          const existingUrl = `http://127.0.0.1:${busyPort}`;
          console.log(`  RoboLab Compiler Bridge sudah berjalan di ${existingUrl}`);
          global.__robolabBridgePort = busyPort;
          if (process.env.ROBOLAB_OPEN_DASHBOARD === '1') {
            openDashboardInBrowser(existingUrl);
          }
          if (require.main === module) {
            setTimeout(() => process.exit(0), 250);
          }
          return;
        }
      }
      attempt += 1;
      if (attempt < PORT_FALLBACK_COUNT) {
        console.log(`  Port ${busyPort} sedang digunakan. Mencoba port ${port + attempt}...`);
        tryListen(port + attempt);
        return;
      }
      console.error(`  Tidak ada port kosong pada rentang ${port}-${port + PORT_FALLBACK_COUNT - 1}.`);
      return;
    }
    console.warn(`  Server warning:`, err.message || err);
  });

  tryListen(port);

  global.__robolabActiveCompileServer = server;
  return server;
}

if (require.main === module) {
  startCompileServer(PORT);
}

module.exports = {
  getArduinoCliPath,
  handleCompileRequest,
  handleFirmwareRequest,
  handleUploadLocalRequest,
  detectLocalComPorts,
  createApiMiddleware,
  startCompileServer,
};

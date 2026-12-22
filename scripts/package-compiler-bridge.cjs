const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync, execSync } = require('child_process');
const JSZip = require('jszip');

const rootDir = path.resolve(__dirname, '..');
const _serverSrc = fs.existsSync(path.join(rootDir, 'server', 'compile-server.cjs'))
  ? fs.readFileSync(path.join(rootDir, 'server', 'compile-server.cjs'), 'utf8')
  : '';
const _verMatch = _serverSrc.match(/const\s+BRIDGE_VERSION\s*=\s*'([^']+)'/);
const BRIDGE_VERSION = _verMatch ? _verMatch[1] : '1.5.3';
const bridgeDir = path.join(rootDir, 'tools', 'robolab-compiler-bridge');
const publicDownloadsDir = path.join(rootDir, 'public', 'downloads');
const tmpDir = path.join(rootDir, 'tmp');

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });
}

function writeNormalizedText(srcPath, destPath, mode) {
  const raw = fs.readFileSync(srcPath, 'utf8');
  const lf = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const out = mode === 'crlf' ? lf.replace(/\n/g, '\r\n') : lf;
  fs.writeFileSync(destPath, out, 'utf8');
}

function writeLfFile(destPath, content) {
  ensureDir(path.dirname(destPath));
  const lf = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  fs.writeFileSync(destPath, lf, 'utf8');
}

// Sanitize Arduino libraries: remove non-compilation folders and executable/script artifacts
function sanitizeLibrariesDir(dirPath) {
  if (!fs.existsSync(dirPath)) return;
  const skipDirs = new Set([
    'examples', 'extras', 'scripts', 'tests', 'test', 'doc', 'docs', 'linux', 'travis', '.github', '.git',
  ]);
  const blockedExts = new Set([
    '.bin', '.elf', '.bat', '.cmd', '.vbs', '.ps1', '.sh', '.py', '.reg', '.exe', '.dll', '.vxd',
  ]);

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name.toLowerCase())) {
        fs.rmSync(full, { recursive: true, force: true });
      } else {
        sanitizeLibrariesDir(full);
      }
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (blockedExts.has(ext)) {
        fs.unlinkSync(full);
      }
    }
  }
}

// Create a valid Apple .icns icon file from a 512x512 PNG (supported on macOS 10.7 -> macOS 15+)
function createIcnsFromPng(pngPath, destIcnsPath) {
  const pngData = fs.readFileSync(pngPath);
  const width = pngData.readUInt32BE(16);
  // OSType mapping: ic07=128px, ic08=256px, ic09=512px, ic10=1024px
  const osType = width >= 1024 ? 'ic10' : width >= 512 ? 'ic09' : width >= 256 ? 'ic08' : 'ic07';
  const chunkLen = 8 + pngData.length;
  const totalLen = 8 + chunkLen;
  const out = Buffer.alloc(totalLen);
  out.write('icns', 0, 4, 'ascii');
  out.writeUInt32BE(totalLen, 4);
  out.write(osType, 8, 4, 'ascii');
  out.writeUInt32BE(chunkLen, 12);
  pngData.copy(out, 16);
  ensureDir(path.dirname(destIcnsPath));
  fs.writeFileSync(destIcnsPath, out);
}

// Build a standards-compliant POSIX-path ZIP archive with full S_IFREG / S_IFDIR Unix modes
// (Required so macOS Archive Utility & Linux unzip actually preserve +x executable bits!)
async function createPosixZip(srcDir, destZip, options = {}) {
  const { executableNames = new Set(), executableRelPaths = new Set(), rootPrefix = '' } = options;
  const zip = new JSZip();

  if (rootPrefix) {
    zip.file(`${rootPrefix}/`, null, {
      dir: true,
      unixPermissions: 0o040755,
      dosPermissions: 0x10,
      createFolders: false,
    });
  }

  function walk(currentDir, relPrefix) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const zipPath = rootPrefix ? `${rootPrefix}/${relPosix}` : relPosix;
      if (entry.isDirectory()) {
        zip.file(`${zipPath}/`, null, {
          dir: true,
          unixPermissions: 0o040755,
          dosPermissions: 0x10,
          createFolders: false,
        });
        walk(fullPath, relPosix);
      } else if (entry.isFile()) {
        const data = fs.readFileSync(fullPath);
        const isExec =
          executableNames.has(entry.name) ||
          executableRelPaths.has(relPosix) ||
          entry.name.endsWith('.sh') ||
          entry.name.endsWith('.command');
        zip.file(zipPath, data, {
          // MUST include S_IFREG (0o100000) so macOS Archive Utility preserves executable mode
          unixPermissions: isExec ? 0o100755 : 0o100644,
          dosPermissions: 0x20,
          createFolders: false,
        });
      }
    }
  }

  walk(srcDir, '');
  const buffer = await zip.generateAsync({
    type: 'nodebuffer',
    platform: 'UNIX',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  if (fs.existsSync(destZip)) fs.unlinkSync(destZip);
  fs.writeFileSync(destZip, buffer);
}

// ─── Pure-Node POSIX USTAR .tar.gz Builder (exact Unix permissions on Windows!) ───
function createTarHeader(entryPath, size, mode, typeflag, mtimeSec) {
  let name = entryPath;
  let prefix = '';

  const bufName = Buffer.from(name, 'utf8');
  if (bufName.length > 100) {
    // Split into USTAR prefix (<=155) + name (<=100) at a slash boundary
    const idx = entryPath.lastIndexOf('/');
    let splitAt = idx;
    while (splitAt > 0) {
      const p = entryPath.slice(0, splitAt);
      const n = entryPath.slice(splitAt + 1);
      if (Buffer.byteLength(p, 'utf8') <= 155 && Buffer.byteLength(n, 'utf8') <= 100) {
        prefix = p;
        name = n;
        break;
      }
      splitAt = entryPath.lastIndexOf('/', splitAt - 1);
    }
  }

  const header = Buffer.alloc(512, 0);
  const writeStr = (str, offset, len) => {
    const b = Buffer.from(str, 'utf8');
    b.copy(header, offset, 0, Math.min(b.length, len));
  };
  const writeOctal = (val, offset, len) => {
    const s = val.toString(8).padStart(len - 1, '0');
    header.write(s.slice(-(len - 1)), offset, len - 1, 'ascii');
    header[offset + len - 1] = 0;
  };

  writeStr(name, 0, 100);
  writeOctal(mode, 100, 8);
  writeOctal(0, 108, 8); // uid
  writeOctal(0, 116, 8); // gid
  writeOctal(size, 124, 12);
  writeOctal(mtimeSec, 136, 12);
  header.fill(0x20, 148, 156); // checksum placeholder spaces
  header.write(typeflag, 156, 1, 'ascii');
  writeStr('ustar', 257, 6);
  header.write('00', 263, 2, 'ascii');
  writeStr('root', 265, 32);
  writeStr('root', 297, 32);
  writeOctal(0, 329, 8); // devmajor
  writeOctal(0, 337, 8); // devminor
  if (prefix) writeStr(prefix, 345, 155);

  let sum = 0;
  for (let i = 0; i < 512; i++) sum += header[i];
  const chk = sum.toString(8).padStart(6, '0');
  header.write(chk, 148, 6, 'ascii');
  header[154] = 0;
  header[155] = 0x20;
  return header;
}

function buildPaxHeader(fullPath, mtimeSec) {
  const buildRecord = (key, value) => {
    const body = ` ${key}=${value}\n`;
    let len = Buffer.byteLength(body, 'utf8') + 1;
    while (String(len).length + Buffer.byteLength(body, 'utf8') !== len) {
      len = String(len).length + Buffer.byteLength(body, 'utf8');
    }
    return Buffer.from(`${len}${body}`, 'utf8');
  };
  const paxData = buildRecord('path', fullPath);
  const paxName = `PaxHeaders/${path.basename(fullPath).slice(0, 80)}`;
  const hdr = createTarHeader(paxName, paxData.length, 0o644, 'x', mtimeSec);
  const padLen = (512 - (paxData.length % 512)) % 512;
  return padLen ? Buffer.concat([hdr, paxData, Buffer.alloc(padLen, 0)]) : Buffer.concat([hdr, paxData]);
}

function buildTarGzBuffer(entries) {
  const chunks = [];
  const nowSec = Math.floor(Date.now() / 1000);

  for (const item of entries) {
    const tarPath = item.tarPath;
    const isDir = item.type === 'dir';
    const data = isDir ? Buffer.alloc(0) : item.data;
    const mode = item.mode ?? (isDir ? 0o755 : 0o644);
    const mtime = item.mtime ?? nowSec;

    // Emit PAX header if USTAR prefix+name can't represent the path
    const needsPax = (() => {
      if (Buffer.byteLength(tarPath, 'utf8') <= 100) return false;
      let splitAt = tarPath.lastIndexOf('/');
      while (splitAt > 0) {
        const p = tarPath.slice(0, splitAt);
        const n = tarPath.slice(splitAt + 1);
        if (Buffer.byteLength(p, 'utf8') <= 155 && Buffer.byteLength(n, 'utf8') <= 100) {
          return false;
        }
        splitAt = tarPath.lastIndexOf('/', splitAt - 1);
      }
      return true;
    })();

    if (needsPax) {
      chunks.push(buildPaxHeader(tarPath, mtime));
    }

    const headerPath = needsPax ? tarPath.slice(-99) : tarPath;
    chunks.push(createTarHeader(headerPath, data.length, mode, isDir ? '5' : '0', mtime));
    if (!isDir && data.length > 0) {
      chunks.push(data);
      const padLen = (512 - (data.length % 512)) % 512;
      if (padLen > 0) chunks.push(Buffer.alloc(padLen, 0));
    }
  }

  // End-of-archive marker: two 512-byte zero blocks
  chunks.push(Buffer.alloc(1024, 0));
  return zlib.gzipSync(Buffer.concat(chunks), { level: 6 });
}

function collectTarEntries(srcDir, options = {}) {
  const { executableNames = new Set(), executableRelPaths = new Set(), rootPrefix = '' } = options;
  const entries = [];
  const nowSec = Math.floor(Date.now() / 1000);

  if (rootPrefix) {
    entries.push({ tarPath: `${rootPrefix}/`, type: 'dir', mode: 0o755, mtime: nowSec });
  }

  function walk(currentDir, relPrefix) {
    const list = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of list) {
      const fullPath = path.join(currentDir, entry.name);
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      const tarPath = rootPrefix ? `${rootPrefix}/${relPosix}` : relPosix;
      const stat = fs.statSync(fullPath);
      const mtime = Math.floor(stat.mtimeMs / 1000);

      if (entry.isDirectory()) {
        entries.push({ tarPath: `${tarPath}/`, type: 'dir', mode: 0o755, mtime });
        walk(fullPath, relPosix);
      } else if (entry.isFile()) {
        const isExec =
          executableNames.has(entry.name) ||
          executableRelPaths.has(relPosix) ||
          entry.name.endsWith('.sh') ||
          entry.name.endsWith('.command');
        entries.push({
          tarPath,
          type: 'file',
          mode: isExec ? 0o755 : 0o644,
          data: fs.readFileSync(fullPath),
          mtime,
        });
      }
    }
  }

  walk(srcDir, '');
  return entries;
}

function createPosixTarGz(srcDir, destTarGz, options = {}) {
  const entries = collectTarEntries(srcDir, options);
  const gzBuf = buildTarGzBuffer(entries);
  if (fs.existsSync(destTarGz)) fs.unlinkSync(destTarGz);
  fs.writeFileSync(destTarGz, gzBuf);
}

// ─── Pure-Node Debian (.deb) Package Builder (Ubuntu / Debian / Mint / Raspberry Pi) ───
function createArMember(name, data, mtimeSec) {
  const hdr = Buffer.alloc(60, 0x20);
  hdr.write(name.slice(0, 16), 0, 'ascii');
  hdr.write(String(mtimeSec).slice(0, 12), 16, 'ascii');
  hdr.write('0', 28, 'ascii');
  hdr.write('0', 34, 'ascii');
  hdr.write('100644', 40, 'ascii');
  hdr.write(String(data.length).slice(0, 10), 48, 'ascii');
  hdr.write('`\n', 58, 'ascii');
  const pad = data.length % 2 === 1 ? Buffer.from('\n', 'ascii') : Buffer.alloc(0);
  return Buffer.concat([hdr, data, pad]);
}

function createDebianDeb(dataRootDir, destDebPath, version) {
  const nowSec = Math.floor(Date.now() / 1000);
  const dataEntries = collectTarEntries(dataRootDir, {
    rootPrefix: '.',
    executableRelPaths: new Set([
      'usr/bin/robolab-bridge',
      'opt/robolab-compiler-bridge/start-bridge.sh',
      'opt/robolab-compiler-bridge/stop-bridge.sh',
    ]),
  });

  // Calculate Installed-Size in KiB
  let totalBytes = 0;
  for (const e of dataEntries) {
    if (e.type === 'file') totalBytes += e.data.length;
  }
  const installedSizeKb = Math.max(1, Math.ceil(totalBytes / 1024));

  const controlText = [
    'Package: robolab-compiler-bridge',
    `Version: ${version}`,
    'Section: devel',
    'Priority: optional',
    'Architecture: all',
    `Installed-Size: ${installedSizeKb}`,
    'Maintainer: RoboLab Studio <support@robolabstudios.vercel.app>',
    'Homepage: https://robolabstudios.vercel.app',
    'Recommends: nodejs, curl | wget',
    'Description: RoboLab Compiler Bridge for Arduino, ESP32, and ESP8266',
    ' Local compilation and USB flashing bridge for RoboLab Studio Web.',
    ' Includes bundled Arduino libraries, local status dashboard, and',
    ' automatic Arduino CLI provisioning for x86_64 and ARM Linux systems.',
    '',
  ].join('\n');

  const postinstText = `#!/bin/sh
set -e
TARGET_USER="\${SUDO_USER:-}"
if [ -n "$TARGET_USER" ] && [ "$TARGET_USER" != "root" ]; then
    if getent group dialout >/dev/null 2>&1; then
        usermod -a -G dialout "$TARGET_USER" 2>/dev/null || true
    elif getent group uucp >/dev/null 2>&1; then
        usermod -a -G uucp "$TARGET_USER" 2>/dev/null || true
    fi
fi
if command -v update-desktop-database >/dev/null 2>&1; then
    update-desktop-database /usr/share/applications 2>/dev/null || true
fi
if command -v gtk-update-icon-cache >/dev/null 2>&1; then
    gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor 2>/dev/null || true
fi
echo ""
echo "RoboLab Compiler Bridge v${version} berhasil terpasang!"
echo "Jalankan dari menu aplikasi (RoboLab Compiler Bridge) atau ketik: robolab-bridge"
echo ""
exit 0
`;

  const prermText = `#!/bin/sh
set -e
pkill -f "/opt/robolab-compiler-bridge/compile-server.cjs" 2>/dev/null || true
exit 0
`;

  const controlTarGz = buildTarGzBuffer([
    { tarPath: './', type: 'dir', mode: 0o755, mtime: nowSec },
    { tarPath: './control', type: 'file', mode: 0o644, data: Buffer.from(controlText, 'utf8'), mtime: nowSec },
    { tarPath: './postinst', type: 'file', mode: 0o755, data: Buffer.from(postinstText, 'utf8'), mtime: nowSec },
    { tarPath: './prerm', type: 'file', mode: 0o755, data: Buffer.from(prermText, 'utf8'), mtime: nowSec },
  ]);

  const dataTarGz = buildTarGzBuffer(dataEntries);
  const debianBinary = Buffer.from('2.0\n', 'ascii');

  const arBuf = Buffer.concat([
    Buffer.from('!<arch>\n', 'ascii'),
    createArMember('debian-binary', debianBinary, nowSec),
    createArMember('control.tar.gz', controlTarGz, nowSec),
    createArMember('data.tar.gz', dataTarGz, nowSec),
  ]);

  if (fs.existsSync(destDebPath)) fs.unlinkSync(destDebPath);
  fs.writeFileSync(destDebPath, arBuf);
}

// ─── macOS Native .app Bundle & Installer Content Generators ───
function buildMacInfoPlist(version) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>RoboLab Compiler Bridge</string>
  <key>CFBundleExecutable</key>
  <string>RoboLabCompilerBridge</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>app.robolabstudio.compiler-bridge</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>RoboLab Compiler Bridge</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${version}</string>
  <key>CFBundleVersion</key>
  <string>${version}</string>
  <key>LSMinimumSystemVersion</key>
  <string>11.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
`;
}

function buildMacAppLauncher() {
  return `#!/bin/bash
set -e

APP_MACOS_DIR="$(cd "$(dirname "$0")" && pwd)"
BRIDGE_DIR="$(cd "$APP_MACOS_DIR/../Resources/bridge" && pwd)"
DATA_DIR="$HOME/Library/Application Support/RoboLabCompilerBridge"
LOG_FILE="$DATA_DIR/logs/bridge.log"
PID_FILE="$DATA_DIR/bridge.pid"
PORT="\${ROBOLAB_COMPILE_PORT:-3001}"

mkdir -p "$DATA_DIR/bin" "$DATA_DIR/logs"

# Expand PATH for GUI-launched macOS apps (Homebrew Apple Silicon/Intel, nvm, volta, fnm, asdf, mise)
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$HOME/.asdf/shims:$HOME/.local/share/mise/shims:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NVM="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -n 1)"
    if [ -n "$LATEST_NVM" ] && [ -d "$HOME/.nvm/versions/node/$LATEST_NVM/bin" ]; then
        export PATH="$HOME/.nvm/versions/node/$LATEST_NVM/bin:$PATH"
    fi
fi

notify() {
    /usr/bin/osascript -e "display notification \\"$1\\" with title \\"RoboLab Compiler Bridge\\"" >/dev/null 2>&1 || true
}

# 1. If already running, just open the local dashboard
if /usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:\${PORT}/health" >/dev/null 2>&1; then
    /usr/bin/open "http://127.0.0.1:\${PORT}"
    notify "Compiler Bridge sudah aktif di port \${PORT}."
    exit 0
fi

# 2. Verify Node.js
if ! command -v node >/dev/null 2>&1; then
    if command -v brew >/dev/null 2>&1; then
        CHOICE="$(/usr/bin/osascript -e 'button returned of (display dialog "RoboLab Compiler Bridge membutuhkan Node.js LTS.\\n\\nHomebrew terdeteksi di Mac Anda. Pasang Node.js sekarang?" with title "RoboLab Compiler Bridge" buttons {"Tutup", "Unduh di Browser", "Pasang via Homebrew"} default button "Pasang via Homebrew")' 2>/dev/null || echo "Tutup")"
        if [ "$CHOICE" = "Pasang via Homebrew" ]; then
            /usr/bin/osascript -e 'tell application "Terminal" to do script "brew install node && echo \\"Node.js terpasang! Silakan buka ulang RoboLab Compiler Bridge.\\""' -e 'tell application "Terminal" to activate'
        elif [ "$CHOICE" = "Unduh di Browser" ]; then
            /usr/bin/open "https://nodejs.org/en/download"
        fi
    else
        CHOICE="$(/usr/bin/osascript -e 'button returned of (display dialog "RoboLab Compiler Bridge membutuhkan Node.js LTS.\\n\\nKlik tombol di bawah untuk mengunduh installer Node.js untuk macOS." with title "RoboLab Compiler Bridge" buttons {"Tutup", "Unduh Node.js"} default button "Unduh Node.js")' 2>/dev/null || echo "Tutup")"
        if [ "$CHOICE" = "Unduh Node.js" ]; then
            /usr/bin/open "https://nodejs.org/en/download"
        fi
    fi
    exit 1
fi

# 3. Ensure Arduino CLI is available in writable DATA_DIR/bin
CLI_BIN=""
if [ -x "$DATA_DIR/bin/arduino-cli" ]; then
    CLI_BIN="$DATA_DIR/bin/arduino-cli"
elif command -v arduino-cli >/dev/null 2>&1; then
    CLI_BIN="$(command -v arduino-cli)"
fi

if [ -z "$CLI_BIN" ]; then
    notify "Menyiapkan Arduino CLI untuk pertama kali..."
    /usr/bin/curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$DATA_DIR/bin" /bin/sh >> "$LOG_FILE" 2>&1 || true
    if [ -f "$DATA_DIR/bin/arduino-cli" ]; then
        chmod +x "$DATA_DIR/bin/arduino-cli" 2>/dev/null || true
        CLI_BIN="$DATA_DIR/bin/arduino-cli"
    fi
fi

# 4. Launch compile-server in background and open dashboard
export ROBOLAB_DATA_DIR="$DATA_DIR"
export ROBOLAB_COMPILE_PORT="$PORT"
export ROBOLAB_OPEN_DASHBOARD="1"
if [ -n "$CLI_BIN" ]; then
    export ROBOLAB_ARDUINO_CLI="$CLI_BIN"
fi

echo "=== RoboLab Compiler Bridge started at $(date) ===" >> "$LOG_FILE"
nohup "$(command -v node)" "$BRIDGE_DIR/compile-server.cjs" >> "$LOG_FILE" 2>&1 < /dev/null &
BRIDGE_PID=$!
echo "$BRIDGE_PID" > "$PID_FILE"

# Wait up to 6 seconds for server to respond
READY=0
for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
    if ! kill -0 "$BRIDGE_PID" 2>/dev/null; then
        break
    fi
    if /usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:\${PORT}/health" >/dev/null 2>&1; then
        READY=1
        break
    fi
    sleep 0.5
done

if [ "$READY" = "1" ]; then
    notify "Compiler Bridge aktif di http://127.0.0.1:\${PORT}"
    exit 0
fi

# Also check fallback ports 3002..3005
for P in 3002 3003 3004 3005; do
    if /usr/bin/curl -fsS --max-time 1 "http://127.0.0.1:\${P}/health" >/dev/null 2>&1; then
        notify "Compiler Bridge aktif di http://127.0.0.1:\${P}"
        exit 0
    fi
done

if ! kill -0 "$BRIDGE_PID" 2>/dev/null; then
    /usr/bin/osascript -e "display alert \\"Gagal Menjalankan RoboLab Compiler Bridge\\" message \\"Periksa log di:\\n$LOG_FILE\\" as critical" >/dev/null 2>&1 || true
    exit 1
fi
exit 0
`;
}

function buildMacInstallerCommand() {
  return `#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_NAME="RoboLab Compiler Bridge.app"
SRC_APP="$SCRIPT_DIR/$APP_NAME"
DATA_DIR="$HOME/Library/Application Support/RoboLabCompilerBridge"
AUTO_MODE="0"
if [ "\${1:-}" = "--auto" ]; then
    AUTO_MODE="1"
fi

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin:$HOME/.volta/bin:$HOME/.fnm/current/bin:$HOME/.asdf/shims:$HOME/.local/share/mise/shims:$PATH"
if [ -d "$HOME/.nvm/versions/node" ]; then
    LATEST_NVM="$(ls -1 "$HOME/.nvm/versions/node" 2>/dev/null | sort -V | tail -n 1)"
    if [ -n "$LATEST_NVM" ] && [ -d "$HOME/.nvm/versions/node/$LATEST_NVM/bin" ]; then
        export PATH="$HOME/.nvm/versions/node/$LATEST_NVM/bin:$PATH"
    fi
fi

echo "=================================================="
echo "  Installer RoboLab Compiler Bridge (macOS)"
echo "=================================================="
echo ""

if [ ! -d "$SRC_APP" ]; then
    echo "Error: '$APP_NAME' tidak ditemukan di folder ini."
    [ "$AUTO_MODE" = "0" ] && read -r -p "Tekan Enter untuk menutup..."
    exit 1
fi

# 1. Choose Applications directory (/Applications if writable, else ~/Applications)
if [ -w "/Applications" ]; then
    TARGET_DIR="/Applications"
else
    TARGET_DIR="$HOME/Applications"
    mkdir -p "$TARGET_DIR"
fi
TARGET_APP="$TARGET_DIR/$APP_NAME"

echo "[1/4] Memasang '$APP_NAME' ke $TARGET_DIR..."
for p in 3001 3002 3003 3004 3005 3006 3007 3008 3009 3010; do
    /usr/bin/curl -s -X POST "http://127.0.0.1:$p/api/shutdown" >/dev/null 2>&1 || true
done
pkill -f "compile-server.cjs" 2>/dev/null || true
rm -rf "$TARGET_APP"
cp -R "$SRC_APP" "$TARGET_APP"
chmod +x "$TARGET_APP/Contents/MacOS/RoboLabCompilerBridge" 2>/dev/null || true
chmod +x "$TARGET_APP/Contents/Resources/bridge/start-bridge.sh" "$TARGET_APP/Contents/Resources/bridge/stop-bridge.sh" 2>/dev/null || true

# Clear macOS Gatekeeper quarantine attribute on the installed app
/usr/bin/xattr -dr com.apple.quarantine "$TARGET_APP" 2>/dev/null || true

# 2. Check Node.js
echo "[2/4] Memeriksa Node.js..."
if ! command -v node >/dev/null 2>&1; then
    echo "      Node.js belum terpasang."
    if command -v brew >/dev/null 2>&1; then
        echo "      Memasang Node.js melalui Homebrew..."
        brew install node || true
    else
        echo "      Silakan pasang Node.js LTS dari https://nodejs.org lalu buka '$APP_NAME'."
        /usr/bin/open "https://nodejs.org/en/download" 2>/dev/null || true
        [ "$AUTO_MODE" = "0" ] && read -r -p "Tekan Enter untuk menutup..."
        exit 1
    fi
else
    echo "      Node.js terdeteksi: $(node -v)"
fi

# 3. Install Arduino CLI into user-space Support directory
echo "[3/4] Menyiapkan Arduino CLI..."
mkdir -p "$DATA_DIR/bin" "$DATA_DIR/logs"
if [ ! -x "$DATA_DIR/bin/arduino-cli" ] && ! command -v arduino-cli >/dev/null 2>&1; then
    /usr/bin/curl -fsSL https://raw.githubusercontent.com/arduino/arduino-cli/master/install.sh | BINDIR="$DATA_DIR/bin" /bin/sh || true
    chmod +x "$DATA_DIR/bin/arduino-cli" 2>/dev/null || true
fi
if [ -x "$DATA_DIR/bin/arduino-cli" ]; then
    echo "      Arduino CLI siap di $DATA_DIR/bin/arduino-cli"
    "$DATA_DIR/bin/arduino-cli" config init --overwrite >/dev/null 2>&1 || true
    "$DATA_DIR/bin/arduino-cli" config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json https://espressif.github.io/arduino-esp32/package_esp32_index.json >/dev/null 2>&1 || true
elif command -v arduino-cli >/dev/null 2>&1; then
    echo "      Arduino CLI siap di $(command -v arduino-cli)"
    arduino-cli config init --overwrite >/dev/null 2>&1 || true
    arduino-cli config add board_manager.additional_urls https://arduino.esp8266.com/stable/package_esp8266com_index.json https://espressif.github.io/arduino-esp32/package_esp32_index.json >/dev/null 2>&1 || true
else
    echo "      Catatan: Arduino CLI akan dicoba unduh ulang saat aplikasi dibuka."
fi

# 4. Launch app
echo "[4/4] Menjalankan RoboLab Compiler Bridge..."
/usr/bin/open "$TARGET_APP"
echo ""
echo "Selesai! Anda dapat membuka 'RoboLab Compiler Bridge' kapan saja"
echo "dari Spotlight (Cmd+Space) atau folder $TARGET_DIR."
echo ""
if [ "$AUTO_MODE" = "0" ] && [ -t 0 ]; then
    read -r -p "Tekan Enter untuk menutup jendela Terminal ini..."
fi
`;
}

function buildMacReadme() {
  return `RoboLab Compiler Bridge untuk macOS (Apple Silicon M1-M4 & Intel)
==================================================================

CARA INSTALASI (Pilih Salah Satu):

1. Melalui Aplikasi (Termudah):
   - Seret "RoboLab Compiler Bridge.app" ke folder Applications.
   - Klik ganda "RoboLab Compiler Bridge.app".
   - Jika macOS menampilkan peringatan pengembang tak dikenal (Gatekeeper):
     * macOS Ventura/Sonoma: Klik kanan ikon app -> pilih "Open" -> klik "Open".
     * macOS Sequoia (15+): Buka System Settings -> Privacy & Security ->
       gulir ke bawah lalu klik "Open Anyway".

2. Melalui Installer Otomatis:
   - Klik kanan "Install RoboLab Bridge.command" -> pilih "Open".
   - Installer akan menyalin aplikasi ke Applications, menghapus quarantine,
     menyiapkan Arduino CLI, dan langsung membuka Dashboard Bridge.

3. Tanpa Peringatan Gatekeeper (Direkomendasikan):
   - Gunakan perintah "Terminal 1 Baris" di jendela Download Compiler Bridge
     pada RoboLab Studio Web.

Persyaratan:
- macOS 11+ (Apple Silicon atau Intel)
- Node.js LTS (https://nodejs.org atau 'brew install node')

Dashboard Lokal: http://127.0.0.1:3001
`;
}

function buildLinuxReadme() {
  return `RoboLab Compiler Bridge untuk Linux (Ubuntu, Debian, Fedora, Arch, Raspberry Pi)
================================================================================

CARA INSTALASI:

1. Instalasi Penuh (Direkomendasikan — membuat menu aplikasi & perintah 'robolab-bridge'):
   Buka Terminal di folder ini lalu jalankan:
     ./install.sh

2. Mode Portabel (Langsung jalankan tanpa instalasi):
     ./start-bridge.sh

3. Menghentikan Bridge:
     ./stop-bridge.sh

Catatan Izin Port USB Arduino / ESP32:
Jika port /dev/ttyUSB0 atau /dev/ttyACM0 tidak terbaca, jalankan sekali saja:
  sudo usermod -a -G dialout $USER
kemudian log out dan login kembali.

Persyaratan:
- Node.js LTS (contoh Ubuntu/Debian: sudo apt install nodejs npm)

Dashboard Lokal: http://127.0.0.1:3001
`;
}

function findMakensis() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [];

  if (localAppData) {
    const ebCache = path.join(localAppData, 'electron-builder', 'Cache');
    if (fs.existsSync(ebCache)) {
      for (const d of fs.readdirSync(ebCache)) {
        if (!d.startsWith('nsis')) continue;
        const base = path.join(ebCache, d);
        for (const sub of [
          path.join(base, 'makensis.exe'),
          path.join(base, 'Bin', 'makensis.exe'),
        ]) {
          candidates.push(sub);
        }
        try {
          for (const nested of fs.readdirSync(base)) {
            candidates.push(path.join(base, nested, 'makensis.exe'));
            candidates.push(path.join(base, nested, 'Bin', 'makensis.exe'));
          }
        } catch {}
      }
    }
  }

  candidates.push(
    'C:\\Program Files (x86)\\NSIS\\makensis.exe',
    'C:\\Program Files\\NSIS\\makensis.exe'
  );

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  try {
    const out = execSync('where makensis', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const first = out.split(/\r?\n/)[0];
    if (first && fs.existsSync(first)) return first;
  } catch {}

  return null;
}

function copyBridgeRuntime(destDir) {
  const runtimeFiles = [
    'compile-server.cjs',
    'bridge-dashboard.cjs',
    'blynk-bridge.cjs',
    'arduino-sketch.cjs',
    'cloud-compiler.cjs',
    'start-bridge.sh',
    'stop-bridge.sh',
  ];
  ensureDir(destDir);
  for (const rf of runtimeFiles) {
    const src = path.join(bridgeDir, rf);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(destDir, rf));
    }
  }
  for (const folder of ['arduino-data', 'cloud-binaries']) {
    const src = path.join(bridgeDir, folder);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(destDir, folder), { recursive: true });
    }
  }
}

async function main() {
  const macOnly = process.argv.includes('--mac-only');
  console.log(`[1/7] Preparing RoboLab Compiler Bridge v${BRIDGE_VERSION}${macOnly ? ' (macOS only)' : ''}...`);
  ensureDir(bridgeDir);
  ensureDir(publicDownloadsDir);
  ensureDir(tmpDir);

  const iconSrc = fs.existsSync(path.join(rootDir, 'build', 'icon.ico'))
    ? path.join(rootDir, 'build', 'icon.ico')
    : path.join(rootDir, 'scripts', 'robolab.ico');
  const pngIconSrc = path.join(rootDir, 'build', 'icon.png');

  // Sync server modules into tools/robolab-compiler-bridge
  const serverFiles = [
    'compile-server.cjs',
    'bridge-dashboard.cjs',
    'arduino-sketch.cjs',
    'blynk-bridge.cjs',
    'cloud-compiler.cjs',
  ];
  for (const sf of serverFiles) {
    const src = path.join(rootDir, 'server', sf);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(bridgeDir, sf));
    }
  }

  const cloudBinSrc = path.join(rootDir, 'server', 'cloud-binaries');
  const cloudBinDest = path.join(bridgeDir, 'cloud-binaries');
  if (fs.existsSync(cloudBinSrc)) {
    fs.cpSync(cloudBinSrc, cloudBinDest, { recursive: true });
  }

  if (fs.existsSync(iconSrc)) {
    fs.copyFileSync(iconSrc, path.join(bridgeDir, 'robolab.ico'));
  }

  // Remove any legacy scripts or unsigned custom wrapper binaries
  for (const legacyFile of ['start-silent.vbs', 'RoboLabBridge.exe']) {
    const lp = path.join(bridgeDir, legacyFile);
    if (fs.existsSync(lp)) {
      try { fs.unlinkSync(lp); } catch {}
    }
  }

  // Copy official arduino-cli.exe for Windows
  const binDir = path.join(bridgeDir, 'bin');
  ensureDir(binDir);
  const cliSrc = path.join(rootDir, 'resources', 'bin', 'win32', 'arduino-cli.exe');
  if (fs.existsSync(cliSrc)) {
    console.log('      * Copying arduino-cli.exe...');
    fs.copyFileSync(cliSrc, path.join(binDir, 'arduino-cli.exe'));
  }

  if (!macOnly) {
  console.log('[2/7] Copying and sanitizing Arduino C++ libraries...');
  const libSrc = path.join(rootDir, 'resources', 'arduino-data', 'libraries');
  const libDest = path.join(bridgeDir, 'arduino-data', 'libraries');
  if (fs.existsSync(libDest)) fs.rmSync(libDest, { recursive: true, force: true });
  if (fs.existsSync(libSrc)) {
    fs.cpSync(libSrc, libDest, { recursive: true });
    sanitizeLibrariesDir(libDest);
  }

  const driversSrc = path.join(rootDir, 'resources', 'drivers');
  const driversDest = path.join(bridgeDir, 'drivers');
  if (fs.existsSync(driversDest)) fs.rmSync(driversDest, { recursive: true, force: true });
  if (fs.existsSync(driversSrc)) {
    fs.cpSync(driversSrc, driversDest, { recursive: true });
    for (const oldFile of [
      path.join(driversDest, 'cp2102', 'UpdateParam.bat'),
      path.join(driversDest, 'cp2102', 'UpdateParameters.reg'),
      path.join(driversDest, 'ch340', 'CH341SER.VXD'),
      path.join(driversDest, 'ch340', 'CH341S98.SYS'),
    ]) {
      if (fs.existsSync(oldFile)) {
        try { fs.unlinkSync(oldFile); } catch {}
      }
    }
  }

  // Normalize batch scripts to CRLF and shell scripts to LF in bridgeDir
  for (const bat of ['install-bridge.bat', 'start-bridge.bat', 'stop-bridge.bat']) {
    const p = path.join(bridgeDir, bat);
    if (fs.existsSync(p)) writeNormalizedText(p, p, 'crlf');
  }
  for (const sh of ['install-bridge.sh', 'start-bridge.sh', 'stop-bridge.sh', 'start-bridge.command']) {
    const p = path.join(bridgeDir, sh);
    if (fs.existsSync(p)) writeNormalizedText(p, p, 'lf');
  }

  // ── Windows Portable ZIP ─────────────────────────────────────────────────
  console.log('[3/7] Creating Windows portable ZIP...');
  const winStage = path.join(tmpDir, 'robolab-bridge-win');
  if (fs.existsSync(winStage)) fs.rmSync(winStage, { recursive: true, force: true });
  ensureDir(winStage);

  const winRootFiles = [
    'compile-server.cjs',
    'bridge-dashboard.cjs',
    'blynk-bridge.cjs',
    'arduino-sketch.cjs',
    'cloud-compiler.cjs',
    'install-bridge.bat',
    'start-bridge.bat',
    'stop-bridge.bat',
    'robolab.ico',
    'README.md',
  ];
  for (const wf of winRootFiles) {
    const src = path.join(bridgeDir, wf);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(winStage, wf));
    }
  }
  for (const folder of ['bin', 'arduino-data', 'cloud-binaries', 'drivers']) {
    const src = path.join(bridgeDir, folder);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(winStage, folder), { recursive: true });
    }
  }

  const setupZipOutput = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Setup.zip');
  const winZipOutput = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Windows.zip');
  await createPosixZip(winStage, winZipOutput);
  fs.copyFileSync(winZipOutput, setupZipOutput);
  console.log(`      * Windows ZIP: ${(fs.statSync(winZipOutput).size / 1024 / 1024).toFixed(2)} MB`);

  // ── Windows NSIS Installer (.exe) ────────────────────────────────────────
  console.log('[4/7] Building Windows Installer (.exe) with NSIS...');
  const exeOutput = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Setup.exe');
  const nsisScript = path.join(rootDir, 'scripts', 'bridge-installer.nsi');
  const makensis = findMakensis();

  if (makensis && fs.existsSync(nsisScript)) {
    if (fs.existsSync(exeOutput)) fs.unlinkSync(exeOutput);
    execFileSync(
      makensis,
      [
        '/V2',
        `/DVERSION=${BRIDGE_VERSION}.0`,
        `/DDISPLAY_VERSION=${BRIDGE_VERSION}`,
        `/DSTAGE_DIR=${winStage}`,
        `/DOUTFILE=${exeOutput}`,
        `/DICON_FILE=${iconSrc}`,
        nsisScript,
      ],
      { stdio: 'inherit' }
    );
    console.log(`      * Windows EXE: ${(fs.statSync(exeOutput).size / 1024 / 1024).toFixed(2)} MB`);
  } else {
    console.warn('      ! NSIS makensis.exe not found — skipped building Setup.exe');
  }

  try { fs.rmSync(winStage, { recursive: true, force: true }); } catch {}
  }

  // ── Native macOS Package (.app bundle + .command installer inside ZIP) ───
  console.log('[5/7] Building native macOS package (.app bundle + installer)...');
  const macStage = path.join(tmpDir, 'robolab-bridge-macos');
  if (fs.existsSync(macStage)) fs.rmSync(macStage, { recursive: true, force: true });
  const appContents = path.join(macStage, 'RoboLab Compiler Bridge.app', 'Contents');
  const appMacOS = path.join(appContents, 'MacOS');
  const appResources = path.join(appContents, 'Resources');
  const appBridge = path.join(appResources, 'bridge');
  ensureDir(appMacOS);
  ensureDir(appBridge);

  writeLfFile(path.join(appContents, 'Info.plist'), buildMacInfoPlist(BRIDGE_VERSION));
  writeLfFile(path.join(appMacOS, 'RoboLabCompilerBridge'), buildMacAppLauncher());
  if (fs.existsSync(pngIconSrc)) {
    createIcnsFromPng(pngIconSrc, path.join(appResources, 'AppIcon.icns'));
  }
  copyBridgeRuntime(appBridge);

  writeLfFile(path.join(macStage, 'Install RoboLab Bridge.command'), buildMacInstallerCommand());
  writeLfFile(path.join(macStage, 'Cara Instalasi (macOS).txt'), buildMacReadme());

  const macZip = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-macOS.zip');
  await createPosixZip(macStage, macZip, {
    rootPrefix: 'RoboLab-Compiler-Bridge-macOS',
    executableNames: new Set(['RoboLabCompilerBridge', 'Install RoboLab Bridge.command', 'start-bridge.sh', 'stop-bridge.sh']),
  });
  console.log(`      * macOS ZIP  : ${(fs.statSync(macZip).size / 1024 / 1024).toFixed(2)} MB (contains RoboLab Compiler Bridge.app)`);
  try { fs.rmSync(macStage, { recursive: true, force: true }); } catch {}

  if (!macOnly) {
  // ── Native Linux Packages (.deb + .tar.gz + .zip) ────────────────────────
  console.log('[6/7] Building native Linux packages (.deb, .tar.gz, .zip)...');

  // 6a. Linux portable / universal stage (Fedora, Arch, Ubuntu, Raspberry Pi)
  const linuxStage = path.join(tmpDir, 'robolab-bridge-linux');
  if (fs.existsSync(linuxStage)) fs.rmSync(linuxStage, { recursive: true, force: true });
  ensureDir(linuxStage);

  copyBridgeRuntime(linuxStage);
  writeNormalizedText(path.join(bridgeDir, 'install-bridge.sh'), path.join(linuxStage, 'install.sh'), 'lf');
  if (fs.existsSync(pngIconSrc)) {
    fs.copyFileSync(pngIconSrc, path.join(linuxStage, 'robolab-icon.png'));
  }
  writeLfFile(path.join(linuxStage, 'README-Linux.txt'), buildLinuxReadme());

  const linuxExecSet = new Set(['install.sh', 'start-bridge.sh', 'stop-bridge.sh']);
  const linuxTar = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Linux.tar.gz');
  createPosixTarGz(linuxStage, linuxTar, {
    rootPrefix: 'RoboLab-Compiler-Bridge-Linux',
    executableNames: linuxExecSet,
  });
  console.log(`      * Linux TGZ  : ${(fs.statSync(linuxTar).size / 1024 / 1024).toFixed(2)} MB (POSIX +x preserved)`);

  const linuxZip = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Linux.zip');
  await createPosixZip(linuxStage, linuxZip, {
    rootPrefix: 'RoboLab-Compiler-Bridge-Linux',
    executableNames: linuxExecSet,
  });
  console.log(`      * Linux ZIP  : ${(fs.statSync(linuxZip).size / 1024 / 1024).toFixed(2)} MB (POSIX +x preserved)`);

  // 6b. Native Debian/Ubuntu .deb package
  const debStage = path.join(tmpDir, 'robolab-bridge-deb');
  if (fs.existsSync(debStage)) fs.rmSync(debStage, { recursive: true, force: true });
  const debOptDir = path.join(debStage, 'opt', 'robolab-compiler-bridge');
  const debBinDir = path.join(debStage, 'usr', 'bin');
  const debAppsDir = path.join(debStage, 'usr', 'share', 'applications');
  const debIconsDir = path.join(debStage, 'usr', 'share', 'icons', 'hicolor', '512x512', 'apps');
  ensureDir(debOptDir);
  ensureDir(debBinDir);
  ensureDir(debAppsDir);
  ensureDir(debIconsDir);

  copyBridgeRuntime(debOptDir);
  writeLfFile(
    path.join(debBinDir, 'robolab-bridge'),
    `#!/usr/bin/env bash\nexec /opt/robolab-compiler-bridge/start-bridge.sh "$@"\n`
  );
  if (fs.existsSync(pngIconSrc)) {
    fs.copyFileSync(pngIconSrc, path.join(debIconsDir, 'robolab-compiler-bridge.png'));
  }
  writeLfFile(
    path.join(debAppsDir, 'robolab-compiler-bridge.desktop'),
    [
      '[Desktop Entry]',
      'Version=1.0',
      'Type=Application',
      'Name=RoboLab Compiler Bridge',
      'Comment=Layanan kompilasi & upload lokal untuk RoboLab Studio Web',
      'Exec=/usr/bin/robolab-bridge',
      'Icon=robolab-compiler-bridge',
      'Terminal=true',
      'Categories=Development;Electronics;Engineering;',
      'StartupNotify=true',
      '',
    ].join('\n')
  );

  const linuxDeb = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Linux.deb');
  createDebianDeb(debStage, linuxDeb, BRIDGE_VERSION);
  console.log(`      * Linux DEB  : ${(fs.statSync(linuxDeb).size / 1024 / 1024).toFixed(2)} MB (Ubuntu/Debian/Mint/RPi)`);

  try { fs.rmSync(linuxStage, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(debStage, { recursive: true, force: true }); } catch {}
  }

  console.log('[7/7] Done — all RoboLab Compiler Bridge packages built.');
}

main().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});

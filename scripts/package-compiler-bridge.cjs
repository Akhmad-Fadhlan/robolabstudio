const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');
const JSZip = require('jszip');

const BRIDGE_VERSION = '1.5.0';
const rootDir = path.resolve(__dirname, '..');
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

// Build a standards-compliant POSIX-path ZIP archive using JSZip (forward slashes + Unix +x permissions)
async function createPosixZip(srcDir, destZip, options = {}) {
  const { executableNames = new Set() } = options;
  const zip = new JSZip();

  function walk(currentDir, relPrefix) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPosix = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(fullPath, relPosix);
      } else if (entry.isFile()) {
        const data = fs.readFileSync(fullPath);
        const isExec = executableNames.has(entry.name) || entry.name.endsWith('.sh') || entry.name.endsWith('.command');
        zip.file(relPosix, data, {
          unixPermissions: isExec ? '755' : '644',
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

async function main() {
  console.log(`[1/6] Preparing RoboLab Compiler Bridge v${BRIDGE_VERSION}...`);
  ensureDir(bridgeDir);
  ensureDir(publicDownloadsDir);
  ensureDir(tmpDir);

  const iconSrc = fs.existsSync(path.join(rootDir, 'build', 'icon.ico'))
    ? path.join(rootDir, 'build', 'icon.ico')
    : path.join(rootDir, 'scripts', 'robolab.ico');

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

  console.log('[2/6] Copying and sanitizing Arduino C++ libraries...');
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
  for (const sh of ['install-bridge.sh', 'start-bridge.sh', 'start-bridge.command']) {
    const p = path.join(bridgeDir, sh);
    if (fs.existsSync(p)) writeNormalizedText(p, p, 'lf');
  }

  // Stage clean Windows payload
  console.log('[3/6] Creating Windows portable ZIP...');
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

  // Build standard NSIS Windows Installer (.exe)
  console.log('[4/6] Building Windows Installer (.exe) with NSIS...');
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

  // Cleanup Windows staging
  try { fs.rmSync(winStage, { recursive: true, force: true }); } catch {}

  // Stage macOS & Linux payload
  console.log('[5/6] Packaging macOS & Linux archives...');
  const unixStage = path.join(tmpDir, 'robolab-bridge-unix');
  if (fs.existsSync(unixStage)) fs.rmSync(unixStage, { recursive: true, force: true });
  ensureDir(unixStage);

  const unixFiles = [
    'compile-server.cjs',
    'bridge-dashboard.cjs',
    'blynk-bridge.cjs',
    'arduino-sketch.cjs',
    'cloud-compiler.cjs',
    'start-bridge.sh',
    'start-bridge.command',
    'install-bridge.sh',
    'README.md',
  ];
  for (const uf of unixFiles) {
    const src = path.join(bridgeDir, uf);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(unixStage, uf));
    }
  }
  for (const folder of ['arduino-data', 'cloud-binaries']) {
    const src = path.join(bridgeDir, folder);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(unixStage, folder), { recursive: true });
    }
  }

  const execSet = new Set(['start-bridge.sh', 'start-bridge.command', 'install-bridge.sh']);
  const macZip = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-macOS.zip');
  await createPosixZip(unixStage, macZip, { executableNames: execSet });
  console.log(`      * macOS ZIP  : ${(fs.statSync(macZip).size / 1024 / 1024).toFixed(2)} MB`);

  const linuxZip = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Linux.zip');
  await createPosixZip(unixStage, linuxZip, { executableNames: execSet });
  console.log(`      * Linux ZIP  : ${(fs.statSync(linuxZip).size / 1024 / 1024).toFixed(2)} MB`);

  const linuxTar = path.join(publicDownloadsDir, 'RoboLab-Compiler-Bridge-Linux.tar.gz');
  if (fs.existsSync(linuxTar)) fs.unlinkSync(linuxTar);
  execSync(`tar.exe -czf "${linuxTar}" -C "${unixStage}" .`, { stdio: 'inherit' });
  console.log(`      * Linux TGZ  : ${(fs.statSync(linuxTar).size / 1024 / 1024).toFixed(2)} MB`);

  try { fs.rmSync(unixStage, { recursive: true, force: true }); } catch {}

  console.log('[6/6] Done — all RoboLab Compiler Bridge packages built.');
}

main().catch((err) => {
  console.error('Packaging failed:', err);
  process.exit(1);
});

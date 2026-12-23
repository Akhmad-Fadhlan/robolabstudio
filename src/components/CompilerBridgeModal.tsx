import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Copy,
  Terminal,
  Download,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import {
  getLocalBridgeOrigin,
  getLocalBridgePort,
  type BridgeDiagnostics,
} from '../services/webSerialService';
import { RoboLabMark } from './icons/RoboLabLogo';

export interface CompilerBridgeModalProps {
  isOpen: boolean;
  onClose: () => void;
  isOnline: boolean;
  isChecking: boolean;
  onCheckStatus: () => void;
  diagnostics?: BridgeDiagnostics;
  onTestPort?: (port: number) => Promise<boolean>;
  themeMode?: string;
  themeColor?: string;
}

type OSType = 'windows' | 'macos' | 'linux';
type ShellTab = 'powershell' | 'cmd' | 'macos' | 'linux';

const WindowsLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg viewBox="0 0 88 88" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <path
      fill="#0078d4"
      d="M0 12.402l35.689-4.86.016 34.423-35.67.203zm35.67 33.529l.026 34.453-35.67-4.901-.026-29.576zm4.326-39.027l47.989-6.904v41.986l-47.989.373zm47.989 39.569v41.947l-47.989-6.756v-35.253z"
    />
  </svg>
);

const AppleLogo: React.FC<{ className?: string; isLight?: boolean }> = ({
  className = 'w-6 h-6',
  isLight = false,
}) => (
  <svg
    viewBox="0 0 170 170"
    className={className}
    fill={isLight ? '#18181b' : '#f4f4f5'}
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.74 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.16-1.9-14.42-6.08-3.7-3.04-7.6-7.79-11.72-14.24-6.3-9.76-11.2-20.94-14.71-33.55-3.51-12.61-5.26-24.3-5.26-35.08 0-14.44 3.63-26.4 10.88-35.88 7.26-9.48 16.29-14.35 27.08-14.61 5.18 0 11.14 1.48 17.86 4.43 6.73 2.94 11.01 4.47 12.85 4.58 1.5 0 6.05-1.64 13.64-4.93 7.59-3.29 13.79-4.7 18.6-4.22 13.71.74 24.39 5.86 32.05 15.37-12.04 7.28-17.96 17.29-17.74 30.04.22 10.05 4.09 18.52 11.61 25.42 7.53 6.9 16.48 10.78 26.85 11.63-2.19 6.5-4.66 12.68-7.41 18.54zm-30.82-108.57c0 6.38-2.34 12.43-7.03 18.15-4.68 5.72-10.42 9.5-17.22 11.35-.38-1.52-.57-3.05-.57-4.57 0-6.14 2.4-12.24 7.19-18.3 4.8-6.06 10.71-9.79 17.74-11.19.11 1.53.17 3.05.17 4.56z" />
  </svg>
);

const LinuxTuxLogo: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => {
  const [imgError, setImgError] = useState(false);
  if (!imgError) {
    return (
      <img
        src="/tux.svg"
        alt="Linux"
        className={`${className} object-contain`}
        onError={() => setImgError(true)}
      />
    );
  }
  return (
    <svg viewBox="0 0 340 395" className={className} xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <ellipse cx="105" cy="355" rx="60" ry="24" fill="#f59e0b" />
      <ellipse cx="235" cy="355" rx="60" ry="24" fill="#f59e0b" />
      <path d="M170 30 C120 30, 95 65, 95 125 C95 160, 65 210, 45 270 C25 330, 60 360, 100 360 C130 360, 210 360, 240 360 C280 360, 315 330, 295 270 C275 210, 245 160, 245 125 C245 65, 220 30, 170 30 Z" fill="#18181b" />
      <path d="M170 145 C125 145, 100 185, 100 250 C100 308, 125 348, 170 348 C215 348, 240 308, 240 250 C240 185, 215 145, 170 145 Z" fill="#ffffff" />
      <ellipse cx="148" cy="85" rx="14" ry="20" fill="#ffffff" />
      <ellipse cx="192" cy="85" rx="14" ry="20" fill="#ffffff" />
      <ellipse cx="152" cy="88" rx="6" ry="9" fill="#18181b" />
      <ellipse cx="188" cy="88" rx="6" ry="9" fill="#18181b" />
      <path d="M140 108 C155 100, 185 100, 200 108 C210 120, 185 138, 170 138 C155 138, 130 120, 140 108 Z" fill="#f59e0b" />
    </svg>
  );
};

export const CompilerBridgeModal: React.FC<CompilerBridgeModalProps> = ({
  isOpen,
  onClose,
  isOnline,
  isChecking,
  onCheckStatus,
  diagnostics,
  onTestPort,
  themeMode = 'dark',
}) => {
  const isLight = themeMode === 'light';
  const [detectedOS, setDetectedOS] = useState<OSType>('windows');
  const [shellTab, setShellTab] = useState<ShellTab>('powershell');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [customPortInput, setCustomPortInput] = useState(() => String(getLocalBridgePort()));
  const [portTestMessage, setPortTestMessage] = useState<string | null>(null);

  useEffect(() => {
    const userAgent = window.navigator.userAgent || '';
    const platform = window.navigator.platform || '';
    if (/Mac|iPhone|iPod|iPad/i.test(userAgent) || /Mac/i.test(platform)) {
      setDetectedOS('macos');
      setShellTab('macos');
    } else if (/Linux/i.test(userAgent) || /Linux/i.test(platform)) {
      setDetectedOS('linux');
      setShellTab('linux');
    } else {
      setDetectedOS('windows');
      setShellTab('powershell');
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setCustomPortInput(String(diagnostics?.port || getLocalBridgePort()));
    setPortTestMessage(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, diagnostics?.port]);

  if (!isOpen) return null;

  const activePort = diagnostics?.port || getLocalBridgePort();
  const activeHost = diagnostics?.host || '127.0.0.1';
  const dashboardUrl = diagnostics?.origin || getLocalBridgeOrigin() || `http://127.0.0.1:${activePort}`;

  const handleManualPortTest = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPort = Number(customPortInput.trim());
    if (!Number.isInteger(parsedPort) || parsedPort < 1024 || parsedPort > 65535) {
      setPortTestMessage('Masukkan nomor port valid antara 1024–65535 (standar: 3001).');
      return;
    }
    setPortTestMessage(null);
    if (onTestPort) {
      const ok = await onTestPort(parsedPort);
      const actualPort = getLocalBridgePort();
      if (ok) {
        setCustomPortInput(String(actualPort));
      }
      setPortTestMessage(
        ok
          ? actualPort !== parsedPort
            ? `Compiler Bridge ditemukan aktif di port ${actualPort} (bukan ${parsedPort}) — otomatis terhubung!`
            : `Berhasil terhubung ke port ${actualPort}!`
          : `Belum merespons di port ${parsedPort} maupun port standar 3001–3010. Cek izin Apps on device / Local Network Access browser atau pastikan bridge berjalan.`
      );
    } else {
      onCheckStatus();
    }
  };

  const siteOrigin =
    typeof window !== 'undefined' && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'https://robolabstudios.vercel.app';

  const bridgeRelease = '1.5.3';

  const commands: Record<ShellTab, { label: string; hint: string; cmd: string }> = {
    powershell: {
      label: 'PowerShell',
      hint: 'Tempel di PowerShell atau Windows Terminal (otomatis memperbarui ke v1.5.3):',
      cmd: `foreach($p in 3001..3010){try{irm "http://127.0.0.1:$p/api/shutdown" -Method Post -TimeoutSec 1|Out-Null}catch{}}; $d="$env:LOCALAPPDATA\\RoboLabCompilerBridge"; $z="$env:TEMP\\robolab-bridge.zip"; mkdir $d -Force|Out-Null; curl.exe -fsSL "${siteOrigin}/downloads/RoboLab-Compiler-Bridge-Windows.zip?v=${bridgeRelease}" -o $z; tar.exe -xf $z -C $d; rm $z -Force; & "$d\\install-bridge.bat"`,
    },
    cmd: {
      label: 'Command Prompt',
      hint: 'Tempel di Command Prompt (CMD) Windows 10/11 (otomatis memperbarui ke v1.5.3):',
      cmd: `(if exist "%LOCALAPPDATA%\\RoboLabCompilerBridge\\stop-bridge.bat" call "%LOCALAPPDATA%\\RoboLabCompilerBridge\\stop-bridge.bat" --quiet) & mkdir "%LOCALAPPDATA%\\RoboLabCompilerBridge" 2>nul & curl -fsSL "${siteOrigin}/downloads/RoboLab-Compiler-Bridge-Windows.zip?v=${bridgeRelease}" -o "%TEMP%\\robolab-bridge.zip" && tar -xf "%TEMP%\\robolab-bridge.zip" -C "%LOCALAPPDATA%\\RoboLabCompilerBridge" && del /q "%TEMP%\\robolab-bridge.zip" && call "%LOCALAPPDATA%\\RoboLabCompilerBridge\\install-bridge.bat"`,
    },
    macos: {
      label: 'macOS',
      hint: 'Tempel di Terminal macOS (otomatis memperbarui ke v1.5.3):',
      cmd: `for p in {3001..3010}; do curl -s -X POST "http://127.0.0.1:$p/api/shutdown" >/dev/null 2>&1 || true; done; pkill -f "compile-server.cjs" 2>/dev/null || true; rm -rf /tmp/robolab-bridge-mac ~/RoboLabBridge && curl -fsSL "${siteOrigin}/downloads/RoboLab-Compiler-Bridge-macOS.zip?v=${bridgeRelease}" -o /tmp/robolab-bridge.zip && unzip -oq /tmp/robolab-bridge.zip -d /tmp/robolab-bridge-mac && rm -f /tmp/robolab-bridge.zip && bash "/tmp/robolab-bridge-mac/RoboLab-Compiler-Bridge-macOS/Install RoboLab Bridge.command" --auto && rm -rf /tmp/robolab-bridge-mac`,
    },
    linux: {
      label: 'Linux',
      hint: 'Tempel di Terminal Linux:',
      cmd: `pkill -f "compile-server.cjs" 2>/dev/null || true; rm -rf /tmp/robolab-bridge-linux && mkdir -p /tmp/robolab-bridge-linux && curl -fsSL "${siteOrigin}/downloads/RoboLab-Compiler-Bridge-Linux.tar.gz?v=${bridgeRelease}" | tar -xz --strip-components=1 -C /tmp/robolab-bridge-linux && bash /tmp/robolab-bridge-linux/install.sh && rm -rf /tmp/robolab-bridge-linux`,
    },
  };

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(id);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const surfaceBg = isLight ? 'bg-white text-zinc-900 border-zinc-200' : 'bg-[#12141a] text-zinc-100 border-zinc-800';
  const subtleBg = isLight ? 'bg-zinc-50 border-zinc-200' : 'bg-[#171a22] border-zinc-800/90';
  const mutedText = isLight ? 'text-zinc-500' : 'text-zinc-400';
  const secondaryText = isLight ? 'text-zinc-600' : 'text-zinc-300';

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center z-[99999] p-3 sm:p-5 select-none ${
        isLight ? 'bg-zinc-950/35 backdrop-blur-[2px]' : 'bg-black/70 backdrop-blur-[2px]'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="compiler-bridge-title"
        className={`w-full max-w-[900px] rounded-2xl flex flex-col shadow-2xl overflow-hidden max-h-[92vh] border ${surfaceBg}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b ${
            isLight ? 'border-zinc-200' : 'border-zinc-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <RoboLabMark badge theme={isLight ? 'light' : 'dark'} className="w-9 h-9 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3
                  id="compiler-bridge-title"
                  className={`text-[15px] font-semibold tracking-tight ${
                    isLight ? 'text-zinc-900' : 'text-zinc-50'
                  }`}
                >
                  RoboLab Compiler Bridge
                </h3>
                <span
                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono border ${
                    isLight
                      ? 'bg-zinc-100 text-zinc-600 border-zinc-200'
                      : 'bg-zinc-800/80 text-zinc-300 border-zinc-700'
                  }`}
                >
                  v1.5.3
                </span>
              </div>
              <p className={`text-xs truncate ${mutedText}`}>
                Kompilasi dan unggah firmware Arduino, ESP32, serta ESP8266 langsung dari komputer Anda
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition cursor-pointer shrink-0 ${
              isLight
                ? 'text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100'
                : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800'
            }`}
            title="Tutup (Esc)"
            aria-label="Tutup jendela"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* Connection Status Bar */}
          <div
            className={`rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              isOnline
                ? isLight
                  ? 'bg-emerald-50/70 border-emerald-200'
                  : 'bg-emerald-950/30 border-emerald-800/60'
                : subtleBg
            }`}
          >
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <span
                className={`w-2 h-2 rounded-full mt-1.5 sm:mt-0 shrink-0 ${
                  isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-xs font-semibold ${
                      isOnline
                        ? isLight
                          ? 'text-emerald-900'
                          : 'text-emerald-300'
                        : isLight
                        ? 'text-zinc-900'
                        : 'text-zinc-100'
                    }`}
                  >
                    {isOnline ? 'Compiler Bridge Terhubung' : 'Compiler Bridge Belum Aktif'}
                  </span>
                  {isOnline && (
                    <span
                      className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                        isLight
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-emerald-500/15 text-emerald-300'
                      }`}
                    >
                      {activeHost}:{activePort}
                      {diagnostics?.version ? ` · v${diagnostics.version}` : ''}
                    </span>
                  )}
                </div>
                <p className={`text-xs mt-0.5 ${mutedText}`}>
                  {isOnline
                    ? 'RoboLab Studio siap mengompilasi dan mengunggah sketch ke board melalui perangkat lokal.'
                    : 'Pasang atau jalankan layanan bridge di bawah. Status akan berubah menjadi terhubung secara otomatis.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isOnline && (
                <a
                  href={dashboardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-zinc-50 text-zinc-800 border-zinc-300'
                      : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-100 border-zinc-700'
                  }`}
                >
                  <span>Dashboard Lokal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <button
                type="button"
                disabled={isChecking}
                onClick={onCheckStatus}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-zinc-50 text-zinc-800 border-zinc-300'
                    : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
                <span>{isChecking ? 'Memeriksa…' : 'Cek Status'}</span>
              </button>
            </div>
          </div>

          {/* Outdated Bridge Version Upgrade Notice (e.g. v1.5.0/v1.5.1 missing ESP8266/ESP32 auto-URLs) */}
          {isOnline && diagnostics?.version && (() => {
            const parts = String(diagnostics.version).split('.').map(n => parseInt(n, 10) || 0);
            const [maj = 0, min = 0, pat = 0] = parts;
            return maj < 1 || (maj === 1 && (min < 5 || (min === 5 && pat < 3)));
          })() && (
            <div
              className={`rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs ${
                isLight
                  ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                  : 'bg-amber-950/35 border-amber-700/60 text-amber-100'
              }`}
            >
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">
                  Compiler Bridge versi lama terdeteksi (v{diagnostics.version}) — perbarui ke v1.5.3
                </div>
                <p className={isLight ? 'text-amber-900/90' : 'text-amber-200/85'}>
                  Versi lama belum menyertakan URL indeks otomatis untuk board ESP8266 &amp; ESP32. Unduh dan jalankan ulang installer terbaru di bawah (atau gunakan menu <strong>Perbaiki ESP8266</strong>) agar kompilasi NodeMCU/ESP32 berjalan otomatis.
                </p>
              </div>
            </div>
          )}

          <details className={`rounded-xl border p-4 text-sm ${subtleBg}`}>
            <summary className="cursor-pointer font-semibold">Perbaiki ESP8266</summary>
            <p className="my-2">Jika muncul “Platform esp8266:esp8266 not found”, tutup Bridge dan pastikan internet aktif.</p>
            {detectedOS === 'windows' ? <>
              <a className="inline-flex py-2 font-semibold underline" href="/downloads/RoboLab-ESP8266-Repair-1.5.3.zip" download>Unduh perbaikan Windows (.zip)</a>
              <p>Ekstrak semua file, jalankan Perbaiki-ESP8266.cmd, lalu tunggu hasil uji kompilasi. Setelah berhasil, buka kembali Bridge dan klik Verify.</p>
            </> : <>
              <p>Jalankan perintah berikut di Terminal dengan Arduino CLI yang dipakai Bridge, lalu buka kembali Bridge dan klik Verify.</p>
              <pre className="mt-2 overflow-x-auto text-xs">{`arduino-cli core update-index --additional-urls https://arduino.esp8266.com/stable/package_esp8266com_index.json
arduino-cli core install esp8266:esp8266 --additional-urls https://arduino.esp8266.com/stable/package_esp8266com_index.json`}</pre>
            </>}
          </details>

          {/* Diagnostic & Browser Unblock Helper when bridge is offline */}
          {!isOnline && (
            <div
              className={`rounded-xl border px-4 py-3 space-y-2.5 ${
                diagnostics?.suspectedCause === 'permission_denied' ||
                diagnostics?.suspectedCause === 'permission_prompt' ||
                diagnostics?.suspectedCause === 'browser_blocked'
                  ? isLight
                    ? 'bg-amber-50/90 border-amber-300 text-amber-950'
                    : 'bg-amber-950/30 border-amber-700/60 text-amber-100'
                  : subtleBg
              }`}
            >
              <div className="flex items-start gap-2.5">
                {diagnostics?.suspectedCause === 'permission_denied' ||
                diagnostics?.suspectedCause === 'permission_prompt' ||
                diagnostics?.suspectedCause === 'browser_blocked' ? (
                  <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                )}
                <div className="text-xs space-y-1 min-w-0 flex-1">
                  <div className="font-semibold">
                    {diagnostics?.suspectedCause === 'permission_denied'
                      ? 'Browser memblokir izin Apps on device / Local Network Access'
                      : diagnostics?.suspectedCause === 'permission_prompt'
                      ? 'Browser menunggu izin Apps on device / Local Network Access'
                      : diagnostics?.browserHint === 'brave_shields'
                      ? 'Brave Shields mungkin memblokir koneksi ke 127.0.0.1 / localhost'
                      : diagnostics?.browserHint === 'safari_mixed'
                      ? 'Safari membatasi akses dari HTTPS ke localhost'
                      : 'Compiler v1.5.3 sudah aktif di laptop tetapi belum terbaca di web?'}
                  </div>
                  <p className={`leading-relaxed ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
                    {diagnostics?.suspectedCause === 'permission_denied'
                      ? 'Klik ikon pengaturan (di sebelah kiri alamat URL browser) → Site Settings → aktifkan "Apps on device" atau "Local network access / Akses jaringan lokal" → klik Cek Status.'
                      : diagnostics?.suspectedCause === 'permission_prompt'
                      ? 'Klik tombol "Cek Status" atau "Uji Port" di bawah, lalu pilih Izinkan (Allow) saat popup izin Apps on device / Local network access muncul di browser.'
                      : diagnostics?.browserHint === 'brave_shields'
                      ? 'Klik ikon singa Brave di kanan alamat URL → matikan Brave Shields khusus untuk situs RoboLab ini, lalu klik Cek Status.'
                      : diagnostics?.browserHint === 'safari_mixed'
                      ? 'Untuk pengalaman terbaik dengan USB & Compiler Lokal, buka RoboLab Studio di Google Chrome atau Microsoft Edge.'
                      : 'Di Chrome / Edge terbaru, klik "Cek Status" atau "Uji Port" lalu pilih Izinkan (Allow) pada popup Apps on device / Local Network Access. Jika tetap tidak terbaca, klik ikon pengaturan di kiri URL → Site Settings → ubah "Apps on device" / "Local network access" ke Allow, dan pastikan tidak diblokir Brave Shields / ad-blocker.'}
                  </p>
                </div>
              </div>

              <form onSubmit={handleManualPortTest} className="flex flex-wrap items-center gap-2 pt-1">
                <label className={`text-[11px] font-medium ${mutedText}`} htmlFor="robolab-bridge-port-input">
                  Port Bridge:
                </label>
                <input
                  id="robolab-bridge-port-input"
                  type="number"
                  min={1024}
                  max={65535}
                  value={customPortInput}
                  onChange={(e) => setCustomPortInput(e.target.value)}
                  className={`w-24 px-2.5 py-1 rounded-lg border text-xs font-mono outline-none ${
                    isLight
                      ? 'bg-white border-zinc-300 text-zinc-900'
                      : 'bg-zinc-900 border-zinc-700 text-zinc-100'
                  }`}
                />
                <button
                  type="submit"
                  disabled={isChecking}
                  className="px-3 py-1 rounded-lg text-xs font-semibold text-white cursor-pointer transition hover:opacity-95 disabled:opacity-50"
                  style={{ background: 'var(--accent-gradient, #2563eb)' }}
                >
                  {isChecking ? 'Menguji…' : 'Uji Port'}
                </button>
                <a
                  href={`http://127.0.0.1:${customPortInput || activePort}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`text-[11px] underline ml-auto ${isLight ? 'text-zinc-600 hover:text-zinc-900' : 'text-zinc-400 hover:text-zinc-200'}`}
                >
                  Buka dashboard 127.0.0.1:{customPortInput || activePort}
                </a>
              </form>
              {portTestMessage && (
                <p className={`text-[11px] font-medium ${isLight ? 'text-zinc-700' : 'text-zinc-300'}`}>
                  {portTestMessage}
                </p>
              )}
            </div>
          )}

          {/* 3 Platform Download Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* Windows */}
            <div
              className={`rounded-xl p-4 border flex flex-col justify-between transition ${
                detectedOS === 'windows'
                  ? isLight
                    ? 'bg-white border-blue-600/70 ring-1 ring-blue-600/20'
                    : 'bg-[#171b24] border-blue-500/70 ring-1 ring-blue-500/20'
                  : subtleBg
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                        isLight ? 'bg-white border-zinc-200' : 'bg-zinc-900 border-zinc-800'
                      }`}
                    >
                      <WindowsLogo className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className={`text-sm font-semibold ${isLight ? 'text-zinc-900' : 'text-zinc-100'}`}>
                        Windows
                      </h4>
                      <p className={`text-[11px] ${mutedText}`}>Windows 10 / 11 (64-bit)</p>
                    </div>
                  </div>
                  {detectedOS === 'windows' && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                        isLight
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                      }`}
                    >
                      Sistem Anda
                    </span>
                  )}
                </div>

                <ul className={`space-y-1.5 text-xs mb-4 ${secondaryText}`}>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Installer standar dengan pintasan Start Menu &amp; Desktop</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Termasuk Arduino CLI, pustaka C++, dan driver CH340/CP2102</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Berjalan di ruang pengguna tanpa hak Administrator</span>
                  </li>
                </ul>
              </div>

              <div className={`space-y-2 pt-3 border-t ${isLight ? 'border-zinc-200' : 'border-zinc-800'}`}>
                <a
                  href={`/downloads/RoboLab-Compiler-Bridge-Setup.exe?v=${bridgeRelease}`}
                  download="RoboLab-Compiler-Bridge-Setup.exe"
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-white font-semibold text-xs transition cursor-pointer hover:opacity-95 shadow-sm"
                  style={{ background: 'var(--accent-gradient, #2563eb)' }}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Installer (.exe)</span>
                </a>
              </div>
            </div>

            {/* macOS */}
            <div
              className={`rounded-xl p-4 border flex flex-col justify-between transition ${
                detectedOS === 'macos'
                  ? isLight
                    ? 'bg-white border-blue-600/70 ring-1 ring-blue-600/20'
                    : 'bg-[#171b24] border-blue-500/70 ring-1 ring-blue-500/20'
                  : subtleBg
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                        isLight ? 'bg-white border-zinc-200' : 'bg-zinc-900 border-zinc-800'
                      }`}
                    >
                      <AppleLogo className="w-5 h-5" isLight={isLight} />
                    </div>
                    <div>
                      <h4 className={`text-sm font-semibold ${isLight ? 'text-zinc-900' : 'text-zinc-100'}`}>
                        macOS
                      </h4>
                      <p className={`text-[11px] ${mutedText}`}>Apple Silicon &amp; Intel</p>
                    </div>
                  </div>
                  {detectedOS === 'macos' && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                        isLight
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                      }`}
                    >
                      Sistem Anda
                    </span>
                  )}
                </div>

                <ul className={`space-y-1.5 text-xs mb-4 ${secondaryText}`}>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Kompatibel dengan chip M1–M4 dan Mac Intel</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Pasang &amp; jalankan langsung melalui 1 perintah di Terminal</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Otomatis menyiapkan Arduino CLI saat pertama dijalankan</span>
                  </li>
                </ul>
              </div>

              <div className={`space-y-2 pt-3 border-t ${isLight ? 'border-zinc-200' : 'border-zinc-800'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setShellTab('macos');
                    handleCopy(commands.macos.cmd, 'card-macos');
                  }}
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs transition cursor-pointer"
                >
                  {copiedKey === 'card-macos' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-200" />
                  ) : (
                    <Terminal className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === 'card-macos' ? 'Perintah Tersalin' : 'Salin Perintah Terminal'}</span>
                </button>
              </div>
            </div>

            {/* Linux */}
            <div
              className={`rounded-xl p-4 border flex flex-col justify-between transition ${
                detectedOS === 'linux'
                  ? isLight
                    ? 'bg-white border-blue-600/70 ring-1 ring-blue-600/20'
                    : 'bg-[#171b24] border-blue-500/70 ring-1 ring-blue-500/20'
                  : subtleBg
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center border shrink-0 ${
                        isLight ? 'bg-white border-zinc-200' : 'bg-zinc-900 border-zinc-800'
                      }`}
                    >
                      <LinuxTuxLogo className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className={`text-sm font-semibold ${isLight ? 'text-zinc-900' : 'text-zinc-100'}`}>
                        Linux
                      </h4>
                      <p className={`text-[11px] ${mutedText}`}>Ubuntu, Debian, Fedora, Arch</p>
                    </div>
                  </div>
                  {detectedOS === 'linux' && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-medium border ${
                        isLight
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
                      }`}
                    >
                      Sistem Anda
                    </span>
                  )}
                </div>

                <ul className={`space-y-1.5 text-xs mb-4 ${secondaryText}`}>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Mendukung arsitektur x86_64 dan ARM (Raspberry Pi)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Dilengkapi skrip pengaturan izin USB (<code className="font-mono text-[11px]">dialout</code>)</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="mt-1.5 w-1 h-1 rounded-full bg-current opacity-60 shrink-0" />
                    <span>Launcher menu aplikasi (<code className="font-mono text-[11px]">.desktop</code>) via <code className="font-mono text-[11px]">install-bridge.sh</code></span>
                  </li>
                </ul>
              </div>

              <div className={`space-y-2 pt-3 border-t ${isLight ? 'border-zinc-200' : 'border-zinc-800'}`}>
                <a
                  href={`/downloads/RoboLab-Compiler-Bridge-Linux.tar.gz?v=${bridgeRelease}`}
                  download="RoboLab-Compiler-Bridge-Linux.tar.gz"
                  className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Unduh Paket Linux (.tar.gz)</span>
                </a>
              </div>
            </div>
          </div>

          {/* Terminal Quick Install */}
          <div className={`rounded-xl border overflow-hidden ${subtleBg}`}>
            <div
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 border-b ${
                isLight ? 'border-zinc-200 bg-zinc-100/70' : 'border-zinc-800 bg-zinc-900/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <Terminal className={`w-3.5 h-3.5 ${mutedText}`} />
                <span className={`text-xs font-semibold ${isLight ? 'text-zinc-800' : 'text-zinc-200'}`}>
                  Jalankan Langsung via Terminal
                </span>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {(['powershell', 'cmd', 'macos', 'linux'] as ShellTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setShellTab(tab)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                      shellTab === tab
                        ? isLight
                          ? 'bg-white text-zinc-900 shadow-xs border border-zinc-200'
                          : 'bg-zinc-800 text-zinc-100 border border-zinc-700'
                        : isLight
                        ? 'text-zinc-600 hover:text-zinc-900'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {commands[tab].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className={mutedText}>{commands[shellTab].hint}</span>
                <button
                  type="button"
                  onClick={() => handleCopy(commands[shellTab].cmd, `term-${shellTab}`)}
                  className={`inline-flex items-center gap-1 text-xs font-medium transition cursor-pointer shrink-0 ${
                    isLight ? 'text-blue-600 hover:text-blue-700' : 'text-blue-400 hover:text-blue-300'
                  }`}
                >
                  {copiedKey === `term-${shellTab}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedKey === `term-${shellTab}` ? 'Tersalin' : 'Salin'}</span>
                </button>
              </div>

              <div
                className={`rounded-lg border px-3 py-2.5 font-mono text-[11.5px] leading-relaxed overflow-x-auto select-all ${
                  isLight
                    ? 'bg-zinc-900 text-zinc-100 border-zinc-800'
                    : 'bg-[#0b0d12] text-zinc-200 border-zinc-800'
                }`}
              >
                <code className="whitespace-nowrap">{commands[shellTab].cmd}</code>
              </div>
            </div>
          </div>

          {/* Collapsible Notes */}
          <div className={`rounded-xl border ${isLight ? 'border-zinc-200' : 'border-zinc-800'}`}>
            <button
              type="button"
              onClick={() => setShowNotes((v) => !v)}
              className={`w-full flex items-center justify-between px-4 py-2.5 text-xs font-medium cursor-pointer transition ${
                isLight ? 'text-zinc-700 hover:bg-zinc-50' : 'text-zinc-300 hover:bg-zinc-900/50'
              }`}
            >
              <span>Panduan singkat &amp; persyaratan sistem</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform ${showNotes ? 'rotate-180' : ''} ${mutedText}`}
              />
            </button>
            {showNotes && (
              <div
                className={`px-4 pb-3.5 pt-1 text-xs space-y-1.5 border-t ${
                  isLight ? 'border-zinc-200 text-zinc-600' : 'border-zinc-800 text-zinc-400'
                }`}
              >
                <p>
                  • Memerlukan <b>Node.js LTS</b> (tersedia di <span className="font-mono">nodejs.org</span>; di Windows dapat terpasang otomatis melalui <span className="font-mono">winget</span>).
                </p>
                <p>
                  • Saat bridge berjalan, halaman dashboard status terbuka di <span className="font-mono">http://127.0.0.1:3001</span> (otomatis beralih ke port 3002–3010 bila 3001 sedang dipakai).
                </p>
                <p>
                  • Bila browser meminta izin akses perangkat/jaringan lokal, pilih <b>Izinkan (Allow)</b> agar status koneksi di website langsung aktif.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 py-3 border-t ${
            isLight ? 'border-zinc-200 bg-zinc-50/70' : 'border-zinc-800 bg-[#0f1117]'
          }`}
        >
          <span className={`text-[11px] ${mutedText}`}>
            Loopback lokal · Port 3001–3010
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`px-4 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer border ${
              isLight
                ? 'bg-white hover:bg-zinc-100 text-zinc-800 border-zinc-300'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border-zinc-700'
            }`}
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Loader2,
  Plug,
  Power,
  Radio,
  RotateCcw,
  Upload,
  Usb,
  Zap,
} from 'lucide-react';
import {
  getDefaultLedPin,
  getDefaultServoPin,
  isMicroPythonNativeBoard,
  sharedLiveController,
  supportsMicroPythonMode,
  type LiveStatusSnapshot,
} from '../services/liveModeService';
import { isWebSerialSupported } from '../services/webSerialService';

export interface LiveModeBarProps {
  board: string;
  port?: string;
  bridgeOnline?: boolean;
  isLight: boolean;
  autoTrigger: boolean;
  setAutoTrigger: (v: boolean) => void;
  onActiveChange: (active: boolean) => void;
  onPortSelected?: (port: string) => void;
}

export const LiveModeBar: React.FC<LiveModeBarProps> = ({
  board,
  port = 'none',
  bridgeOnline = false,
  isLight,
  autoTrigger,
  setAutoTrigger,
  onActiveChange,
  onPortSelected,
}) => {
  const [open, setOpen] = useState(false);
  const [snap, setSnap] = useState<LiveStatusSnapshot>(() => sharedLiveController.getSnapshot());
  const [preferredMode, setPreferredMode] = useState<'bridge-live' | 'micropython'>(() =>
    isMicroPythonNativeBoard(board) ? 'micropython' : 'bridge-live'
  );
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return sharedLiveController.subscribe((next) => {
      setSnap(next);
      onActiveChange(next.connected);
    });
  }, [onActiveChange]);

  useEffect(() => {
    if (isMicroPythonNativeBoard(board)) {
      setPreferredMode('micropython');
    } else if (!supportsMicroPythonMode(board)) {
      setPreferredMode('bridge-live');
    }
  }, [board]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onOutside);
    return () => window.removeEventListener('mousedown', onOutside);
  }, [open]);

  const ledPin = getDefaultLedPin(board);
  const servoPin = getDefaultServoPin(board);
  const canMicroPython = supportsMicroPythonMode(board);
  const isMicrobit = isMicroPythonNativeBoard(board);
  const hasComPort = Boolean(port && port !== 'none' && !port.startsWith('WebUSB'));
  const webSerialOk = isWebSerialSupported();

  const handleConnect = async () => {
    if (preferredMode === 'micropython' || isMicrobit) {
      await sharedLiveController.connectViaWebSerial(board, 'micropython-repl');
      return;
    }
    if (bridgeOnline && hasComPort) {
      await sharedLiveController.connectViaBridge(port, board);
    } else if (webSerialOk) {
      await sharedLiveController.connectViaWebSerial(board, 'live-firmware');
    } else if (bridgeOnline) {
      await sharedLiveController.connectViaBridge('', board);
    }
  };

  const handleFlashLive = async () => {
    await sharedLiveController.flashLiveFirmwareAndConnect({
      board,
      port,
      bridgeOnline,
      onPortSelected,
    });
  };

  const sensorEntries = Object.entries(snap.sensorValues).slice(-4);

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`rounded-full px-3 py-1 text-xs font-bold border transition flex items-center gap-1.5 cursor-pointer shadow-sm ${
          snap.connected
            ? isLight
              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
            : snap.connecting || snap.flashing
            ? isLight
              ? 'bg-amber-50 text-amber-700 border-amber-300'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
            : isLight
            ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            : 'bg-slate-800/80 text-slate-200 border-slate-700 hover:bg-slate-700/80'
        }`}
        title="Kontrol LED & Servo secara langsung dari blok tanpa upload ulang"
      >
        {snap.connecting || snap.flashing ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <Radio className={`w-3 h-3 ${snap.connected ? 'text-emerald-500 animate-pulse' : ''}`} />
        )}
        <span>{snap.connected ? 'Live Aktif' : snap.flashing ? 'Memasang…' : 'Live Mode'}</span>
      </button>

      {open && (
        <div
          className={`absolute right-0 top-[calc(100%+8px)] w-[330px] rounded-2xl border p-4 shadow-2xl z-50 space-y-3.5 ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-[#121722] border-slate-700/90 text-slate-100'
          }`}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-500" />
                <span className="text-[13.5px] font-bold tracking-tight">Live Mode Hardware</span>
              </div>
              <p className={`text-[11.5px] mt-0.5 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Klik, ubah, atau seret blok — LED &amp; servo langsung merespons tanpa upload ulang.
              </p>
            </div>
            <span
              className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                snap.connected
                  ? isLight
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : isLight
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {snap.connected ? 'Terhubung' : 'Offline'}
            </span>
          </div>

          {/* Mode Switcher */}
          {!isMicrobit && canMicroPython && !snap.connected && (
            <div
              className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${
                isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-slate-800'
              }`}
            >
              <button
                type="button"
                onClick={() => setPreferredMode('bridge-live')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  preferredMode === 'bridge-live'
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'bg-slate-800 text-white'
                    : isLight
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                Firmware Live (C++)
              </button>
              <button
                type="button"
                onClick={() => setPreferredMode('micropython')}
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  preferredMode === 'micropython'
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'bg-slate-800 text-white'
                    : isLight
                    ? 'text-slate-500'
                    : 'text-slate-400'
                }`}
              >
                MicroPython REPL
              </button>
            </div>
          )}

          {/* Connection info */}
          <div
            className={`rounded-xl border px-3 py-2 text-[11.5px] flex items-center justify-between gap-2 ${
              isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-900/70 border-slate-800 text-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Usb className="w-3.5 h-3.5 shrink-0 opacity-70" />
              <span className="truncate font-medium">
                {snap.connected
                  ? `${snap.transport === 'bridge' ? 'Bridge' : snap.transport === 'micropython-repl' ? 'MP REPL' : 'Web Serial'} · ${snap.portLabel}`
                  : bridgeOnline && preferredMode !== 'micropython'
                  ? `Bridge siap (${hasComPort ? port : 'auto COM'})`
                  : webSerialOk
                  ? `Web Serial siap · ${board}`
                  : 'Nyalakan Bridge / pakai Chrome'}
              </span>
            </div>
            {snap.connected && snap.firmwareVerified && (
              <span className="text-[10px] font-bold text-emerald-500 shrink-0">OK</span>
            )}
          </div>

          {/* Actions when disconnected */}
          {!snap.connected ? (
            <div className="space-y-2">
              <button
                type="button"
                disabled={snap.connecting || snap.flashing}
                onClick={handleConnect}
                className="w-full h-9 rounded-xl text-[12px] font-bold text-white flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
                style={{ background: 'var(--accent-primary, #2563eb)' }}
              >
                {snap.connecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plug className="w-3.5 h-3.5" />}
                <span>
                  {snap.connecting
                    ? 'Menghubungkan…'
                    : preferredMode === 'micropython' || isMicrobit
                    ? 'Hubungkan MicroPython REPL'
                    : 'Hubungkan Live Mode'}
                </span>
              </button>

              {preferredMode !== 'micropython' && !isMicrobit && (
                <button
                  type="button"
                  disabled={snap.connecting || snap.flashing}
                  onClick={handleFlashLive}
                  className={`w-full h-9 rounded-xl text-[12px] font-semibold border flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50 ${
                    isLight
                      ? 'bg-white border-slate-300 text-slate-800 hover:bg-slate-50'
                      : 'bg-slate-800/80 border-slate-700 text-slate-100 hover:bg-slate-800'
                  }`}
                >
                  {snap.flashing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  <span>{snap.flashing ? 'Memasang Firmware Live…' : 'Pasang Firmware Live (1×)'}</span>
                </button>
              )}

              <p className={`text-[10.5px] leading-relaxed ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {preferredMode === 'micropython' || isMicrobit
                  ? 'Langsung kirim kode MicroPython ke RAM tanpa menulis ulang main.py.'
                  : 'Jika board belum pernah dipasangi Live Mode, klik "Pasang Firmware Live (1×)". Tidak perlu install ulang Compiler Bridge.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Auto-trigger toggle */}
              <label className="flex items-center justify-between gap-2 text-[11.5px] font-medium cursor-pointer">
                <span>Kirim live saat blok diklik / diubah</span>
                <input
                  type="checkbox"
                  checked={autoTrigger}
                  onChange={(e) => setAutoTrigger(e.target.checked)}
                  className="accent-emerald-500 w-4 h-4 cursor-pointer"
                />
              </label>

              {/* Quick Hardware Test Buttons */}
              <div className="space-y-1.5">
                <div className={`text-[10.5px] font-semibold uppercase tracking-wider ${isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                  Uji Cepat (Pin {ledPin} &amp; Servo {servoPin})
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => sharedLiveController.sendCommand({ kind: 'dw', pin: ledPin, value: 1, label: `LED D${ledPin} ON` }, true)}
                    className="h-8 rounded-lg text-[11px] font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer"
                  >
                    LED ON
                  </button>
                  <button
                    type="button"
                    onClick={() => sharedLiveController.sendCommand({ kind: 'dw', pin: ledPin, value: 0, label: `LED D${ledPin} OFF` }, true)}
                    className={`h-8 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      isLight ? 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100' : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    LED OFF
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0, 90, 180].map((angle) => (
                    <button
                      key={angle}
                      type="button"
                      onClick={() =>
                        sharedLiveController.sendCommand(
                          { kind: 'sv', pin: servoPin, angle, label: `Servo(${servoPin}) → ${angle}°` },
                          true
                        )
                      }
                      className={`h-7 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                        isLight ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50' : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
                      }`}
                    >
                      Servo {angle}°
                    </button>
                  ))}
                </div>
              </div>

              {/* Live Sensor Readouts */}
              {sensorEntries.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {sensorEntries.map(([k, v]) => (
                    <span
                      key={k}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-mono border ${
                        isLight ? 'bg-sky-50 border-sky-200 text-sky-800' : 'bg-sky-500/15 border-sky-500/30 text-sky-300'
                      }`}
                    >
                      <Activity className="w-3 h-3" />
                      {k}: <strong>{v}</strong>
                    </span>
                  ))}
                </div>
              )}

              {/* Disconnect / Reset */}
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => sharedLiveController.sendCommand({ kind: 'rst', label: 'Reset Live' }, true)}
                  className={`h-8 px-3 rounded-lg text-[11px] font-semibold border flex items-center gap-1.5 cursor-pointer ${
                    isLight ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50' : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => void sharedLiveController.disconnect()}
                  className="flex-1 h-8 rounded-lg text-[11px] font-bold bg-rose-600 text-white hover:bg-rose-700 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Power className="w-3 h-3" />
                  Putuskan Live
                </button>
              </div>
            </div>
          )}

          {/* Status Footer */}
          {(snap.lastError || snap.lastCommand || snap.lastReply) && (
            <div
              className={`rounded-lg px-2.5 py-1.5 text-[10.5px] font-mono break-words border ${
                snap.lastError
                  ? isLight
                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-600'
                  : 'bg-slate-900 border-slate-800 text-slate-400'
              }`}
            >
              {snap.lastError || `${snap.lastCommand ? `→ ${snap.lastCommand}` : ''}${snap.lastCommand && snap.lastReply ? ' · ' : ''}${snap.lastReply || ''}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

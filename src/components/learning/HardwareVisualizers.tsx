// src/components/learning/HardwareVisualizers.tsx
// Visualizer interaktif untuk materi pembelajaran hardware Arduino (Tema Light & Dark native)

import React, { useState, useEffect } from 'react';
import {
  Cpu,
  Zap,
  Activity,
  Radio,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Send,
  Sliders,
  BellRing,
} from 'lucide-react';

interface VisualizerProps {
  themeMode?: 'light' | 'dark';
}

const cardShell = (isLight: boolean) =>
  isLight
    ? 'bg-slate-50/80 border-slate-200/90 text-slate-800'
    : 'bg-slate-900/60 border-slate-800 text-slate-200';

const innerPanel = (isLight: boolean) =>
  isLight
    ? 'bg-white border-slate-200 text-slate-800'
    : 'bg-[#090d16] border-slate-800 text-slate-200';

// ==========================================
// 1. PINOUT INTERACTIVE VISUALIZER
// ==========================================
export const ArduinoPinoutVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [selectedPin, setSelectedPin] = useState<string>('D13');

  const pinsData: Record<
    string,
    { label: string; type: string; features: string[]; desc: string; voltage: string; maxCurrent: string }
  > = {
    D13: {
      label: 'Pin D13 (LED Bawaan)',
      type: 'Digital I/O & SPI Clock',
      features: ['LED Onboard "L"', 'SPI SCK'],
      desc: 'Terhubung langsung ke lampu LED kecil bertanda "L" di papan Arduino Uno. Paling aman untuk latihan pertama.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D12: {
      label: 'Pin D12 (MISO)',
      type: 'Digital I/O & SPI',
      features: ['Digital I/O', 'SPI MISO'],
      desc: 'Pin digital serbaguna dan jalur penerima data (MISO) untuk modul SPI seperti kartu SD atau RFID.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D11: {
      label: 'Pin ~D11 (PWM / MOSI)',
      type: 'Digital I/O, PWM & SPI',
      features: ['PWM ~ (490 Hz)', 'SPI MOSI'],
      desc: 'Mendukung analogWrite() untuk mengatur kecerahan LED atau kecepatan motor, serta jalur kirim SPI.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D10: {
      label: 'Pin ~D10 (PWM / SS)',
      type: 'Digital I/O, PWM & SPI',
      features: ['PWM ~ (490 Hz)', 'Chip Select (SS)'],
      desc: 'Mendukung sinyal PWM dan biasa dipakai sebagai pemilih perangkat (CS/SS) pada modul SPI.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D9: {
      label: 'Pin ~D9 (PWM)',
      type: 'Digital I/O & PWM',
      features: ['PWM ~ (490 Hz)', 'Favorit Servo'],
      desc: 'Pin PWM yang paling sering digunakan untuk mengendalikan motor servo maupun dimmer LED.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D3: {
      label: 'Pin ~D3 (PWM & Interrupt)',
      type: 'Digital I/O, PWM & INT1',
      features: ['PWM ~', 'Hardware Interrupt 1'],
      desc: 'Mendukung PWM sekaligus interupsi cepat attachInterrupt() untuk tombol atau sensor putaran.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D2: {
      label: 'Pin D2 (Interrupt INT0)',
      type: 'Digital I/O & INT0',
      features: ['Hardware Interrupt 0'],
      desc: 'Pin interupsi eksternal utama. Ideal untuk tombol darurat atau sensor yang harus langsung direspons.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D1: {
      label: 'Pin D1 (TX Serial)',
      type: 'UART Transmit',
      features: ['Kirim Data Serial'],
      desc: 'Dipakai untuk mengirim data ke komputer lewat USB. Hindari memasang sensor di sini saat memakai Serial Monitor.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    D0: {
      label: 'Pin D0 (RX Serial)',
      type: 'UART Receive',
      features: ['Terima Data Serial'],
      desc: 'Dipakai untuk menerima data dari komputer lewat USB. Cabut kabel di pin ini bila proses upload gagal.',
      voltage: '5.0V',
      maxCurrent: '20 mA',
    },
    A0: {
      label: 'Pin A0 (Input Analog)',
      type: 'Analog ADC 10-bit',
      features: ['Rentang 0–1023', 'Bisa jadi Digital D14'],
      desc: 'Membaca tegangan 0–5V secara halus dari potensiometer, sensor cahaya LDR, atau sensor suhu.',
      voltage: '0–5V Analog',
      maxCurrent: 'Input (ADC)',
    },
    A4: {
      label: 'Pin A4 (I2C SDA)',
      type: 'Analog & Data I2C',
      features: ['I2C SDA', 'ADC 10-bit'],
      desc: 'Jalur data I2C untuk menghubungkan layar LCD 16×2 I2C, sensor gerak MPU6050, dan jam RTC.',
      voltage: '5.0V I2C',
      maxCurrent: '20 mA',
    },
    A5: {
      label: 'Pin A5 (I2C SCL)',
      type: 'Analog & Clock I2C',
      features: ['I2C SCL', 'ADC 10-bit'],
      desc: 'Jalur detak (clock) I2C yang menyamakan tempo komunikasi dengan semua modul I2C.',
      voltage: '5.0V I2C',
      maxCurrent: '20 mA',
    },
    '5V': {
      label: 'Pin 5V (Sumber Daya)',
      type: 'Daya DC Teregulasi',
      features: ['Output 5.0V Stabil'],
      desc: 'Menyuplai listrik 5V untuk sensor dan layar LCD. Jangan pernah dihubungkan langsung ke GND (korsleting).',
      voltage: '5.0V DC',
      maxCurrent: '~500 mA (USB)',
    },
    '3.3V': {
      label: 'Pin 3.3V (Daya Rendah)',
      type: 'Daya DC 3.3V',
      features: ['Output 3.3V Stabil'],
      desc: 'Sumber daya khusus untuk sensor sensitif 3.3V. Arus maksimalnya kecil (50 mA), jangan untuk motor.',
      voltage: '3.3V DC',
      maxCurrent: 'Maks 50 mA',
    },
    GND: {
      label: 'Pin GND (Ground 0V)',
      type: 'Referensi 0 Volt',
      features: ['Ground Bersama'],
      desc: 'Jalur kembali arus listrik (0V). Semua komponen dan sumber daya tambahan wajib menyatu di GND.',
      voltage: '0.0V',
      maxCurrent: 'Jalur Kembali',
    },
  };

  const current = pinsData[selectedPin] || pinsData.D13;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Cpu className="w-4 h-4 text-sky-500" />
          <span>Inspektor Pin Arduino Uno</span>
        </span>
        <span
          className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
            isLight
              ? 'bg-sky-50 text-sky-700 border-sky-200'
              : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
          }`}
        >
          ATmega328P
        </span>
      </div>

      <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
        Pilih salah satu nama pin di bawah untuk melihat fungsi dan batas arusnya:
      </p>

      <div className={`flex flex-wrap gap-1.5 p-2.5 rounded-xl border ${cardShell(isLight)}`}>
        {Object.keys(pinsData).map((p) => {
          const active = selectedPin === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => setSelectedPin(p)}
              className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg transition cursor-pointer border ${
                active
                  ? isLight
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-sky-500 text-slate-950 border-sky-400'
                  : isLight
                  ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              {p}
            </button>
          );
        })}
      </div>

      <div className={`p-4 rounded-xl border space-y-3 ${innerPanel(isLight)}`}>
        <div className={`flex items-start justify-between gap-2 pb-2.5 border-b ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
          <div>
            <h4 className={`text-sm font-bold font-mono ${isLight ? 'text-slate-900' : 'text-white'}`}>
              {current.label}
            </h4>
            <span className={`text-xs font-medium ${isLight ? 'text-sky-700' : 'text-sky-400'}`}>
              {current.type}
            </span>
          </div>
          <span
            className={`text-xs font-mono font-bold px-2 py-0.5 rounded-md border ${
              isLight
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            }`}
          >
            {current.voltage}
          </span>
        </div>

        <p className={`text-xs sm:text-[13px] leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
          {current.desc}
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {current.features.map((feat) => (
              <span
                key={feat}
                className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                  isLight
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {feat}
              </span>
            ))}
          </div>
          <span className={`text-xs font-mono ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            Batas aman: <strong className={isLight ? 'text-amber-700' : 'text-amber-400'}>{current.maxCurrent}</strong>
          </span>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 2. DIGITAL OUTPUT & LED RESISTOR SIMULATOR
// ==========================================
export const DigitalOutputVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [pinState, setPinState] = useState<'HIGH' | 'LOW'>('HIGH');
  const [resistance, setResistance] = useState<number>(220);

  const vSupply = pinState === 'HIGH' ? 5.0 : 0.0;
  const vLed = pinState === 'HIGH' ? 2.0 : 0.0;
  const currentMa = pinState === 'HIGH' ? Math.round(((vSupply - vLed) / resistance) * 1000 * 10) / 10 : 0.0;
  const isSafe = currentMa <= 20.0;
  const brightness = pinState === 'HIGH' ? Math.min(1, currentMa / 18) : 0;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Zap className="w-4 h-4 text-amber-500" />
          <span>Lab Digital Output &amp; Resistor LED</span>
        </span>
        <button
          type="button"
          onClick={() => setPinState((prev) => (prev === 'HIGH' ? 'LOW' : 'HIGH'))}
          className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition cursor-pointer border ${
            pinState === 'HIGH'
              ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
              : isLight
              ? 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
              : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
          }`}
        >
          {pinState === 'HIGH' ? 'HIGH (5V)' : 'LOW (0V)'}
        </button>
      </div>

      {/* Real LED asset preview + live glow */}
      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-center gap-4 ${innerPanel(isLight)}`}>
        <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
          {pinState === 'HIGH' && (
            <div
              className="absolute inset-2 rounded-full blur-xl transition-opacity duration-200"
              style={{
                backgroundColor: isSafe ? '#ef4444' : '#f97316',
                opacity: 0.2 + brightness * 0.55,
              }}
            />
          )}
          <img
            src="./led.png"
            alt="LED 5mm"
            className="w-20 h-20 object-contain relative z-10 transition-all duration-200"
            style={{
              filter:
                pinState === 'HIGH'
                  ? `brightness(${1 + brightness * 0.7}) saturate(${1.2 + brightness * 0.5})`
                  : 'brightness(0.65) saturate(0.7)',
            }}
          />
        </div>

        <div className="flex-1 w-full space-y-3">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-mono">
              <span className={isLight ? 'text-slate-600' : 'text-slate-400'}>Nilai Resistor Seri:</span>
              <span className={`font-bold ${isLight ? 'text-amber-700' : 'text-amber-400'}`}>{resistance} Ω</span>
            </div>
            <input
              type="range"
              min={100}
              max={1000}
              step={10}
              value={resistance}
              onChange={(e) => setResistance(Number(e.target.value))}
              className="w-full accent-amber-500 h-1.5 rounded cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono opacity-60">
              <span>100 Ω</span>
              <span>220 Ω (Ideal)</span>
              <span>1000 Ω</span>
            </div>
          </div>

          <div
            className={`p-2.5 rounded-lg border text-xs font-mono flex items-center justify-between ${
              isSafe
                ? isLight
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                  : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
                : isLight
                ? 'bg-rose-50 border-rose-200 text-rose-900'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              {isSafe ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
              <span>{isSafe ? 'Arus aman (< 20 mA)' : 'Arus terlalu besar!'}</span>
            </span>
            <strong>{currentMa} mA</strong>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 3. DIGITAL INPUT & PULL-UP VISUALIZER
// ==========================================
export const DigitalInputVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [mode, setMode] = useState<'INPUT_PULLUP' | 'FLOATING'>('INPUT_PULLUP');
  const [isPressed, setIsPressed] = useState<boolean>(false);
  const [noiseVal, setNoiseVal] = useState<number>(0);

  useEffect(() => {
    if (mode === 'FLOATING' && !isPressed) {
      const interval = setInterval(() => {
        setNoiseVal(Math.random() > 0.5 ? 1 : 0);
      }, 220);
      return () => clearInterval(interval);
    }
  }, [mode, isPressed]);

  const liveState = mode === 'INPUT_PULLUP' ? (isPressed ? 0 : 1) : isPressed ? 1 : noiseVal;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Activity className="w-4 h-4 text-sky-500" />
          <span>Lab Tombol &amp; INPUT_PULLUP</span>
        </span>

        <div className={`inline-flex p-0.5 rounded-lg border ${cardShell(isLight)}`}>
          <button
            type="button"
            onClick={() => setMode('INPUT_PULLUP')}
            className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-md transition cursor-pointer ${
              mode === 'INPUT_PULLUP'
                ? isLight
                  ? 'bg-slate-900 text-white'
                  : 'bg-sky-500 text-slate-950'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            INPUT_PULLUP
          </button>
          <button
            type="button"
            onClick={() => setMode('FLOATING')}
            className={`px-2.5 py-1 text-[11px] font-mono font-bold rounded-md transition cursor-pointer ${
              mode === 'FLOATING'
                ? 'bg-rose-600 text-white'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            Tanpa Resistor
          </button>
        </div>
      </div>

      <div className={`p-4 rounded-xl border flex flex-col sm:flex-row items-center gap-4 ${innerPanel(isLight)}`}>
        <button
          type="button"
          onMouseDown={() => setIsPressed(true)}
          onMouseUp={() => setIsPressed(false)}
          onMouseLeave={() => setIsPressed(false)}
          onTouchStart={() => setIsPressed(true)}
          onTouchEnd={() => setIsPressed(false)}
          className={`w-28 h-28 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-transform select-none cursor-pointer shrink-0 ${
            isPressed
              ? 'scale-95 border-sky-500 bg-sky-500/15'
              : isLight
              ? 'border-slate-200 bg-slate-50 hover:border-slate-300'
              : 'border-slate-700 bg-slate-900 hover:border-slate-600'
          }`}
        >
          <img src="./pushButton.png" alt="Push Button" className="w-14 h-14 object-contain pointer-events-none" />
          <span className="text-[11px] font-bold">{isPressed ? 'Sedang Ditekan' : 'Tekan & Tahan'}</span>
        </button>

        <div className="flex-1 w-full space-y-2.5">
          <div className={`p-3 rounded-lg border flex items-center justify-between font-mono text-xs ${cardShell(isLight)}`}>
            <span className="opacity-75">digitalRead(2):</span>
            <span
              className={`px-2.5 py-0.5 rounded-md font-bold ${
                liveState === 1
                  ? isLight
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-emerald-500/20 text-emerald-300'
                  : isLight
                  ? 'bg-rose-100 text-rose-800'
                  : 'bg-rose-500/20 text-rose-300'
              }`}
            >
              {liveState === 1 ? 'HIGH (1)' : 'LOW (0)'}
            </span>
          </div>

          <p className={`text-xs leading-relaxed ${mode === 'INPUT_PULLUP' ? (isLight ? 'text-emerald-700' : 'text-emerald-400') : isLight ? 'text-rose-700' : 'text-rose-400'}`}>
            {mode === 'INPUT_PULLUP'
              ? 'Stabil (Active-LOW): saat dilepas nilainya pasti HIGH (1), dan saat ditekan berubah menjadi LOW (0).'
              : 'Pin mengambang (Floating): saat tombol dilepas, nilai berubah acak karena gangguan listrik sekitar.'}
          </p>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 4. ADC ANALOG INPUT & VOLTAGE GAUGE
// ==========================================
export const AdcHardwareVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [voltage, setVoltage] = useState<number>(2.5);

  const adcVal = Math.round((voltage / 5.0) * 1023);
  const binary10Bit = adcVal.toString(2).padStart(10, '0');

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Sliders className="w-4 h-4 text-emerald-500" />
          <span>Lab Konversi Analog ke Digital (ADC 10-Bit)</span>
        </span>
        <span className={`text-xs font-mono font-bold ${isLight ? 'text-emerald-700' : 'text-emerald-400'}`}>
          analogRead(A0)
        </span>
      </div>

      <div className={`p-4 rounded-xl border space-y-4 ${innerPanel(isLight)}`}>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-mono">
            <span className="opacity-75">Tegangan Masuk Pin A0:</span>
            <strong className={isLight ? 'text-emerald-700' : 'text-emerald-400'}>{voltage.toFixed(2)} Volt</strong>
          </div>
          <input
            type="range"
            min={0.0}
            max={5.0}
            step={0.05}
            value={voltage}
            onChange={(e) => setVoltage(Number(e.target.value))}
            className="w-full accent-emerald-500 h-1.5 rounded cursor-pointer"
          />
          <div className="flex justify-between text-[11px] font-mono opacity-60">
            <span>0.0V (GND)</span>
            <span>2.5V</span>
            <span>5.0V (VCC)</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 font-mono">
          <div className={`p-3 rounded-lg border ${cardShell(isLight)}`}>
            <span className="text-[11px] opacity-70 block">Nilai ADC (0–1023)</span>
            <div className="text-xl font-bold mt-0.5">{adcVal}</div>
          </div>
          <div className={`p-3 rounded-lg border ${cardShell(isLight)}`}>
            <span className="text-[11px] opacity-70 block">Biner 10-Bit</span>
            <div className={`text-xs font-bold tracking-wider mt-2 ${isLight ? 'text-sky-700' : 'text-sky-300'}`}>
              {binary10Bit}
            </div>
          </div>
        </div>

        <div className={`w-full h-2.5 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
          <div
            className="h-full bg-gradient-to-r from-sky-500 via-emerald-500 to-amber-500 transition-all duration-150"
            style={{ width: `${(adcVal / 1023) * 100}%` }}
          />
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 5. PWM DUTY CYCLE & WAVE OSCILLOSCOPE
// ==========================================
export const PwmHardwareVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [pwmVal, setPwmVal] = useState<number>(128);

  const dutyPct = Math.round((pwmVal / 255) * 100);
  const avgVoltage = Math.round((pwmVal / 255) * 5.0 * 100) / 100;

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Activity className="w-4 h-4 text-purple-500" />
          <span>Lab Gelombang PWM (~D9)</span>
        </span>
        <span className={`text-xs font-mono font-bold ${isLight ? 'text-purple-700' : 'text-purple-400'}`}>
          analogWrite(9, {pwmVal})
        </span>
      </div>

      <div className={`p-4 rounded-xl border space-y-4 ${innerPanel(isLight)}`}>
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-mono">
            <span className="opacity-75">Duty Cycle: {dutyPct}%</span>
            <strong className={isLight ? 'text-purple-700' : 'text-purple-400'}>
              Rata-rata {avgVoltage.toFixed(2)} V
            </strong>
          </div>
          <input
            type="range"
            min={0}
            max={255}
            value={pwmVal}
            onChange={(e) => setPwmVal(Number(e.target.value))}
            className="w-full accent-purple-500 h-1.5 rounded cursor-pointer"
          />
        </div>

        <div className={`p-3 rounded-lg border ${isLight ? 'bg-slate-900 text-slate-200 border-slate-800' : 'bg-slate-950 border-slate-800'}`}>
          <div className="text-[10px] font-mono text-slate-400 flex justify-between mb-1">
            <span>5V (HIGH)</span>
            <span>Frekuensi ~490 Hz</span>
          </div>
          <svg className="w-full h-14 stroke-purple-400 fill-none" viewBox="0 0 300 40">
            {[0, 100, 200].map((offset) => {
              const highWidth = Math.max(2, Math.min(98, (dutyPct / 100) * 100));
              return (
                <path
                  key={offset}
                  d={`M ${offset} 35 L ${offset} 5 L ${offset + highWidth} 5 L ${offset + highWidth} 35 L ${offset + 100} 35`}
                  strokeWidth="2.2"
                />
              );
            })}
          </svg>
          <div className="text-[10px] font-mono text-slate-400 flex justify-between mt-1">
            <span>0V (LOW)</span>
            <span className="text-purple-300">Kecerahan LED: {dutyPct}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// 6. SERIAL UART TELEMETRY VISUALIZER
// ==========================================
export const SerialHardwareVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [baudRate, setBaudRate] = useState<number>(9600);
  const [logs, setLogs] = useState<string[]>([
    '[TX -> PC] Serial dimulai pada 9600 bps',
    '[DATA] Suhu: 27.4 C | Sensor: OK',
  ]);
  const [isBlinking, setIsBlinking] = useState<boolean>(false);

  const handleSendPacket = () => {
    setIsBlinking(true);
    const newLog = `[DATA] Paket #${logs.length + 1} | Suhu: ${(25 + Math.random() * 5).toFixed(1)} C | A0: ${Math.floor(Math.random() * 1023)}`;
    setLogs((prev) => [...prev.slice(-5), newLog]);
    setTimeout(() => setIsBlinking(false), 260);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Radio className="w-4 h-4 text-sky-500" />
          <span>Simulasi Serial Monitor</span>
        </span>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="inline-flex items-center gap-1">
            <span className={`w-2 h-2 rounded-full ${isBlinking ? 'bg-amber-400' : 'bg-slate-500'}`} />
            TX
          </span>
          <select
            value={baudRate}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            className={`rounded-lg border px-2 py-1 text-xs font-mono cursor-pointer ${innerPanel(isLight)}`}
          >
            <option value={9600}>9600 bps</option>
            <option value={115200}>115200 bps</option>
          </select>
        </div>
      </div>

      <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 font-mono text-xs space-y-3">
        <div className="space-y-1.5 min-h-[120px] max-h-[150px] overflow-y-auto text-emerald-400">
          {logs.map((log, i) => (
            <div key={i} className="leading-relaxed">
              {log}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={handleSendPacket}
          className="w-full py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-sans font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Kirim Contoh Data Sensor</span>
        </button>
      </div>
    </div>
  );
};

// ==========================================
// 7. I2C BUS & SCANNER VISUALIZER
// ==========================================
export const I2cBusVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [detectedDevices, setDetectedDevices] = useState<string[]>(['0x27', '0x68']);

  const devicesMap: Record<string, string> = {
    '0x27': 'Layar LCD 16×2 I2C',
    '0x3C': 'Layar OLED SSD1306',
    '0x68': 'Sensor Gerak MPU6050',
  };

  const runScan = () => {
    setIsScanning(true);
    setDetectedDevices([]);
    setTimeout(() => {
      setDetectedDevices(['0x27', '0x3C', '0x68']);
      setIsScanning(false);
    }, 750);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <Cpu className="w-4 h-4 text-teal-500" />
          <span>Pemindai Alamat Bus I2C</span>
        </span>
        <span className="text-xs font-mono opacity-75">SDA (A4) · SCL (A5)</span>
      </div>

      <div className={`p-4 rounded-xl border space-y-3 ${innerPanel(isLight)}`}>
        <div className="space-y-2">
          {detectedDevices.length === 0 ? (
            <div className="text-xs font-mono opacity-70 py-4 text-center">
              Memindai alamat 0x01 sampai 0x7F...
            </div>
          ) : (
            detectedDevices.map((addr) => (
              <div
                key={addr}
                className={`flex items-center justify-between px-3 py-2 rounded-lg border text-xs font-mono ${cardShell(isLight)}`}
              >
                <span className="inline-flex items-center gap-2 font-bold">
                  <span className="w-2 h-2 rounded-full bg-teal-500" />
                  <span>{addr}</span>
                </span>
                <span className="font-sans opacity-80">{devicesMap[addr]}</span>
              </div>
            ))
          )}
        </div>

        <button
          type="button"
          onClick={runScan}
          disabled={isScanning}
          className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Memindai Bus I2C...' : 'Pindai Perangkat I2C'}</span>
        </button>
      </div>
    </div>
  );
};

// ==========================================
// 8. HARDWARE INTERRUPT VISUALIZER
// ==========================================
export const InterruptHardwareVisualizer: React.FC<VisualizerProps> = ({ themeMode = 'dark' }) => {
  const isLight = themeMode === 'light';
  const [pulseCount, setPulseCount] = useState<number>(0);
  const [lastTriggerTime, setLastTriggerTime] = useState<string>('Belum terpicu');
  const [loopProgress, setLoopProgress] = useState<number>(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setLoopProgress((prev) => (prev + 5) % 100);
    }, 150);
    return () => clearInterval(timer);
  }, []);

  const triggerInterrupt = () => {
    setPulseCount((prev) => prev + 1);
    const now = new Date();
    setLastTriggerTime(`${now.getSeconds()}.${String(now.getMilliseconds()).padStart(3, '0')} dtk`);
  };

  return (
    <div className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between">
        <span className={`text-xs font-bold flex items-center gap-1.5 ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>
          <BellRing className="w-4 h-4 text-rose-500" />
          <span>Simulasi Interupsi Hardware (Pin D2)</span>
        </span>
      </div>

      <div className={`p-4 rounded-xl border space-y-3.5 ${innerPanel(isLight)}`}>
        <div className="space-y-1.5 font-mono text-xs">
          <div className="flex justify-between opacity-75">
            <span>loop() sedang menunggu delay(3000)</span>
            <span>{loopProgress}%</span>
          </div>
          <div className={`w-full h-2 rounded-full overflow-hidden ${isLight ? 'bg-slate-200' : 'bg-slate-800'}`}>
            <div className="h-full bg-sky-500 transition-all duration-100" style={{ width: `${loopProgress}%` }} />
          </div>
        </div>

        <button
          type="button"
          onClick={triggerInterrupt}
          className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-500 active:scale-[0.99] text-white font-semibold text-xs transition cursor-pointer"
        >
          Picu Tombol Interupsi D2 (Respons Seketika)
        </button>

        <div className={`p-3 rounded-lg border font-mono text-xs flex items-center justify-between ${cardShell(isLight)}`}>
          <span>volatile pulseCount:</span>
          <div className="text-right">
            <strong className="text-rose-500 text-sm block">{pulseCount} kali</strong>
            <span className="text-[11px] opacity-65">{lastTriggerTime}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

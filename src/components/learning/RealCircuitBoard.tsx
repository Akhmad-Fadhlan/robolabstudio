import { useState } from 'react';
import { Maximize2, Minimize2, Tag, Info, X, Cable } from 'lucide-react';

export type BoardKind = 'uno' | 'esp32';

export type HardwarePartKind =
  | 'led'
  | 'button'
  | 'pot'
  | 'lcd'
  | 'ultrasonic'
  | 'servo'
  | 'motor'
  | 'dht11'
  | 'oled'
  | 'relay'
  | 'mx1508'
  | 'battery'
  | 'lamp'
  | 'inmp441'
  | 'pc-usb'
  | 'wifi-router';

export interface CircuitPartSpec {
  id: string;
  kind: HardwarePartKind;
  x: number;
  y: number;
  scale?: number;
  label?: string;
  color?: string; // e.g., LED color '#ef4444' | '#10b981' | '#38bdf8' | '#a855f7'
  lines?: [string, string]; // LCD / OLED display lines
  active?: boolean;
}

export interface CircuitWireSpec {
  id: string;
  /** Board pin ID (from UNO_PINS or ESP32_PINS), or `${partId}:${pinName}` for part-to-part wires */
  from: string;
  /** Target `${partId}:${pinName}` or board pin ID */
  to: string;
  color: string;
  /** Friendly human-readable label for From terminal */
  fromLabel: string;
  /** Friendly human-readable label for To terminal */
  toLabel: string;
  /** Plain-language explanation for beginners */
  detail: string;
  /** Intermediate routing points (in canvas coordinates) for crisp non-overlapping paths */
  via?: Array<[number, number]>;
  /** Optional inline axial resistor rendered along the wire */
  resistor?: {
    ohms: '220Ω' | '330Ω' | '1kΩ' | '10kΩ';
    x: number;
    y: number;
    orientation?: 'h' | 'v';
  };
  dashed?: boolean;
}

export interface CircuitSpec {
  board: BoardKind;
  boardPos: { x: number; y: number };
  viewBox: { width: number; height: number };
  title: string;
  subtitle: string;
  /** Optional pins highlighted on the board even without external wires (e.g. D13 onboard LED) */
  highlightBoardPins?: Array<{ pin: string; label: string; color: string }>;
  parts: CircuitPartSpec[];
  wires: CircuitWireSpec[];
  /** Optional beginner-friendly checklist of physical parts needed */
  bom?: string[];
}

// ============================================================================
// EXACT CALIBRATED PIN COORDINATES (Matched 1:1 with Simulator.tsx)
// ============================================================================

const UNO_PIN_OFFSETS: Record<string, { x: number; y: number; side: 'top' | 'bottom' | 'left' }> = {
  // Top Digital Header (Arduino-Fixed.svg rendered at 340 x 241)
  AREF: { x: 119.1, y: 16.2, side: 'top' },
  GND_T: { x: 130.0, y: 16.2, side: 'top' },
  D13: { x: 140.5, y: 16.2, side: 'top' },
  D12: { x: 151.2, y: 16.2, side: 'top' },
  D11: { x: 161.9, y: 16.2, side: 'top' },
  D10: { x: 172.9, y: 16.2, side: 'top' },
  D9: { x: 184.0, y: 16.2, side: 'top' },
  D8: { x: 194.9, y: 16.2, side: 'top' },
  D7: { x: 216.1, y: 16.2, side: 'top' },
  D6: { x: 234.9, y: 16.2, side: 'top' },
  D5: { x: 245.9, y: 16.2, side: 'top' },
  D4: { x: 256.2, y: 16.2, side: 'top' },
  D3: { x: 266.9, y: 16.2, side: 'top' },
  D2: { x: 278.1, y: 16.2, side: 'top' },
  D1: { x: 289.0, y: 16.2, side: 'top' },
  D0: { x: 299.5, y: 16.2, side: 'top' },
  // Bottom Power + Analog Header
  IOREF: { x: 152.7, y: 219.8, side: 'bottom' },
  RST: { x: 163.7, y: 219.8, side: 'bottom' },
  '3V3': { x: 174.1, y: 219.8, side: 'bottom' },
  '5V': { x: 184.8, y: 219.8, side: 'bottom' },
  GND_B: { x: 195.8, y: 219.8, side: 'bottom' },
  GND_P: { x: 206.9, y: 219.8, side: 'bottom' },
  VIN: { x: 217.3, y: 219.8, side: 'bottom' },
  A0: { x: 250.4, y: 219.8, side: 'bottom' },
  A1: { x: 261.3, y: 219.8, side: 'bottom' },
  A2: { x: 272.1, y: 219.8, side: 'bottom' },
  A3: { x: 283.2, y: 219.8, side: 'bottom' },
  A4: { x: 293.8, y: 219.8, side: 'bottom' },
  A5: { x: 304.4, y: 219.8, side: 'bottom' },
  // USB-B Port (left edge) & Onboard LED L
  USB: { x: 8, y: 58, side: 'left' },
  LED_L: { x: 146, y: 58, side: 'top' },
};

const ESP32_PIN_OFFSETS: Record<string, { x: number; y: number; side: 'left' | 'right' | 'bottom' | 'top' }> = {
  // Left column (1666364456Esp32_devkitc_v4.svg rotated 90deg -> 170 x 345)
  '3V3': { x: 7.5, y: 46.5, side: 'left' },
  EN: { x: 7.5, y: 62.1, side: 'left' },
  G36: { x: 7.5, y: 77.8, side: 'left' },
  G39: { x: 7.5, y: 93.5, side: 'left' },
  G34: { x: 7.5, y: 109.2, side: 'left' },
  G35: { x: 7.5, y: 124.8, side: 'left' },
  G32: { x: 7.5, y: 140.5, side: 'left' },
  G33: { x: 7.5, y: 156.2, side: 'left' },
  G25: { x: 7.5, y: 171.9, side: 'left' },
  G26: { x: 7.5, y: 187.5, side: 'left' },
  G27: { x: 7.5, y: 203.2, side: 'left' },
  G14: { x: 7.5, y: 218.9, side: 'left' },
  G12: { x: 7.5, y: 234.6, side: 'left' },
  GND_L: { x: 7.5, y: 250.2, side: 'left' },
  G13: { x: 7.5, y: 265.9, side: 'left' },
  VIN: { x: 7.5, y: 328.6, side: 'left' },
  // Right column
  GND_R: { x: 162.2, y: 46.5, side: 'right' },
  G23: { x: 162.2, y: 62.1, side: 'right' },
  G22: { x: 162.2, y: 77.8, side: 'right' },
  G1: { x: 162.2, y: 93.5, side: 'right' },
  G3: { x: 162.2, y: 109.2, side: 'right' },
  G21: { x: 162.2, y: 124.8, side: 'right' },
  GND_M: { x: 162.2, y: 140.5, side: 'right' },
  G19: { x: 162.2, y: 156.2, side: 'right' },
  G18: { x: 162.2, y: 171.9, side: 'right' },
  G5: { x: 162.2, y: 187.5, side: 'right' },
  G17: { x: 162.2, y: 203.2, side: 'right' },
  G16: { x: 162.2, y: 218.9, side: 'right' },
  G4: { x: 162.2, y: 234.6, side: 'right' },
  G0: { x: 162.2, y: 250.2, side: 'right' },
  G2: { x: 162.2, y: 265.9, side: 'right' },
  G15: { x: 162.2, y: 281.6, side: 'right' },
  // Micro-USB & Wi-Fi Antenna
  USB: { x: 85, y: 340, side: 'bottom' },
  WIFI: { x: 85, y: 16, side: 'top' },
};

// Local pin offsets for each real hardware component (before part.scale)
const PART_PIN_OFFSETS: Record<HardwarePartKind, Record<string, { x: number; y: number }>> = {
  led: {
    A: { x: 120, y: 178 }, // Bent longer leg (Anode +) in led.png
    K: { x: 76, y: 178 },  // Straight shorter leg (Cathode -) in led.png
  },
  button: {
    SIG: { x: 38, y: 98 },
    GND: { x: 82, y: 98 },
  },
  pot: {
    VCC: { x: 74, y: 175 },
    SIG: { x: 100, y: 175 },
    GND: { x: 126, y: 175 },
  },
  lcd: {
    GND: { x: 16, y: 74 },
    VCC: { x: 16, y: 83 },
    SDA: { x: 16, y: 92 },
    SCL: { x: 16, y: 101 },
  },
  ultrasonic: {
    VCC: { x: 84, y: 158 },
    TRIG: { x: 94, y: 158 },
    ECHO: { x: 105, y: 158 },
    GND: { x: 115, y: 158 },
  },
  servo: {
    GND: { x: 88, y: 20 },
    VCC: { x: 100, y: 20 },
    SIG: { x: 112, y: 20 },
  },
  motor: {
    NEG: { x: 70, y: 147 },
    POS: { x: 70, y: 158 },
  },
  dht11: {
    VCC: { x: 27.9, y: 122 },
    DATA: { x: 39.3, y: 122 },
    NC: { x: 50.7, y: 122 },
    GND: { x: 62.1, y: 122 },
  },
  oled: {
    GND: { x: 36, y: 10 },
    VCC: { x: 54, y: 10 },
    SCL: { x: 72, y: 10 },
    SDA: { x: 90, y: 10 },
  },
  relay: {
    VCC: { x: 6, y: 34 },
    GND: { x: 6, y: 54 },
    IN: { x: 6, y: 74 },
    NO: { x: 138, y: 34 },
    COM: { x: 138, y: 54 },
    NC: { x: 138, y: 74 },
  },
  mx1508: {
    IN1: { x: 6, y: 24 },
    IN2: { x: 6, y: 44 },
    IN3: { x: 6, y: 64 },
    IN4: { x: 6, y: 84 },
    VM: { x: 38, y: 108 },
    GND: { x: 68, y: 108 },
    A1: { x: 106, y: 26 },
    A2: { x: 106, y: 42 },
    B1: { x: 106, y: 66 },
    B2: { x: 106, y: 82 },
  },
  battery: {
    POS: { x: 36, y: 6 },
    NEG: { x: 74, y: 6 },
  },
  lamp: {
    POS: { x: 14, y: 62 },
    NEG: { x: 56, y: 62 },
  },
  inmp441: {
    VDD: { x: 8, y: 24 },
    GND: { x: 8, y: 42 },
    SD: { x: 8, y: 60 },
    WS: { x: 8, y: 78 },
    SCK: { x: 8, y: 96 },
  },
  'pc-usb': {
    USB: { x: 4, y: 42 },
    TX: { x: 4, y: 26 },
    RX: { x: 4, y: 56 },
    GND: { x: 4, y: 74 },
  },
  'wifi-router': {
    SIGNAL: { x: 4, y: 42 },
  },
};

function resolvePinPosition(
  ref: string,
  spec: CircuitSpec
): { x: number; y: number } | null {
  if (!ref.includes(':')) {
    const map = spec.board === 'uno' ? UNO_PIN_OFFSETS : ESP32_PIN_OFFSETS;
    const pin = map[ref];
    if (!pin) return null;
    return { x: spec.boardPos.x + pin.x, y: spec.boardPos.y + pin.y };
  }
  const [partId, pinName] = ref.split(':');
  const part = spec.parts.find((p) => p.id === partId);
  if (!part) return null;
  const local = PART_PIN_OFFSETS[part.kind]?.[pinName];
  if (!local) return null;
  const s = part.scale ?? 1;
  return {
    x: part.x + local.x * s,
    y: part.y + local.y * s,
  };
}

const RESISTOR_BANDS: Record<'220Ω' | '330Ω' | '1kΩ' | '10kΩ', [string, string, string, string]> = {
  '220Ω': ['#dc2626', '#dc2626', '#78350f', '#eab308'],
  '330Ω': ['#ea580c', '#ea580c', '#78350f', '#eab308'],
  '1kΩ': ['#78350f', '#18181b', '#dc2626', '#eab308'],
  '10kΩ': ['#78350f', '#18181b', '#ea580c', '#eab308'],
};

function AxialResistor({
  x,
  y,
  ohms,
  orientation = 'h',
  isLight,
}: {
  x: number;
  y: number;
  ohms: '220Ω' | '330Ω' | '1kΩ' | '10kΩ';
  orientation?: 'h' | 'v';
  isLight: boolean;
}) {
  const bands = RESISTOR_BANDS[ohms];
  const rot = orientation === 'v' ? 90 : 0;
  return (
    <g transform={`translate(${x}, ${y})`}>
      <g transform={`rotate(${rot})`}>
        {/* Metallic leads */}
        <line x1="-26" y1="0" x2="-15" y2="0" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
        <line x1="15" y1="0" x2="26" y2="0" stroke="#94a3b8" strokeWidth="2.8" strokeLinecap="round" />
        {/* Ceramic dog-bone resistor body */}
        <rect
          x="-16"
          y="-6.5"
          width="32"
          height="13"
          rx="5"
          fill="#e7c697"
          stroke="#9a6e3a"
          strokeWidth="1.2"
        />
        <rect x="-15" y="-5" width="30" height="3.5" rx="2" fill="#ffffff" opacity="0.28" />
        {/* Color bands */}
        <rect x="-10" y="-6" width="3" height="12" fill={bands[0]} />
        <rect x="-4" y="-6" width="3" height="12" fill={bands[1]} />
        <rect x="2" y="-6" width="3" height="12" fill={bands[2]} />
        <rect x="8.5" y="-6" width="2.4" height="12" fill={bands[3]} />
      </g>
      {/* Crisp value tag */}
      <g transform={orientation === 'v' ? 'translate(22, 3)' : 'translate(0, -13)'}>
        <rect
          x="-19"
          y="-8"
          width="38"
          height="13"
          rx="4"
          fill={isLight ? '#fffbeb' : '#1e293b'}
          stroke={isLight ? '#f59e0b' : '#b45309'}
          strokeWidth="0.9"
        />
        <text
          x="0"
          y="1.5"
          textAnchor="middle"
          fontSize="8.5"
          fontWeight="700"
          fontFamily="JetBrains Mono, monospace"
          fill={isLight ? '#92400e' : '#fcd34d'}
        >
          {ohms}
        </text>
      </g>
    </g>
  );
}

function buildWirePath(
  start: { x: number; y: number },
  end: { x: number; y: number },
  via?: Array<[number, number]>
): string {
  const pts: Array<[number, number]> = [
    [start.x, start.y],
    ...(via || []),
    [end.x, end.y],
  ];
  if (pts.length === 2) {
    const [x1, y1] = pts[0];
    const [x2, y2] = pts[1];
    const mx = (x1 + x2) / 2;
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
  }
  // Smooth rounded corners along orthogonal waypoints
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const next = pts[i + 1];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const len1 = Math.hypot(v1x, v1y) || 1;
    const len2 = Math.hypot(v2x, v2y) || 1;
    const r = Math.min(10, len1 / 2, len2 / 2);
    const p1x = curr[0] + (v1x / len1) * r;
    const p1y = curr[1] + (v1y / len1) * r;
    const p2x = curr[0] + (v2x / len2) * r;
    const p2y = curr[1] + (v2y / len2) * r;
    d += ` L ${p1x} ${p1y} Q ${curr[0]} ${curr[1]}, ${p2x} ${p2y}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0]} ${last[1]}`;
  return d;
}

function renderRealPart(part: CircuitPartSpec, isLight: boolean) {
  const s = part.scale ?? 1;
  const labelColor = isLight ? '#334155' : '#cbd5e1';

  switch (part.kind) {
    case 'led': {
      const ledColor = part.color || '#ef4444';
      const hueRotate =
        ledColor === '#10b981'
          ? 'hue-rotate(115deg) saturate(1.4) brightness(1.15)'
          : ledColor === '#38bdf8'
          ? 'hue-rotate(195deg) saturate(1.5) brightness(1.25)'
          : ledColor === '#a855f7'
          ? 'hue-rotate(270deg) saturate(1.35) brightness(1.2)'
          : ledColor === '#f59e0b'
          ? 'hue-rotate(38deg) saturate(1.6) brightness(1.25)'
          : 'brightness(1.15) saturate(1.25)';

      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          {/* Soft realistic light bloom */}
          <circle cx="98" cy="84" r="56" fill={ledColor} opacity="0.22" />
          <image
            href="./led.png"
            x="0"
            y="0"
            width="200"
            height="200"
            style={{ filter: hueRotate }}
          />
          {/* Crisp polarity markers on real legs */}
          <circle cx="76" cy="178" r="5" fill="#475569" stroke="#ffffff" strokeWidth="1.8" />
          <text x="64" y="194" textAnchor="middle" fontSize="14" fontWeight="800" fill={labelColor} fontFamily="JetBrains Mono, monospace">
            −
          </text>
          <circle cx="120" cy="178" r="5" fill={ledColor} stroke="#ffffff" strokeWidth="1.8" />
          <text x="132" y="194" textAnchor="middle" fontSize="14" fontWeight="800" fill={ledColor} fontFamily="JetBrains Mono, monospace">
            +
          </text>
          {part.label && (
            <text
              x="98"
              y="18"
              textAnchor="middle"
              fontSize="16"
              fontWeight="700"
              fill={labelColor}
              fontFamily="Inter, sans-serif"
            >
              {part.label}
            </text>
          )}
        </g>
      );
    }

    case 'button':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./pushButton.png" x="0" y="0" width="120" height="120" />
          <circle cx="38" cy="98" r="4" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="82" cy="98" r="4" fill="#475569" stroke="#ffffff" strokeWidth="1.5" />
          <text x="38" y="114" textAnchor="middle" fontSize="10" fontWeight="700" fill="#0284c7" fontFamily="JetBrains Mono, monospace">
            SIG
          </text>
          <text x="82" y="114" textAnchor="middle" fontSize="10" fontWeight="700" fill={labelColor} fontFamily="JetBrains Mono, monospace">
            GND
          </text>
          {part.label && (
            <text x="60" y="6" textAnchor="middle" fontSize="12" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'pot':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./potentiometer.png" x="0" y="0" width="200" height="200" />
          <circle cx="74" cy="175" r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="100" cy="175" r="4.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
          <circle cx="126" cy="175" r="4.5" fill="#475569" stroke="#ffffff" strokeWidth="1.5" />
          <text x="66" y="196" textAnchor="middle" fontSize="11" fontWeight="700" fill="#ef4444" fontFamily="JetBrains Mono, monospace">
            VCC
          </text>
          <text x="100" y="196" textAnchor="middle" fontSize="11" fontWeight="700" fill="#10b981" fontFamily="JetBrains Mono, monospace">
            SIG
          </text>
          <text x="134" y="196" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="JetBrains Mono, monospace">
            GND
          </text>
          {part.label && (
            <text x="100" y="-6" textAnchor="middle" fontSize="14" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'lcd':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./displayLCD16x2I2C.png" x="0" y="0" width="200" height="200" />
          {/* Live crisp LCD text on top of the real screen area */}
          <rect x="34" y="79" width="144" height="40" rx="2" fill="#1e3a8a" opacity="0.88" />
          <text x="41" y="96" fontSize="10.5" fontWeight="700" fill="#e0f2fe" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[0] || 'HALO ROBOLAB'}
          </text>
          <text x="41" y="112" fontSize="10" fontWeight="600" fill="#93c5fd" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[1] || 'I2C ADDR 0x27'}
          </text>
          <circle cx="16" cy="74" r="3" fill="#475569" stroke="#ffffff" strokeWidth="1.1" />
          <circle cx="16" cy="83" r="3" fill="#ef4444" stroke="#ffffff" strokeWidth="1.1" />
          <circle cx="16" cy="92" r="3" fill="#10b981" stroke="#ffffff" strokeWidth="1.1" />
          <circle cx="16" cy="101" r="3" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.1" />
          {part.label && (
            <text x="105" y="48" textAnchor="middle" fontSize="12" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'ultrasonic':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./sensorUltrasonicDistance4Pin.png" x="0" y="0" width="200" height="200" />
          <circle cx="84" cy="158" r="3.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="94" cy="158" r="3.5" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="105" cy="158" r="3.5" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="115" cy="158" r="3.5" fill="#475569" stroke="#ffffff" strokeWidth="1.2" />
          {part.label && (
            <text x="100" y="40" textAnchor="middle" fontSize="13" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'servo':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./servo.png" x="0" y="0" width="200" height="200" />
          <circle cx="88" cy="20" r="3.8" fill="#78350f" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="100" cy="20" r="3.8" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="112" cy="20" r="3.8" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.2" />
          {part.label && (
            <text x="100" y="206" textAnchor="middle" fontSize="13" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'motor':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./motorDC.png" x="0" y="0" width="200" height="200" />
          <circle cx="70" cy="147" r="4.5" fill="#334155" stroke="#ffffff" strokeWidth="1.4" />
          <circle cx="70" cy="158" r="4.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.4" />
          {part.label && (
            <text x="100" y="198" textAnchor="middle" fontSize="13" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'dht11':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <image href="./dht11.svg" x="0" y="0" width="90" height="126" />
          <circle cx="27.9" cy="122" r="3.4" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="39.3" cy="122" r="3.4" fill="#10b981" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="62.1" cy="122" r="3.4" fill="#475569" stroke="#ffffff" strokeWidth="1.2" />
          <text x="26" y="136" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#ef4444" fontFamily="JetBrains Mono, monospace">
            VCC
          </text>
          <text x="41" y="136" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#10b981" fontFamily="JetBrains Mono, monospace">
            DAT
          </text>
          <text x="64" y="136" textAnchor="middle" fontSize="8.5" fontWeight="700" fill={labelColor} fontFamily="JetBrains Mono, monospace">
            GND
          </text>
          {part.label && (
            <text x="45" y="-6" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'oled':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          {/* Realistic SSD1306 0.96" I2C OLED PCB */}
          <rect x="0" y="0" width="128" height="114" rx="7" fill="#0f294a" stroke="#1e40af" strokeWidth="1.8" />
          {/* Corner mounting holes */}
          <circle cx="8" cy="8" r="3.2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="120" cy="8" r="3.2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="8" cy="106" r="3.2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          <circle cx="120" cy="106" r="3.2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1" />
          {/* 4-pin top I2C header */}
          <rect x="28" y="4" width="70" height="12" rx="2" fill="#020617" />
          {[
            { x: 36, label: 'GND', color: '#64748b' },
            { x: 54, label: 'VCC', color: '#ef4444' },
            { x: 72, label: 'SCL', color: '#0ea5e9' },
            { x: 90, label: 'SDA', color: '#10b981' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx={p.x} cy="10" r="3.2" fill={p.color} stroke="#ffffff" strokeWidth="1" />
              <text x={p.x} y="25" textAnchor="middle" fontSize="7" fontWeight="700" fill="#cbd5e1" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {/* Glass OLED Screen */}
          <rect x="9" y="30" width="110" height="66" rx="3" fill="#020617" stroke="#334155" strokeWidth="1.5" />
          <rect x="13" y="34" width="102" height="16" fill="#082f49" opacity="0.6" />
          <text x="64" y="45" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#facc15" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[0] || 'ROBOLAB STUDIO'}
          </text>
          <text x="64" y="66" textAnchor="middle" fontSize="8" fontWeight="600" fill="#38bdf8" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[1] || 'OLED I2C 0x3C'}
          </text>
          <text x="64" y="82" textAnchor="middle" fontSize="7.5" fill="#34d399" fontFamily="JetBrains Mono, monospace">
            128x64 px
          </text>
          {/* Orange flex ribbon */}
          <rect x="44" y="96" width="40" height="14" rx="1" fill="#c2410c" opacity="0.85" />
          {part.label && (
            <text x="64" y="130" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'relay':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          {/* 1-Channel 5V Relay Module PCB */}
          <rect x="0" y="0" width="144" height="104" rx="7" fill="#1e3a5f" stroke="#2563eb" strokeWidth="1.6" />
          {/* Mounting holes */}
          <circle cx="8" cy="8" r="2.8" fill="#cbd5e1" />
          <circle cx="136" cy="8" r="2.8" fill="#cbd5e1" />
          <circle cx="8" cy="96" r="2.8" fill="#cbd5e1" />
          <circle cx="136" cy="96" r="2.8" fill="#cbd5e1" />
          {/* Iconic Songle Blue Relay Cube */}
          <rect x="42" y="14" width="66" height="76" rx="4" fill="#2563eb" stroke="#60a5fa" strokeWidth="1.2" />
          <text x="75" y="42" textAnchor="middle" fontSize="8" fontWeight="800" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
            SRD-05VDC
          </text>
          <text x="75" y="55" textAnchor="middle" fontSize="7" fill="#dbeafe" fontFamily="JetBrains Mono, monospace">
            RELAY 5V
          </text>
          <text x="75" y="68" textAnchor="middle" fontSize="6.5" fill="#93c5fd" fontFamily="JetBrains Mono, monospace">
            10A 250VAC
          </text>
          {/* Optocoupler + Status LED */}
          <rect x="22" y="24" width="12" height="16" rx="1.5" fill="#0f172a" />
          <circle cx="28" cy="54" r="3" fill="#22c55e" />
          <circle cx="28" cy="66" r="3" fill="#ef4444" />
          {/* Left Header Pins: VCC, GND, IN */}
          {[
            { y: 34, label: 'VCC', color: '#ef4444' },
            { y: 54, label: 'GND', color: '#64748b' },
            { y: 74, label: 'IN', color: '#06b6d4' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx="6" cy={p.y} r="3.4" fill={p.color} stroke="#ffffff" strokeWidth="1.1" />
              <text x="13" y={p.y + 3} fontSize="6.8" fontWeight="700" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {/* Right Green Screw Terminal Block: NO, COM, NC */}
          <rect x="114" y="20" width="26" height="64" rx="3" fill="#15803d" stroke="#22c55e" strokeWidth="1" />
          {[
            { y: 34, label: 'NO', color: '#f59e0b' },
            { y: 54, label: 'COM', color: '#ef4444' },
            { y: 74, label: 'NC', color: '#94a3b8' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx="127" cy={p.y} r="5.5" fill="#cbd5e1" stroke="#475569" strokeWidth="1" />
              <line x1="123" y1={p.y} x2="131" y2={p.y} stroke="#475569" strokeWidth="1.2" />
              <circle cx="138" cy={p.y} r="3.2" fill={p.color} stroke="#ffffff" strokeWidth="1.1" />
              <text x="111" y={p.y + 2.5} textAnchor="end" fontSize="6.5" fontWeight="700" fill="#fde68a" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {part.label && (
            <text x="72" y="120" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'mx1508':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          {/* MX1508 / L298 Mini Red PCB */}
          <rect x="0" y="0" width="112" height="112" rx="6" fill="#9f1239" stroke="#e11d48" strokeWidth="1.6" />
          {/* Dual H-Bridge IC Chips */}
          <rect x="34" y="20" width="44" height="30" rx="2.5" fill="#18181b" stroke="#52525b" strokeWidth="1" />
          <rect x="34" y="58" width="44" height="30" rx="2.5" fill="#18181b" stroke="#52525b" strokeWidth="1" />
          <text x="56" y="38" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#e4e4e7" fontFamily="JetBrains Mono, monospace">
            MX1508
          </text>
          <text x="56" y="76" textAnchor="middle" fontSize="7" fontWeight="700" fill="#a1a1aa" fontFamily="JetBrains Mono, monospace">
            H-BRIDGE
          </text>
          {/* Left Inputs */}
          {[
            { y: 24, label: 'IN1', color: '#06b6d4' },
            { y: 44, label: 'IN2', color: '#38bdf8' },
            { y: 64, label: 'IN3', color: '#10b981' },
            { y: 84, label: 'IN4', color: '#a855f7' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx="6" cy={p.y} r="3.2" fill={p.color} stroke="#ffffff" strokeWidth="1.1" />
              <text x="13" y={p.y + 2.5} fontSize="6.8" fontWeight="700" fill="#ffe4e6" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {/* Right Motor Outputs */}
          {[
            { y: 26, label: 'A+' },
            { y: 42, label: 'A−' },
            { y: 66, label: 'B+' },
            { y: 82, label: 'B−' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx="106" cy={p.y} r="3.2" fill="#facc15" stroke="#ffffff" strokeWidth="1.1" />
              <text x="99" y={p.y + 2.5} textAnchor="end" fontSize="6.8" fontWeight="700" fill="#fef08a" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {/* Bottom Power Pads */}
          <circle cx="38" cy="108" r="3.4" fill="#ef4444" stroke="#ffffff" strokeWidth="1.1" />
          <text x="38" y="100" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#fecaca" fontFamily="JetBrains Mono, monospace">
            VM+
          </text>
          <circle cx="68" cy="108" r="3.4" fill="#475569" stroke="#ffffff" strokeWidth="1.1" />
          <text x="68" y="100" textAnchor="middle" fontSize="6.5" fontWeight="700" fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">
            GND
          </text>
          {part.label && (
            <text x="56" y="-8" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'battery':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <rect x="0" y="6" width="110" height="40" rx="6" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
          {/* 4x AA cells visual */}
          {[8, 32, 56, 80].map((cx) => (
            <rect key={cx} x={cx} y="12" width="20" height="28" rx="3" fill="#0f766e" stroke="#2dd4bf" strokeWidth="0.8" />
          ))}
          <text x="55" y="30" textAnchor="middle" fontSize="8.5" fontWeight="800" fill="#ffffff" fontFamily="JetBrains Mono, monospace">
            4×AA 4.8V NiMH
          </text>
          <circle cx="36" cy="6" r="3.5" fill="#ef4444" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="74" cy="6" r="3.5" fill="#475569" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      );

    case 'lamp':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <circle cx="35" cy="28" r="24" fill="#facc15" opacity="0.22" />
          <circle cx="35" cy="28" r="16" fill="#fef08a" stroke="#eab308" strokeWidth="2" />
          <path d="M 29 30 Q 35 18 41 30" fill="none" stroke="#ca8a04" strokeWidth="1.8" />
          <rect x="25" y="44" width="20" height="12" rx="2" fill="#94a3b8" stroke="#475569" strokeWidth="1.2" />
          <circle cx="14" cy="62" r="3.5" fill="#f59e0b" stroke="#ffffff" strokeWidth="1.2" />
          <circle cx="56" cy="62" r="3.5" fill="#475569" stroke="#ffffff" strokeWidth="1.2" />
          <text x="35" y="78" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
            {part.label || 'Lampu 5V DC'}
          </text>
        </g>
      );

    case 'inmp441':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          {/* INMP441 I2S MEMS Microphone Breakout */}
          <rect x="0" y="0" width="114" height="114" rx="14" fill="#2e1065" stroke="#7c3aed" strokeWidth="1.8" />
          <circle cx="68" cy="56" r="28" fill="#1e1b4b" stroke="#a78bfa" strokeWidth="1.5" />
          <circle cx="68" cy="56" r="10" fill="#09090b" stroke="#eab308" strokeWidth="2.2" />
          <text x="68" y="98" textAnchor="middle" fontSize="8" fontWeight="800" fill="#e9d5ff" fontFamily="JetBrains Mono, monospace">
            INMP441 I2S
          </text>
          {[
            { y: 24, label: 'VDD', color: '#ef4444' },
            { y: 42, label: 'GND', color: '#64748b' },
            { y: 60, label: 'SD', color: '#f59e0b' },
            { y: 78, label: 'WS', color: '#10b981' },
            { y: 96, label: 'SCK', color: '#0ea5e9' },
          ].map((p) => (
            <g key={p.label}>
              <circle cx="8" cy={p.y} r="3.3" fill={p.color} stroke="#ffffff" strokeWidth="1.1" />
              <text x="15" y={p.y + 2.8} fontSize="7" fontWeight="700" fill="#f3e8ff" fontFamily="JetBrains Mono, monospace">
                {p.label}
              </text>
            </g>
          ))}
          {part.label && (
            <text x="57" y="130" textAnchor="middle" fontSize="11" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
              {part.label}
            </text>
          )}
        </g>
      );

    case 'pc-usb':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <rect
            x="0"
            y="0"
            width="148"
            height="92"
            rx="10"
            fill={isLight ? '#f8fafc' : '#0f172a'}
            stroke={isLight ? '#cbd5e1' : '#334155'}
            strokeWidth="1.6"
          />
          <rect x="10" y="12" width="128" height="58" rx="5" fill="#020617" />
          <circle cx="18" cy="20" r="2.2" fill="#ef4444" />
          <circle cx="26" cy="20" r="2.2" fill="#f59e0b" />
          <circle cx="34" cy="20" r="2.2" fill="#22c55e" />
          <text x="18" y="38" fontSize="8" fill="#34d399" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[0] || '> Serial 9600 bps'}
          </text>
          <text x="18" y="53" fontSize="8" fill="#38bdf8" fontFamily="JetBrains Mono, monospace">
            {part.lines?.[1] || '> Board Terhubung'}
          </text>
          <text x="74" y="84" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
            {part.label || 'Komputer (USB Serial)'}
          </text>
          <circle cx="4" cy="42" r="3.6" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      );

    case 'wifi-router':
      return (
        <g key={part.id} transform={`translate(${part.x}, ${part.y}) scale(${s})`}>
          <rect
            x="0"
            y="0"
            width="148"
            height="84"
            rx="10"
            fill={isLight ? '#f8fafc' : '#0f172a'}
            stroke={isLight ? '#cbd5e1' : '#334155'}
            strokeWidth="1.6"
          />
          {/* Minimalist router icon */}
          <rect x="26" y="34" width="96" height="22" rx="5" fill="#1e293b" stroke="#475569" strokeWidth="1.2" />
          <line x1="42" y1="34" x2="36" y2="14" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="106" y1="34" x2="112" y2="14" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="42" cy="45" r="2.5" fill="#22c55e" />
          <circle cx="52" cy="45" r="2.5" fill="#38bdf8" />
          <circle cx="62" cy="45" r="2.5" fill="#38bdf8" />
          <text x="74" y="72" textAnchor="middle" fontSize="9.5" fontWeight="700" fill={labelColor} fontFamily="Inter, sans-serif">
            {part.label || 'Wi-Fi 2.4 GHz / HP'}
          </text>
          <circle cx="4" cy="42" r="3.6" fill="#0ea5e9" stroke="#ffffff" strokeWidth="1.2" />
        </g>
      );
  }
}

export function RealCircuitBoard({
  spec,
  themeMode = 'dark',
  compact = false,
}: {
  spec: CircuitSpec;
  themeMode?: 'light' | 'dark';
  compact?: boolean;
}) {
  const isLight = themeMode === 'light';
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [showPinBadges, setShowPinBadges] = useState<boolean>(true);
  const [expanded, setExpanded] = useState<boolean>(false);

  const activeWire = spec.wires.find((w) => w.id === selectedWireId) || null;

  // Gather active board pins for crisp pill callouts
  const activeBoardPinMap = new Map<string, { pin: string; label: string; color: string }>();
  for (const w of spec.wires) {
    if (!w.from.includes(':') && !activeBoardPinMap.has(w.from)) {
      activeBoardPinMap.set(w.from, {
        pin: w.from,
        label: w.fromLabel.split(' ')[0],
        color: w.color,
      });
    }
    if (!w.to.includes(':') && !activeBoardPinMap.has(w.to)) {
      activeBoardPinMap.set(w.to, {
        pin: w.to,
        label: w.toLabel.split(' ')[0],
        color: w.color,
      });
    }
  }
  for (const h of spec.highlightBoardPins || []) {
    if (!activeBoardPinMap.has(h.pin)) {
      activeBoardPinMap.set(h.pin, h);
    }
  }

  const renderCanvas = (isModal: boolean) => {
    const { width, height } = spec.viewBox;
    const gridId = `real-circuit-grid-${spec.board}-${isModal ? 'modal' : 'inline'}`;

    return (
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className={`w-full h-auto select-none ${
          isModal ? 'max-h-[72vh]' : compact ? 'max-h-[300px]' : 'max-h-[380px]'
        }`}
        role="img"
        aria-label={`Diagram rangkaian nyata ${spec.title}`}
      >
        <defs>
          <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
            <circle
              cx="10"
              cy="10"
              r="1"
              fill={isLight ? 'rgba(15, 23, 42, 0.10)' : 'rgba(148, 163, 184, 0.14)'}
            />
          </pattern>
          <filter id="wireDropShadow" x="-10%" y="-10%" width="120%" height="120%">
            <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" floodColor="#000000" floodOpacity="0.28" />
          </filter>
        </defs>

        {/* Clean workbench dot-grid canvas */}
        <rect
          width={width}
          height={height}
          rx="12"
          fill={isLight ? '#f8fafc' : '#0b101b'}
        />
        <rect width={width} height={height} rx="12" fill={`url(#${gridId})`} />

        {/* REAL MICROCONTROLLER BOARD (exact same SVG assets as Simulator!) */}
        {spec.board === 'uno' ? (
          <g transform={`translate(${spec.boardPos.x}, ${spec.boardPos.y})`}>
            <image
              href="./Arduino-Fixed.svg"
              x="0"
              y="0"
              width="340"
              height="241"
            />
          </g>
        ) : (
          <g transform={`translate(${spec.boardPos.x}, ${spec.boardPos.y})`}>
            <g transform="translate(170, 0) rotate(90)">
              <image
                href="./1666364456Esp32_devkitc_v4.svg"
                x="0"
                y="0"
                width="345"
                height="170"
              />
            </g>
            {/* Subtle silkscreen pin index labels matching Simulator */}
            <g
              transform="translate(22, 48.5)"
              fontSize="6.5"
              fill="#67e8f9"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="start"
            >
              <text x="0" y="0">3V3</text>
              <text x="0" y="15.7">EN</text>
              <text x="0" y="31.4">VP</text>
              <text x="0" y="47.1">VN</text>
              <text x="0" y="62.8">34</text>
              <text x="0" y="78.5">35</text>
              <text x="0" y="94.2">32</text>
              <text x="0" y="109.9">33</text>
              <text x="0" y="125.5">25</text>
              <text x="0" y="141.2">26</text>
              <text x="0" y="156.9">27</text>
              <text x="0" y="172.6">14</text>
              <text x="0" y="188.3">12</text>
              <text x="0" y="204.0">GND</text>
              <text x="0" y="219.7">13</text>
              <text x="0" y="282.5">5V</text>
            </g>
            <g
              transform="translate(148, 48.5)"
              fontSize="6.5"
              fill="#67e8f9"
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
              textAnchor="end"
            >
              <text x="0" y="0">GND</text>
              <text x="0" y="15.7">23</text>
              <text x="0" y="31.4">22</text>
              <text x="0" y="47.1">TX</text>
              <text x="0" y="62.8">RX</text>
              <text x="0" y="78.5">21</text>
              <text x="0" y="94.2">GND</text>
              <text x="0" y="109.9">19</text>
              <text x="0" y="125.5">18</text>
              <text x="0" y="141.2">5</text>
              <text x="0" y="156.9">17</text>
              <text x="0" y="172.6">16</text>
              <text x="0" y="188.3">4</text>
              <text x="0" y="204.0">0</text>
              <text x="0" y="219.7">2</text>
              <text x="0" y="235.4">15</text>
            </g>
          </g>
        )}

        {/* REAL EXTERNAL HARDWARE COMPONENTS */}
        {spec.parts.map((part) => renderRealPart(part, isLight))}

        {/* JUMPER WIRES LAYER */}
        {spec.wires.map((wire) => {
          const p1 = resolvePinPosition(wire.from, spec);
          const p2 = resolvePinPosition(wire.to, spec);
          if (!p1 || !p2) return null;

          const isSelected = selectedWireId === wire.id;
          const isDimmed = selectedWireId !== null && !isSelected;
          const path = buildWirePath(p1, p2, wire.via);

          return (
            <g
              key={wire.id}
              className="cursor-pointer transition-opacity duration-150"
              opacity={isDimmed ? 0.22 : 1}
              onMouseEnter={() => setSelectedWireId(wire.id)}
              onMouseLeave={() => setSelectedWireId(null)}
              onClick={() => setSelectedWireId(isSelected ? null : wire.id)}
            >
              {/* Invisible wide hit target for easy hover/tap */}
              <path d={path} fill="none" stroke="transparent" strokeWidth="14" />
              {/* Subtle cable casing outline */}
              <path
                d={path}
                fill="none"
                stroke={isLight ? '#ffffff' : '#020617'}
                strokeWidth={isSelected ? 7.2 : 5.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.7"
              />
              {/* Main colored jumper wire */}
              <path
                d={path}
                fill="none"
                stroke={wire.color}
                strokeWidth={isSelected ? 4.4 : 3.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={wire.dashed ? '6 4' : undefined}
                filter="url(#wireDropShadow)"
              />
              {/* Dupont pin header dots at ends */}
              <circle cx={p1.x} cy={p1.y} r={isSelected ? 5 : 4} fill={wire.color} stroke="#ffffff" strokeWidth="1.5" />
              <circle cx={p2.x} cy={p2.y} r={isSelected ? 5 : 4} fill={wire.color} stroke="#ffffff" strokeWidth="1.5" />
              {/* Optional inline resistor */}
              {wire.resistor && (
                <AxialResistor
                  x={wire.resistor.x}
                  y={wire.resistor.y}
                  ohms={wire.resistor.ohms}
                  orientation={wire.resistor.orientation}
                  isLight={isLight}
                />
              )}
            </g>
          );
        })}

        {/* ACTIVE BOARD PIN CALLOUTS (Toggleable, crisp, never overlaps board art) */}
        {showPinBadges &&
          Array.from(activeBoardPinMap.values()).map((item) => {
            const pinMap = spec.board === 'uno' ? UNO_PIN_OFFSETS : ESP32_PIN_OFFSETS;
            const offset = pinMap[item.pin];
            if (!offset) return null;
            const cx = spec.boardPos.x + offset.x;
            const cy = spec.boardPos.y + offset.y;
            const isTop = offset.side === 'top';
            const isBottom = offset.side === 'bottom';
            const isLeft = offset.side === 'left';

            const badgeX = isLeft ? cx - 28 : offset.side === 'right' ? cx + 28 : cx;
            const badgeY = isTop ? cy - 16 : isBottom ? cy + 17 : cy;
            const badgeW = Math.max(28, item.label.length * 6.5 + 10);

            return (
              <g key={item.pin} pointerEvents="none">
                <circle cx={cx} cy={cy} r="5.5" fill="none" stroke={item.color} strokeWidth="1.6" opacity="0.85" />
                <rect
                  x={badgeX - badgeW / 2}
                  y={badgeY - 7.5}
                  width={badgeW}
                  height="15"
                  rx="4"
                  fill={isLight ? '#0f172a' : '#f8fafc'}
                  stroke={item.color}
                  strokeWidth="1.2"
                />
                <text
                  x={badgeX}
                  y={badgeY + 3}
                  textAnchor="middle"
                  fontSize="8.5"
                  fontWeight="800"
                  fontFamily="JetBrains Mono, monospace"
                  fill={isLight ? '#ffffff' : '#0f172a'}
                >
                  {item.label}
                </text>
              </g>
            );
          })}
      </svg>
    );
  };

  return (
    <>
      <div
        className={`rounded-2xl border overflow-hidden ${
          isLight
            ? 'bg-white border-slate-200/90 shadow-xs'
            : 'bg-[#0f131d] border-slate-800/90'
        }`}
      >
        {/* Clean Editorial Toolbar */}
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2 ${
            isLight ? 'border-slate-100 bg-slate-50/70' : 'border-slate-800/80 bg-slate-900/50'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                isLight ? 'bg-slate-200/80 text-slate-700' : 'bg-slate-800 text-slate-300'
              }`}
            >
              <Cable className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h4 className={`text-xs sm:text-sm font-bold truncate ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                {spec.title}
              </h4>
              <p className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {spec.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPinBadges((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                showPinBadges
                  ? isLight
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-100 text-slate-900 border-slate-100'
                  : isLight
                  ? 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  : 'bg-slate-900 text-slate-400 border-slate-700 hover:text-slate-200'
              }`}
              title="Tampilkan atau sembunyikan label pin"
            >
              <Tag className="w-3 h-3" />
              <span>Label Pin</span>
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                isLight
                  ? 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
              }`}
              title="Perbesar diagram rangkaian"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="hidden sm:inline">Perbesar</span>
            </button>
          </div>
        </div>

        {/* Real Hardware Canvas */}
        <div className="p-3 sm:p-4">
          {renderCanvas(false)}

          {/* Active Wire Inspector Strip */}
          <div
            className={`mt-3 rounded-xl px-3.5 py-2.5 border text-xs flex items-center gap-2.5 transition-colors ${
              activeWire
                ? isLight
                  ? 'bg-sky-50/80 border-sky-200 text-slate-800'
                  : 'bg-sky-950/35 border-sky-800/60 text-slate-100'
                : isLight
                ? 'bg-slate-50 border-slate-200/80 text-slate-600'
                : 'bg-slate-900/60 border-slate-800 text-slate-400'
            }`}
          >
            <Info className="w-3.5 h-3.5 shrink-0 opacity-75" />
            {activeWire ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 leading-snug">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: activeWire.color }}
                />
                <span className="font-mono font-bold">{activeWire.fromLabel}</span>
                <span className="opacity-60">→</span>
                <span className="font-mono font-bold">{activeWire.toLabel}</span>
                <span className="opacity-50">·</span>
                <span>{activeWire.detail}</span>
              </div>
            ) : (
              <span>
                Arahkan kursor atau klik salah satu kabel di gambar (atau daftar di bawah) untuk menyorot jalur sambungannya.
              </span>
            )}
          </div>

          {/* Interactive Pin-to-Pin Wiring Table */}
          {spec.wires.length > 0 && (
            <div className="mt-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {spec.wires.map((wire) => {
                  const active = selectedWireId === wire.id;
                  return (
                    <button
                      key={wire.id}
                      type="button"
                      onMouseEnter={() => setSelectedWireId(wire.id)}
                      onMouseLeave={() => setSelectedWireId(null)}
                      onClick={() => setSelectedWireId(active ? null : wire.id)}
                      className={`text-left px-3 py-2 rounded-xl border transition cursor-pointer flex items-center gap-2.5 ${
                        active
                          ? isLight
                            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                            : 'bg-slate-800 text-white border-slate-600'
                          : isLight
                          ? 'bg-white border-slate-200/90 text-slate-700 hover:bg-slate-50'
                          : 'bg-slate-900/40 border-slate-800/90 text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 ring-2 ring-white/20"
                        style={{ backgroundColor: wire.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold truncate">
                          <span>{wire.fromLabel}</span>
                          <span className="opacity-50">→</span>
                          <span className="truncate">{wire.toLabel}</span>
                        </div>
                        <p className={`text-[11px] truncate mt-0.5 ${active ? 'opacity-85' : isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                          {wire.detail}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Parts Checklist (BOM) */}
          {spec.bom && spec.bom.length > 0 && (
            <div className={`mt-3 pt-3 border-t flex flex-wrap items-center gap-1.5 ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
              <span className={`text-[11px] font-semibold mr-1 ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Komponen:
              </span>
              {spec.bom.map((item) => (
                <span
                  key={item}
                  className={`text-[11px] font-medium px-2.5 py-0.5 rounded-md border ${
                    isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700'
                      : 'bg-slate-900 border-slate-800 text-slate-300'
                  }`}
                >
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Zoom Modal */}
      {expanded && (
        <div
          className="fixed inset-0 z-[10050] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6"
          onClick={() => setExpanded(false)}
        >
          <div
            className={`w-full max-w-5xl rounded-2xl border overflow-hidden shadow-2xl ${
              isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-[#0e121b] border-slate-800 text-slate-100'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`px-5 py-3.5 border-b flex items-center justify-between gap-3 ${
                isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-slate-900/70'
              }`}
            >
              <div>
                <h4 className="text-sm font-bold">{spec.title}</h4>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>{spec.subtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinBadges((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    isLight
                      ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>{showPinBadges ? 'Sembunyikan Label Pin' : 'Tampilkan Label Pin'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                    isLight
                      ? 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      : 'bg-slate-800 text-slate-200 border-slate-700 hover:bg-slate-700'
                  }`}
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Tutup</span>
                  <X className="w-3.5 h-3.5 ml-0.5" />
                </button>
              </div>
            </div>
            <div className="p-4 sm:p-6">
              {renderCanvas(true)}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

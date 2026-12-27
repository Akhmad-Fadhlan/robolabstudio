// ============================================================================
// RoboLab Studio — Sculta Parametric CAD Presets & Robotics Part Library
// Real physical dimensions in millimeters (mm), verified watertight in Sculta.
// ============================================================================

export interface ComponentSpecMm {
  key: string;
  label: string;
  w: number;
  d: number;
  h: number;
  note: string;
}

export const ROBOLAB_COMPONENT_SPECS_MM: Record<string, ComponentSpecMm> = {
  esp32: { key: 'esp32', label: 'ESP32 DevKit V1', w: 51, d: 28, h: 13, note: 'USB di sisi -X, pin header 2 baris' },
  nodemcu: { key: 'nodemcu', label: 'NodeMCU ESP8266', w: 49, d: 25.5, h: 13, note: 'Micro-USB di sisi -X' },
  uno: { key: 'uno', label: 'Arduino Uno R3', w: 68.6, d: 53.4, h: 15, note: 'USB-B & jack DC di sisi -X' },
  ultrasonic: { key: 'ultrasonic', label: 'HC-SR04 Ultrasonik', w: 45, d: 20, h: 15, note: '2 tabung Ø16mm, jarak pusat 26mm' },
  servo: { key: 'servo', label: 'Servo SG90', w: 22.8, d: 12.2, h: 22.5, note: 'Sayap baut total 32.5mm' },
  dht11: { key: 'dht11', label: 'DHT11 / DHT22', w: 23, d: 16, h: 8, note: 'Perlu lubang ventilasi udara' },
  lcd: { key: 'lcd', label: 'LCD 16×2 I2C', w: 80, d: 36, h: 14, note: 'Jendela layar aktif 64.5 × 16 mm' },
  motor: { key: 'motor', label: 'Motor DC TT Kuning', w: 70, d: 22.5, h: 19, note: 'Poros ganda 3.6mm, 2 lubang baut M3 jarak 17.5mm' },
  n20: { key: 'n20', label: 'Motor Gearbox N20', w: 34, d: 12, h: 10, note: 'Poros D 3mm, badan kotak 12×10mm' },
};

export interface ScultaParamDef {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  defaultValue: number;
}

export interface ScultaPreset {
  id: string;
  name: string;
  category: 'Casing' | 'Bracket' | 'Robot' | 'Part';
  description: string;
  tags: string[];
  params: ScultaParamDef[];
  buildPipe: (values: Record<string, number>) => string;
}

export const SCULTA_PRESETS: ScultaPreset[] = [
  {
    id: 'casing-esp32',
    name: 'Casing ESP32 DevKit',
    category: 'Casing',
    description: 'Boks pelindung ESP32 dengan sudut membulat, lubang USB depan, dan slot ventilasi.',
    tags: ['esp32', 'casing', 'box', 'enclosure', 'kotak', 'wadah'],
    params: [
      { id: 'innerL', label: 'Panjang dalam', min: 40, max: 90, step: 1, unit: 'mm', defaultValue: 54 },
      { id: 'innerW', label: 'Lebar dalam', min: 22, max: 70, step: 1, unit: 'mm', defaultValue: 31 },
      { id: 'height', label: 'Tinggi total', min: 14, max: 40, step: 1, unit: 'mm', defaultValue: 18 },
      { id: 'wall', label: 'Tebal dinding', min: 1.5, max: 4, step: 0.5, unit: 'mm', defaultValue: 2 },
      { id: 'bevel', label: 'Sudut halus', min: 0.5, max: 5, step: 0.5, unit: 'mm', defaultValue: 2 },
    ],
    buildPipe: (v) => {
      const ow = v.innerL + v.wall * 2;
      const od = v.innerW + v.wall * 2;
      const h = v.height;
      const w = v.wall;
      const bv = Math.min(v.bevel, od * 0.2);
      return `units("mm")
_usb = box(${w * 3}, 12, 7, at=(${-ow / 2}, 0, ${w + 6}))
casing_esp32 = box(${ow}, ${od}, ${h}, z0=0)
  | bevel(vertical, ${bv}, segs=3)
  | shell(${w}, open_top=true)
  | cut(_usb)
  | mat("petg_slate", color=(0.18, 0.42, 0.78), metallic=0.1, roughness=0.45)`;
    },
  },
  {
    id: 'casing-uno',
    name: 'Casing Arduino Uno',
    category: 'Casing',
    description: 'Enclosure kokoh untuk Arduino Uno R3 lengkap dengan akses kabel USB-B & adaptor DC.',
    tags: ['arduino', 'uno', 'casing', 'box', 'enclosure'],
    params: [
      { id: 'innerL', label: 'Panjang dalam', min: 65, max: 95, step: 1, unit: 'mm', defaultValue: 72 },
      { id: 'innerW', label: 'Lebar dalam', min: 50, max: 80, step: 1, unit: 'mm', defaultValue: 57 },
      { id: 'height', label: 'Tinggi total', min: 16, max: 45, step: 1, unit: 'mm', defaultValue: 22 },
      { id: 'wall', label: 'Tebal dinding', min: 1.5, max: 4, step: 0.5, unit: 'mm', defaultValue: 2.5 },
    ],
    buildPipe: (v) => {
      const ow = v.innerL + v.wall * 2;
      const od = v.innerW + v.wall * 2;
      const h = v.height;
      const w = v.wall;
      return `units("mm")
_usb = box(${w * 3}, 14, 12, at=(${-ow / 2}, -10, ${w + 8}))
_pwr = box(${w * 3}, 11, 12, at=(${-ow / 2}, 14, ${w + 8}))
casing_uno = box(${ow}, ${od}, ${h}, z0=0)
  | bevel(vertical, 3, segs=3)
  | shell(${w}, open_top=true)
  | cut([_usb, _pwr])
  | mat("arduino_teal", color=(0.08, 0.55, 0.58), metallic=0.1, roughness=0.4)`;
    },
  },
  {
    id: 'bracket-hcsr04',
    name: 'Bracket HC-SR04 Ultrasonik',
    category: 'Bracket',
    description: 'Dudukan L-shape dengan 2 lubang presisi Ø16 mm & lubang baut M3 siap tempel di sasis.',
    tags: ['hc-sr04', 'ultrasonik', 'ultrasonic', 'bracket', 'dudukan', 'sensor'],
    params: [
      { id: 'width', label: 'Lebar panel', min: 48, max: 70, step: 1, unit: 'mm', defaultValue: 54 },
      { id: 'height', label: 'Tinggi panel', min: 22, max: 40, step: 1, unit: 'mm', defaultValue: 28 },
      { id: 'thick', label: 'Tebal', min: 2, max: 5, step: 0.5, unit: 'mm', defaultValue: 3 },
      { id: 'baseD', label: 'Lebar kaki bawah', min: 14, max: 30, step: 1, unit: 'mm', defaultValue: 18 },
    ],
    buildPipe: (v) => {
      const t = v.thick;
      return `units("mm")
_face = box(${v.width}, ${t}, ${v.height}, z0=0)
  | cut(cyl(8.2, ${t * 4}) | rot(90, 0, 0), at=[(-13, 0, ${v.height * 0.56}), (13, 0, ${v.height * 0.56})])
_base = box(${v.width}, ${v.baseD}, ${t}, at=(0, ${v.baseD / 2 - t / 2}, ${t / 2}))
  | cut(cyl(1.7, ${t * 4}), at=[(${-v.width * 0.34}, ${v.baseD * 0.58}, ${t / 2}), (${v.width * 0.34}, ${v.baseD * 0.58}, ${t / 2})])
bracket_hcsr04 = _face | add(_base)
  | mat("pla_blue", color=(0.18, 0.52, 0.92), metallic=0.1, roughness=0.45)`;
    },
  },
  {
    id: 'bracket-servo-sg90',
    name: 'Dudukan Servo SG90',
    category: 'Bracket',
    description: 'Mount kotak kuat untuk servo mikro SG90 dengan lubang baut sayap kanan-kiri.',
    tags: ['servo', 'sg90', 'bracket', 'mount', 'dudukan'],
    params: [
      { id: 'thick', label: 'Tebal rangka', min: 2, max: 5, step: 0.5, unit: 'mm', defaultValue: 3 },
      { id: 'height', label: 'Tinggi tiang', min: 14, max: 32, step: 1, unit: 'mm', defaultValue: 20 },
    ],
    buildPipe: (v) => {
      const t = v.thick;
      return `units("mm")
_outer = box(${38 + t * 2}, ${18 + t * 2}, ${v.height}, z0=0)
  | bevel(vertical, 2, segs=2)
_slot = box(23.5, 12.8, ${v.height + 6}, at=(0, 0, ${v.height / 2 + 1}))
_screws = cyl(1.2, ${v.height + 6})
_flange = box(${48 + t * 2}, ${18 + t * 2}, ${t}, z0=0) | bevel(vertical, 2, segs=2)
bracket_sg90 = _outer | add(_flange)
  | cut(_slot)
  | cut(_screws, at=[(-14.2, 0, ${v.height / 2}), (14.2, 0, ${v.height / 2}), (-21, 0, ${t / 2}), (21, 0, ${t / 2})])
  | mat("pla_orange", color=(0.94, 0.45, 0.16), metallic=0.05, roughness=0.45)`;
    },
  },
  {
    id: 'motor-tt-yellow',
    name: 'Motor DC TT Kuning',
    category: 'Part',
    description: 'Model referensi ukuran asli motor DC Gearbox TT kuning untuk cek tata letak sasis.',
    tags: ['motor', 'dc', 'tt', 'gearbox', 'kuning', 'yellow', 'robot'],
    params: [
      { id: 'scale', label: 'Skala (%)', min: 50, max: 150, step: 10, unit: '%', defaultValue: 100 },
    ],
    buildPipe: (v) => {
      const s = v.scale / 100;
      return `units("mm")
_body = box(${37 * s}, ${22.5 * s}, ${19 * s}, z0=0) | bevel(vertical, ${2 * s}, segs=2)
_nose = cyl(${9.5 * s}, ${19 * s}, at=(${19 * s}, 0, ${9.5 * s}))
_tail = cyl(${9.2 * s}, ${24 * s}) | rot(0, 90, 0) | move(${-29 * s}, 0, ${9.5 * s})
_shaft = cyl(${2.6 * s}, ${38 * s}) | rot(90, 0, 0) | move(${14 * s}, 0, ${9.5 * s})
motor_tt = _body | add(_nose) | add(_tail)
  | cut(cyl(${1.6 * s}, ${28 * s}), at=[(${-8 * s}, 0, ${9.5 * s}), (${-16 * s}, 0, ${9.5 * s})])
  | mat("tt_yellow", color=(0.96, 0.78, 0.12), metallic=0.1, roughness=0.38)
shaft_tt = _shaft | mat("nylon_white", color=(0.92, 0.93, 0.95), metallic=0.0, roughness=0.5)`;
    },
  },
  {
    id: 'wheel-robot-65',
    name: 'Roda Robot 65 mm',
    category: 'Robot',
    description: 'Roda robot 2WD diameter 65 mm dengan lubang poros tengah & 6 lubang ring ringan.',
    tags: ['roda', 'wheel', 'ban', 'tire', 'robot', '2wd', 'soccer'],
    params: [
      { id: 'diam', label: 'Diameter', min: 34, max: 95, step: 1, unit: 'mm', defaultValue: 65 },
      { id: 'width', label: 'Lebar ban', min: 10, max: 35, step: 1, unit: 'mm', defaultValue: 22 },
      { id: 'bore', label: 'Lubang poros', min: 2, max: 8, step: 0.5, unit: 'mm', defaultValue: 5 },
    ],
    buildPipe: (v) => {
      const r = v.diam / 2;
      return `units("mm")
_holes = cyl(${Math.max(3, r * 0.18)}, ${v.width + 8})
roda_robot = cyl(${r}, ${v.width}, segs=40, z0=0)
  | cut(cyl(${v.bore / 2}, ${v.width + 8}, at=(0, 0, ${v.width / 2})))
  | cut(_holes, at=[(${r * 0.55 * Math.cos(0)}, ${r * 0.55 * Math.sin(0)}, ${v.width / 2}), (${r * 0.55 * Math.cos(Math.PI / 3)}, ${r * 0.55 * Math.sin(Math.PI / 3)}, ${v.width / 2}), (${r * 0.55 * Math.cos((2 * Math.PI) / 3)}, ${r * 0.55 * Math.sin((2 * Math.PI) / 3)}, ${v.width / 2}), (${r * 0.55 * Math.cos(Math.PI)}, ${r * 0.55 * Math.sin(Math.PI)}, ${v.width / 2}), (${r * 0.55 * Math.cos((4 * Math.PI) / 3)}, ${r * 0.55 * Math.sin((4 * Math.PI) / 3)}, ${v.width / 2}), (${r * 0.55 * Math.cos((5 * Math.PI) / 3)}, ${r * 0.55 * Math.sin((5 * Math.PI) / 3)}, ${v.width / 2})])
  | mat("rubber_dark", color=(0.14, 0.16, 0.2), metallic=0.05, roughness=0.78)`;
    },
  },
  {
    id: 'chassis-2wd',
    name: 'Sasis Robot 2WD',
    category: 'Robot',
    description: 'Pelat sasis robot edukasi/line follower lengkap dengan slot roda kanan-kiri & baut M3.',
    tags: ['sasis', 'chassis', 'base', 'frame', 'robot', '2wd', 'line follower', 'soccer'],
    params: [
      { id: 'length', label: 'Panjang', min: 100, max: 220, step: 5, unit: 'mm', defaultValue: 150 },
      { id: 'width', label: 'Lebar', min: 70, max: 160, step: 5, unit: 'mm', defaultValue: 105 },
      { id: 'thick', label: 'Tebal pelat', min: 2.5, max: 6, step: 0.5, unit: 'mm', defaultValue: 4 },
    ],
    buildPipe: (v) => {
      const l = v.length;
      const w = v.width;
      const t = v.thick;
      return `units("mm")
_wheel_l = box(54, 18, ${t + 6}, at=(-12, ${w / 2 - 6}, ${t / 2}))
_wheel_r = box(54, 18, ${t + 6}, at=(-12, ${-w / 2 + 6}, ${t / 2}))
_m3 = cyl(1.7, ${t + 6})
sasis_2wd = box(${l}, ${w}, ${t}, z0=0)
  | bevel(vertical, 12, segs=4)
  | cut([_wheel_l, _wheel_r])
  | cut(_m3, at=[(${l / 2 - 18}, -22, ${t / 2}), (${l / 2 - 18}, 22, ${t / 2}), (${-l / 2 + 18}, -22, ${t / 2}), (${-l / 2 + 18}, 22, ${t / 2})])
  | mat("acrylic_indigo", color=(0.2, 0.3, 0.55), metallic=0.2, roughness=0.35)`;
    },
  },
  {
    id: 'gear-spur',
    name: 'Roda Gigi (Spur Gear)',
    category: 'Part',
    description: 'Roda gigi mekanik presisi siap cetak 3D — atur jumlah gigi, modul, dan lubang poros.',
    tags: ['gear', 'gigi', 'roda gigi', 'spur', 'mekanik'],
    params: [
      { id: 'teeth', label: 'Jumlah gigi', min: 8, max: 36, step: 1, unit: '', defaultValue: 16 },
      { id: 'mod', label: 'Modul (m)', min: 1, max: 4, step: 0.5, unit: 'mm', defaultValue: 2 },
      { id: 'thick', label: 'Tebal', min: 4, max: 16, step: 1, unit: 'mm', defaultValue: 8 },
      { id: 'bore', label: 'Lubang poros', min: 2, max: 10, step: 0.5, unit: 'mm', defaultValue: 4 },
    ],
    buildPipe: (v) => `units("mm")
spur_gear = gear(${Math.round(v.teeth)}, module=${v.mod}, h=${v.thick}, bore=${v.bore}, z0=0)
  | mat("steel", color=(0.62, 0.69, 0.78), metallic=0.85, roughness=0.28)`,
  },
  {
    id: 'spacer-m3',
    name: 'Spacer / Standoff M3',
    category: 'Part',
    description: 'Tabung penyangga PCB/ESP32/sensor untuk baut M3 dengan panjang yang bisa diatur.',
    tags: ['spacer', 'standoff', 'baut', 'm3', 'mur', 'penyangga'],
    params: [
      { id: 'outer', label: 'Diameter luar', min: 5, max: 14, step: 0.5, unit: 'mm', defaultValue: 7 },
      { id: 'inner', label: 'Lubang baut', min: 2, max: 6, step: 0.2, unit: 'mm', defaultValue: 3.2 },
      { id: 'height', label: 'Tinggi', min: 4, max: 40, step: 1, unit: 'mm', defaultValue: 12 },
    ],
    buildPipe: (v) => `units("mm")
spacer_m3 = cyl(${v.outer / 2}, ${v.height}, segs=24, z0=0)
  | cut(cyl(${v.inner / 2}, ${v.height + 6}, at=(0, 0, ${v.height / 2})))
  | mat("brass", color=(0.82, 0.66, 0.28), metallic=0.85, roughness=0.28)`,
  },
];

export function getPresetDefaults(preset: ScultaPreset): Record<string, number> {
  const values: Record<string, number> = {};
  for (const p of preset.params) values[p.id] = p.defaultValue;
  return values;
}

export function matchPresetByPrompt(prompt: string): ScultaPreset | null {
  const q = prompt.toLowerCase();
  if (/motor\s*tt|motor\s*kuning|yellow\s*motor/.test(q)) {
    return SCULTA_PRESETS.find((p) => p.id === 'motor-tt-yellow') || null;
  }
  return null;
}

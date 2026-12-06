import { useState, useEffect } from 'react';
import {
  Cpu,
  Check,
  CheckCircle2,
  AlertCircle,
  Trophy,
  Info,
  Blocks,
  ZoomIn,
  ChevronRight,
  ChevronLeft,
  Wrench,
} from 'lucide-react';
import projects from '../../data/learningProjects.json';
import blockGuide from '../../data/lessonBlocks.json';
import { RealCircuitBoard, type CircuitSpec } from './RealCircuitBoard';

const blockImages = import.meta.glob('../../assets/lessons/blocks/*.png', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

const projectBlocks: Record<string, string[]> = {
  kedip: ['arduino_setup', 'arduino_loop', 'arduino_pin_mode', 'pin_digital_write', 'arduino_delay'],
  tombol: ['arduino_setup', 'arduino_loop', 'arduino_pin_mode', 'pin_digital_read', 'pin_digital_write', 'controls_if'],
  relay: ['arduino_setup', 'arduino_loop', 'arduino_pin_mode', 'pin_digital_write', 'arduino_delay'],
  pwm: ['arduino_setup', 'arduino_loop', 'pin_analog_write', 'arduino_delay'],
  'motor-dc': ['arduino_setup', 'arduino_loop', 'pin_digital_write', 'pin_analog_write'],
  servo: ['arduino_setup', 'arduino_loop', 'arduino_servo_write', 'arduino_delay'],
  lcd: ['arduino_setup', 'lib_display_begin', 'lib_display_setcursor', 'lib_display_print'],
  wifi: ['arduino_setup', 'esp32_wifi_connect', 'esp32_wifi_status', 'esp32_wifi_ip'],
  bluetooth: ['arduino_setup', 'esp32_bluetooth_begin', 'esp32_bluetooth_available', 'esp32_bluetooth_read'],
  'sensor-dht': ['arduino_setup', 'dht_init', 'dht_read_temp', 'dht_read_humi', 'arduino_serial_print'],
  'robot-soccer': ['arduino_setup', 'esp32_wifi_connect', 'controls_if', 'pin_digital_write', 'pin_analog_write'],
  blynk: ['arduino_setup', 'blynk_config', 'blynk_begin', 'blynk_run', 'blynk_on_write', 'blynk_virtual_write'],
};

const projectLevel: Record<string, 'Pemula' | 'Menengah' | 'Lanjutan'> = {
  kedip: 'Pemula',
  tombol: 'Pemula',
  relay: 'Pemula',
  pwm: 'Pemula',
  'motor-dc': 'Menengah',
  servo: 'Pemula',
  lcd: 'Menengah',
  wifi: 'Menengah',
  bluetooth: 'Menengah',
  'sensor-dht': 'Menengah',
  'robot-soccer': 'Lanjutan',
  blynk: 'Lanjutan',
};

// ============================================================================
// REAL-DEVICE CIRCUIT SPECS FOR ALL 12 WORKSHOP PROJECTS
// Using real Arduino-Fixed.svg, 1666364456Esp32_devkitc_v4.svg & Simulator assets
// ============================================================================

const UNO_POS = { x: 40, y: 68 };
const UNO_VIEW = { width: 720, height: 374 };
const ESP_POS = { x: 84, y: 24 };
const ESP_VIEW = { width: 720, height: 398 };

const projectCircuitSpecs: Record<string, CircuitSpec> = {
  kedip: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 1 — LED Berkedip pada Pin D9',
    subtitle: 'Resistor 330Ω dipasang seri dengan kaki panjang (+) LED agar arus aman.',
    parts: [
      { id: 'led', kind: 'led', x: 500, y: 88, scale: 0.68, color: '#ef4444', label: 'LED Merah 5mm' },
    ],
    wires: [
      {
        id: 'd9-led',
        from: 'D9',
        to: 'led:A',
        color: '#ef4444',
        fromLabel: 'D9',
        toLabel: 'LED (+)',
        detail: 'Pin D9 mengeluarkan sinyal 5V/0V melewati resistor 330Ω menuju Anoda (+) LED.',
        via: [
          [224, 38],
          [614, 38],
          [614, 244],
          [581.6, 244],
        ],
        resistor: { ohms: '330Ω', x: 420, y: 38, orientation: 'h' },
      },
      {
        id: 'gnd-led',
        from: 'GND_B',
        to: 'led:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED (−)',
        detail: 'Kaki pendek (Katoda −) LED dihubungkan ke pin GND Arduino Uno.',
        via: [
          [235.8, 334],
          [551.7, 334],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× LED 5mm', '1× Resistor 330Ω', 'Breadboard & Kabel Jumper'],
  },

  tombol: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 2 — Tombol (D2) Mengendalikan LED (D9)',
    subtitle: 'Tombol terhubung ke D2 dengan mode INPUT_PULLUP, LED terhubung ke D9 lewat resistor 330Ω.',
    parts: [
      { id: 'led', kind: 'led', x: 440, y: 82, scale: 0.6, color: '#ef4444', label: 'LED (D9)' },
      { id: 'btn', kind: 'button', x: 574, y: 122, scale: 0.98, label: 'Push Button (D2)' },
    ],
    wires: [
      {
        id: 'd9-led',
        from: 'D9',
        to: 'led:A',
        color: '#ef4444',
        fromLabel: 'D9',
        toLabel: 'LED (+)',
        detail: 'Output dari pin D9 menyalakan LED melalui resistor 330Ω.',
        via: [
          [224, 24],
          [546, 24],
          [546, 224],
          [512, 224],
        ],
        resistor: { ohms: '330Ω', x: 392, y: 24, orientation: 'h' },
      },
      {
        id: 'd2-btn',
        from: 'D2',
        to: 'btn:SIG',
        color: '#0ea5e9',
        fromLabel: 'D2',
        toLabel: 'Tombol (SIG)',
        detail: 'Pin D2 membaca tekanan tombol (0 saat ditekan, 1 saat dilepas).',
        via: [
          [318.1, 46],
          [611.2, 46],
          [611.2, 242],
        ],
      },
      {
        id: 'gnd-led',
        from: 'GND_B',
        to: 'led:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED (−)',
        detail: 'Katoda (−) LED masuk ke jalur Ground bersama.',
        via: [
          [235.8, 330],
          [485.6, 330],
        ],
      },
      {
        id: 'gnd-btn',
        from: 'GND_P',
        to: 'btn:GND',
        color: '#64748b',
        fromLabel: 'GND',
        toLabel: 'Tombol (GND)',
        detail: 'Sisi seberang tombol dihubungkan ke pin GND Arduino Uno.',
        via: [
          [246.9, 348],
          [654.4, 348],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× LED 5mm', '1× Resistor 330Ω', '1× Push Button', 'Breadboard & Jumper'],
  },

  relay: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 3 — Modul Relay 5V & Lampu Miniatur 5V DC',
    subtitle: 'Sisi kiri relay menerima sinyal kendali dari D7; sisi kanan (COM–NO) menyambung daya lampu 5V DC.',
    parts: [
      { id: 'relay', kind: 'relay', x: 422, y: 124, scale: 1.0, label: 'Modul Relay 5V' },
      { id: 'lamp', kind: 'lamp', x: 618, y: 140, scale: 1.05, label: 'Lampu 5V DC' },
    ],
    wires: [
      {
        id: 'd7-in',
        from: 'D7',
        to: 'relay:IN',
        color: '#06b6d4',
        fromLabel: 'D7',
        toLabel: 'Relay IN',
        detail: 'Pin D7 mengirim perintah HIGH/LOW untuk mengaktifkan koil relay.',
        via: [
          [256.1, 40],
          [400, 40],
          [400, 198],
        ],
      },
      {
        id: '5v-vcc',
        from: '5V',
        to: 'relay:VCC',
        color: '#ef4444',
        fromLabel: '5V',
        toLabel: 'Relay VCC',
        detail: 'Catu daya 5V untuk koil relay dan terminal COM lampu DC 5V.',
        via: [
          [224.8, 334],
          [404, 334],
          [404, 158],
        ],
      },
      {
        id: 'gnd-relay',
        from: 'GND_B',
        to: 'relay:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Relay GND',
        detail: 'Ground bersama untuk modul relay.',
        via: [
          [235.8, 348],
          [412, 348],
          [412, 178],
        ],
      },
      {
        id: '5v-com',
        from: '5V',
        to: 'relay:COM',
        color: '#dc2626',
        fromLabel: '5V',
        toLabel: 'Relay COM',
        detail: 'Jalur 5V DC masuk ke terminal umum (COM) sakelar relay.',
        via: [
          [224.8, 334],
          [590, 334],
          [590, 178],
        ],
      },
      {
        id: 'no-lamp',
        from: 'relay:NO',
        to: 'lamp:POS',
        color: '#f59e0b',
        fromLabel: 'Relay NO',
        toLabel: 'Lampu (+)',
        detail: 'Saat relay aktif, COM tersambung ke NO dan menyalakan lampu 5V DC.',
        via: [
          [598, 158],
          [598, 224],
          [632.7, 224],
        ],
      },
      {
        id: 'gnd-lamp',
        from: 'GND_P',
        to: 'lamp:NEG',
        color: '#64748b',
        fromLabel: 'GND',
        toLabel: 'Lampu (−)',
        detail: 'Kaki negatif lampu 5V DC kembali ke pin GND.',
        via: [
          [246.9, 360],
          [676.8, 360],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Modul Relay 5V Aktif-HIGH', '1× Lampu Miniatur 5V DC', 'Kabel Jumper'],
  },

  pwm: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 4 — Potensiometer (A0) sebagai Dimmer LED (~D9)',
    subtitle: 'Putaran knop potensiometer dibaca oleh A0 lalu dikonversi menjadi kecerahan PWM di pin ~D9.',
    parts: [
      { id: 'led', kind: 'led', x: 432, y: 74, scale: 0.6, color: '#a855f7', label: 'LED PWM (~D9)' },
      { id: 'pot', kind: 'pot', x: 552, y: 92, scale: 0.78, label: 'Potensiometer 10kΩ' },
    ],
    wires: [
      {
        id: 'd9-led',
        from: 'D9',
        to: 'led:A',
        color: '#a855f7',
        fromLabel: '~D9',
        toLabel: 'LED (+)',
        detail: 'Sinyal PWM ~D9 lewat resistor 330Ω mengatur kecerahan LED.',
        via: [
          [224, 32],
          [536, 32],
          [536, 212],
          [504, 212],
        ],
        resistor: { ohms: '330Ω', x: 386, y: 32, orientation: 'h' },
      },
      {
        id: '5v-pot',
        from: '5V',
        to: 'pot:VCC',
        color: '#ef4444',
        fromLabel: '5V',
        toLabel: 'Pot (VCC)',
        detail: 'Catu daya 5V untuk kaki kiri potensiometer.',
        via: [
          [224.8, 336],
          [609.7, 336],
        ],
      },
      {
        id: 'a0-pot',
        from: 'A0',
        to: 'pot:SIG',
        color: '#10b981',
        fromLabel: 'A0',
        toLabel: 'Pot (SIG)',
        detail: 'Kaki tengah mengirim tegangan 0–5V ke pin analog A0.',
        via: [
          [290.4, 322],
          [630, 322],
        ],
      },
      {
        id: 'gnd-led',
        from: 'GND_B',
        to: 'led:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED (−)',
        detail: 'Katoda LED kembali ke pin GND Arduino.',
        via: [
          [235.8, 350],
          [477.6, 350],
        ],
      },
      {
        id: 'gnd-pot',
        from: 'GND_P',
        to: 'pot:GND',
        color: '#64748b',
        fromLabel: 'GND',
        toLabel: 'Pot (GND)',
        detail: 'Kaki kanan potensiometer terhubung ke GND.',
        via: [
          [246.9, 362],
          [650.3, 362],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Potensiometer 10kΩ', '1× LED 5mm', '1× Resistor 330Ω', 'Kabel Jumper'],
  },

  'motor-dc': {
    board: 'uno',
    boardPos: { x: 24, y: 68 },
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 5 — Motor DC & Driver H-Bridge MX1508',
    subtitle: 'Driver MX1508 menyalurkan daya baterai 4.8V ke motor berdasarkan sinyal PWM D5 & D6.',
    parts: [
      { id: 'drv', kind: 'mx1508', x: 406, y: 92, scale: 1.0, label: 'Driver MX1508' },
      { id: 'bat', kind: 'battery', x: 406, y: 266, scale: 1.0 },
      { id: 'mot', kind: 'motor', x: 552, y: 40, scale: 0.78, label: 'Motor DC N20' },
    ],
    wires: [
      {
        id: 'd5-in1',
        from: 'D5',
        to: 'drv:IN1',
        color: '#06b6d4',
        fromLabel: 'D5 (PWM)',
        toLabel: 'MX1508 IN1',
        detail: 'Mengatur kecepatan & arah putar pertama motor DC.',
        via: [
          [269.9, 36],
          [386, 36],
          [386, 116],
        ],
      },
      {
        id: 'd6-in2',
        from: 'D6',
        to: 'drv:IN2',
        color: '#38bdf8',
        fromLabel: 'D6 (PWM)',
        toLabel: 'MX1508 IN2',
        detail: 'Mengatur arah putar balik motor DC.',
        via: [
          [258.9, 52],
          [374, 52],
          [374, 136],
        ],
      },
      {
        id: 'gnd-common',
        from: 'GND_B',
        to: 'drv:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'MX1508 GND',
        detail: 'Ground bersama wajib antara Arduino Uno, driver MX1508, dan baterai motor.',
        via: [
          [219.8, 344],
          [474, 344],
          [474, 240],
        ],
      },
      {
        id: 'bat-vm',
        from: 'bat:POS',
        to: 'drv:VM',
        color: '#ef4444',
        fromLabel: 'Baterai (+)',
        toLabel: 'MX1508 VM+',
        detail: 'Sumber daya 4.8V NiMH khusus penggerak motor (terpisah dari daya USB).',
      },
      {
        id: 'bat-gnd',
        from: 'bat:NEG',
        to: 'drv:GND',
        color: '#334155',
        fromLabel: 'Baterai (−)',
        toLabel: 'MX1508 GND',
        detail: 'Kutub negatif pack baterai tersambung ke GND driver.',
      },
      {
        id: 'drv-m1',
        from: 'drv:A1',
        to: 'mot:POS',
        color: '#eab308',
        fromLabel: 'OUT A+',
        toLabel: 'Motor (+)',
        detail: 'Jalur keluaran daya kanal A menuju terminal positif motor.',
        via: [
          [556, 118],
          [556, 163],
        ],
      },
      {
        id: 'drv-m2',
        from: 'drv:A2',
        to: 'mot:NEG',
        color: '#a855f7',
        fromLabel: 'OUT A−',
        toLabel: 'Motor (−)',
        detail: 'Jalur keluaran daya kanal A menuju terminal negatif motor.',
        via: [
          [544, 134],
          [544, 154],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Driver MX1508 / L298 Mini', '1× Motor DC N20 6V', '1× Pack 4×AA NiMH', 'Kabel Jumper'],
  },

  servo: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 6 — Motor Servo SG90 pada Pin ~D9',
    subtitle: 'Kabel oranye ke pin ~D9 (sinyal), merah ke 5V, dan cokelat ke GND.',
    parts: [
      { id: 'srv', kind: 'servo', x: 468, y: 108, scale: 0.96, label: 'Motor Servo SG90' },
    ],
    wires: [
      {
        id: 'd9-sig',
        from: 'D9',
        to: 'srv:SIG',
        color: '#f59e0b',
        fromLabel: '~D9',
        toLabel: 'Servo SIG (Oranye)',
        detail: 'Mengirim sudut target 0° sampai 180° ke motor servo.',
        via: [
          [224, 38],
          [575.5, 38],
        ],
      },
      {
        id: '5v-srv',
        from: '5V',
        to: 'srv:VCC',
        color: '#ef4444',
        fromLabel: '5V',
        toLabel: 'Servo VCC (Merah)',
        detail: 'Catu daya 5V untuk motor servo (gunakan catu terpisah jika beban berat).',
        via: [
          [224.8, 332],
          [424, 332],
          [424, 62],
          [564, 62],
        ],
      },
      {
        id: 'gnd-srv',
        from: 'GND_B',
        to: 'srv:GND',
        color: '#78350f',
        fromLabel: 'GND',
        toLabel: 'Servo GND (Cokelat)',
        detail: 'Ground bersama antara Arduino Uno dan motor servo.',
        via: [
          [235.8, 348],
          [410, 348],
          [410, 78],
          [552.5, 78],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Motor Servo SG90', '3× Kabel Jumper'],
  },

  lcd: {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Proyek 7 — Layar LCD 16×2 I2C (0x27)',
    subtitle: 'Empat kabel sederhana: 5V ke VCC, GND ke GND, A4 ke SDA, dan A5 ke SCL.',
    parts: [
      {
        id: 'lcd',
        kind: 'lcd',
        x: 458,
        y: 78,
        scale: 1.12,
        label: 'LCD 16×2 I2C (0x27)',
        lines: ['HALO ROBO', 'BELAJAR I2C'],
      },
    ],
    wires: [
      {
        id: 'lcd-5v',
        from: '5V',
        to: 'lcd:VCC',
        color: '#ef4444',
        fromLabel: '5V',
        toLabel: 'LCD VCC',
        detail: 'Daya 5V untuk menyalakan lampu latar dan papan I2C LCD.',
        via: [
          [224.8, 346],
          [432, 346],
          [432, 171],
        ],
      },
      {
        id: 'lcd-gnd',
        from: 'GND_B',
        to: 'lcd:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LCD GND',
        detail: 'Ground bersama antara Arduino Uno dan modul LCD.',
        via: [
          [235.8, 358],
          [418, 358],
          [418, 160.9],
        ],
      },
      {
        id: 'lcd-sda',
        from: 'A4',
        to: 'lcd:SDA',
        color: '#10b981',
        fromLabel: 'A4 (SDA)',
        toLabel: 'LCD SDA',
        detail: 'Jalur data I2C (jangan tertukar dengan SCL).',
        via: [
          [333.8, 332],
          [446, 332],
          [446, 181],
        ],
      },
      {
        id: 'lcd-scl',
        from: 'A5',
        to: 'lcd:SCL',
        color: '#0ea5e9',
        fromLabel: 'A5 (SCL)',
        toLabel: 'LCD SCL',
        detail: 'Jalur clock I2C untuk sinkronisasi karakter.',
        via: [
          [344.4, 318],
          [460, 318],
          [460, 191.1],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× LCD 16×2 dengan Backpack I2C', '4× Kabel Jumper Female-Male'],
  },

  wifi: {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Proyek 8 — Koneksi Wi-Fi 2.4 GHz pada ESP32',
    subtitle: 'Cukup sambungkan ESP32 ke komputer via kabel USB data lalu buka Serial Monitor 115200 bps.',
    parts: [
      { id: 'wifi', kind: 'wifi-router', x: 426, y: 54, scale: 1.05, label: 'Router Wi-Fi 2.4 GHz' },
      {
        id: 'pc',
        kind: 'pc-usb',
        x: 426,
        y: 236,
        scale: 1.05,
        label: 'Serial Monitor (115200)',
        lines: ['> WiFi Terhubung!', '> IP: 192.168.1.105'],
      },
    ],
    wires: [
      {
        id: 'wifi-link',
        from: 'WIFI',
        to: 'wifi:SIGNAL',
        color: '#0ea5e9',
        fromLabel: 'Antena ESP32',
        toLabel: 'Router 2.4 GHz',
        detail: 'ESP32 terhubung nirkabel ke jaringan Wi-Fi 2.4 GHz untuk memperoleh alamat IP.',
        via: [
          [169, 14],
          [380, 14],
          [380, 98.1],
        ],
        dashed: true,
      },
      {
        id: 'usb-link',
        from: 'USB',
        to: 'pc:USB',
        color: '#10b981',
        fromLabel: 'USB ESP32',
        toLabel: 'Komputer',
        detail: 'Kabel USB data menampilkan alamat IP lokal pada Serial Monitor.',
        via: [
          [169, 382],
          [380, 382],
          [380, 280.1],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', 'Kabel USB Data', 'Jaringan Wi-Fi 2.4 GHz'],
  },

  bluetooth: {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Proyek 9 — Kendali LED via Bluetooth HP (GPIO25)',
    subtitle: 'LED terhubung ke GPIO25 lewat resistor 330Ω dan dikendalikan lewat aplikasi Bluetooth Classic SPP.',
    parts: [
      { id: 'led', kind: 'led', x: 468, y: 120, scale: 0.68, color: '#06b6d4', label: 'LED Bluetooth (GPIO25)' },
    ],
    wires: [
      {
        id: 'g25-led',
        from: 'G25',
        to: 'led:A',
        color: '#06b6d4',
        fromLabel: 'GPIO25',
        toLabel: 'LED (+)',
        detail: 'GPIO25 menyala saat HP mengirim karakter "1" dan padam saat "0".',
        via: [
          [26, 195.9],
          [26, 378],
          [549.6, 378],
        ],
        resistor: { ohms: '330Ω', x: 340, y: 378, orientation: 'h' },
      },
      {
        id: 'gnd-led',
        from: 'GND_M',
        to: 'led:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED (−)',
        detail: 'Kaki pendek (−) LED tersambung ke pin GND ESP32.',
        via: [
          [386, 164.5],
          [386, 294],
          [519.7, 294],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× LED 5mm', '1× Resistor 330Ω', 'HP Android (Terminal Bluetooth SPP)'],
  },

  'sensor-dht': {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Proyek 10 — Sensor Suhu & Kelembapan DHT11 (GPIO27)',
    subtitle: 'Sensor DHT11 dihubungkan ke pin 3V3, GPIO27 (DATA), dan GND pada ESP32.',
    parts: [
      { id: 'dht', kind: 'dht11', x: 454, y: 112, scale: 1.2, label: 'Sensor DHT11' },
    ],
    wires: [
      {
        id: 'dht-vcc',
        from: '3V3',
        to: 'dht:VCC',
        color: '#ef4444',
        fromLabel: '3V3',
        toLabel: 'DHT11 VCC',
        detail: 'Tegangan 3.3V menyuplai modul sensor DHT11 dengan aman untuk ESP32.',
        via: [
          [22, 70.5],
          [22, 378],
          [487.5, 378],
        ],
      },
      {
        id: 'dht-data',
        from: 'G27',
        to: 'dht:DATA',
        color: '#10b981',
        fromLabel: 'GPIO27',
        toLabel: 'DHT11 DATA',
        detail: 'Jalur data digital pengirim angka suhu (°C) dan kelembapan (%).',
        via: [
          [38, 227.2],
          [38, 358],
          [501.2, 358],
        ],
      },
      {
        id: 'dht-gnd',
        from: 'GND_M',
        to: 'dht:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'DHT11 GND',
        detail: 'Kaki ke-4 sensor DHT11 masuk ke jalur Ground bersama.',
        via: [
          [366, 164.5],
          [366, 336],
          [528.5, 336],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Modul Sensor DHT11', '3× Kabel Jumper'],
  },

  'robot-soccer': {
    board: 'esp32',
    boardPos: { x: 44, y: 24 },
    viewBox: ESP_VIEW,
    title: 'Rangkaian Proyek 11 — Robot Soccer 2 Roda (ESP32 + MX1508)',
    subtitle: 'Empat pin GPIO mengendalikan dua motor N20 melalui driver MX1508 dengan baterai 4.8V NiMH terpisah.',
    parts: [
      { id: 'drv', kind: 'mx1508', x: 364, y: 98, scale: 1.02, label: 'Driver MX1508' },
      { id: 'bat', kind: 'battery', x: 364, y: 294, scale: 1.02 },
      { id: 'motA', kind: 'motor', x: 540, y: 8, scale: 0.72, label: 'Motor Kiri' },
      { id: 'motB', kind: 'motor', x: 540, y: 184, scale: 0.72, label: 'Motor Kanan' },
    ],
    wires: [
      {
        id: 'g18-in1',
        from: 'G18',
        to: 'drv:IN1',
        color: '#06b6d4',
        fromLabel: 'GPIO18',
        toLabel: 'MX1508 IN1',
        detail: 'Kendali maju motor kiri.',
        via: [
          [294, 195.9],
          [294, 122.5],
        ],
      },
      {
        id: 'g19-in2',
        from: 'G19',
        to: 'drv:IN2',
        color: '#38bdf8',
        fromLabel: 'GPIO19',
        toLabel: 'MX1508 IN2',
        detail: 'Kendali mundur motor kiri.',
        via: [
          [308, 180.2],
          [308, 142.9],
        ],
      },
      {
        id: 'g22-in3',
        from: 'G22',
        to: 'drv:IN3',
        color: '#10b981',
        fromLabel: 'GPIO22',
        toLabel: 'MX1508 IN3',
        detail: 'Kendali maju motor kanan.',
        via: [
          [322, 101.8],
          [322, 163.3],
        ],
      },
      {
        id: 'g23-in4',
        from: 'G23',
        to: 'drv:IN4',
        color: '#a855f7',
        fromLabel: 'GPIO23',
        toLabel: 'MX1508 IN4',
        detail: 'Kendali mundur motor kanan.',
        via: [
          [336, 86.1],
          [336, 183.7],
        ],
      },
      {
        id: 'gnd-drv',
        from: 'GND_M',
        to: 'drv:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'MX1508 GND',
        detail: 'Wajib menyatukan Ground ESP32 dengan Ground driver & baterai motor.',
        via: [
          [276, 164.5],
          [276, 256],
          [433.4, 256],
        ],
      },
      {
        id: 'bat-vm',
        from: 'bat:POS',
        to: 'drv:VM',
        color: '#ef4444',
        fromLabel: 'Baterai (+)',
        toLabel: 'MX1508 VM+',
        detail: 'Suplai daya 4.8V NiMH khusus dua motor DC.',
      },
      {
        id: 'bat-neg',
        from: 'bat:NEG',
        to: 'drv:GND',
        color: '#334155',
        fromLabel: 'Baterai (−)',
        toLabel: 'MX1508 GND',
        detail: 'Kutub negatif pack baterai ke Ground bersama.',
      },
      {
        id: 'out-a1',
        from: 'drv:A1',
        to: 'motA:POS',
        color: '#eab308',
        fromLabel: 'OUT A+',
        toLabel: 'Motor Kiri (+)',
        via: [[526, 124.5], [526, 121.8]],
        detail: 'Keluaran motor kiri (+).',
      },
      {
        id: 'out-a2',
        from: 'drv:A2',
        to: 'motA:NEG',
        color: '#f97316',
        fromLabel: 'OUT A−',
        toLabel: 'Motor Kiri (−)',
        via: [[512, 140.8], [512, 113.8]],
        detail: 'Keluaran motor kiri (−).',
      },
      {
        id: 'out-b1',
        from: 'drv:B1',
        to: 'motB:POS',
        color: '#eab308',
        fromLabel: 'OUT B+',
        toLabel: 'Motor Kanan (+)',
        via: [[526, 165.3], [526, 297.8]],
        detail: 'Keluaran motor kanan (+).',
      },
      {
        id: 'out-b2',
        from: 'drv:B2',
        to: 'motB:NEG',
        color: '#f97316',
        fromLabel: 'OUT B−',
        toLabel: 'Motor Kanan (−)',
        via: [[512, 181.6], [512, 289.8]],
        detail: 'Keluaran motor kanan (−).',
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Driver MX1508', '2× Motor DC N20 & Roda', '1× Pack 4×AA NiMH', 'Power Bank USB untuk ESP32'],
  },

  blynk: {
    board: 'esp32',
    boardPos: { x: 64, y: 24 },
    viewBox: ESP_VIEW,
    title: 'Rangkaian Proyek 12 — Smart IoT Blynk (DHT11 + Relay 5V)',
    subtitle: 'DHT11 mengirim suhu/kelembapan (V1/V2) lewat GPIO27, sedangkan tombol Blynk (V0) mengendalikan Relay di GPIO25.',
    parts: [
      { id: 'dht', kind: 'dht11', x: 410, y: 36, scale: 0.96, label: 'DHT11 (V1 & V2)' },
      { id: 'relay', kind: 'relay', x: 400, y: 214, scale: 0.96, label: 'Relay 5V (V0)' },
      { id: 'lamp', kind: 'lamp', x: 590, y: 226, scale: 0.96, label: 'Lampu 5V DC' },
    ],
    wires: [
      {
        id: '3v3-dht',
        from: '3V3',
        to: 'dht:VCC',
        color: '#ef4444',
        fromLabel: '3V3',
        toLabel: 'DHT11 VCC',
        detail: 'Catu daya 3.3V untuk sensor suhu & kelembapan DHT11.',
        via: [
          [20, 70.5],
          [20, 14],
          [364, 14],
          [364, 178],
          [436.8, 178],
        ],
      },
      {
        id: 'g27-dht',
        from: 'G27',
        to: 'dht:DATA',
        color: '#10b981',
        fromLabel: 'GPIO27',
        toLabel: 'DHT11 DATA',
        detail: 'Membaca suhu & kelembapan lalu mengirimkannya ke Virtual Pin V1 & V2.',
        via: [
          [32, 227.2],
          [32, 378],
          [350, 378],
          [350, 190],
          [447.7, 190],
        ],
      },
      {
        id: 'g25-relay',
        from: 'G25',
        to: 'relay:IN',
        color: '#06b6d4',
        fromLabel: 'GPIO25',
        toLabel: 'Relay IN',
        detail: 'Menyalakan/mematikan modul relay saat tombol Virtual Pin V0 ditekan di Blynk.',
        via: [
          [18, 195.9],
          [18, 362],
          [374, 362],
          [374, 285],
        ],
      },
      {
        id: 'vin-relay',
        from: 'VIN',
        to: 'relay:VCC',
        color: '#dc2626',
        fromLabel: '5V (VIN)',
        toLabel: 'Relay VCC',
        detail: 'Daya 5V untuk koil relay dan lampu beban 5V DC.',
        via: [
          [44, 352.6],
          [44, 388],
          [386, 388],
          [386, 246.6],
        ],
      },
      {
        id: 'gnd-all',
        from: 'GND_M',
        to: 'relay:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'GND Bersama',
        detail: 'Ground bersama untuk ESP32, DHT11, modul relay, dan lampu 5V DC.',
        via: [
          [332, 164.5],
          [332, 265.8],
        ],
      },
      {
        id: 'no-lamp',
        from: 'relay:NO',
        to: 'lamp:POS',
        color: '#f59e0b',
        fromLabel: 'Relay NO',
        toLabel: 'Lampu 5V (+)',
        detail: 'Keluaran sakelar relay menuju lampu miniatur 5V DC.',
        via: [
          [562, 246.6],
          [562, 304],
          [603.4, 304],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Sensor DHT11', '1× Modul Relay 5V (Trigger 3.3V)', '1× Lampu 5V DC', 'Akun Blynk.Console'],
  },
};

export function ProjectWorkshop({ themeMode = 'dark' }: { themeMode?: 'light' | 'dark' }) {
  const isLight = themeMode === 'light';
  const [id, setId] = useState(projects[0].id);
  const [boardFilter, setBoardFilter] = useState<'all' | 'uno' | 'esp32'>('all');
  const [doneSteps, setDoneSteps] = useState<boolean[]>([]);
  const [showRefWiring, setShowRefWiring] = useState(false);

  const filteredProjects = projects.filter((p) => {
    if (boardFilter === 'uno') return p.board.toLowerCase().includes('uno');
    if (boardFilter === 'esp32') return p.board.toLowerCase().includes('esp32');
    return true;
  });

  const project = projects.find((item) => item.id === id) || projects[0];
  const currentIdx = projects.findIndex((item) => item.id === project.id);
  const root = `/learning-projects/${project.id}/`;
  const visibleBlocks = blockGuide.filter((block) => projectBlocks[project.id]?.includes(block.type));
  const circuitSpec = projectCircuitSpecs[project.id];

  useEffect(() => {
    setDoneSteps(project.steps.map(() => false));
    setShowRefWiring(false);
  }, [project.id, project.steps]);

  const toggleStep = (idx: number) => {
    setDoneSteps((prev) => prev.map((v, i) => (i === idx ? !v : v)));
  };

  function renderBlockFigures(files: string[]) {
    return (
      <div className="space-y-3">
        {files.map((file, index) => {
          const caption =
            files.length > 1
              ? `Susunan Blok Program · Bagian ${index + 1} dari ${files.length}`
              : 'Susunan Blok Program (Blockly)';
          return (
            <figure key={file}>
              <a
                href={root + file}
                target="_blank"
                rel="noreferrer"
                aria-label={`Perbesar ${caption}`}
                className={`group relative block overflow-hidden rounded-xl border p-3 transition ${
                  isLight
                    ? 'border-slate-200 bg-slate-50/80 hover:border-slate-300'
                    : 'border-slate-800 bg-white/95 hover:border-slate-600'
                }`}
              >
                <img
                  src={root + file}
                  alt={`${caption} untuk ${project.title}`}
                  loading="lazy"
                  className="w-full rounded-lg object-contain max-h-[340px]"
                />
                <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                  <ZoomIn className="w-3 h-3" />
                  Perbesar
                </span>
              </a>
              <figcaption className={`mt-1.5 text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {caption} — klik gambar untuk membuka ukuran penuh.
              </figcaption>
            </figure>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-6 w-full max-w-[1440px] mx-auto items-start">
      {/* Left Sidebar: Clean Project Directory */}
      <aside className="w-full lg:w-72 shrink-0 space-y-3">
        {/* Filter pills */}
        <div
          className={`flex gap-1 p-1 rounded-xl border ${
            isLight ? 'bg-slate-100/90 border-slate-200' : 'bg-slate-900/70 border-slate-800'
          }`}
        >
          {(
            [
              { key: 'all', label: `Semua (${projects.length})` },
              { key: 'uno', label: 'Arduino Uno' },
              { key: 'esp32', label: 'ESP32' },
            ] as const
          ).map((f) => {
            const active = boardFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setBoardFilter(f.key)}
                className={`flex-1 py-1.5 px-2 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'bg-slate-800 text-white'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Mobile Dropdown */}
        <div className="lg:hidden">
          <select
            className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-semibold outline-none cursor-pointer ${
              isLight
                ? 'border-slate-300 bg-white text-slate-900'
                : 'border-slate-700 bg-slate-900 text-slate-100'
            }`}
            value={project.id}
            onChange={(e) => setId(e.target.value)}
          >
            {filteredProjects.map((item) => {
              const num = projects.findIndex((p) => p.id === item.id) + 1;
              return (
                <option key={item.id} value={item.id}>
                  {num}. {item.title} ({item.board})
                </option>
              );
            })}
          </select>
        </div>

        {/* Desktop Project List */}
        <div className="hidden lg:flex flex-col gap-1.5 max-h-[calc(100vh-240px)] overflow-y-auto pr-1">
          {filteredProjects.map((item) => {
            const active = item.id === project.id;
            const num = projects.findIndex((p) => p.id === item.id) + 1;
            const isUno = item.board.toLowerCase().includes('uno');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setId(item.id)}
                className={`w-full text-left p-3 rounded-xl border transition cursor-pointer flex items-start gap-2.5 ${
                  active
                    ? isLight
                      ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                      : 'bg-slate-800/90 text-white border-slate-600'
                    : isLight
                    ? 'bg-white border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:border-slate-300'
                    : 'bg-[#0f131d] border-slate-800/80 text-slate-300 hover:bg-slate-900/70 hover:border-slate-700'
                }`}
              >
                <span
                  className={`w-6 h-6 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 ${
                    active
                      ? isLight
                        ? 'bg-white/20 text-white'
                        : 'bg-sky-500/20 text-sky-300'
                      : isLight
                      ? 'bg-slate-100 text-slate-600'
                      : 'bg-slate-800/80 text-slate-400'
                  }`}
                >
                  {num}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold leading-snug line-clamp-2">{item.title}</div>
                  <div className="flex items-center gap-1.5 mt-1.5">
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                        active
                          ? 'bg-white/15 text-slate-200'
                          : isUno
                          ? isLight
                            ? 'bg-teal-50 text-teal-700'
                            : 'bg-teal-500/10 text-teal-300'
                          : isLight
                          ? 'bg-sky-50 text-sky-700'
                          : 'bg-sky-500/10 text-sky-300'
                      }`}
                    >
                      {isUno ? 'Arduino Uno' : 'ESP32'}
                    </span>
                    <span className={`text-[10px] ${active ? 'text-slate-300' : isLight ? 'text-slate-400' : 'text-slate-500'}`}>
                      {projectLevel[item.id] || 'Pemula'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content Area: Spacious 3-Stage Guided Workshop */}
      <div className="flex-1 min-w-0 space-y-6 w-full">
        {/* Project Title & Goal Header */}
        <header
          className={`rounded-2xl border p-5 sm:p-6 ${
            isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 mb-2.5">
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-md border ${
                isLight
                  ? 'bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800/80 border-slate-700 text-slate-200'
              }`}
            >
              <Cpu className="w-3 h-3" />
              <span>{project.board}</span>
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${
                isLight ? 'bg-sky-50 text-sky-700' : 'bg-sky-500/15 text-sky-300'
              }`}
            >
              Proyek {currentIdx + 1} dari {projects.length}
            </span>
            <span
              className={`text-[11px] font-semibold px-2.5 py-1 rounded-md ${
                isLight ? 'bg-emerald-50 text-emerald-700' : 'bg-emerald-500/15 text-emerald-300'
              }`}
            >
              Level {projectLevel[project.id] || 'Pemula'}
            </span>
          </div>

          <h3 className={`text-lg sm:text-xl font-bold tracking-tight ${isLight ? 'text-slate-900' : 'text-white'}`}>
            {project.title}
          </h3>
          <p className={`mt-2 text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
            <span className={`font-semibold ${isLight ? 'text-slate-800' : 'text-slate-100'}`}>Tujuan: </span>
            {project.goal}
          </p>
        </header>

        {/* STAGE 1: Real Device Wiring Diagram */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${
                  isLight ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
                }`}
              >
                1
              </span>
              <h4 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Rakit Rangkaian Perangkat
              </h4>
            </div>
            {project.wiring.length > 0 && (
              <button
                type="button"
                onClick={() => setShowRefWiring((v) => !v)}
                className={`text-xs font-semibold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                  isLight
                    ? 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {showRefWiring ? 'Sembunyikan Skema Tambahan' : 'Lihat Skema Referensi Tambahan'}
              </button>
            )}
          </div>

          {circuitSpec && <RealCircuitBoard spec={circuitSpec} themeMode={themeMode} />}

          {showRefWiring && project.wiring.length > 0 && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                isLight ? 'bg-white border-slate-200' : 'bg-[#0f131d] border-slate-800'
              }`}
            >
              <p className={`text-xs font-semibold ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                Diagram referensi tambahan ({project.board}):
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {project.wiring.map((file) => (
                  <a
                    key={file}
                    href={root + file}
                    target="_blank"
                    rel="noreferrer"
                    className="block rounded-xl border border-slate-200 bg-white p-2.5 hover:border-slate-300 transition"
                  >
                    <img
                      src={root + file}
                      alt={`Referensi rangkaian ${project.title}`}
                      className="w-full max-h-[260px] object-contain"
                      loading="lazy"
                    />
                  </a>
                ))}
              </div>
            </div>
          )}

          {project.note && (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 text-xs sm:text-[13px] leading-relaxed ${
                isLight
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : 'bg-amber-500/[0.07] border-amber-500/25 text-amber-200'
              }`}
            >
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <span className="font-bold">Catatan Keselamatan & Perangkat: </span>
                {project.note}
              </div>
            </div>
          )}
        </section>

        {/* STAGE 2: Blockly Program Structure */}
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
            isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <span
              className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${
                isLight ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
              }`}
            >
              2
            </span>
            <div>
              <h4 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                Susun Program Blok (Blockly)
              </h4>
              <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Susun blok sesuai contoh di bawah ini pada tab Editor, lalu unggah ke board atau jalankan di Simulator.
              </p>
            </div>
          </div>

          {renderBlockFigures(project.blocks)}

          {visibleBlocks.length > 0 && (
            <div className={`pt-4 border-t ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
              <div className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wider mb-3 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                <Blocks className="w-3.5 h-3.5" />
                <span>Mengenal Blok yang Dipakai ({visibleBlocks.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {visibleBlocks.map((block) => (
                  <article
                    key={block.type}
                    className={`rounded-xl border p-3.5 flex flex-col gap-2.5 ${
                      isLight
                        ? 'border-slate-200/80 bg-slate-50/70'
                        : 'border-slate-800 bg-slate-900/50'
                    }`}
                  >
                    <div className="bg-white rounded-lg p-2 flex items-center justify-center border border-slate-100">
                      <img
                        src={blockImages[`../../assets/lessons/blocks/${block.type}.png`]}
                        alt={`Blok ${block.label}`}
                        className="max-h-14 max-w-full object-contain"
                        loading="lazy"
                      />
                    </div>
                    <div>
                      <h5 className={`text-xs font-bold ${isLight ? 'text-slate-900' : 'text-slate-100'}`}>
                        {block.label}
                      </h5>
                      <p className={`text-xs mt-1 leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                        {block.steps[0]}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* STAGE 3: Step-by-Step Testing & Troubleshooting */}
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
            isLight ? 'bg-white border-slate-200/90 shadow-xs' : 'bg-[#0f131d] border-slate-800/90'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center ${
                  isLight ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-900'
                }`}
              >
                3
              </span>
              <div>
                <h4 className={`text-sm sm:text-base font-bold ${isLight ? 'text-slate-900' : 'text-white'}`}>
                  Langkah Pengujian &amp; Evaluasi
                </h4>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  Klik tiap langkah setelah selesai dikerjakan untuk melacak progresmu.
                </p>
              </div>
            </div>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-slate-900 border-slate-800 text-slate-400'}`}>
              {doneSteps.filter(Boolean).length}/{project.steps.length} Selesai
            </span>
          </div>

          <ol className="space-y-2.5">
            {project.steps.map((step, i) => {
              const checked = !!doneSteps[i];
              return (
                <li key={step}>
                  <button
                    type="button"
                    onClick={() => toggleStep(i)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer flex items-start gap-3 ${
                      checked
                        ? isLight
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : 'bg-emerald-500/[0.08] border-emerald-500/30'
                        : isLight
                        ? 'bg-slate-50/60 border-slate-200/80 hover:border-slate-300'
                        : 'bg-slate-900/50 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 text-[11px] font-bold transition ${
                        checked
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : isLight
                          ? 'bg-white border-slate-300 text-slate-600'
                          : 'bg-slate-950 border-slate-700 text-slate-400'
                      }`}
                    >
                      {checked ? <Check className="w-3 h-3 stroke-[3]" /> : i + 1}
                    </span>
                    <span
                      className={`text-xs sm:text-sm leading-relaxed ${
                        checked
                          ? 'line-through opacity-70'
                          : isLight
                          ? 'text-slate-700'
                          : 'text-slate-200'
                      }`}
                    >
                      {step}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1">
            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isLight
                  ? 'bg-emerald-50/60 border-emerald-200/80 text-slate-700'
                  : 'bg-emerald-500/[0.06] border-emerald-500/20 text-slate-300'
              }`}
            >
              <div className={`flex items-center gap-1.5 text-xs font-bold ${isLight ? 'text-emerald-800' : 'text-emerald-400'}`}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Hasil yang Diharapkan</span>
              </div>
              <p className="text-xs sm:text-[13px] leading-relaxed">{project.result}</p>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isLight
                  ? 'bg-amber-50/60 border-amber-200/80 text-slate-700'
                  : 'bg-amber-500/[0.06] border-amber-500/20 text-slate-300'
              }`}
            >
              <div className={`flex items-center gap-1.5 text-xs font-bold ${isLight ? 'text-amber-800' : 'text-amber-400'}`}>
                <Wrench className="w-3.5 h-3.5" />
                <span>Jika Belum Berhasil</span>
              </div>
              <p className="text-xs sm:text-[13px] leading-relaxed">{project.fix}</p>
            </div>

            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                isLight
                  ? 'bg-sky-50/60 border-sky-200/80 text-slate-700'
                  : 'bg-sky-500/[0.06] border-sky-500/20 text-slate-300'
              }`}
            >
              <div className={`flex items-center gap-1.5 text-xs font-bold ${isLight ? 'text-sky-800' : 'text-sky-400'}`}>
                <Trophy className="w-3.5 h-3.5" />
                <span>Tantangan Lanjutan</span>
              </div>
              <p className="text-xs sm:text-[13px] leading-relaxed">{project.challenge}</p>
            </div>
          </div>

          {/* Prev / Next Project Footer */}
          <div className={`flex items-center justify-between pt-4 border-t ${isLight ? 'border-slate-100' : 'border-slate-800/80'}`}>
            <button
              type="button"
              disabled={currentIdx <= 0}
              onClick={() => setId(projects[Math.max(0, currentIdx - 1)].id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer disabled:opacity-40 ${
                isLight
                  ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Proyek Sebelumnya</span>
            </button>

            <button
              type="button"
              disabled={currentIdx >= projects.length - 1}
              onClick={() => setId(projects[Math.min(projects.length - 1, currentIdx + 1)].id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-white text-xs font-semibold transition cursor-pointer disabled:opacity-40 shadow-xs"
              style={{ background: 'var(--accent-primary)' }}
            >
              <span>Proyek Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

// Keep unused icon reference clean if tree-shaken
void AlertCircle;

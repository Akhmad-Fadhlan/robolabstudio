import { RealCircuitBoard, type CircuitSpec } from './RealCircuitBoard';

// ============================================================================
// REAL-DEVICE CIRCUIT SPECS — ARDUINO UNO R3 (8 Lessons)
// Coordinates calibrated 1:1 with public/Arduino-Fixed.svg & Simulator parts
// ============================================================================

const UNO_POS = { x: 44, y: 68 };
const UNO_VIEW = { width: 700, height: 372 };

const unoCircuitSpecs: CircuitSpec[] = [
  // Lesson 0: Arsitektur & Pinout Arduino Uno (USB + LED Onboard D13)
  {
    board: 'uno',
    boardPos: { x: 248, y: 68 },
    viewBox: UNO_VIEW,
    title: 'Rangkaian Dasar — Arduino Uno & Kabel USB',
    subtitle: 'Belum perlu kabel jumper tambahan; LED bawaan (L) sudah terpasang di Pin D13.',
    highlightBoardPins: [
      { pin: 'D13', label: 'D13', color: '#f59e0b' },
      { pin: '5V', label: '5V', color: '#ef4444' },
      { pin: 'GND_B', label: 'GND', color: '#64748b' },
      { pin: 'A0', label: 'A0', color: '#10b981' },
    ],
    parts: [
      {
        id: 'pc',
        kind: 'pc-usb',
        x: 36,
        y: 84,
        label: 'Komputer / Laptop',
        lines: ['> Serial 9600 bps', '> Pin 13: HIGH (5V)'],
      },
    ],
    wires: [
      {
        id: 'usb-cable',
        from: 'pc:USB',
        to: 'USB',
        color: '#0ea5e9',
        fromLabel: 'USB Komputer',
        toLabel: 'Port USB-B Uno',
        detail: 'Memberi daya 5V sekaligus jalur unggah program dan Serial Monitor.',
        via: [
          [22, 126],
          [22, 200],
          [214, 200],
          [214, 126],
        ],
      },
    ],
    bom: ['Arduino Uno R3', 'Kabel USB Data (Type-B)'],
  },

  // Lesson 1: Digital Output — Dual LED (Merah D8, Hijau D9) + 2x Resistor 220Ω
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Digital Output — 2 LED & Resistor 220Ω',
    subtitle: 'Setiap LED wajib diberi resistor seri agar arus tetap aman di bawah 20 mA.',
    parts: [
      { id: 'ledR', kind: 'led', x: 446, y: 86, scale: 0.62, color: '#ef4444', label: 'LED Merah' },
      { id: 'ledG', kind: 'led', x: 562, y: 86, scale: 0.62, color: '#10b981', label: 'LED Hijau' },
    ],
    wires: [
      {
        id: 'd8-red',
        from: 'D8',
        to: 'ledR:A',
        color: '#ef4444',
        fromLabel: 'D8',
        toLabel: 'LED Merah (+)',
        detail: 'Lewat resistor 220Ω menuju kaki panjang (Anoda +) LED Merah.',
        via: [
          [238.9, 44],
          [424, 44],
          [424, 232],
          [520.4, 232],
        ],
        resistor: { ohms: '220Ω', x: 356, y: 44, orientation: 'h' },
      },
      {
        id: 'd9-green',
        from: 'D9',
        to: 'ledG:A',
        color: '#10b981',
        fromLabel: 'D9',
        toLabel: 'LED Hijau (+)',
        detail: 'Lewat resistor 220Ω menuju kaki panjang (Anoda +) LED Hijau.',
        via: [
          [228, 22],
          [668, 22],
          [668, 232],
          [636.4, 232],
        ],
        resistor: { ohms: '220Ω', x: 468, y: 22, orientation: 'h' },
      },
      {
        id: 'gnd-red',
        from: 'GND_B',
        to: 'ledR:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED Merah (−)',
        detail: 'Kaki pendek (Katoda −) LED Merah kembali ke jalur Ground (0V).',
        via: [
          [239.8, 332],
          [493.1, 332],
        ],
      },
      {
        id: 'gnd-green',
        from: 'GND_P',
        to: 'ledG:K',
        color: '#64748b',
        fromLabel: 'GND',
        toLabel: 'LED Hijau (−)',
        detail: 'Kaki pendek (Katoda −) LED Hijau kembali ke jalur Ground (0V).',
        via: [
          [250.9, 348],
          [609.1, 348],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× LED Merah', '1× LED Hijau', '2× Resistor 220Ω', 'Kabel Jumper'],
  },

  // Lesson 2: Digital Input — Push Button INPUT_PULLUP (D2 & GND)
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Digital Input — Push Button (INPUT_PULLUP)',
    subtitle: 'Resistor pull-up internal Arduino aktif, sehingga tombol cukup dihubungkan ke D2 dan GND.',
    highlightBoardPins: [{ pin: 'D13', label: 'LED L', color: '#f59e0b' }],
    parts: [
      { id: 'btn', kind: 'button', x: 492, y: 120, scale: 1.05, label: 'Push Button' },
    ],
    wires: [
      {
        id: 'd2-btn',
        from: 'D2',
        to: 'btn:SIG',
        color: '#0ea5e9',
        fromLabel: 'D2',
        toLabel: 'Tombol (SIG)',
        detail: 'Pin D2 membaca kondisi tombol: HIGH saat dilepas, LOW saat ditekan.',
        via: [
          [322.1, 44],
          [454, 44],
          [454, 246],
          [531.9, 246],
        ],
      },
      {
        id: 'gnd-btn',
        from: 'GND_B',
        to: 'btn:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Tombol (GND)',
        detail: 'Saat tombol ditekan, jalur D2 tersambung langsung ke 0V (Ground).',
        via: [
          [239.8, 332],
          [578.1, 332],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Push Button', '2× Kabel Jumper'],
  },

  // Lesson 3: Analog Input — Potensiometer 10kΩ (5V, A0, GND)
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Analog Input — Potensiometer 10kΩ (ADC)',
    subtitle: 'Putaran knop mengubah tegangan 0–5V di kaki tengah yang dibaca oleh pin A0.',
    parts: [
      { id: 'pot', kind: 'pot', x: 468, y: 84, scale: 0.85, label: 'Potensiometer 10kΩ' },
    ],
    wires: [
      {
        id: '5v-pot',
        from: '5V',
        to: 'pot:VCC',
        color: '#ef4444',
        fromLabel: '5V',
        toLabel: 'Pot (VCC)',
        detail: 'Tegangan referensi atas 5V masuk ke kaki kiri potensiometer.',
        via: [
          [228.8, 344],
          [530.9, 344],
        ],
      },
      {
        id: 'a0-pot',
        from: 'A0',
        to: 'pot:SIG',
        color: '#10b981',
        fromLabel: 'A0',
        toLabel: 'Pot (SIG / Tengah)',
        detail: 'Kaki tengah (wiper) mengirim tegangan analog 0–5V ke ADC 10-bit.',
        via: [
          [294.4, 326],
          [553, 326],
        ],
      },
      {
        id: 'gnd-pot',
        from: 'GND_B',
        to: 'pot:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Pot (GND)',
        detail: 'Kaki kanan terhubung ke 0V sebagai batas bawah pembagi tegangan.',
        via: [
          [239.8, 358],
          [575.1, 358],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Potensiometer 10kΩ', '3× Kabel Jumper'],
  },

  // Lesson 4: PWM — LED Dimmer pada Pin ~D9 + Resistor 220Ω
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian PWM — Pengatur Kecerahan LED (~D9)',
    subtitle: 'Pin bertanda tilde (~) seperti D9 mendukung sinyal PWM untuk mengatur terang-redup LED.',
    parts: [
      { id: 'ledPwm', kind: 'led', x: 492, y: 86, scale: 0.68, color: '#a855f7', label: 'LED Dimmer (~D9)' },
    ],
    wires: [
      {
        id: 'd9-pwm',
        from: 'D9',
        to: 'ledPwm:A',
        color: '#a855f7',
        fromLabel: '~D9',
        toLabel: 'LED (+)',
        detail: 'Sinyal PWM 490 Hz mengalir lewat resistor 220Ω ke kaki positif LED.',
        via: [
          [228, 40],
          [608, 40],
          [608, 240],
          [573.6, 240],
        ],
        resistor: { ohms: '220Ω', x: 420, y: 40, orientation: 'h' },
      },
      {
        id: 'gnd-pwm',
        from: 'GND_B',
        to: 'ledPwm:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED (−)',
        detail: 'Kaki negatif (Katoda −) LED kembali ke pin GND Arduino Uno.',
        via: [
          [239.8, 332],
          [543.7, 332],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× LED 5mm', '1× Resistor 220Ω', '2× Kabel Jumper'],
  },

  // Lesson 5: Serial UART Telemetry (USB + TX/RX)
  {
    board: 'uno',
    boardPos: { x: 248, y: 68 },
    viewBox: UNO_VIEW,
    title: 'Komunikasi Serial UART — Arduino ke Komputer',
    subtitle: 'Data dari Serial.println() dikirim melalui jalur TX/RX internal chip USB ke Serial Monitor.',
    highlightBoardPins: [
      { pin: 'D1', label: 'TX (D1)', color: '#f59e0b' },
      { pin: 'D0', label: 'RX (D0)', color: '#10b981' },
    ],
    parts: [
      {
        id: 'pc',
        kind: 'pc-usb',
        x: 34,
        y: 84,
        label: 'Serial Monitor (9600 bps)',
        lines: ['> Telemetry Ready', '> Uptime: 14 detik'],
      },
    ],
    wires: [
      {
        id: 'usb-uart',
        from: 'pc:USB',
        to: 'USB',
        color: '#0ea5e9',
        fromLabel: 'USB PC',
        toLabel: 'Port USB Uno',
        detail: 'Jalur komunikasi serial dua arah (pastikan baud rate sama, misal 9600).',
        via: [
          [20, 126],
          [20, 198],
          [214, 198],
          [214, 126],
        ],
      },
    ],
    bom: ['Arduino Uno R3', 'Kabel USB Data'],
  },

  // Lesson 6: I2C LCD 16x2 (5V, GND, A4 SDA, A5 SCL)
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Bus I2C — Layar LCD 16×2 I2C',
    subtitle: 'Protokol I2C cukup memakai 2 kabel data (A4 SDA & A5 SCL) ditambah daya 5V dan GND.',
    parts: [
      {
        id: 'lcd',
        kind: 'lcd',
        x: 452,
        y: 78,
        scale: 1.12,
        label: 'LCD 16×2 I2C (0x27)',
        lines: ['HALO ROBOLAB!', 'I2C ADDR: 0x27'],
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
        detail: 'Daya 5V untuk menyalakan lampu latar dan chip pengendali layar.',
        via: [
          [228.8, 346],
          [428, 346],
          [428, 171],
        ],
      },
      {
        id: 'lcd-gnd',
        from: 'GND_B',
        to: 'lcd:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LCD GND',
        detail: 'Ground bersama antara Arduino Uno dan modul LCD I2C.',
        via: [
          [239.8, 358],
          [416, 358],
          [416, 160.9],
        ],
      },
      {
        id: 'lcd-sda',
        from: 'A4',
        to: 'lcd:SDA',
        color: '#10b981',
        fromLabel: 'A4 (SDA)',
        toLabel: 'LCD SDA',
        detail: 'Jalur data serial I2C untuk mengirim huruf dan angka ke layar.',
        via: [
          [337.8, 332],
          [440, 332],
          [440, 181],
        ],
      },
      {
        id: 'lcd-scl',
        from: 'A5',
        to: 'lcd:SCL',
        color: '#0ea5e9',
        fromLabel: 'A5 (SCL)',
        toLabel: 'LCD SCL',
        detail: 'Jalur clock I2C untuk menyamakan tempo pengiriman data.',
        via: [
          [348.4, 318],
          [452, 318],
          [452, 191.1],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Modul LCD 16×2 I2C', '4× Kabel Jumper Female-Male'],
  },

  // Lesson 7: External Interrupt (D2 INT0 + Push Button)
  {
    board: 'uno',
    boardPos: UNO_POS,
    viewBox: UNO_VIEW,
    title: 'Rangkaian Hardware Interrupt — Tombol pada Pin D2 (INT0)',
    subtitle: 'Hanya pin D2 dan D3 di Arduino Uno yang mendukung External Interrupt seketika.',
    highlightBoardPins: [{ pin: 'D13', label: 'LED L', color: '#f59e0b' }],
    parts: [
      { id: 'btn', kind: 'button', x: 492, y: 120, scale: 1.05, label: 'Tombol Interupsi (INT0)' },
    ],
    wires: [
      {
        id: 'd2-int',
        from: 'D2',
        to: 'btn:SIG',
        color: '#f43f5e',
        fromLabel: 'D2 (INT0)',
        toLabel: 'Tombol (SIG)',
        detail: 'Memicu fungsi ISR seketika saat tombol ditekan (FALLING), tanpa menunggu delay().',
        via: [
          [322.1, 44],
          [454, 44],
          [454, 246],
          [531.9, 246],
        ],
      },
      {
        id: 'gnd-int',
        from: 'GND_B',
        to: 'btn:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Tombol (GND)',
        detail: 'Menarik pin D2 ke 0V (LOW) untuk menghasilkan sinyal tepi turun (FALLING).',
        via: [
          [239.8, 332],
          [578.1, 332],
        ],
      },
    ],
    bom: ['Arduino Uno R3', '1× Push Button', '2× Kabel Jumper'],
  },
];

// ============================================================================
// REAL-DEVICE CIRCUIT SPECS — ESP32 DEVKITC V4 (11 MicroPython Lessons)
// Coordinates calibrated 1:1 with public/1666364456Esp32_devkitc_v4.svg
// ============================================================================

const ESP_POS = { x: 86, y: 24 };
const ESP_VIEW = { width: 680, height: 396 };

const makeEspLedSpec = (
  title: string,
  subtitle: string,
  ledLabel: string,
  ledColor: string,
  withWifi = false
): CircuitSpec => ({
  board: 'esp32',
  boardPos: ESP_POS,
  viewBox: ESP_VIEW,
  title,
  subtitle,
  parts: [
    { id: 'led', kind: 'led', x: 454, y: withWifi ? 168 : 118, scale: 0.68, color: ledColor, label: ledLabel },
    ...(withWifi
      ? [
          {
            id: 'wifi',
            kind: 'wifi-router' as const,
            x: 454,
            y: 36,
            scale: 0.92,
            label: 'Wi-Fi 2.4 GHz / Browser',
          },
        ]
      : []),
  ],
  wires: [
    {
      id: 'g2-led',
      from: 'G2',
      to: 'led:A',
      color: ledColor,
      fromLabel: 'GPIO2',
      toLabel: 'LED (+)',
      detail: 'Pin GPIO2 mengalirkan sinyal 3.3V lewat resistor 220Ω ke kaki panjang (+) LED.',
      via: [
        [360, 289.9],
        [434, 289.9],
        [434, withWifi ? 314 : 264],
        [535.6, withWifi ? 314 : 264],
      ],
      resistor: { ohms: '220Ω', x: 382, y: 289.9, orientation: 'h' },
    },
    {
      id: 'gnd-led',
      from: 'GND_M',
      to: 'led:K',
      color: '#475569',
      fromLabel: 'GND',
      toLabel: 'LED (−)',
      detail: 'Kaki pendek (−) LED dihubungkan kembali ke pin GND ESP32.',
      via: [
        [390, 164.5],
        [390, withWifi ? 336 : 286],
        [505.7, withWifi ? 336 : 286],
      ],
    },
    ...(withWifi
      ? [
          {
            id: 'wifi-link',
            from: 'WIFI',
            to: 'wifi:SIGNAL',
            color: '#0ea5e9',
            fromLabel: 'Antena Wi-Fi',
            toLabel: 'Router / HP',
            detail: 'Koneksi nirkabel 2.4 GHz antara ESP32 dan jaringan lokal.',
            via: [
              [171, 14],
              [420, 14],
              [420, 74.6],
            ] as Array<[number, number]>,
            dashed: true,
          },
        ]
      : []),
  ],
  bom: withWifi
    ? ['ESP32 DevKitC V4', '1× LED 5mm', '1× Resistor 220Ω', 'Kabel USB & Jaringan Wi-Fi 2.4 GHz']
    : ['ESP32 DevKitC V4', '1× LED 5mm', '1× Resistor 220Ω', '2× Kabel Jumper'],
});

const espCircuitSpecs: CircuitSpec[] = [
  // Lesson 0: Blink LED GPIO2
  makeEspLedSpec(
    'Rangkaian Blink LED — ESP32 & GPIO2',
    'GPIO2 juga terhubung ke LED biru bawaan pada banyak papan ESP32.',
    'LED GPIO2',
    '#38bdf8'
  ),

  // Lesson 1: PWM Kecerahan LED GPIO2
  makeEspLedSpec(
    'Rangkaian PWM Dimmer — ESP32 GPIO2',
    'Sinyal PWM pada ESP32 mengubah kecerahan LED secara halus dari 0 hingga 1023.',
    'LED PWM (GPIO2)',
    '#a855f7'
  ),

  // Lesson 2: ADC Potensiometer (3V3, GPIO34, GND)
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian ADC 12-Bit — Potensiometer pada GPIO34',
    subtitle: 'ESP32 menggunakan tegangan 3.3V (bukan 5V) untuk membaca pin analog GPIO34.',
    parts: [
      { id: 'pot', kind: 'pot', x: 432, y: 102, scale: 0.88, label: 'Potensiometer 10kΩ' },
    ],
    wires: [
      {
        id: '3v3-pot',
        from: '3V3',
        to: 'pot:VCC',
        color: '#ef4444',
        fromLabel: '3V3',
        toLabel: 'Pot (VCC)',
        detail: 'Pin 3.3V menyuplai tegangan aman sesuai batas ADC ESP32.',
        via: [
          [24, 70.5],
          [24, 376],
          [497.1, 376],
        ],
      },
      {
        id: 'g34-pot',
        from: 'G34',
        to: 'pot:SIG',
        color: '#f59e0b',
        fromLabel: 'GPIO34',
        toLabel: 'Pot (SIG)',
        detail: 'Pin input analog GPIO34 membaca tegangan 0–3.3V menjadi angka 0–4095.',
        via: [
          [40, 133.2],
          [40, 362],
          [520, 362],
        ],
      },
      {
        id: 'gnd-pot',
        from: 'GND_M',
        to: 'pot:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Pot (GND)',
        detail: 'Kaki ground potensiometer tersambung ke pin GND ESP32.',
        via: [
          [348, 164.5],
          [348, 344],
          [542.9, 344],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Potensiometer 10kΩ', '3× Kabel Jumper'],
  },

  // Lesson 3: Protokol I2C & OLED SSD1306 (3V3, GND, GPIO22 SCL, GPIO21 SDA)
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian I2C — Layar OLED SSD1306 (0x3C)',
    subtitle: 'Pin default I2C di ESP32 adalah GPIO21 (SDA) dan GPIO22 (SCL).',
    parts: [
      {
        id: 'oled',
        kind: 'oled',
        x: 438,
        y: 126,
        scale: 1.28,
        label: 'OLED SSD1306 0.96"',
        lines: ['ROBOLAB STUDIO', 'MicroPython IoT'],
      },
    ],
    wires: [
      {
        id: 'oled-3v3',
        from: '3V3',
        to: 'oled:VCC',
        color: '#ef4444',
        fromLabel: '3V3',
        toLabel: 'OLED VCC',
        detail: 'Catu daya 3.3V untuk modul layar OLED SSD1306.',
        via: [
          [28, 70.5],
          [28, 14],
          [507.1, 14],
        ],
      },
      {
        id: 'oled-gnd',
        from: 'GND_R',
        to: 'oled:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'OLED GND',
        detail: 'Jalur Ground bersama antara ESP32 dan layar OLED.',
        via: [
          [484.1, 70.5],
        ],
      },
      {
        id: 'oled-scl',
        from: 'G22',
        to: 'oled:SCL',
        color: '#0ea5e9',
        fromLabel: 'GPIO22 (SCL)',
        toLabel: 'OLED SCL',
        detail: 'Sinyal clock I2C dari pin GPIO22 ESP32.',
        via: [
          [530.2, 101.8],
        ],
      },
      {
        id: 'oled-sda',
        from: 'G21',
        to: 'oled:SDA',
        color: '#10b981',
        fromLabel: 'GPIO21 (SDA)',
        toLabel: 'OLED SDA',
        detail: 'Jalur data I2C untuk menggambar teks dan grafik di OLED.',
        via: [
          [380, 148.8],
          [380, 114],
          [553.2, 114],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Layar OLED SSD1306 I2C', '4× Kabel Jumper'],
  },

  // Lesson 4: Ultrasonic HC-SR04 (VIN 5V, GPIO12 TRIG, GPIO13 ECHO, GND)
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Sensor Jarak — Ultrasonik HC-SR04',
    subtitle: 'TRIG memancarkan pulsa suara ultrasonik dan ECHO menerima pantulannya.',
    parts: [
      { id: 'sr04', kind: 'ultrasonic', x: 400, y: 74, scale: 1.05, label: 'Sensor Ultrasonik HC-SR04' },
    ],
    wires: [
      {
        id: 'sr04-vcc',
        from: 'VIN',
        to: 'sr04:VCC',
        color: '#ef4444',
        fromLabel: '5V (VIN)',
        toLabel: 'HC-SR04 VCC',
        detail: 'Sensor HC-SR04 standar membutuhkan tegangan 5V dari pin VIN.',
        via: [
          [20, 352.6],
          [20, 382],
          [488.2, 382],
        ],
      },
      {
        id: 'sr04-trig',
        from: 'G12',
        to: 'sr04:TRIG',
        color: '#0ea5e9',
        fromLabel: 'GPIO12',
        toLabel: 'HC-SR04 TRIG',
        detail: 'Pin pemicu (output) yang mengirim pulsa 10 mikrodetik.',
        via: [
          [44, 258.6],
          [44, 348],
          [498.7, 348],
        ],
      },
      {
        id: 'sr04-echo',
        from: 'G13',
        to: 'sr04:ECHO',
        color: '#10b981',
        fromLabel: 'GPIO13',
        toLabel: 'HC-SR04 ECHO',
        detail: 'Pin penerima pantulan (gunakan pembagi tegangan 3.3V pada rangkaian fisik).',
        via: [
          [32, 289.9],
          [32, 366],
          [510.2, 366],
        ],
      },
      {
        id: 'sr04-gnd',
        from: 'GND_M',
        to: 'sr04:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'HC-SR04 GND',
        detail: 'Jalur Ground bersama untuk sensor HC-SR04.',
        via: [
          [356, 164.5],
          [356, 326],
          [520.8, 326],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Sensor Ultrasonik HC-SR04', '4× Kabel Jumper', 'Pembagi Tegangan 1kΩ/2kΩ (untuk ECHO)'],
  },

  // Lesson 5: Multitasking uasyncio — 2 LED (GPIO2 & GPIO4)
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Multitasking — 2 LED Independen (GPIO2 & GPIO4)',
    subtitle: 'Kedua LED berkedip dengan ritme berbeda secara bersamaan menggunakan uasyncio.',
    parts: [
      { id: 'led1', kind: 'led', x: 408, y: 88, scale: 0.62, color: '#38bdf8', label: 'LED 1 (0.2 dtk)' },
      { id: 'led2', kind: 'led', x: 536, y: 88, scale: 0.62, color: '#a855f7', label: 'LED 2 (1.0 dtk)' },
    ],
    wires: [
      {
        id: 'g2-l1',
        from: 'G2',
        to: 'led1:A',
        color: '#38bdf8',
        fromLabel: 'GPIO2',
        toLabel: 'LED 1 (+)',
        detail: 'Task 1 mengedipkan LED biru cepat setiap 0.2 detik lewat resistor 220Ω.',
        via: [
          [482.4, 289.9],
        ],
        resistor: { ohms: '220Ω', x: 374, y: 289.9, orientation: 'h' },
      },
      {
        id: 'g4-l2',
        from: 'G4',
        to: 'led2:A',
        color: '#a855f7',
        fromLabel: 'GPIO4',
        toLabel: 'LED 2 (+)',
        detail: 'Task 2 mengedipkan LED ungu lambat setiap 1.0 detik lewat resistor 220Ω.',
        via: [
          [610.4, 258.6],
        ],
        resistor: { ohms: '220Ω', x: 374, y: 258.6, orientation: 'h' },
      },
      {
        id: 'gnd-l1',
        from: 'GND_M',
        to: 'led1:K',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'LED 1 (−)',
        detail: 'Katoda LED 1 kembali ke pin GND.',
        via: [
          [350, 164.5],
          [350, 326],
          [455.1, 326],
        ],
      },
      {
        id: 'gnd-l2',
        from: 'GND_R',
        to: 'led2:K',
        color: '#64748b',
        fromLabel: 'GND',
        toLabel: 'LED 2 (−)',
        detail: 'Katoda LED 2 kembali ke pin GND.',
        via: [
          [334, 70.5],
          [334, 346],
          [583.1, 346],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '2× LED 5mm', '2× Resistor 220Ω', 'Kabel Jumper'],
  },

  // Lesson 6: Web Server IoT & WiFi (GPIO2 LED + Wi-Fi)
  makeEspLedSpec(
    'Rangkaian Web Server IoT — Kendali LED via Wi-Fi',
    'ESP32 menyajikan halaman web lokal untuk menyalakan dan mematikan LED dari HP atau laptop.',
    'LED Web (GPIO2)',
    '#10b981',
    true
  ),

  // Lesson 7: Kontrol PID Robot (Servo Output GPIO5 + Pot Feedback GPIO34)
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Loop Kendali PID — Aktuator Servo & Sensor Posisi',
    subtitle: 'ESP32 membaca posisi sudut dari GPIO34 lalu mengoreksi sinyal PWM ke GPIO5.',
    parts: [
      { id: 'srv', kind: 'servo', x: 404, y: 158, scale: 0.78, label: 'Aktuator (GPIO5)' },
      { id: 'pot', kind: 'pot', x: 526, y: 34, scale: 0.66, label: 'Sensor Feedback' },
    ],
    wires: [
      {
        id: 'g5-srv',
        from: 'G5',
        to: 'srv:SIG',
        color: '#f59e0b',
        fromLabel: 'GPIO5 (PWM)',
        toLabel: 'Servo (SIG)',
        detail: 'Keluaran kendali PID mengatur sudut servo menuju target setpoint.',
        via: [
          [378, 211.5],
          [378, 144],
          [491.4, 144],
        ],
      },
      {
        id: 'vin-srv',
        from: 'VIN',
        to: 'srv:VCC',
        color: '#ef4444',
        fromLabel: '5V (VIN)',
        toLabel: 'Servo (VCC)',
        detail: 'Catu daya 5V untuk motor servo.',
        via: [
          [22, 352.6],
          [22, 382],
          [364, 382],
          [364, 130],
          [482, 130],
        ],
      },
      {
        id: 'gnd-srv',
        from: 'GND_M',
        to: 'srv:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'Servo (GND)',
        detail: 'Ground bersama untuk aktuator dan sensor feedback.',
        via: [
          [348, 164.5],
          [348, 118],
          [472.6, 118],
        ],
      },
      {
        id: 'g34-fb',
        from: 'G34',
        to: 'pot:SIG',
        color: '#10b981',
        fromLabel: 'GPIO34 (ADC)',
        toLabel: 'Sensor Feedback',
        detail: 'Membaca posisi aktual (Process Variable) untuk menghitung nilai Error.',
        via: [
          [40, 133.2],
          [40, 14],
          [592, 14],
          [592, 168],
        ],
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Motor Servo SG90', '1× Potensiometer (Feedback)', 'Kabel Jumper'],
  },

  // Lesson 8: WebSocket Realtime
  makeEspLedSpec(
    'Rangkaian WebSocket Realtime — ESP32 & LED Status',
    'ESP32 menjaga koneksi WebSocket tetap terbuka untuk kirim-terima data secara seketika.',
    'LED Status (GPIO2)',
    '#0ea5e9',
    true
  ),

  // Lesson 9: WebSocket & Gemini AI Voice
  makeEspLedSpec(
    'Rangkaian Kendali Suara Gemini AI — ESP32 & LED',
    'Perintah suara dari browser diterjemahkan Gemini AI lalu dikirim ke ESP32 untuk mengatur GPIO2.',
    'LED AI (GPIO2)',
    '#a855f7',
    true
  ),

  // Lesson 10: INMP441 I2S Microphone + LED Status
  {
    board: 'esp32',
    boardPos: ESP_POS,
    viewBox: ESP_VIEW,
    title: 'Rangkaian Audio Digital — Mikrofon I2S INMP441 & ESP32',
    subtitle: 'Mikrofon digital mengirim sampel suara langsung lewat 3 jalur I2S: SCK, WS, dan SD.',
    parts: [
      { id: 'mic', kind: 'inmp441', x: 430, y: 66, scale: 1.15, label: 'Mikrofon I2S INMP441' },
      { id: 'led', kind: 'led', x: 544, y: 222, scale: 0.54, color: '#38bdf8', label: 'LED Respons' },
    ],
    wires: [
      {
        id: 'mic-vdd',
        from: '3V3',
        to: 'mic:VDD',
        color: '#ef4444',
        fromLabel: '3V3',
        toLabel: 'INMP441 VDD',
        detail: 'Mikrofon INMP441 bekerja pada tegangan 3.3V (jangan gunakan 5V).',
        via: [
          [28, 70.5],
          [28, 16],
          [380, 16],
          [380, 93.6],
        ],
      },
      {
        id: 'mic-gnd',
        from: 'GND_R',
        to: 'mic:GND',
        color: '#475569',
        fromLabel: 'GND',
        toLabel: 'INMP441 GND',
        detail: 'Hubungkan pin GND dan L/R mikrofon ke GND untuk kanal audio kiri.',
        via: [
          [366, 70.5],
          [366, 114.3],
        ],
      },
      {
        id: 'mic-sd',
        from: 'G32',
        to: 'mic:SD',
        color: '#f59e0b',
        fromLabel: 'GPIO32',
        toLabel: 'INMP441 SD',
        detail: 'Jalur Serial Data (DOUT) pembawa sinyal suara digital ke ESP32.',
        via: [
          [42, 164.5],
          [42, 382],
          [350, 382],
          [350, 135],
        ],
      },
      {
        id: 'mic-ws',
        from: 'G15',
        to: 'mic:WS',
        color: '#10b981',
        fromLabel: 'GPIO15',
        toLabel: 'INMP441 WS',
        detail: 'Word Select (LRCLK) menentukan waktu pengambilan sampel kiri/kanan.',
        via: [
          [364, 305.6],
          [364, 155.7],
        ],
      },
      {
        id: 'mic-sck',
        from: 'G14',
        to: 'mic:SCK',
        color: '#0ea5e9',
        fromLabel: 'GPIO14',
        toLabel: 'INMP441 SCK',
        detail: 'Serial Clock (BCLK) sebagai detak sinkronisasi data audio I2S.',
        via: [
          [24, 242.9],
          [24, 368],
          [336, 368],
          [336, 176.4],
        ],
      },
      {
        id: 'ai-led',
        from: 'G2',
        to: 'led:A',
        color: '#38bdf8',
        fromLabel: 'GPIO2',
        toLabel: 'LED Status (+)',
        detail: 'LED indikator menyala saat ESP32 memproses perintah suara AI.',
        via: [
          [480, 289.9],
          [480, 336],
          [608.8, 336],
        ],
        resistor: { ohms: '220Ω', x: 432, y: 289.9, orientation: 'h' },
      },
    ],
    bom: ['ESP32 DevKitC V4', '1× Modul INMP441 I2S', '1× LED 5mm & Resistor 220Ω', 'Kabel Jumper'],
  },
];

export function LessonWiring({
  category,
  index,
  themeMode = 'dark',
}: {
  category: 'fundamental' | 'hardware' | 'micropython';
  index: number;
  themeMode?: 'light' | 'dark';
}) {
  if (category === 'fundamental') return null;
  const spec = category === 'hardware' ? unoCircuitSpecs[index] : espCircuitSpecs[index];
  if (!spec) return null;

  return <RealCircuitBoard spec={spec} themeMode={themeMode} />;
}

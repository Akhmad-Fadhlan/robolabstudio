export type BoardCategory = 'all' | 'iot' | 'arduino' | 'arm' | 'education';

export type BoardAccent =
  | 'sky'
  | 'indigo'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose';

export interface BoardCatalogItem {
  id: string;
  /** Exact board string used by the main IDE / TopMenuBar (`board` state) */
  ideValue?: string;
  /** Exact board string used by the Hardware Simulator (`simBoard` state) */
  simValue?: string;
  name: string;
  shortName: string;
  vendor: string;
  chip: string;
  category: Exclude<BoardCategory, 'all'>;
  image: string;
  /** Optional subtle zoom/fit hint for photo framing */
  imageFit?: 'contain' | 'cover';
  voltage: string;
  clock: string;
  pins: string;
  connectivity: string;
  languages: string[];
  accent: BoardAccent;
  popular?: boolean;
  taglineId: string;
  taglineEn: string;
}

export const BOARDS_CATALOG: BoardCatalogItem[] = [
  {
    id: 'esp32-devkit-v1',
    ideValue: 'ESP32 DevKit V1',
    simValue: 'ESP32 DevKit V1',
    name: 'ESP32 DevKit V1',
    shortName: 'ESP32 DevKit',
    vendor: 'Espressif',
    chip: 'Xtensa Dual-Core LX6',
    category: 'iot',
    image: './boards/esp32-devkit-v1.jpg',
    imageFit: 'cover',
    voltage: '3.3V',
    clock: '240 MHz',
    pins: '30 Pin GPIO',
    connectivity: 'Wi-Fi + BLE',
    languages: ['C++', 'Blockly', 'MicroPython'],
    accent: 'indigo',
    popular: true,
    taglineId: 'Board IoT serbaguna dengan Wi-Fi, Bluetooth BLE, dual-core kencang, dan dukungan penuh Blynk & WebSocket.',
    taglineEn: 'Flagship dual-core IoT board with built-in Wi-Fi, BLE, fast ADC, and full cloud/robotic support.',
  },
  {
    id: 'arduino-uno',
    ideValue: 'Arduino Uno',
    simValue: 'Arduino Uno',
    name: 'Arduino Uno R3',
    shortName: 'Arduino Uno',
    vendor: 'Arduino',
    chip: 'ATmega328P (8-bit AVR)',
    category: 'arduino',
    image: './boards/arduino-uno.jpg',
    imageFit: 'cover',
    voltage: '5V',
    clock: '16 MHz',
    pins: '14 Dig · 6 Ana',
    connectivity: 'USB Serial',
    languages: ['C++', 'Blockly'],
    accent: 'teal',
    popular: true,
    taglineId: 'Standar utama belajar elektronika, sensor, servo, dan robotika dengan ekosistem shield & library terlengkap.',
    taglineEn: 'Classic beginner-friendly microcontroller for electronics, sensors, actuators, and classroom labs.',
  },
  {
    id: 'nodemcu-esp8266',
    ideValue: 'NodeMCU / ESP8266',
    simValue: 'ESP8266 NodeMCU',
    name: 'NodeMCU ESP8266',
    shortName: 'ESP8266',
    vendor: 'Espressif / LoLin',
    chip: 'ESP-12E Tensilica L106',
    category: 'iot',
    image: './boards/nodemcu-esp8266.jpg',
    imageFit: 'contain',
    voltage: '3.3V',
    clock: '80 / 160 MHz',
    pins: '11 GPIO · 1 ADC',
    connectivity: 'Wi-Fi 2.4GHz',
    languages: ['C++', 'Blockly', 'MicroPython'],
    accent: 'sky',
    popular: true,
    taglineId: 'Pilihan ekonomis dan ringkas untuk smart home, relay Wi-Fi, dashboard sensor cloud, dan proyek IoT ringan.',
    taglineEn: 'Compact Wi-Fi microcontroller ideal for smart-home relays, telemetry nodes, and lightweight IoT apps.',
  },
  {
    id: 'bbc-microbit',
    ideValue: 'BBC micro:bit',
    simValue: 'BBC micro:bit',
    name: 'BBC micro:bit V2',
    shortName: 'micro:bit',
    vendor: 'BBC / Nordic',
    chip: 'nRF52833 Cortex-M4',
    category: 'education',
    image: './boards/bbc-microbit.jpg',
    imageFit: 'contain',
    voltage: '3.3V',
    clock: '64 MHz',
    pins: 'LED 5×5 · Edge',
    connectivity: 'BLE + Radio',
    languages: ['MicroPython', 'Blockly'],
    accent: 'amber',
    popular: true,
    taglineId: 'Dirancang untuk edukasi STEM: dilengkapi matriks LED 5×5, speaker, mikrofon, kompas, dan akselerometer bawaan.',
    taglineEn: 'Built for STEM classrooms with an onboard 5×5 LED matrix, speaker, mic, compass, and radio.',
  },
  {
    id: 'arduino-nano',
    ideValue: 'Arduino Nano',
    simValue: 'Arduino Nano',
    name: 'Arduino Nano V3',
    shortName: 'Arduino Nano',
    vendor: 'Arduino',
    chip: 'ATmega328P TQFP',
    category: 'arduino',
    image: './boards/arduino-nano.jpg',
    imageFit: 'contain',
    voltage: '5V',
    clock: '16 MHz',
    pins: '14 Dig · 8 Ana',
    connectivity: 'Mini/Type-C USB',
    languages: ['C++', 'Blockly'],
    accent: 'teal',
    taglineId: 'Kekuatan penuh Arduino Uno dalam ukuran mini ramah breadboard, ideal untuk robot mini dan wearable.',
    taglineEn: 'Breadboard-ready compact Arduino Uno equivalent tailored for mini robots and tight enclosures.',
  },
  {
    id: 'arduino-mega',
    ideValue: 'Arduino Mega',
    simValue: 'Arduino Mega',
    name: 'Arduino Mega 2560',
    shortName: 'Arduino Mega',
    vendor: 'Arduino',
    chip: 'ATmega2560 (256KB Flash)',
    category: 'arduino',
    image: './boards/arduino-mega.jpg',
    imageFit: 'cover',
    voltage: '5V',
    clock: '16 MHz',
    pins: '54 Dig · 16 Ana',
    connectivity: '4× UART Serial',
    languages: ['C++', 'Blockly'],
    accent: 'sky',
    taglineId: 'Kapasitas pin I/O super lega dan memori besar untuk printer 3D, robot multi-servo, dan sistem otomasi kompleks.',
    taglineEn: 'High-pin-count powerhouse with 54 digital I/O and 4 hardware UARTs for complex robotics & CNC.',
  },
  {
    id: 'esp32-cam',
    simValue: 'ESP32-CAM',
    name: 'ESP32-CAM AI-Thinker',
    shortName: 'ESP32-CAM',
    vendor: 'AI-Thinker',
    chip: 'ESP32-S + OV2640',
    category: 'iot',
    image: './boards/esp32-cam.jpg',
    imageFit: 'contain',
    voltage: '3.3V / 5V',
    clock: '240 MHz',
    pins: 'Camera + microSD',
    connectivity: 'Wi-Fi + BLE',
    languages: ['C++', 'Blockly'],
    accent: 'violet',
    taglineId: 'Modul kamera Wi-Fi ultra-ringkas dengan lensa OV2640, LED flash, dan slot microSD untuk Computer Vision & CCTV IoT.',
    taglineEn: 'Ultra-compact Wi-Fi camera board with OV2640 lens, flash LED, and microSD for vision & streaming.',
  },
  {
    id: 'raspberry-pi-pico',
    ideValue: 'Raspberry Pi Pico',
    simValue: 'Raspberry Pi Pico',
    name: 'Raspberry Pi Pico',
    shortName: 'Pi Pico',
    vendor: 'Raspberry Pi',
    chip: 'RP2040 Dual Cortex-M0+',
    category: 'arm',
    image: './boards/raspberry-pi-pico.jpg',
    imageFit: 'contain',
    voltage: '3.3V',
    clock: '133 MHz',
    pins: '26 Pin GPIO · PIO',
    connectivity: 'USB 1.1 Device',
    languages: ['C++', 'MicroPython', 'Blockly'],
    accent: 'emerald',
    taglineId: 'Mikrokontroler dual-core RP2040 dengan Programmable I/O (PIO) presisi tinggi untuk kontrol motor & protokol kustom.',
    taglineEn: 'Dual-core RP2040 MCU featuring programmable PIO state machines for deterministic timing.',
  },
  {
    id: 'stm32-bluepill',
    ideValue: 'STM32 Boards',
    simValue: 'STM32 BluePill',
    name: 'STM32 BluePill',
    shortName: 'STM32',
    vendor: 'STMicroelectronics',
    chip: 'STM32F103C8T6 Cortex-M3',
    category: 'arm',
    image: './boards/stm32-bluepill.jpg',
    imageFit: 'cover',
    voltage: '3.3V',
    clock: '72 MHz',
    pins: '37 GPIO · CAN/SPI',
    connectivity: 'USB + SWD',
    languages: ['C++', 'Blockly'],
    accent: 'indigo',
    taglineId: 'Arsitektur 32-bit ARM Cortex-M3 berperforma tinggi dengan timer presisi, PWM halus, dan dukungan industri.',
    taglineEn: '32-bit ARM Cortex-M3 workhorse with high-resolution timers, fast ADC, and industrial buses.',
  },
  {
    id: 'atmega128-megacore',
    ideValue: 'ATmega128 (MegaCore)',
    name: 'ATmega128 (MegaCore)',
    shortName: 'ATmega128',
    vendor: 'Microchip / AVR',
    chip: 'ATmega128A TQFP-64',
    category: 'arduino',
    image: './boards/atmega128-megacore.jpg',
    imageFit: 'contain',
    voltage: '5V',
    clock: '16 MHz',
    pins: '53 Pin I/O · ISP',
    connectivity: 'Dual UART · JTAG',
    languages: ['C++', 'Blockly'],
    accent: 'rose',
    taglineId: 'Mikrokontroler AVR 64-pin legendaris dengan 128KB Flash untuk proyek praktikum teknik elektro dan robot line follower.',
    taglineEn: '64-pin AVR MCU with 128KB Flash widely used in engineering labs and competition line-follower robots.',
  },
];

export function getBoardsForMode(mode: 'ide' | 'simulator'): BoardCatalogItem[] {
  return BOARDS_CATALOG.filter((item) => (mode === 'ide' ? Boolean(item.ideValue) : Boolean(item.simValue)));
}

export function getBoardValueForMode(item: BoardCatalogItem, mode: 'ide' | 'simulator'): string {
  return (mode === 'ide' ? item.ideValue : item.simValue) || item.name;
}

export function findBoardByValue(value: string): BoardCatalogItem | undefined {
  const normalized = (value || '').trim().toLowerCase();
  return BOARDS_CATALOG.find(
    (b) =>
      b.ideValue?.toLowerCase() === normalized ||
      b.simValue?.toLowerCase() === normalized ||
      b.name.toLowerCase() === normalized ||
      b.id === normalized
  );
}

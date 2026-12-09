export type LibraryAccent =
  | 'sky'
  | 'indigo'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'violet'
  | 'rose';

export interface LibraryVisualMeta {
  image: string;
  imageFit?: 'cover' | 'contain';
  componentLabel: string;
  interfaceTag: string;
  level: 'Pemula' | 'Menengah' | 'Lanjutan';
  accent: LibraryAccent;
  useCase: string;
}

const EXACT_LIBRARY_VISUALS: Record<string, LibraryVisualMeta> = {
  'dht sensor library': {
    image: './libraries/dht11-dht22.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul Sensor DHT11 / DHT22',
    interfaceTag: 'Digital 1-Wire',
    level: 'Pemula',
    accent: 'sky',
    useCase: 'Stasiun cuaca, monitoring ruangan, inkubator',
  },
  newping: {
    image: './libraries/hc-sr04.jpg',
    imageFit: 'contain',
    componentLabel: 'Sensor Ultrasonik HC-SR04',
    interfaceTag: 'TRIG / ECHO',
    level: 'Pemula',
    accent: 'teal',
    useCase: 'Robot penghindar halangan, pengukur tinggi air',
  },
  'adafruit ssd1306': {
    image: './libraries/oled-ssd1306.jpg',
    imageFit: 'cover',
    componentLabel: 'Layar OLED 0.96" 128×64',
    interfaceTag: 'I2C (SDA/SCL)',
    level: 'Pemula',
    accent: 'indigo',
    useCase: 'Dashboard grafik mini, jam digital, ekspresi robot',
  },
  dfrobot_ph: {
    image: './libraries/dfrobot-ph.jpg',
    imageFit: 'cover',
    componentLabel: 'Probe Sensor pH + BNC',
    interfaceTag: 'Analog ADC',
    level: 'Menengah',
    accent: 'emerald',
    useCase: 'Hidroponik pintar, pemantau pH akuarium & kolam',
  },
  gravitytds: {
    image: './libraries/gravity-tds.jpg',
    imageFit: 'cover',
    componentLabel: 'Probe Sensor TDS Kualitas Air',
    interfaceTag: 'Analog ADC',
    level: 'Menengah',
    accent: 'sky',
    useCase: 'Pengukur ppm nutrisi hidroponik & kejernihan air',
  },
  dfrobot_ec: {
    image: './libraries/dfrobot-ec.jpg',
    imageFit: 'cover',
    componentLabel: 'Probe Sensor EC Konduktivitas',
    interfaceTag: 'Analog ADC',
    level: 'Menengah',
    accent: 'teal',
    useCase: 'Kontrol kadar larutan pupuk cair otomatis',
  },
  adafruit_max31865: {
    image: './libraries/max31865-pt100.jpg',
    imageFit: 'cover',
    componentLabel: 'Amplifier MAX31865 + PT100',
    interfaceTag: 'SPI 4-Kabel',
    level: 'Lanjutan',
    accent: 'rose',
    useCase: 'Oven industri, pengukur suhu ekstrem presisi tinggi',
  },
  firebaseesp32: {
    image: './libraries/iot-esp-wifi.jpg',
    imageFit: 'cover',
    componentLabel: 'ESP32 Cloud Realtime DB',
    interfaceTag: 'Wi-Fi HTTPS',
    level: 'Menengah',
    accent: 'amber',
    useCase: 'Sinkronisasi data sensor ke aplikasi Android & Web',
  },
  mfrc522: {
    image: './libraries/mfrc522-rfid.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul RFID RC522 + Kartu',
    interfaceTag: 'SPI 13.56MHz',
    level: 'Pemula',
    accent: 'sky',
    useCase: 'Absensi e-KTP/RFID, smart door lock otomatis',
  },
  'adafruit pn532': {
    image: './libraries/pn532-nfc.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul NFC/RFID PN532',
    interfaceTag: 'I2C / SPI / UART',
    level: 'Menengah',
    accent: 'indigo',
    useCase: 'Pembaca e-Money, tag NFC smartphone, akses pintar',
  },
  liquidcrystal_i2c: {
    image: './libraries/lcd-16x2-i2c.jpg',
    imageFit: 'cover',
    componentLabel: 'LCD Karakter 16×2 I2C',
    interfaceTag: 'I2C PCF8574',
    level: 'Pemula',
    accent: 'teal',
    useCase: 'Menampilkan teks status sensor, menu tombol, antrean',
  },
  blynk: {
    image: './libraries/iot-wifi-relay.jpg',
    imageFit: 'cover',
    componentLabel: 'Blynk IoT Cloud & Relay',
    interfaceTag: 'Wi-Fi Cloud',
    level: 'Pemula',
    accent: 'emerald',
    useCase: 'Kontrol lampu, robot car, & monitoring HP secara live',
  },
  pubsubclient: {
    image: './libraries/iot-mqtt-feather.jpg',
    imageFit: 'cover',
    componentLabel: 'Node IoT MQTT Wireless',
    interfaceTag: 'Wi-Fi TCP/MQTT',
    level: 'Menengah',
    accent: 'violet',
    useCase: 'Telemetri smart farming, Home Assistant & ThingsBoard',
  },
  adafruit_mpu6050: {
    image: './libraries/mpu6050.jpg',
    imageFit: 'cover',
    componentLabel: 'Sensor IMU MPU6050 6-Axis',
    interfaceTag: 'I2C (SDA/SCL)',
    level: 'Menengah',
    accent: 'indigo',
    useCase: 'Self-balancing robot, deteksi jatuh & sudut kemiringan',
  },
  adafruit_neopixel: {
    image: './libraries/neopixel-ws2812.jpg',
    imageFit: 'cover',
    componentLabel: 'LED RGB NeoPixel WS2812B',
    interfaceTag: '1-Pin Data',
    level: 'Pemula',
    accent: 'violet',
    useCase: 'Lampu animasi pelangi, indikator status & dekorasi',
  },
  hx711: {
    image: './libraries/hx711-loadcell.jpg',
    imageFit: 'cover',
    componentLabel: 'Load Cell + HX711 24-Bit',
    interfaceTag: 'DT / SCK 2-Pin',
    level: 'Menengah',
    accent: 'amber',
    useCase: 'Timbangan digital presisi gram, pakan hewan otomatis',
  },
  rtclib: {
    image: './libraries/rtc-ds3231.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul Jam RTC DS3231',
    interfaceTag: 'I2C + Baterai',
    level: 'Pemula',
    accent: 'sky',
    useCase: 'Penjadwalan siram tanaman, bel sekolah & data logger',
  },
  adafruit_vl53l0x: {
    image: './libraries/vl53l0x-tof.jpg',
    imageFit: 'cover',
    componentLabel: 'Sensor Laser ToF VL53L0X',
    interfaceTag: 'I2C Laser 2m',
    level: 'Menengah',
    accent: 'rose',
    useCase: 'Deteksi jarak presisi milimeter, robot maze solver',
  },
  dfrobotdfplayermini: {
    image: './libraries/dfplayer-mini.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul Audio MP3 DFPlayer',
    interfaceTag: 'UART + microSD',
    level: 'Pemula',
    accent: 'amber',
    useCase: 'Bel suara otomatis, robot bicara & kotak musik',
  },
  accelstepper: {
    image: './libraries/stepper-motor.jpg',
    imageFit: 'cover',
    componentLabel: 'Motor Stepper + Driver',
    interfaceTag: '4-Pin / STEP-DIR',
    level: 'Menengah',
    accent: 'teal',
    useCase: 'Mini CNC, 3D printer, tirai & dispenser presisi',
  },
  servo: {
    image: './libraries/servo-sg90.jpg',
    imageFit: 'cover',
    componentLabel: 'Motor Servo SG90 (0–180°)',
    interfaceTag: 'PWM 1-Pin',
    level: 'Pemula',
    accent: 'sky',
    useCase: 'Palang pintu parkir, lengan robot & tempat sampah pintar',
  },
  esp32servo: {
    image: './libraries/servo-mg996r.jpg',
    imageFit: 'cover',
    componentLabel: 'Servo Torsi Tinggi ESP32',
    interfaceTag: 'ESP32 LEDC PWM',
    level: 'Pemula',
    accent: 'indigo',
    useCase: 'Lengan robot ESP32, pan-tilt kamera & gripper kuat',
  },
  irremote: {
    image: './libraries/ir-remote.jpg',
    imageFit: 'cover',
    componentLabel: 'Remote & Receiver Inframerah',
    interfaceTag: 'Digital IR 38kHz',
    level: 'Pemula',
    accent: 'rose',
    useCase: 'Kendali robot dengan remote TV & otomasi rumah',
  },
  websockets: {
    image: './libraries/iot-websocket-eth.jpg',
    imageFit: 'cover',
    componentLabel: 'ESP32 WebSocket Real-Time',
    interfaceTag: 'Wi-Fi Full-Duplex',
    level: 'Lanjutan',
    accent: 'violet',
    useCase: 'Kontrol joystick latensi rendah & streaming data live',
  },
  arduinojson: {
    image: './libraries/arduino-json-mcu.jpg',
    imageFit: 'cover',
    componentLabel: 'Parser Data JSON Embedded',
    interfaceTag: 'Core Utility',
    level: 'Menengah',
    accent: 'emerald',
    useCase: 'Parsing respons REST API cuaca, AI & payload IoT',
  },
  wire: {
    image: './libraries/i2c-wire.jpg',
    imageFit: 'cover',
    componentLabel: 'Antarmuka Bus I2C (Wire)',
    interfaceTag: 'SDA / SCL Bus',
    level: 'Pemula',
    accent: 'teal',
    useCase: 'Menghubungkan banyak sensor & layar hanya dengan 2 kabel',
  },
  spi: {
    image: './libraries/spi-bus.jpg',
    imageFit: 'cover',
    componentLabel: 'Antarmuka Bus SPI & microSD',
    interfaceTag: 'MOSI/MISO/SCK',
    level: 'Menengah',
    accent: 'sky',
    useCase: 'Komunikasi cepat modul SD Card, RFID & layar TFT',
  },
};

const BOARD_CORE_IMAGES: Record<string, { image: string; chip: string; badge: string }> = {
  'esp32 arduino': {
    image: './boards/esp32-devkit-v1.jpg',
    chip: 'ESP32 Dual-Core Wi-Fi + BLE',
    badge: 'Espressif Official',
  },
  'arduino avr boards': {
    image: './boards/arduino-uno.jpg',
    chip: 'ATmega328P / 2560 AVR',
    badge: 'Arduino Official',
  },
  'megacore (atmega128)': {
    image: './boards/atmega128-megacore.jpg',
    chip: 'ATmega128 / 64 / 32',
    badge: 'MCUdude Core',
  },
  'stm32 boards': {
    image: './boards/stm32-bluepill.jpg',
    chip: 'ARM Cortex-M3 / M4',
    badge: 'STMicroelectronics',
  },
  'raspberry pi pico': {
    image: './boards/raspberry-pi-pico.jpg',
    chip: 'RP2040 Dual-Core',
    badge: 'Earle Philhower',
  },
  'esp8266 arduino': {
    image: './boards/nodemcu-esp8266.jpg',
    chip: 'ESP-12E Wi-Fi SoC',
    badge: 'ESP8266 Community',
  },
};

export function getLibraryVisual(name: string, cat?: string): LibraryVisualMeta {
  const key = (name || '').trim().toLowerCase();
  if (EXACT_LIBRARY_VISUALS[key]) {
    return EXACT_LIBRARY_VISUALS[key];
  }

  // Fuzzy match for custom GitHub imports or renamed packages
  if (key.includes('dht')) return EXACT_LIBRARY_VISUALS['dht sensor library'];
  if (key.includes('ping') || key.includes('ultrason') || key.includes('hcsr04')) return EXACT_LIBRARY_VISUALS.newping;
  if (key.includes('oled') || key.includes('ssd1306')) return EXACT_LIBRARY_VISUALS['adafruit ssd1306'];
  if (key.includes('lcd') || key.includes('liquidcrystal')) return EXACT_LIBRARY_VISUALS.liquidcrystal_i2c;
  if (key.includes('rfid') || key.includes('rc522') || key.includes('mfrc')) return EXACT_LIBRARY_VISUALS.mfrc522;
  if (key.includes('pn532') || key.includes('nfc')) return EXACT_LIBRARY_VISUALS['adafruit pn532'];
  if (key.includes('blynk')) return EXACT_LIBRARY_VISUALS.blynk;
  if (key.includes('firebase')) return EXACT_LIBRARY_VISUALS.firebaseesp32;
  if (key.includes('mqtt') || key.includes('pubsub')) return EXACT_LIBRARY_VISUALS.pubsubclient;
  if (key.includes('websocket')) return EXACT_LIBRARY_VISUALS.websockets;
  if (key.includes('mpu') || key.includes('gyro') || key.includes('imu')) return EXACT_LIBRARY_VISUALS.adafruit_mpu6050;
  if (key.includes('neopixel') || key.includes('ws2812') || key.includes('fastled')) return EXACT_LIBRARY_VISUALS.adafruit_neopixel;
  if (key.includes('hx711') || key.includes('loadcell')) return EXACT_LIBRARY_VISUALS.hx711;
  if (key.includes('rtc') || key.includes('ds3231') || key.includes('ds1307')) return EXACT_LIBRARY_VISUALS.rtclib;
  if (key.includes('vl53') || key.includes('tof') || key.includes('laser')) return EXACT_LIBRARY_VISUALS.adafruit_vl53l0x;
  if (key.includes('dfplayer') || key.includes('mp3') || key.includes('audio')) return EXACT_LIBRARY_VISUALS.dfrobotdfplayermini;
  if (key.includes('stepper')) return EXACT_LIBRARY_VISUALS.accelstepper;
  if (key.includes('esp32servo')) return EXACT_LIBRARY_VISUALS.esp32servo;
  if (key.includes('servo')) return EXACT_LIBRARY_VISUALS.servo;
  if (key.includes('irremote') || key.includes('infrared')) return EXACT_LIBRARY_VISUALS.irremote;
  if (key.includes('ph')) return EXACT_LIBRARY_VISUALS.dfrobot_ph;
  if (key.includes('tds')) return EXACT_LIBRARY_VISUALS.gravitytds;
  if (key.includes('ec')) return EXACT_LIBRARY_VISUALS.dfrobot_ec;
  if (key.includes('max31865') || key.includes('pt100')) return EXACT_LIBRARY_VISUALS.adafruit_max31865;
  if (key.includes('json')) return EXACT_LIBRARY_VISUALS.arduinojson;
  if (key.includes('wire') || key.includes('i2c')) return EXACT_LIBRARY_VISUALS.wire;
  if (key.includes('spi') || key.includes('sd')) return EXACT_LIBRARY_VISUALS.spi;

  // Category fallback with real hardware imagery
  if (cat === 'Display') {
    return {
      image: './libraries/oled-ssd1306.jpg',
      imageFit: 'cover',
      componentLabel: 'Modul Display Elektronik',
      interfaceTag: 'I2C / SPI Display',
      level: 'Menengah',
      accent: 'indigo',
      useCase: 'Tampilan teks, grafik & antarmuka perangkat',
    };
  }
  if (cat === 'IoT') {
    return {
      image: './libraries/iot-esp-wifi.jpg',
      imageFit: 'cover',
      componentLabel: 'Modul Konektivitas IoT',
      interfaceTag: 'Wi-Fi / Cloud',
      level: 'Menengah',
      accent: 'emerald',
      useCase: 'Integrasi cloud, kontrol jarak jauh & telemetri',
    };
  }
  if (cat === 'Aktuator') {
    return {
      image: './libraries/servo-sg90.jpg',
      imageFit: 'cover',
      componentLabel: 'Modul Aktuator & Motor',
      interfaceTag: 'PWM / Digital',
      level: 'Pemula',
      accent: 'amber',
      useCase: 'Penggerak mekanik, motor & output visual',
    };
  }
  return {
    image: './libraries/i2c-wire.jpg',
    imageFit: 'cover',
    componentLabel: 'Modul Sensor & Periferal',
    interfaceTag: 'Arduino C++',
    level: 'Menengah',
    accent: 'sky',
    useCase: 'Pustaka hardware tambahan dari komunitas Arduino',
  };
}

export function getBoardCoreVisual(name: string): { image: string; chip: string; badge: string } {
  const key = (name || '').trim().toLowerCase();
  return (
    BOARD_CORE_IMAGES[key] || {
      image: './boards/arduino-uno.jpg',
      chip: 'Microcontroller Toolchain',
      badge: 'Board Support Package',
    }
  );
}

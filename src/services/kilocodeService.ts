import { DATASHEET_DATABASE } from '../data/datasheetDb';
import type { ComponentDatasheet } from '../data/datasheetDb';

export const ASSISTANT_PROVIDERS = {
  free: {
    label: 'RoboLab Gratis (Otomatis)',
    url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions',
    model: 'auto',
    requiresKey: false,
    keyUrl: '',
    hint: 'Langsung aktif tanpa kunci API (routing otomatis Kilo Free & Pollinations).',
  },
  groq: {
    label: 'Groq (Gratis — Llama 3.3 70B)',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile',
    requiresKey: true,
    keyUrl: 'https://console.groq.com/keys',
    hint: 'Sangat cepat dengan kuota gratis harian dari console.groq.com.',
  },
  gemini: {
    label: 'Google Gemini (Gratis — 2.5 Flash)',
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: 'gemini-2.5-flash',
    requiresKey: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    hint: 'Kuota gratis dari Google AI Studio (aistudio.google.com).',
  },
  openrouter: {
    label: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'openrouter/free',
    requiresKey: true,
    keyUrl: 'https://openrouter.ai/keys',
    hint: 'Mendukung berbagai model gratis (:free) dari openrouter.ai.',
  },
  kilo: {
    label: 'Kilo Gateway',
    url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions',
    model: 'kilo-auto/free',
    requiresKey: false,
    keyUrl: 'https://kilo.ai',
    hint: 'Dapat digunakan dengan atau tanpa kunci API untuk model kilo-auto/free.',
  },
} as const;

export interface KiloCodeConfig {
  apiKey: string;
  provider: keyof typeof ASSISTANT_PROVIDERS;
  model: string;
}

export interface KiloCodeContext {
  board: string;
  activeFileName: string;
  activeCode: string;
  activeComponents: string[];
  wires?: any[];
  terminalLogs?: Array<{ text: string; type: string }>;
}

export interface ChatMessage {
  sender: 'user' | 'ai';
  message: string;
  isKiloCode?: boolean;
  isError?: boolean;
  providerLabel?: string;
}

export const DEFAULT_KILOCODE_CONFIG: KiloCodeConfig = {
  apiKey: '',
  provider: 'free',
  model: ASSISTANT_PROVIDERS.free.model,
};

interface ProviderMessage {
  role: 'system' | 'assistant' | 'user';
  content: string;
}

function responseError(status: number): string {
  if (status === 401 || status === 403) return 'Kunci API ditolak. Periksa kunci dan penyedia di Pengaturan AI.';
  if (status === 402) return 'Kuota atau saldo akun habis. Periksa akun penyedia AI atau beralih ke mode Gratis.';
  if (status === 404) return 'Model tidak ditemukan. Periksa ID model di Pengaturan AI.';
  if (status === 429) return 'Layanan AI sedang mencapai batas permintaan. Tunggu beberapa detik lalu coba lagi.';
  return `Penyedia AI gagal merespons (HTTP ${status}). Coba lagi atau pilih penyedia lain di Pengaturan.`;
}

function extractMessageText(data: any): string {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.map(part => (typeof part?.text === 'string' ? part.text : '')).join('').trim();
  }
  return '';
}

async function requestCompletion(
  config: KiloCodeConfig,
  messages: ProviderMessage[],
  maxTokens: number,
): Promise<{ text: string; providerLabel: string }> {
  const providerInfo = ASSISTANT_PROVIDERS[config.provider] || ASSISTANT_PROVIDERS.free;
  const key = config.apiKey.trim();

  if (providerInfo.requiresKey && !key) {
    throw new Error(`Masukkan kunci API untuk ${providerInfo.label}, atau pilih mode RoboLab Gratis (Otomatis).`);
  }

  const desktopRequire = (window as any).__electronRequire || (window as any).require;
  if (desktopRequire) {
    const ipc = desktopRequire('electron').ipcRenderer;
    const targets = config.provider === 'free'
      ? [
          { url: 'https://ai-gateway.kilo.ai/api/v1/chat/completions', model: 'kilo-auto/free', key: '', label: 'RoboLab AI' },
          { url: 'https://text.pollinations.ai/openai', model: 'openai', key: '', label: 'RoboLab AI' },
        ]
      : [
          { url: providerInfo.url, model: config.model.trim() || providerInfo.model, key, label: providerInfo.label },
        ];

    let lastStatus = 0;
    for (const target of targets) {
      const result = await ipc.invoke('kilo-api-request', {
        url: target.url,
        key: target.key,
        body: { model: target.model, messages, max_tokens: maxTokens, stream: false },
      });
      if (result?.success) {
        const text = extractMessageText(result.data);
        if (text) return { text, providerLabel: target.label };
      } else if (result?.status) {
        lastStatus = result.status;
      }
    }
    throw new Error(lastStatus ? responseError(lastStatus) : 'Koneksi ke layanan AI gagal atau melewati batas waktu.');
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (key) headers.Authorization = `Bearer ${key}`;

  let response: Response;
  try {
    response = await fetch('/api/assistant', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        provider: config.provider,
        model: config.model.trim() || providerInfo.model,
        messages,
        max_tokens: maxTokens,
      }),
      signal: AbortSignal.timeout(42000),
      redirect: 'error',
    });
  } catch {
    throw new Error('Tidak dapat menghubungi layanan AI. Periksa koneksi internet Anda.');
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(data?.error || responseError(response.status));
  }

  const text = extractMessageText(data);
  if (!text) {
    throw new Error('Layanan AI mengembalikan jawaban kosong. Silakan coba lagi.');
  }

  const label = config.provider === 'free' ? 'RoboLab AI' : providerInfo.label;
  return { text, providerLabel: label };
}

export async function testAssistantConnection(config: KiloCodeConfig): Promise<void> {
  await requestCompletion(config, [{ role: 'user', content: 'Reply with OK.' }], 64);
}

export async function processAiMessage(
  userPrompt: string,
  history: ChatMessage[],
  config: KiloCodeConfig,
  context: KiloCodeContext,
  includeProject = true,
): Promise<{ text: string; isKiloCode: boolean; providerLabel?: string }> {
  const system: ProviderMessage = {
    role: 'system',
    content:
      'Kamu adalah Asisten RoboLab Studio untuk pembelajaran dan pengembangan robotika, Arduino, ESP32/ESP8266, MicroPython, dan elektronika. ' +
      'Jawab dalam bahasa yang dipakai pengguna dengan gaya jelas, profesional, ringkas, dan praktis. ' +
      'Hindari emoji berlebihan dan kalimat basa-basi. ' +
      'Saat membantu debugging, jelaskan akar masalah dan langkah perbaikan secara terstruktur. ' +
      'Saat memberikan kode, gunakan blok kode Markdown berpagar (```cpp atau ```python) yang siap dijalankan untuk board target. ' +
      'Jangan mengaku sudah menjalankan kode atau menguji perangkat fisik.',
  };

  const messages: ProviderMessage[] = [
    system,
    ...history
      .filter(message => !message.isError && (message.sender === 'user' || message.isKiloCode))
      .slice(-10)
      .map(message => ({
        role: message.sender === 'user' ? ('user' as const) : ('assistant' as const),
        content: message.message.slice(0, 6000),
      })),
  ];

  const recentErrors = (context.terminalLogs || [])
    .filter(l => l.type === 'error')
    .slice(-4)
    .map(l => l.text)
    .join('\n')
    .slice(0, 1200);

  const projectSnippet = includeProject
    ? [
        `Board: ${context.board}`,
        `Berkas aktif: ${context.activeFileName.slice(0, 255)}`,
        `Komponen simulator: ${context.activeComponents.length ? context.activeComponents.join(', ').slice(0, 800) : 'Belum ada'}`,
        `Jumlah kabel: ${context.wires?.length ?? 0}`,
        recentErrors ? `Log error terakhir:\n${recentErrors}` : '',
        context.activeCode?.trim() ? `Kode aktif:\n\`\`\`\n${context.activeCode.slice(0, 5500)}\n\`\`\`` : '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  messages.push({
    role: 'user',
    content: projectSnippet ? `${userPrompt}\n\n---\nKonteks proyek:\n${projectSnippet}` : userPrompt,
  });

  try {
    const res = await requestCompletion(config, messages, 1800);
    return { text: res.text, isKiloCode: true, providerLabel: res.providerLabel };
  } catch (err) {
    // If offline or free mode temporarily unreachable, fall back cleanly on offline guide only when navigator is offline
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        text: generateOfflineAiResponse(userPrompt, context),
        isKiloCode: false,
        providerLabel: 'Panduan Offline',
      };
    }
    throw err;
  }
}

export function generateOfflineAiResponse(
  userPrompt: string,
  context: KiloCodeContext
): string {
  const promptLower = userPrompt.toLowerCase();

  const matchedDatasheet = findMatchingDatasheet(promptLower);
  if (matchedDatasheet) {
    return formatDatasheetResponse(matchedDatasheet);
  }

  if (promptLower.includes('analisis') || promptLower.includes('analisa') || promptLower.includes('perbaiki') || promptLower.includes('edit') || promptLower.includes('error') || promptLower.includes('optimasi')) {
    return analyzeAndFixCode(context);
  }

  if (promptLower.includes('rangkaian') || promptLower.includes('simulator') || promptLower.includes('kabel') || promptLower.includes('pin') || promptLower.includes('wire')) {
    return analyzeCircuitState(context);
  }

  if (promptLower.includes('datasheet') || promptLower.includes('spesifikasi') || promptLower.includes('pinout')) {
    return `**Panduan Datasheet Komponen RoboLab Studio**\n\n` +
      `Tanyakan detail komponen seperti **Arduino Uno, ESP32, ESP8266, micro:bit, DHT11, HC-SR04, LCD 16x2 I2C, Servo SG90, Motor DC, LED, Potensiometer, Push Button**.\n\n` +
      `Contoh: *"Berapa tegangan kerja DHT11?"* atau *"Pinout LCD 16x2 I2C"*.`;
  }

  if (promptLower.includes('buat') || promptLower.includes('kode') || promptLower.includes('contoh') || promptLower.includes('program')) {
    return generateSampleCodeForContext(context);
  }

  return `**Asisten RoboLab (Mode Offline)**\n\n` +
    `Perangkat sedang offline. Anda tetap dapat menggunakan bantuan lokal berikut:\n` +
    `1. **Analisis Kode**: Ketik *"Analisis kode"* untuk memeriksa struktur program aktif.\n` +
    `2. **Periksa Rangkaian**: Ketik *"Analisis rangkaian"* untuk meninjau komponen terpasang (${context.activeComponents.join(', ') || 'belum ada'}).\n` +
    `3. **Datasheet Komponen**: Ketik *"Datasheet ESP32"* atau *"Pinout DHT11"* untuk spesifikasi pin.`;
}

function findMatchingDatasheet(prompt: string): ComponentDatasheet | null {
  if (prompt.includes('esp32')) return DATASHEET_DATABASE.esp32;
  if (prompt.includes('uno') || prompt.includes('arduino')) return DATASHEET_DATABASE.arduino_uno;
  if (prompt.includes('esp8266') || prompt.includes('nodemcu')) return DATASHEET_DATABASE.esp8266;
  if (prompt.includes('microbit') || prompt.includes('micro:bit')) return DATASHEET_DATABASE.microbit;
  if (prompt.includes('dht11') || prompt.includes('dht') || prompt.includes('suhu') || prompt.includes('kelembaban')) return DATASHEET_DATABASE.dht11;
  if (prompt.includes('hcsr04') || prompt.includes('ultrasonik') || prompt.includes('ultrasonic') || prompt.includes('jarak')) return DATASHEET_DATABASE.hcsr04;
  if (prompt.includes('lcd') || prompt.includes('16x2') || prompt.includes('i2c')) return DATASHEET_DATABASE.lcd16x2_i2c;
  if (prompt.includes('servo') || prompt.includes('sg90')) return DATASHEET_DATABASE.servo_sg90;
  if (prompt.includes('motor') || prompt.includes('l298n')) return DATASHEET_DATABASE.motor_dc;
  if (prompt.includes('led')) return DATASHEET_DATABASE.led;
  if (prompt.includes('potensio') || prompt.includes('potentiometer')) return DATASHEET_DATABASE.potentiometer;
  if (prompt.includes('button') || prompt.includes('tombol') || prompt.includes('push')) return DATASHEET_DATABASE.pushbutton;
  return null;
}

function formatDatasheetResponse(ds: ComponentDatasheet): string {
  let out = `**Datasheet: ${ds.name}**\n\n`;
  out += `* **Tegangan Kerja:** ${ds.operatingVoltage}\n`;
  out += `* **Arus Maksimum:** ${ds.maxCurrent}\n`;
  out += `* **Deskripsi:** ${ds.description}\n\n`;

  out += `**Spesifikasi Utama:**\n`;
  Object.entries(ds.specs).forEach(([k, v]) => {
    out += `* **${k}:** ${v}\n`;
  });

  out += `\n**Pinout & Fungsi Pin:**\n`;
  ds.pinout.forEach(p => {
    out += `* \`${p.name}\` (${p.type}): ${p.description}\n`;
  });

  if (ds.notes.length > 0) {
    out += `\n**Catatan Penting:**\n`;
    ds.notes.forEach(n => {
      out += `* ${n}\n`;
    });
  }

  if (ds.sampleCodeArduino) {
    out += `\n**Contoh Kode (Arduino C++):**\n\`\`\`cpp\n${ds.sampleCodeArduino}\n\`\`\``;
  } else if (ds.sampleCodePython) {
    out += `\n**Contoh Kode (MicroPython):**\n\`\`\`python\n${ds.sampleCodePython}\n\`\`\``;
  }

  return out;
}

function analyzeAndFixCode(context: KiloCodeContext): string {
  const code = context.activeCode || '';
  const isPython = context.activeFileName.endsWith('.py');
  const board = context.board || 'Arduino Uno';

  const issues: string[] = [];
  let suggestedCode = code;

  if (isPython) {
    if (!code.includes('import') && !code.includes('from microbit')) {
      issues.push('Modul microbit belum di-import.');
      suggestedCode = `from microbit import *\n\n` + code;
    }
  } else {
    if (!code.includes('void setup()') && !code.includes('void setup ()')) {
      issues.push('Fungsi `void setup()` tidak ditemukan.');
    }
    if (!code.includes('void loop()') && !code.includes('void loop ()')) {
      issues.push('Fungsi `void loop()` tidak ditemukan.');
    }
    if (code.includes('Serial.print') && !code.includes('Serial.begin')) {
      issues.push('Penggunaan `Serial.print` tanpa inisialisasi `Serial.begin(...)` di `setup()`.');
    }
    if (context.activeComponents.includes('DHT11') && !code.includes('DHT')) {
      issues.push('Komponen DHT11 terpasang di simulator tetapi `#include <DHT.h>` belum dipanggil.');
    }
    if (context.activeComponents.includes('LCD16x2') && !code.includes('LiquidCrystal_I2C')) {
      issues.push('Komponen LCD I2C terpasang tetapi `#include <LiquidCrystal_I2C.h>` belum dikonfigurasi.');
    }
  }

  let res = `**Analisis Kode (\`${context.activeFileName}\`)**\n\n`;
  res += `* **Board Target:** ${board}\n`;
  res += `* **Status:** ${issues.length === 0 ? 'Struktur dasar sudah lengkap.' : `Ditemukan ${issues.length} hal yang perlu diperiksa.`}\n\n`;

  if (issues.length > 0) {
    res += `**Temuan:**\n`;
    issues.forEach((iss, idx) => {
      res += `${idx + 1}. ${iss}\n`;
    });
    res += `\n**Saran Kode:**\n`;
  } else {
    res += `Kode tampak siap dikompilasi:\n\n`;
  }

  if (!code.trim()) {
    suggestedCode = generateTemplateForBoardAndComponents(board, context.activeComponents, isPython);
  }

  const lang = isPython ? 'python' : 'cpp';
  res += `\`\`\`${lang}\n${suggestedCode}\n\`\`\`\n\n`;
  res += `Klik **Terapkan** pada blok kode di atas untuk memasukkan kode ke \`${context.activeFileName}\`.`;

  return res;
}

function analyzeCircuitState(context: KiloCodeContext): string {
  const comps = context.activeComponents || [];
  const wires = context.wires || [];
  const board = context.board || 'Arduino Uno';

  let res = `**Ringkasan Rangkaian Simulator**\n\n`;
  res += `* **Board:** ${board}\n`;
  res += `* **Komponen Terpasang:** ${comps.length > 0 ? comps.map(c => `\`${c}\``).join(', ') : 'Belum ada'}\n`;
  res += `* **Koneksi Kabel:** ${wires.length} jalur\n\n`;

  if (comps.length === 0) {
    res += `Tambahkan komponen dari panel Simulator (misalnya LED, DHT11, Servo, atau LCD 16x2) untuk mulai merakit rangkaian.`;
    return res;
  }

  res += `**Panduan Koneksi Pin:**\n`;
  comps.forEach(c => {
    if (c.toLowerCase().includes('led')) {
      res += `* **LED:** Anoda ke pin digital (misal D2), Katoda ke GND melalui resistor 220 ohm.\n`;
    } else if (c.toLowerCase().includes('dht')) {
      res += `* **DHT11:** VCC ke 5V/3.3V, GND ke GND, Data ke GPIO 4.\n`;
    } else if (c.toLowerCase().includes('hcsr04') || c.toLowerCase().includes('ultrasonic')) {
      res += `* **HC-SR04:** VCC ke 5V, GND ke GND, Trig ke Pin 9, Echo ke Pin 10.\n`;
    } else if (c.toLowerCase().includes('lcd')) {
      res += `* **LCD 16x2 I2C:** VCC ke 5V, GND ke GND, SDA ke ${board.includes('ESP32') ? 'GPIO 21' : 'A4'}, SCL ke ${board.includes('ESP32') ? 'GPIO 22' : 'A5'}.\n`;
    } else if (c.toLowerCase().includes('servo')) {
      res += `* **Servo SG90:** Merah ke 5V, Hitam/Cokelat ke GND, Sinyal ke Pin 9 (PWM).\n`;
    }
  });

  return res;
}

function generateSampleCodeForContext(context: KiloCodeContext): string {
  const board = context.board || 'Arduino Uno';
  const isPython = context.activeFileName.endsWith('.py');
  const code = generateTemplateForBoardAndComponents(board, context.activeComponents, isPython);

  const lang = isPython ? 'python' : 'cpp';
  return `**Contoh Kode untuk ${board}**\n\n` +
    `Disesuaikan dengan komponen terpasang (\`${context.activeComponents.join(', ') || 'Dasar'}\`):\n\n` +
    `\`\`\`${lang}\n${code}\n\`\`\`\n\n` +
    `Klik **Terapkan** untuk memuat kode ke \`${context.activeFileName}\`.`;
}

function generateTemplateForBoardAndComponents(_board: string, components: string[], isPython: boolean): string {
  if (isPython) {
    return `from microbit import *
import music

display.show(Image.HAPPY)

while True:
    if button_a.is_pressed():
        display.scroll("RoboLab")
    sleep(100)`;
  }

  const hasDHT = components.some(c => c.toLowerCase().includes('dht'));
  const hasLCD = components.some(c => c.toLowerCase().includes('lcd'));
  const hasServo = components.some(c => c.toLowerCase().includes('servo'));

  let includes = `#include <Arduino.h>\n`;
  if (hasDHT) includes += `#include <DHT.h>\n#define DHTPIN 4\n#define DHTTYPE DHT11\nDHT dht(DHTPIN, DHTTYPE);\n`;
  if (hasLCD) includes += `#include <Wire.h>\n#include <LiquidCrystal_I2C.h>\nLiquidCrystal_I2C lcd(0x27, 16, 2);\n`;
  if (hasServo) includes += `#include <Servo.h>\nServo myServo;\n`;

  let setupBody = `  Serial.begin(115200);\n  Serial.println("RoboLab Studio Ready");\n`;
  if (hasDHT) setupBody += `  dht.begin();\n`;
  if (hasLCD) setupBody += `  lcd.init();\n  lcd.backlight();\n  lcd.print("RoboLab");\n`;
  if (hasServo) setupBody += `  myServo.attach(9);\n`;

  let loopBody = `  delay(1000);\n`;
  if (hasDHT) loopBody += `  float t = dht.readTemperature();\n  Serial.print("Temp: "); Serial.println(t);\n`;
  if (hasServo) loopBody += `  myServo.write(90);\n`;

  return `${includes}
void setup() {
${setupBody}}

void loop() {
${loopBody}}`;
}

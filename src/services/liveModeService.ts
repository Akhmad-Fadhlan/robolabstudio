// ============================================================================
// RoboLab Studio — Live Mode Service
// Sends Blockly I/O commands (digitalWrite, analogWrite/PWM, Servo, Tone,
// digitalRead, analogRead) directly to a connected board in real time (<30 ms)
// via:
//   1. Existing RoboLab Compiler Bridge (/api/serial-monitor + /api/serial-send)
//   2. Direct Web Serial API (RoboLab Live protocol)
//   3. Direct MicroPython Raw REPL (executes in RAM without writing main.py)
// Zero changes or reinstalls required on Compiler Bridge v1.5.x!
// ============================================================================

import {
  executeWebHardwareAction,
  getLocalBridgeOrigin,
  requestWebSerialPort,
  stopWebSerialMonitor,
} from './webSerialService';

export type LiveTransportKind = 'bridge' | 'webserial-live' | 'micropython-repl';

export type LiveCommand =
  | { kind: 'dw'; pin: number; value: 0 | 1; label: string }
  | { kind: 'aw'; pin: number; value: number; label: string }
  | { kind: 'sv'; pin: number; angle: number; label: string }
  | { kind: 'dr'; pin: number; label: string }
  | { kind: 'ar'; pin: number; label: string }
  | { kind: 'tn'; pin: number; freq: number; duration: number; label: string }
  | { kind: 'nt'; pin: number; label: string }
  | { kind: 'rst'; label: string };

export interface LiveStatusSnapshot {
  connected: boolean;
  connecting: boolean;
  flashing: boolean;
  transport: LiveTransportKind | null;
  portLabel: string;
  firmwareVerified: boolean;
  lastCommand: string;
  lastReply: string;
  lastError: string;
  sensorValues: Record<string, string>;
}

const NODEMCU_PIN_MAP: Record<string, number> = {
  D0: 16,
  D1: 5,
  D2: 4,
  D3: 0,
  D4: 2,
  D5: 14,
  D6: 12,
  D7: 13,
  D8: 15,
  A0: 0,
  LED_BUILTIN: 2,
};

const AVR_ANALOG_MAP: Record<string, number> = {
  A0: 14,
  A1: 15,
  A2: 16,
  A3: 17,
  A4: 18,
  A5: 19,
  LED_BUILTIN: 13,
};

const MICROBIT_PIN_MAP: Record<string, number> = {
  P0: 0,
  P1: 1,
  P2: 2,
};

export function isMicroPythonNativeBoard(board = ''): boolean {
  const b = board.toLowerCase();
  return b.includes('micro:bit') || b.includes('microbit');
}

export function supportsMicroPythonMode(board = ''): boolean {
  const b = board.toLowerCase();
  return (
    b.includes('micro:bit') ||
    b.includes('microbit') ||
    b.includes('esp32') ||
    b.includes('esp8266') ||
    b.includes('nodemcu') ||
    b.includes('lolin') ||
    b.includes('wemos') ||
    b.includes('pico') ||
    b.includes('rp2040')
  );
}

export function isEsp8266Board(board = ''): boolean {
  const b = board.toLowerCase();
  return !b.includes('esp32') && (b.includes('esp8266') || b.includes('nodemcu') || b.includes('lolin') || b.includes('wemos'));
}

export function isEsp32Board(board = ''): boolean {
  return board.toLowerCase().includes('esp32');
}

export function getDefaultLedPin(board = ''): number {
  if (isMicroPythonNativeBoard(board)) return 0;
  if (isEsp32Board(board) || isEsp8266Board(board)) return 2;
  return 13;
}

export function getDefaultServoPin(board = ''): number {
  if (isMicroPythonNativeBoard(board)) return 0;
  if (isEsp32Board(board)) return 13;
  if (isEsp8266Board(board)) return 14; // D5 on NodeMCU
  return 9;
}

export function normalizePinForBoard(raw: unknown, board = ''): number | null {
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s) return null;
  if (isMicroPythonNativeBoard(board) && MICROBIT_PIN_MAP[s] !== undefined) {
    return MICROBIT_PIN_MAP[s];
  }
  if (isEsp8266Board(board) && NODEMCU_PIN_MAP[s] !== undefined) {
    return NODEMCU_PIN_MAP[s];
  }
  if (!isEsp32Board(board) && !isEsp8266Board(board) && AVR_ANALOG_MAP[s] !== undefined) {
    return AVR_ANALOG_MAP[s];
  }
  if (s === 'LED_BUILTIN') {
    return getDefaultLedPin(board);
  }
  if (/^\d+$/.test(s)) return Number(s);
  const digits = s.replace(/\D+/g, '');
  if (digits.length > 0) return Number(digits);
  return null;
}

function clampInt(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function readNumericFromInput(block: any, inputName: string, fallback: number): number | null {
  try {
    const target = block?.getInputTargetBlock?.(inputName);
    if (!target) return fallback;
    if (target.type === 'math_number') {
      const n = Number(target.getFieldValue?.('NUM'));
      return Number.isFinite(n) ? n : fallback;
    }
    if (target.type === 'logic_boolean') {
      return target.getFieldValue?.('BOOL') === 'TRUE' ? 1 : 0;
    }
    if (target.type === 'text') {
      const n = Number(target.getFieldValue?.('TEXT'));
      return Number.isFinite(n) ? n : null;
    }
    // Dynamic expression (variable/sensor) cannot be evaluated statically
    return null;
  } catch {
    return fallback;
  }
}

/**
 * Generates a lightweight, zero-external-dependency RoboLab Live Firmware sketch
 * for Arduino Uno/Nano/Mega, ESP8266, and ESP32.
 * - On ESP32: uses built-in LEDC 50Hz PWM (supports core v2.x & v3.x) so ESP32Servo is NOT required.
 * - On AVR / ESP8266: uses built-in <Servo.h> bundled directly inside the board core.
 */
export function generateLiveFirmwareSketch(board = 'Arduino Uno'): string {
  const isEsp32 = isEsp32Board(board);
  const isEsp8266 = isEsp8266Board(board);
  const boardTag = board.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 24) || 'MCU';

  if (isEsp32) {
    return `// RoboLab Studio Live Mode Firmware (ESP32 - Zero External Libraries)
#include <Arduino.h>

#define MAX_SERVOS 4
struct LiveServoSlot {
  int pin;
  int channel;
  bool attached;
};
LiveServoSlot liveServos[MAX_SERVOS] = {
  {-1, 8, false}, {-1, 9, false}, {-1, 10, false}, {-1, 11, false}
};

static bool rl_isV3Core() {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  return true;
#else
  return false;
#endif
}

static void rl_servoWrite(int pin, int angle) {
  angle = constrain(angle, 0, 180);
  int slot = -1;
  for (int i = 0; i < MAX_SERVOS; i++) {
    if (liveServos[i].attached && liveServos[i].pin == pin) { slot = i; break; }
  }
  if (slot == -1) {
    for (int i = 0; i < MAX_SERVOS; i++) {
      if (!liveServos[i].attached) { slot = i; break; }
    }
    if (slot == -1) slot = 0;
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
    ledcAttachChannel(pin, 50, 16, liveServos[slot].channel);
#else
    ledcSetup(liveServos[slot].channel, 50, 16);
    ledcAttachPin(pin, liveServos[slot].channel);
#endif
    liveServos[slot].pin = pin;
    liveServos[slot].attached = true;
  }
  // 500us..2400us pulse width within 20000us (50Hz) frame using 16-bit duty (0..65535)
  uint32_t us = 500 + (uint32_t)angle * 1900 / 180;
  uint32_t duty = (us * 65535UL) / 20000UL;
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  ledcWrite(pin, duty);
#else
  ledcWrite(liveServos[slot].channel, duty);
#endif
}

static void rl_pwmWrite(int pin, int val) {
  val = constrain(val, 0, 255);
  pinMode(pin, OUTPUT);
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
  analogWrite(pin, val);
#else
  // Built-in analogWrite is available on ESP32 Arduino core >= 2.0.0
  analogWrite(pin, val);
#endif
}

static void handleCommand(String line) {
  line.trim();
  if (!line.length()) return;
  if (line == "PING") {
    Serial.println("LIVE_OK ${boardTag}");
    return;
  }
  if (line == "RST") {
    for (int i = 0; i < MAX_SERVOS; i++) {
      if (liveServos[i].attached) {
#if defined(ESP_ARDUINO_VERSION_MAJOR) && (ESP_ARDUINO_VERSION_MAJOR >= 3)
        ledcDetach(liveServos[i].pin);
#else
        ledcDetachPin(liveServos[i].pin);
#endif
        liveServos[i].attached = false;
        liveServos[i].pin = -1;
      }
    }
    Serial.println("OK RST");
    return;
  }

  int sp1 = line.indexOf(' ');
  String cmd = (sp1 > 0) ? line.substring(0, sp1) : line;
  String rest = (sp1 > 0) ? line.substring(sp1 + 1) : "";
  rest.trim();

  int sp2 = rest.indexOf(' ');
  int pin = (sp2 > 0) ? rest.substring(0, sp2).toInt() : rest.toInt();
  String rest2 = (sp2 > 0) ? rest.substring(sp2 + 1) : "";
  rest2.trim();

  if (cmd == "DW") {
    int v = rest2.toInt() ? HIGH : LOW;
    pinMode(pin, OUTPUT);
    digitalWrite(pin, v);
    Serial.printf("OK DW %d %d\\n", pin, v == HIGH ? 1 : 0);
  } else if (cmd == "AW") {
    int v = constrain(rest2.toInt(), 0, 255);
    rl_pwmWrite(pin, v);
    Serial.printf("OK AW %d %d\\n", pin, v);
  } else if (cmd == "SV") {
    int a = constrain(rest2.toInt(), 0, 180);
    rl_servoWrite(pin, a);
    Serial.printf("OK SV %d %d\\n", pin, a);
  } else if (cmd == "DR") {
    pinMode(pin, INPUT);
    int v = digitalRead(pin);
    Serial.printf("VAL DR %d %d\\n", pin, v);
  } else if (cmd == "AR") {
    int v = analogRead(pin);
    Serial.printf("VAL AR %d %d\\n", pin, v);
  } else if (cmd == "TN") {
    int sp3 = rest2.indexOf(' ');
    int freq = (sp3 > 0) ? rest2.substring(0, sp3).toInt() : rest2.toInt();
    int dur = (sp3 > 0) ? rest2.substring(sp3 + 1).toInt() : 250;
    if (freq > 0) tone(pin, freq, dur);
    Serial.printf("OK TN %d %d\\n", pin, freq);
  } else if (cmd == "NT") {
    noTone(pin);
    Serial.printf("OK NT %d\\n", pin);
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(30);
  delay(120);
  Serial.println("LIVE_READY ${boardTag}");
}

void loop() {
  while (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    handleCommand(line);
  }
}
`;
  }

  // Arduino Uno / Nano / Mega / ESP8266
  return `// RoboLab Studio Live Mode Firmware (${board})
#include <Arduino.h>
#include <Servo.h>

#define MAX_SERVOS 4
struct LiveServoSlot {
  int pin;
  bool attached;
  Servo servo;
};
LiveServoSlot liveServos[MAX_SERVOS];

static void rl_servoWrite(int pin, int angle) {
  angle = constrain(angle, 0, 180);
  int slot = -1;
  for (int i = 0; i < MAX_SERVOS; i++) {
    if (liveServos[i].attached && liveServos[i].pin == pin) { slot = i; break; }
  }
  if (slot == -1) {
    for (int i = 0; i < MAX_SERVOS; i++) {
      if (!liveServos[i].attached) { slot = i; break; }
    }
    if (slot == -1) slot = 0;
    if (liveServos[slot].attached) liveServos[slot].servo.detach();
    liveServos[slot].servo.attach(pin);
    liveServos[slot].pin = pin;
    liveServos[slot].attached = true;
  }
  liveServos[slot].servo.write(angle);
}

static void handleCommand(String line) {
  line.trim();
  if (!line.length()) return;
  if (line == "PING") {
    Serial.println("LIVE_OK ${boardTag}");
    return;
  }
  if (line == "RST") {
    for (int i = 0; i < MAX_SERVOS; i++) {
      if (liveServos[i].attached) {
        liveServos[i].servo.detach();
        liveServos[i].attached = false;
        liveServos[i].pin = -1;
      }
    }
    Serial.println("OK RST");
    return;
  }

  int sp1 = line.indexOf(' ');
  String cmd = (sp1 > 0) ? line.substring(0, sp1) : line;
  String rest = (sp1 > 0) ? line.substring(sp1 + 1) : "";
  rest.trim();

  int sp2 = rest.indexOf(' ');
  int pin = (sp2 > 0) ? rest.substring(0, sp2).toInt() : rest.toInt();
  String rest2 = (sp2 > 0) ? rest.substring(sp2 + 1) : "";
  rest2.trim();

  if (cmd == "DW") {
    int v = rest2.toInt() ? HIGH : LOW;
    pinMode(pin, OUTPUT);
    digitalWrite(pin, v);
    Serial.print("OK DW "); Serial.print(pin); Serial.print(' '); Serial.println(v == HIGH ? 1 : 0);
  } else if (cmd == "AW") {
    int v = constrain(rest2.toInt(), 0, 255);
    pinMode(pin, OUTPUT);
#if defined(ESP8266)
    analogWrite(pin, v);
#else
    analogWrite(pin, v);
#endif
    Serial.print("OK AW "); Serial.print(pin); Serial.print(' '); Serial.println(v);
  } else if (cmd == "SV") {
    int a = constrain(rest2.toInt(), 0, 180);
    rl_servoWrite(pin, a);
    Serial.print("OK SV "); Serial.print(pin); Serial.print(' '); Serial.println(a);
  } else if (cmd == "DR") {
    pinMode(pin, INPUT);
    int v = digitalRead(pin);
    Serial.print("VAL DR "); Serial.print(pin); Serial.print(' '); Serial.println(v);
  } else if (cmd == "AR") {
    int v = analogRead(pin);
    Serial.print("VAL AR "); Serial.print(pin); Serial.print(' '); Serial.println(v);
  } else if (cmd == "TN") {
    int sp3 = rest2.indexOf(' ');
    int freq = (sp3 > 0) ? rest2.substring(0, sp3).toInt() : rest2.toInt();
    int dur = (sp3 > 0) ? rest2.substring(sp3 + 1).toInt() : 250;
    if (freq > 0) tone(pin, freq, dur);
    Serial.print("OK TN "); Serial.print(pin); Serial.print(' '); Serial.println(freq);
  } else if (cmd == "NT") {
    noTone(pin);
    Serial.print("OK NT "); Serial.println(pin);
  }
}

void setup() {
  Serial.begin(115200);
  Serial.setTimeout(30);
#if defined(ESP8266)
  analogWriteRange(255);
#endif
  delay(${isEsp8266 ? 120 : 50});
  Serial.println("LIVE_READY ${boardTag}");
}

void loop() {
  while (Serial.available()) {
    String line = Serial.readStringUntil('\\n');
    handleCommand(line);
  }
}
`;
}

/**
 * Formats a LiveCommand into the compact RoboLab Live serial line protocol.
 */
export function formatLiveProtocolLine(cmd: LiveCommand): string {
  switch (cmd.kind) {
    case 'dw': return `DW ${cmd.pin} ${cmd.value}`;
    case 'aw': return `AW ${cmd.pin} ${clampInt(cmd.value, 0, 255)}`;
    case 'sv': return `SV ${cmd.pin} ${clampInt(cmd.angle, 0, 180)}`;
    case 'dr': return `DR ${cmd.pin}`;
    case 'ar': return `AR ${cmd.pin}`;
    case 'tn': return `TN ${cmd.pin} ${clampInt(cmd.freq, 31, 12000)} ${clampInt(cmd.duration, 20, 5000)}`;
    case 'nt': return `NT ${cmd.pin}`;
    case 'rst': return 'RST';
  }
}

/**
 * Converts a LiveCommand directly into a single-line MicroPython command
 * executed in RAM via Raw REPL (no main.py write, no reboot).
 */
export function formatCommandForMicroPython(cmd: LiveCommand, board = ''): string {
  if (isMicroPythonNativeBoard(board)) {
    const p = `pin${cmd.kind === 'rst' ? 0 : cmd.pin}`;
    switch (cmd.kind) {
      case 'dw': return `${p}.write_digital(${cmd.value})`;
      case 'aw': return `${p}.write_analog(${clampInt(cmd.value * 4, 0, 1023)})`;
      case 'sv': {
        const duty = Math.round(((500 + (clampInt(cmd.angle, 0, 180) * 2000) / 180) * 1023) / 20000);
        return `${p}.set_analog_period(20); ${p}.write_analog(${duty})`;
      }
      case 'dr': return `print("VAL DR ${cmd.pin}", ${p}.read_digital())`;
      case 'ar': return `print("VAL AR ${cmd.pin}", ${p}.read_analog())`;
      case 'tn': return `import music; music.pitch(${clampInt(cmd.freq, 31, 12000)}, ${clampInt(cmd.duration, 20, 5000)})`;
      case 'nt': return `import music; music.stop()`;
      case 'rst': return `pin0.write_digital(0); pin1.write_digital(0); pin2.write_digital(0)`;
    }
  }

  // Standard MicroPython (ESP32 / ESP8266 / Raspberry Pi Pico)
  switch (cmd.kind) {
    case 'dw':
      return `from machine import Pin; Pin(${cmd.pin}, Pin.OUT).value(${cmd.value})`;
    case 'aw':
      return `from machine import Pin, PWM; _rlp = globals().setdefault('_rlp', {}); _rlp[${cmd.pin}] = _rlp.get(${cmd.pin}) or PWM(Pin(${cmd.pin}), freq=1000); _rlp[${cmd.pin}].duty(${clampInt(cmd.value * 4, 0, 1023)})`;
    case 'sv': {
      const duty = Math.round(26 + (clampInt(cmd.angle, 0, 180) / 180) * 102); // 50Hz: ~0.5ms..2.5ms in 10-bit
      return `from machine import Pin, PWM; _rls = globals().setdefault('_rls', {}); _rls[${cmd.pin}] = _rls.get(${cmd.pin}) or PWM(Pin(${cmd.pin}), freq=50); _rls[${cmd.pin}].duty(${duty})`;
    }
    case 'dr':
      return `from machine import Pin; print("VAL DR ${cmd.pin}", Pin(${cmd.pin}, Pin.IN).value())`;
    case 'ar':
      return `from machine import Pin, ADC; print("VAL AR ${cmd.pin}", ADC(Pin(${cmd.pin})).read())`;
    case 'tn':
      return `from machine import Pin, PWM; import time; _t = PWM(Pin(${cmd.pin}), freq=${clampInt(cmd.freq, 31, 12000)}, duty=512); time.sleep_ms(${clampInt(cmd.duration, 20, 5000)}); _t.deinit()`;
    case 'nt':
      return `from machine import Pin; Pin(${cmd.pin}, Pin.OUT).value(0)`;
    case 'rst':
      return `for _p in globals().get('_rlp', {}).values(): _p.deinit()\nfor _s in globals().get('_rls', {}).values(): _s.deinit()\nglobals().pop('_rlp', None); globals().pop('_rls', None)`;
  }
}

/**
 * Extracts a live hardware command from a Blockly block (when dragged/clicked/changed).
 * Also handles child value blocks (e.g. changing `90` inside Servo block).
 */
export function extractLiveCommandFromBlock(block: any, board = ''): LiveCommand | null {
  if (!block || block.isInFlyout) return null;
  const type = String(block.type || '');

  if (type === 'pin_digital_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const state = String(block.getFieldValue?.('STATE') || 'LOW').toUpperCase();
    const value: 0 | 1 = state === 'HIGH' || state === '1' ? 1 : 0;
    return { kind: 'dw', pin, value, label: `digitalWrite(${pin}, ${value ? 'HIGH' : 'LOW'})` };
  }

  if (type === 'pin_digital_write_value') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'VALUE', 0);
    if (n === null) return null;
    const value: 0 | 1 = n ? 1 : 0;
    return { kind: 'dw', pin, value, label: `digitalWrite(${pin}, ${value ? 'HIGH' : 'LOW'})` };
  }

  if (type === 'pin_analog_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'VALUE', 0);
    if (n === null) return null;
    const value = clampInt(n, 0, 255);
    return { kind: 'aw', pin, value, label: `analogWrite(${pin}, ${value})` };
  }

  if (type === 'arduino_servo_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'ANGLE', 90);
    if (n === null) return null;
    const angle = clampInt(n, 0, 180);
    return { kind: 'sv', pin, angle, label: `servo(${pin}).write(${angle}°)` };
  }

  if (type === 'pin_digital_read' || type === 'pin_digital_read_value') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    return { kind: 'dr', pin, label: `digitalRead(${pin})` };
  }

  if (type === 'pin_analog_read') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    return { kind: 'ar', pin, label: `analogRead(${pin})` };
  }

  if (type === 'arduino_tone') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const freq = readNumericFromInput(block, 'FREQ', 1000) ?? 1000;
    const duration = readNumericFromInput(block, 'DURATION', 250) ?? 250;
    return { kind: 'tn', pin, freq: clampInt(freq, 31, 12000), duration: clampInt(duration, 20, 5000), label: `tone(${pin}, ${Math.round(freq)}Hz)` };
  }

  if (type === 'arduino_notone') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    return { kind: 'nt', pin, label: `noTone(${pin})` };
  }

  // BBC micro:bit pins blocks
  if (type === 'pins_digital_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'VALUE', 0);
    if (n === null) return null;
    const value: 0 | 1 = n ? 1 : 0;
    return { kind: 'dw', pin, value, label: `pin${pin}.write_digital(${value})` };
  }

  if (type === 'pins_analog_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'VALUE', 0);
    if (n === null) return null;
    return { kind: 'aw', pin, value: clampInt(Math.round(n / 4), 0, 255), label: `pin${pin}.write_analog(${Math.round(n)})` };
  }

  if (type === 'pins_servo_write') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    const n = readNumericFromInput(block, 'VALUE', 90);
    if (n === null) return null;
    return { kind: 'sv', pin, angle: clampInt(n, 0, 180), label: `servo(P${pin}, ${clampInt(n, 0, 180)}°)` };
  }

  if (type === 'pins_digital_read') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    return { kind: 'dr', pin, label: `pin${pin}.read_digital()` };
  }

  if (type === 'pins_analog_read') {
    const pin = normalizePinForBoard(block.getFieldValue?.('PIN'), board);
    if (pin === null) return null;
    return { kind: 'ar', pin, label: `pin${pin}.read_analog()` };
  }

  // If user edited a numeric/boolean/text literal plugged into a supported parent block, resolve parent!
  if (type === 'math_number' || type === 'logic_boolean' || type === 'text') {
    const parent = block.getParent?.();
    if (parent && parent !== block) {
      return extractLiveCommandFromBlock(parent, board);
    }
  }

  return null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Manages a persistent real-time session to a microcontroller over either:
 * - Compiler Bridge (reusing /api/serial-monitor, /api/serial-send, /api/serial-stop)
 * - Direct Web Serial API (RoboLab Live firmware OR MicroPython Raw REPL)
 */
export class LiveModeController {
  private transport: LiveTransportKind | null = null;
  private bridgeAbort: AbortController | null = null;
  private webPort: any = null;
  private webWriter: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private webReader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private keepReading = false;
  private board = 'Arduino Uno';
  private portLabel = '';
  private firmwareVerified = false;
  private lineBuffer = '';
  private throttleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private listeners = new Set<(snap: LiveStatusSnapshot) => void>();
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();

  private state: LiveStatusSnapshot = {
    connected: false,
    connecting: false,
    flashing: false,
    transport: null,
    portLabel: '',
    firmwareVerified: false,
    lastCommand: '',
    lastReply: '',
    lastError: '',
    sensorValues: {},
  };

  subscribe(fn: (snap: LiveStatusSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  getSnapshot(): LiveStatusSnapshot {
    return { ...this.state, sensorValues: { ...this.state.sensorValues } };
  }

  private emit(patch: Partial<LiveStatusSnapshot>) {
    this.state = { ...this.state, ...patch };
    const snap = this.getSnapshot();
    for (const fn of this.listeners) {
      try { fn(snap); } catch {}
    }
  }

  private handleIncomingChunk(text: string) {
    this.lineBuffer += text;
    const lines = this.lineBuffer.split(/\r?\n/);
    this.lineBuffer = lines.pop() || '';
    for (const raw of lines) {
      const line = raw.replace(/[\x00-\x1f]/g, '').trim();
      if (!line) continue;
      if (line.includes('LIVE_OK') || line.includes('LIVE_READY')) {
        this.firmwareVerified = true;
        this.emit({ firmwareVerified: true, lastReply: line, lastError: '' });
        continue;
      }
      const valMatch = line.match(/VAL\s+(DR|AR)\s+(\d+)\s+(-?\d+)/i);
      if (valMatch) {
        const key = `${valMatch[1].toUpperCase()} ${valMatch[2]}`;
        const val = valMatch[3];
        this.emit({
          lastReply: `${key} = ${val}`,
          sensorValues: { ...this.state.sensorValues, [key]: val },
        });
        continue;
      }
      if (line.startsWith('OK ')) {
        this.emit({ lastReply: line });
      }
    }
  }

  async connectViaBridge(port: string, board: string): Promise<boolean> {
    await this.disconnect();
    this.board = board;
    this.emit({ connecting: true, lastError: '', lastReply: '' });

    try {
      const origin = getLocalBridgeOrigin();
      const targetPort = port && port !== 'none' && !port.startsWith('WebUSB') ? port : '';
      const ctrl = new AbortController();
      this.bridgeAbort = ctrl;

      const resp = await fetch(
        `${origin}/api/serial-monitor?port=${encodeURIComponent(targetPort)}&baud=115200`,
        { method: 'GET', signal: ctrl.signal }
      );
      if (!resp.ok || !resp.body) {
        throw new Error(`Bridge serial monitor gagal dibuka (HTTP ${resp.status}).`);
      }

      this.transport = 'bridge';
      this.portLabel = targetPort || 'Bridge Auto COM';
      this.firmwareVerified = false;
      this.emit({
        connected: true,
        connecting: false,
        transport: 'bridge',
        portLabel: this.portLabel,
        firmwareVerified: false,
      });

      // Consume SSE/plain stream in background
      const reader = resp.body.getReader();
      this.keepReading = true;
      (async () => {
        try {
          while (this.keepReading && !ctrl.signal.aborted) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) this.handleIncomingChunk(this.decoder.decode(value, { stream: true }));
          }
        } catch {}
        finally {
          try { reader.releaseLock(); } catch {}
        }
      })();

      // Give AVR boards ~1.4s auto-reset window after DTR toggle, then ping
      await sleep(isEsp32Board(board) || isEsp8266Board(board) ? 350 : 1400);
      await this.writeRaw('PING\n');
      return true;
    } catch (err: any) {
      await this.disconnect();
      this.emit({ connecting: false, lastError: err?.message || 'Gagal terhubung ke Bridge.' });
      return false;
    }
  }

  async connectViaWebSerial(
    board: string,
    mode: 'live-firmware' | 'micropython-repl'
  ): Promise<boolean> {
    await this.disconnect();
    await stopWebSerialMonitor();
    this.board = board;
    this.emit({ connecting: true, lastError: '', lastReply: '' });

    try {
      const entry = await requestWebSerialPort();
      if (!entry?.rawPort) {
        this.emit({ connecting: false, lastError: 'Port USB belum dipilih.' });
        return false;
      }
      const rawPort = entry.rawPort;
      if (!rawPort.readable || !rawPort.writable) {
        await rawPort.open({ baudRate: 115200 });
      }
      if (typeof rawPort.setSignals === 'function') {
        await rawPort.setSignals({ dataTerminalReady: false, requestToSend: false }).catch(() => {});
      }

      this.webPort = rawPort;
      this.webWriter = rawPort.writable.getWriter();
      this.webReader = rawPort.readable.getReader();
      this.keepReading = true;
      this.transport = mode === 'micropython-repl' ? 'micropython-repl' : 'webserial-live';
      this.portLabel = entry.address || 'WebUSB';
      this.firmwareVerified = mode === 'micropython-repl';

      const activeReader = this.webReader;
      (async () => {
        try {
          while (this.keepReading && activeReader) {
            const { value, done } = await activeReader.read();
            if (done) break;
            if (value) this.handleIncomingChunk(this.decoder.decode(value, { stream: true }));
          }
        } catch {}
      })();

      if (mode === 'micropython-repl') {
        // Interrupt running program & enter MicroPython Raw REPL (Ctrl-C, Ctrl-A)
        await sleep(150);
        await this.writeRaw('\r\x03\x03');
        await sleep(250);
        await this.writeRaw('\r\x01');
        await sleep(250);
      } else {
        await sleep(isEsp32Board(board) || isEsp8266Board(board) ? 350 : 1400);
        await this.writeRaw('PING\n');
      }

      this.emit({
        connected: true,
        connecting: false,
        transport: this.transport,
        portLabel: this.portLabel,
        firmwareVerified: this.firmwareVerified,
      });
      return true;
    } catch (err: any) {
      await this.disconnect();
      this.emit({ connecting: false, lastError: err?.message || 'Gagal membuka port Web Serial.' });
      return false;
    }
  }

  async flashLiveFirmwareAndConnect(params: {
    board: string;
    port: string;
    bridgeOnline: boolean;
    onPortSelected?: (port: string) => void;
    onLog?: (entry: { text: string; type: 'info' | 'error' | 'success' | 'stdout' }) => void;
  }): Promise<boolean> {
    await this.disconnect();
    this.emit({ flashing: true, lastError: '', lastReply: 'Menyiapkan firmware RoboLab Live…' });

    try {
      const sketch = generateLiveFirmwareSketch(params.board);
      const result = await executeWebHardwareAction({
        board: params.board,
        action: 'upload',
        port: params.port,
        fileExt: 'ino',
        sketchPath: 'firmware/main.ino',
        requireNative: true,
        files: { 'firmware/main.ino': sketch },
        onPortSelected: params.onPortSelected,
        onLog: (entry) => {
          params.onLog?.(entry);
          if (entry.type === 'info' || entry.type === 'success') {
            this.emit({ lastReply: entry.text });
          }
        },
      });

      this.emit({ flashing: false });
      if (!result.success) {
        this.emit({ lastError: result.error || 'Gagal memasang firmware Live Mode.' });
        return false;
      }

      const finalPort = result.selectedPort || params.port;
      await sleep(700);
      if (params.bridgeOnline && finalPort && !finalPort.startsWith('WebUSB')) {
        return this.connectViaBridge(finalPort, params.board);
      }
      return this.connectViaWebSerial(params.board, 'live-firmware');
    } catch (err: any) {
      this.emit({ flashing: false, lastError: err?.message || 'Gagal memasang firmware Live.' });
      return false;
    }
  }

  private async writeRaw(payload: string): Promise<boolean> {
    if (this.transport === 'bridge') {
      try {
        const origin = getLocalBridgeOrigin();
        const resp = await fetch(`${origin}/api/serial-send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ data: payload }),
        });
        const j = await resp.json().catch(() => ({}));
        return Boolean(j?.success);
      } catch {
        return false;
      }
    }
    if (this.webWriter) {
      try {
        await this.webWriter.write(this.encoder.encode(payload));
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  sendCommand(cmd: LiveCommand, immediate = false): void {
    if (!this.state.connected) return;
    const key = cmd.kind === 'rst' ? 'rst' : `${cmd.kind}:${cmd.pin}`;
    const shouldThrottle = !immediate && (cmd.kind === 'sv' || cmd.kind === 'aw');

    const run = () => {
      this.throttleTimers.delete(key);
      const wire =
        this.transport === 'micropython-repl'
          ? `${formatCommandForMicroPython(cmd, this.board)}\x04`
          : `${formatLiveProtocolLine(cmd)}\n`;
      this.emit({ lastCommand: cmd.label });
      void this.writeRaw(wire);
    };

    if (!shouldThrottle) {
      const prev = this.throttleTimers.get(key);
      if (prev) clearTimeout(prev);
      run();
      return;
    }

    const prev = this.throttleTimers.get(key);
    if (prev) clearTimeout(prev);
    this.throttleTimers.set(key, setTimeout(run, 45));
  }

  async disconnect(): Promise<void> {
    for (const t of this.throttleTimers.values()) clearTimeout(t);
    this.throttleTimers.clear();
    this.keepReading = false;

    if (this.bridgeAbort) {
      try { this.bridgeAbort.abort(); } catch {}
      this.bridgeAbort = null;
      try {
        await fetch(`${getLocalBridgeOrigin()}/api/serial-stop`, { method: 'POST' }).catch(() => {});
      } catch {}
    }

    if (this.webReader) {
      try { await this.webReader.cancel(); } catch {}
      try { this.webReader.releaseLock(); } catch {}
      this.webReader = null;
    }
    if (this.webWriter) {
      try { this.webWriter.releaseLock(); } catch {}
      this.webWriter = null;
    }
    if (this.webPort) {
      try { await this.webPort.close(); } catch {}
      this.webPort = null;
    }

    this.transport = null;
    this.portLabel = '';
    this.firmwareVerified = false;
    this.lineBuffer = '';
    this.emit({
      connected: false,
      connecting: false,
      flashing: false,
      transport: null,
      portLabel: '',
      firmwareVerified: false,
    });
  }
}

export const sharedLiveController = new LiveModeController();

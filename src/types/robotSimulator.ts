export type RobotPresetId = 'line_follower' | 'maze_solver' | 'free_robot';

export type RobotMcuId =
  | 'Arduino Uno'
  | 'Arduino Nano'
  | 'Arduino Mega'
  | 'ESP32 DevKit V1'
  | 'NodeMCU / ESP8266';

export type SensorCount = 2 | 4 | 5 | 6 | 8 | 12 | 14 | 16;

export type SensorReadMode = 'direct' | 'mux_4051' | 'mux_4067';

export type UltrasonicMode = 'none' | 'front' | 'three';

export type MotorPresetId =
  | 'tt_200'
  | 'n20_300'
  | 'n20_600'
  | 'jga25_500'
  | 'pg28_1000'
  | 'custom';

export type PlanActionType = 'MAJU' | 'MUNDUR' | 'LEFT' | 'RIGHT' | 'PAUSE';

export type PlanTriggerMode = 'SENSOR' | 'MOTION';

export type PlanLogicOp = 'EQUAL' | 'AND' | 'OR' | 'XOR';

export type PlanDurationUnit = 'ms' | 'enc_l' | 'enc_r';

export type PlanLineColor = 'HITAM' | 'PUTIH';

export type StopHereStage = 'ACTION' | 'SPEED_A';

export interface PIDProfile {
  id: 1 | 2 | 3 | 4 | 5;
  label: string;
  kp: number;
  ki: number;
  kd: number;
  dt: number; // ms
}

export interface RobotPinConfig {
  pwmL: string;
  dirL1: string;
  dirL2: string;
  pwmR: string;
  dirR1: string;
  dirR2: string;
  sensorDirectPins: string[];
  muxS0: string;
  muxS1: string;
  muxS2: string;
  muxS3: string;
  muxSig: string;
  encLA: string;
  encLB: string;
  encRA: string;
  encRB: string;
  ultraTrig: string;
  ultraEcho: string;
}

export interface RobotHardwareConfig {
  preset: RobotPresetId;
  robotName: string;
  mcu: RobotMcuId;
  sensorCount: SensorCount;
  sensorMode: SensorReadMode;
  hasEncoder: boolean;
  encoderPpr: number;
  ultrasonicMode: UltrasonicMode;
  hasGripper: boolean;
  motorPreset: MotorPresetId;
  motorRpm: number;
  wheelDiameterMm: number;
  robotScale: number;
  pins: RobotPinConfig;
  pids: [PIDProfile, PIDProfile, PIDProfile, PIDProfile, PIDProfile];
}

export interface RobotPlanStep {
  type: 'step';
  blockId?: string;
  index: number;
  action: PlanActionType;
  triggerValue: number;
  triggerUnit: PlanDurationUnit;
  triggerMode: PlanTriggerMode;
  /**
   * Strictly '0' and 'x' (length === sensorCount).
   * '0' = membaca sensor pada titik tersebut
   * 'x' = tidak membaca sensor (diabaikan) pada titik tersebut
   */
  sensorPattern: string;
  logicOp: PlanLogicOp;
  brake: number; // default 0 (ms brake)
  speedL: number;
  speedR: number;
  pidId: 0 | 1 | 2 | 3 | 4 | 5;
  speedA: number;
  timerValue: number;
  timerUnit: PlanDurationUnit;
  lineColor: PlanLineColor;
}

export interface RobotPlanStopItem {
  type: 'stop_here';
  blockId?: string;
  stage: StopHereStage;
}

export type RobotPlanItem = RobotPlanStep | RobotPlanStopItem;

export interface RobotPlan {
  planId: number; // 1..10
  blockId?: string;
  items: RobotPlanItem[];
}

export interface ActiveExecutionHighlight {
  running: boolean;
  planId: number | null;
  stepIndex: number | null;
  stage: 'SENSOR' | 'WAIT_TRIGGER' | 'ACTION' | 'BRAKE' | 'SPEED_A' | 'STOPPED' | 'FINISHED' | null;
  blockId: string | null;
  stoppedByInterrupt?: boolean;
}

export const MOTOR_PRESETS: Record<
  MotorPresetId,
  { label: string; rpm: number; wheelMm: number; desc: string }
> = {
  tt_200: {
    label: 'TT Gearbox Kuning (200 RPM)',
    rpm: 200,
    wheelMm: 65,
    desc: 'Motor edukasi standar torsi stabil',
  },
  n20_300: {
    label: 'N20 Metal Gear (300 RPM)',
    rpm: 300,
    wheelMm: 34,
    desc: 'Mini robot presisi & maze solving',
  },
  jga25_500: {
    label: 'JGA25-370 (500 RPM)',
    rpm: 500,
    wheelMm: 45,
    desc: 'Line follower menengah cepat',
  },
  n20_600: {
    label: 'N20 High-Speed (600 RPM)',
    rpm: 600,
    wheelMm: 34,
    desc: 'Kompetisi line follower lincah',
  },
  pg28_1000: {
    label: 'PG28 Pro Competition (1000 RPM)',
    rpm: 1000,
    wheelMm: 40,
    desc: 'Kecepatan tinggi lomba nasional',
  },
  custom: {
    label: 'Motor Custom (Atur RPM Sendiri)',
    rpm: 400,
    wheelMm: 42,
    desc: 'Sesuaikan RPM & roda dengan robot asli',
  },
};

export interface BoardPinOptions {
  pwmPins: string[];
  digitalPins: string[];
  analogPins: string[];
  interruptPins: string[];
}

export function getBoardPinOptions(mcu: RobotMcuId): BoardPinOptions {
  if (mcu === 'ESP32 DevKit V1') {
    return {
      pwmPins: ['25', '26', '27', '14', '32', '33', '12', '13', '15', '2', '4'],
      digitalPins: ['16', '17', '5', '18', '19', '21', '22', '23', '13', '12', '14', '27'],
      analogPins: ['34', '35', '36', '39', '32', '33'],
      interruptPins: ['18', '19', '21', '22', '23', '34', '35'],
    };
  }
  if (mcu === 'NodeMCU / ESP8266') {
    return {
      pwmPins: ['D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'],
      digitalPins: ['D0', 'D1', 'D2', 'D3', 'D4', 'D5', 'D6', 'D7', 'D8'],
      analogPins: ['A0'],
      interruptPins: ['D5', 'D6', 'D7', 'D1', 'D2'],
    };
  }
  if (mcu === 'Arduino Mega') {
    return {
      pwmPins: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13'],
      digitalPins: ['22', '23', '24', '25', '26', '27', '28', '29', '30', '31', '32', '33', '34', '35'],
      analogPins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11'],
      interruptPins: ['2', '3', '18', '19', '20', '21'],
    };
  }
  // Arduino Uno / Nano default
  return {
    pwmPins: ['3', '5', '6', '9', '10', '11'],
    digitalPins: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', 'A0', 'A1', 'A2', 'A3', 'A4', 'A5'],
    analogPins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'],
    interruptPins: ['2', '3'],
  };
}

/**
 * Smart Pin Estimator: automatically allocates non-conflicting pins for PWM Motor,
 * Multiplexer (CD74HC4067 / 74HC4051) or Direct Sensors, Wheel Encoder interrupts, and Ultrasonic.
 */
export function estimateRobotPins(
  mcu: RobotMcuId,
  sensorCount: SensorCount,
  sensorMode: SensorReadMode
): RobotPinConfig {
  const isDirectSensor = sensorCount === 2 || sensorCount === 4;
  const effectiveMode: SensorReadMode = isDirectSensor ? 'direct' : sensorMode;

  if (mcu === 'ESP32 DevKit V1') {
    return {
      pwmL: '25',
      dirL1: '26',
      dirL2: '27',
      pwmR: '14',
      dirR1: '12',
      dirR2: '13',
      sensorDirectPins: ['34', '35', '36', '39', '32', '33', '15', '4', '2', '16', '17', '5', '18', '19'].slice(0, sensorCount),
      muxS0: '16',
      muxS1: '17',
      muxS2: '5',
      muxS3: '23',
      muxSig: '34',
      encLA: '18',
      encLB: '19',
      encRA: '21',
      encRB: '22',
      ultraTrig: '32',
      ultraEcho: '33',
    };
  }

  if (mcu === 'NodeMCU / ESP8266') {
    return {
      pwmL: 'D1',
      dirL1: 'D3',
      dirL2: 'D4',
      pwmR: 'D2',
      dirR1: 'D7',
      dirR2: 'D8',
      sensorDirectPins: ['A0', 'D0', 'D5', 'D6', 'D7', 'D8'].slice(0, Math.min(sensorCount, 6)),
      muxS0: 'D0',
      muxS1: 'D3',
      muxS2: 'D4',
      muxS3: 'D8',
      muxSig: 'A0',
      encLA: 'D5',
      encLB: 'D5',
      encRA: 'D6',
      encRB: 'D6',
      ultraTrig: 'D7',
      ultraEcho: 'D8',
    };
  }

  if (mcu === 'Arduino Mega') {
    return {
      pwmL: '5',
      dirL1: '22',
      dirL2: '23',
      pwmR: '6',
      dirR1: '24',
      dirR2: '25',
      sensorDirectPins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'A11', 'A12', 'A13'].slice(
        0,
        sensorCount
      ),
      muxS0: '26',
      muxS1: '27',
      muxS2: '28',
      muxS3: '29',
      muxSig: 'A0',
      encLA: '2',
      encLB: '30',
      encRA: '3',
      encRB: '31',
      ultraTrig: '32',
      ultraEcho: '33',
    };
  }

  // Arduino Uno / Nano
  const useMux = !isDirectSensor && (effectiveMode !== 'direct' || sensorCount > 6);
  return {
    pwmL: '5',
    dirL1: '4',
    dirL2: '7',
    pwmR: '6',
    dirR1: '8',
    dirR2: '9',
    sensorDirectPins: ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'].slice(0, Math.min(sensorCount, 8)),
    muxS0: '10',
    muxS1: '11',
    muxS2: '12',
    muxS3: '13',
    muxSig: 'A0',
    encLA: '2',
    encLB: 'A4',
    encRA: '3',
    encRB: 'A5',
    ultraTrig: useMux ? 'A1' : '12',
    ultraEcho: useMux ? 'A2' : '13',
  };
}

/**
 * Automatically computes PID 1..5 combinations adapted to Motor RPM and Sensor Count.
 */
export function computeAutoPidProfiles(
  motorRpm: number,
  sensorCount: SensorCount
): [PIDProfile, PIDProfile, PIDProfile, PIDProfile, PIDProfile] {
  const rpmRatio = Math.max(0.4, Math.min(2.5, motorRpm / 350));
  const sensorFactor = Math.max(0.65, Math.min(1.6, 6 / sensorCount));
  const round2 = (n: number) => Math.round(n * 100) / 100;

  return [
    {
      id: 1,
      label: 'PID 1 · Halus & Stabil',
      kp: round2(12 * sensorFactor * Math.sqrt(rpmRatio)),
      ki: round2(0.02),
      kd: round2(8 * rpmRatio),
      dt: motorRpm >= 600 ? 8 : 12,
    },
    {
      id: 2,
      label: 'PID 2 · Standar Track',
      kp: round2(18 * sensorFactor * Math.sqrt(rpmRatio)),
      ki: round2(0.05),
      kd: round2(14 * rpmRatio),
      dt: motorRpm >= 600 ? 6 : 10,
    },
    {
      id: 3,
      label: 'PID 3 · Tikungan Tajam',
      kp: round2(28 * sensorFactor * Math.sqrt(rpmRatio)),
      ki: round2(0.08),
      kd: round2(24 * rpmRatio),
      dt: motorRpm >= 600 ? 5 : 8,
    },
    {
      id: 4,
      label: 'PID 4 · Cepat / Sprint',
      kp: round2(22 * sensorFactor * Math.sqrt(rpmRatio)),
      ki: round2(0.0),
      kd: round2(32 * rpmRatio),
      dt: 5,
    },
    {
      id: 5,
      label: 'PID 5 · Presisi Simpang/Finis',
      kp: round2(15 * sensorFactor),
      ki: round2(0.18),
      kd: round2(11 * rpmRatio),
      dt: 10,
    },
  ];
}

/**
 * Normalizes a sensor point pattern so it ONLY contains '0' (baca sensor) and 'x' (tidak baca sensor)
 * and matches `sensorCount` characters.
 */
export function normalizeSensorPattern(raw: string, sensorCount: SensorCount): string {
  const cleaned = String(raw || '')
    .trim()
    .split('')
    .map((ch) => (ch === '0' ? '0' : 'x'))
    .join('');

  if (cleaned.length === sensorCount) return cleaned;
  if (!cleaned.length) return getDefaultSensorPattern(sensorCount);
  if ([2,4,5,6,8,12,14,16].includes(cleaned.length) && cleaned === getDefaultSensorPattern(cleaned.length as SensorCount)) return getDefaultSensorPattern(sensorCount);
  if (/^0+$/.test(cleaned)) return '0'.repeat(sensorCount);
  if (/^x+$/.test(cleaned)) return 'x'.repeat(sensorCount);
  // Preserve the relative physical side of selected sensor positions when resizing.
  const next = Array(sensorCount).fill('x');
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === '0') next[Math.round(i * (sensorCount - 1) / Math.max(1, cleaned.length - 1))] = '0';
  }
  return next.join('');
}

export function getDefaultSensorPattern(sensorCount: SensorCount): string {
  if (sensorCount === 2) return '00';
  if (sensorCount === 4) return 'x00x';
  if (sensorCount === 5) return 'xx0xx';
  if (sensorCount === 6) return 'xx00xx';
  if (sensorCount === 8) return 'xxx00xxx';
  if (sensorCount === 12) return 'xxxxx00xxxxx';
  return 'x'.repeat((sensorCount - 2) / 2) + '00' + 'x'.repeat((sensorCount - 2) / 2);
}

export interface SensorPresetOption {
  id: string;
  label: string;
  pattern: string;
  category: 'center' | 'center_left' | 'center_right' | 'left' | 'right' | 'wings' | 'all' | 'none' | 'custom';
  description?: string;
}

/**
 * Returns complete, hardware-calibrated sensor combination presets
 * adapted to the robot's active sensorCount (2, 4, 5, 6, 8, 12, 14, or 16 sensors).
 * Supports Center, Center-Left, Center-Right, multiple left/right detector widths,
 * wings (T-junction), and full intersection crosses.
 */
export function getSensorPresetOptions(sensorCount: SensorCount): SensorPresetOption[] {
  const makePat = (activeIndices: number[]): string => {
    const arr = Array(sensorCount).fill('x');
    for (const idx of activeIndices) {
      if (idx >= 0 && idx < sensorCount) arr[idx] = '0';
    }
    return arr.join('');
  };

  const options: SensorPresetOption[] = [];

  // 1. Tengah (Lurus)
  if (sensorCount === 2) {
    options.push({
      id: 'center',
      label: '🎯 Tengah · 2 Sensor (S0, S1)',
      pattern: makePat([0, 1]),
      category: 'center',
      description: 'Membaca kedua sensor di tengah garis',
    });
  } else if (sensorCount % 2 === 1) {
    const mid = Math.floor(sensorCount / 2);
    options.push({
      id: 'center',
      label: `🎯 Tengah · 1 Sensor Tengah (S${mid})`,
      pattern: makePat([mid]),
      category: 'center',
      description: 'Sensor paling tengah tepat di atas garis',
    });
  } else {
    const midL = sensorCount / 2 - 1;
    const midR = sensorCount / 2;
    options.push({
      id: 'center',
      label: `🎯 Tengah · 2 Sensor Tengah (S${midL}, S${midR})`,
      pattern: makePat([midL, midR]),
      category: 'center',
      description: 'Dua sensor tengah mendeteksi garis lurus',
    });
  }

  // 2. Tengah Kiri
  if (sensorCount === 2) {
    options.push({
      id: 'center_left',
      label: '↖️ Tengah Kiri · Sensor Kiri (S0)',
      pattern: makePat([0]),
      category: 'center_left',
      description: 'Garis condong agak ke kiri',
    });
  } else if (sensorCount === 4) {
    options.push({
      id: 'center_left',
      label: '↖️ Tengah Kiri · Sensor S1',
      pattern: makePat([1]),
      category: 'center_left',
    });
  } else if (sensorCount === 5) {
    options.push({
      id: 'center_left_1',
      label: '↖️ Tengah Kiri · Sensor S1',
      pattern: makePat([1]),
      category: 'center_left',
    });
    options.push({
      id: 'center_left_2',
      label: '↖️ Tengah Kiri · 2 Sensor (S1, S2)',
      pattern: makePat([1, 2]),
      category: 'center_left',
    });
  } else if (sensorCount === 6) {
    options.push({
      id: 'center_left_1',
      label: '↖️ Tengah Kiri · 1 Sensor (S2)',
      pattern: makePat([2]),
      category: 'center_left',
    });
    options.push({
      id: 'center_left_2',
      label: '↖️ Tengah Kiri · 2 Sensor (S1, S2)',
      pattern: makePat([1, 2]),
      category: 'center_left',
    });
  } else if (sensorCount === 8) {
    options.push({
      id: 'center_left_1',
      label: '↖️ Tengah Kiri · 1 Sensor (S3)',
      pattern: makePat([3]),
      category: 'center_left',
    });
    options.push({
      id: 'center_left_2',
      label: '↖️ Tengah Kiri · 2 Sensor (S2, S3)',
      pattern: makePat([2, 3]),
      category: 'center_left',
    });
  } else {
    const mid = sensorCount / 2;
    options.push({
      id: 'center_left_1', label: `↖️ Tengah Kiri · 2 Sensor (S${mid-2}, S${mid-1})`,
      pattern: makePat([mid-2, mid-1]), category: 'center_left',
    });
    options.push({
      id: 'center_left_2', label: `↖️ Tengah Kiri · 3 Sensor (S${mid-3}..S${mid-1})`,
      pattern: makePat([mid-3, mid-2, mid-1]), category: 'center_left',
    });
  }

  // 3. Tengah Kanan
  if (sensorCount === 2) {
    options.push({
      id: 'center_right',
      label: '↗️ Tengah Kanan · Sensor Kanan (S1)',
      pattern: makePat([1]),
      category: 'center_right',
      description: 'Garis condong agak ke kanan',
    });
  } else if (sensorCount === 4) {
    options.push({
      id: 'center_right',
      label: '↗️ Tengah Kanan · Sensor S2',
      pattern: makePat([2]),
      category: 'center_right',
    });
  } else if (sensorCount === 5) {
    options.push({
      id: 'center_right_1',
      label: '↗️ Tengah Kanan · Sensor S3',
      pattern: makePat([3]),
      category: 'center_right',
    });
    options.push({
      id: 'center_right_2',
      label: '↗️ Tengah Kanan · 2 Sensor (S2, S3)',
      pattern: makePat([2, 3]),
      category: 'center_right',
    });
  } else if (sensorCount === 6) {
    options.push({
      id: 'center_right_1',
      label: '↗️ Tengah Kanan · 1 Sensor (S3)',
      pattern: makePat([3]),
      category: 'center_right',
    });
    options.push({
      id: 'center_right_2',
      label: '↗️ Tengah Kanan · 2 Sensor (S3, S4)',
      pattern: makePat([3, 4]),
      category: 'center_right',
    });
  } else if (sensorCount === 8) {
    options.push({
      id: 'center_right_1',
      label: '↗️ Tengah Kanan · 1 Sensor (S4)',
      pattern: makePat([4]),
      category: 'center_right',
    });
    options.push({
      id: 'center_right_2',
      label: '↗️ Tengah Kanan · 2 Sensor (S4, S5)',
      pattern: makePat([4, 5]),
      category: 'center_right',
    });
  } else {
    const mid = sensorCount / 2;
    options.push({
      id: 'center_right_1', label: `↗️ Tengah Kanan · 2 Sensor (S${mid}, S${mid+1})`,
      pattern: makePat([mid, mid+1]), category: 'center_right',
    });
    options.push({
      id: 'center_right_2', label: `↗️ Tengah Kanan · 3 Sensor (S${mid}..S${mid+2})`,
      pattern: makePat([mid, mid+1, mid+2]), category: 'center_right',
    });
  }

  // 4. Kiri: Beberapa Pilihan Banyak Sensor yang Terdeteksi
  const maxLeft = Math.max(1, Math.min(sensorCount - 1, Math.floor(sensorCount / 2) + 1));
  for (let k = 1; k <= maxLeft; k++) {
    const indices = Array.from({ length: k }, (_, i) => i);
    const pat = makePat(indices);
    let name = `⬅️ Kiri · ${k} Sensor`;
    if (k === 1) name += ' Terluar (S0)';
    else if (k === Math.floor(sensorCount / 2)) name += ' (Separuh Kiri)';
    else name += ` (S0..S${k - 1})`;

    options.push({
      id: `left_${k}`,
      label: name,
      pattern: pat,
      category: 'left',
      description: `Mendeteksi cabang / belokan kiri (${k} sensor)`,
    });
  }

  // 5. Kanan: Beberapa Pilihan Banyak Sensor yang Terdeteksi
  const maxRight = maxLeft;
  for (let k = 1; k <= maxRight; k++) {
    const indices = Array.from({ length: k }, (_, i) => sensorCount - 1 - i);
    const pat = makePat(indices);
    let name = `➡️ Kanan · ${k} Sensor`;
    if (k === 1) name += ` Terluar (S${sensorCount - 1})`;
    else if (k === Math.floor(sensorCount / 2)) name += ' (Separuh Kanan)';
    else name += ` (S${sensorCount - k}..S${sensorCount - 1})`;

    options.push({
      id: `right_${k}`,
      label: name,
      pattern: pat,
      category: 'right',
      description: `Mendeteksi cabang / belokan kanan (${k} sensor)`,
    });
  }

  // 6. Kanan & Kiri: Sayap / Simpang T / Melintang Parsial
  if (sensorCount >= 4) {
    options.push({
      id: 'wings_1',
      label: `↔️ Kanan & Kiri · 1 Sensor Sayap (S0, S${sensorCount - 1})`,
      pattern: makePat([0, sensorCount - 1]),
      category: 'wings',
      description: 'Sensor paling kiri dan paling kanan mendeteksi sayap / simpang T',
    });
  }
  if (sensorCount >= 5) {
    options.push({
      id: 'wings_2',
      label: `↔️ Kanan & Kiri · 2 Sensor Sayap (S0,S1 & S${sensorCount - 2},S${sensorCount - 1})`,
      pattern: makePat([0, 1, sensorCount - 2, sensorCount - 1]),
      category: 'wings',
      description: 'Dua sensor kiri dan dua sensor kanan mendeteksi sayap garis',
    });
  }
  if (sensorCount >= 8) {
    options.push({
      id: 'wings_3',
      label: `↔️ Kanan & Kiri · 3 Sensor Sayap`,
      pattern: makePat([0, 1, 2, sensorCount - 3, sensorCount - 2, sensorCount - 1]),
      category: 'wings',
    });
  }

  // 7. Semua Sensor (Perempatan / Full Cross Line)
  options.push({
    id: 'cross_all',
    label: `➕ Semua Sensor · Perempatan / Cross (${sensorCount} Sensor)`,
    pattern: '0'.repeat(sensorCount),
    category: 'all',
    description: 'Semua sensor mendeteksi garis (garis melintang / perempatan)',
  });

  // 8. Di Luar Garis (Semua Sensor Lepas Garis)
  options.push({
    id: 'off_line',
    label: `Tanpa syarat sensor (${sensorCount} sensor diabaikan)`,
    pattern: 'x'.repeat(sensorCount),
    category: 'none',
    description: 'Semua sensor diabaikan; aksi langsung dijalankan',
  });

  const uniqueOptions: SensorPresetOption[] = [];
  const seenPatterns = new Set<string>();
  for (const opt of options) {
    if (!seenPatterns.has(opt.pattern)) {
      seenPatterns.add(opt.pattern);
      uniqueOptions.push(opt);
    }
  }

  return uniqueOptions;
}

export function findMatchingSensorPreset(
  pattern: string,
  sensorCount: SensorCount
): SensorPresetOption | null {
  const norm = normalizeSensorPattern(pattern, sensorCount);
  const options = getSensorPresetOptions(sensorCount);
  return options.find((opt) => opt.pattern === norm) || null;
}

// Shared arena scale: the 3D chassis has wheel centers 52 units apart and
// 12.2-unit reference wheels (40 mm). Simulation origin is the driven axle.
export const ROBOT_MODEL_SCALE = 1.18;
export const ROBOT_AXLE_OFFSET = 12;
export const ROBOT_WHEEL_BASE = 52;
export const ROBOT_REFERENCE_WHEEL_RADIUS = 12.2;
export const ROBOT_REFERENCE_WHEEL_MM = 40;

export function robotDriveGeometry(hw: Pick<RobotHardwareConfig, 'wheelDiameterMm' | 'robotScale'>) {
  const scale = ROBOT_MODEL_SCALE * (hw.robotScale || 1);
  const radius = ROBOT_REFERENCE_WHEEL_RADIUS * scale * (hw.wheelDiameterMm / ROBOT_REFERENCE_WHEEL_MM);
  return { scale, radius, circumference: 2 * Math.PI * radius, wheelBase: ROBOT_WHEEL_BASE * scale };
}

// The optical PCB and pixel sampling use the exact same local positions.
export function getRobotOpticalLayout(count: number) {
  const wingWidth = count === 2 ? 18 : count === 4 ? 26 : Math.max(34, Math.min(45, 24 + count * 1.5));
  const span = count === 2 ? 18 : count === 4 ? 30 : (wingWidth - 4.5) * 2;
  return {
    wingWidth,
    sensors: Array.from({ length: count }, (_, i) => {
      const frac = count <= 1 ? 0 : i / (count - 1) - 0.5;
      return { x: 36.2 - Math.pow(Math.abs(frac) * 1.4, 1.55) * 6.5, z: frac * span };
    }),
  };
}

export interface RobotMotionState {
  x: number; y: number; theta: number;
  motorSpeedL: number; motorSpeedR: number;
  encL: number; encR: number;
  wheelAngleL: number; wheelAngleR: number;
}

// Integrate differential drive from the actual wheel travel. Encoder-limited
// steps truncate travel at the target (instead of overshooting one RAF frame).
export function advanceRobotDrive(
  state: RobotMotionState, hw: RobotHardwareConfig, pwmL: number, pwmR: number,
  dtMs: number, limit?: { unit: 'enc_l' | 'enc_r'; remaining: number }
): RobotMotionState {
  const { radius, circumference, wheelBase } = robotDriveGeometry(hw);
  const maxSpeed = circumference * hw.motorRpm / 60;
  const dt = Math.max(0, dtMs) / 1000;
  const approach = (previous: number, target: number) => {
    // PWM zero uses the motor driver's active stop, while acceleration is gradual.
    if (target === 0) return 0;
    const change = maxSpeed * dt / 0.15;
    return previous + Math.max(-change, Math.min(change, target - previous));
  };
  let motorSpeedL = approach(state.motorSpeedL, Math.max(-255, Math.min(255, pwmL)) / 255 * maxSpeed);
  let motorSpeedR = approach(state.motorSpeedR, Math.max(-255, Math.min(255, pwmR)) / 255 * maxSpeed);
  let dL = motorSpeedL * dt;
  let dR = motorSpeedR * dt;
  const ticksPerPx = Math.max(1, hw.encoderPpr) / circumference;
  if (limit) {
    const produced = Math.abs(limit.unit === 'enc_l' ? dL : dR) * ticksPerPx;
    if (produced > Math.max(0, limit.remaining)) {
      const factor = Math.max(0, limit.remaining) / produced;
      dL *= factor; dR *= factor;
      motorSpeedL = 0; motorSpeedR = 0;
    }
  }
  const distance = (dL + dR) / 2;
  const deltaTheta = (dL - dR) / wheelBase;
  const middle = state.theta + deltaTheta / 2;
  const chord = Math.abs(deltaTheta) < 1e-9 ? distance : distance * Math.sin(deltaTheta / 2) / (deltaTheta / 2);
  return {
    x: state.x + chord * Math.cos(middle), y: state.y + chord * Math.sin(middle),
    theta: state.theta + deltaTheta, motorSpeedL, motorSpeedR,
    encL: state.encL + Math.abs(dL) * ticksPerPx, encR: state.encR + Math.abs(dR) * ticksPerPx,
    wheelAngleL: state.wheelAngleL + dL / radius, wheelAngleR: state.wheelAngleR + dR / radius,
  };
}

export const DEFAULT_ROBOT_TRACK = {
  start: { x: 155, y: 665, deg: -90 },
  finish: { x: 1035, y: 155 },
  // Travel north to row 340, then east to the final column, then north.
  cornerY: 340,
};

export function createDefaultRobotHardwareConfig(): RobotHardwareConfig {
  const mcu: RobotMcuId = 'Arduino Uno';
  const sensorCount: SensorCount = 16;
  const sensorMode: SensorReadMode = 'mux_4067';
  const motorRpm = MOTOR_PRESETS.pg28_1000.rpm;
  return {
    preset: 'line_follower',
    robotName: 'Robot Line Follower Pro',
    mcu,
    sensorCount,
    sensorMode,
    hasEncoder: true,
    encoderPpr: 360,
    ultrasonicMode: 'front',
    hasGripper: false,
    motorPreset: 'pg28_1000',
    motorRpm,
    wheelDiameterMm: MOTOR_PRESETS.pg28_1000.wheelMm,
    robotScale: 1.0,
    pins: estimateRobotPins(mcu, sensorCount, sensorMode),
    pids: computeAutoPidProfiles(motorRpm, sensorCount),
  };
}

export function createDefaultRobotPlans(sensorCount: SensorCount = 16): RobotPlan[] {
  const hw = createDefaultRobotHardwareConfig();
  const { circumference, wheelBase } = robotDriveGeometry(hw);
  const ticks = (distance: number) => Math.round(distance / circumference * hw.encoderPpr);
  const quarterTurn = ticks(wheelBase * Math.PI / 4);
  const center = getDefaultSensorPattern(sensorCount);
  const makeStep = (index: number, action: PlanActionType, distanceTicks: number, pwm: number, sensor = false): RobotPlanStep => ({
    type: 'step', index, action, triggerValue: distanceTicks, triggerUnit: 'enc_l',
    triggerMode: sensor ? 'SENSOR' : 'MOTION', sensorPattern: center, logicOp: 'OR',
    brake: 0, speedL: action === 'LEFT' ? -pwm : pwm, speedR: action === 'RIGHT' ? -pwm : pwm, pidId: 0,
    speedA: 0, timerValue: 0, timerUnit: 'ms', lineColor: 'HITAM',
  });
  const { start, finish, cornerY } = DEFAULT_ROBOT_TRACK;
  return [{ planId: 1, items: [
    makeStep(0, 'MAJU', ticks(start.y - cornerY), 255, true),
    makeStep(1, 'RIGHT', quarterTurn, 110),
    makeStep(2, 'MAJU', ticks(finish.x - start.x), 255, true),
    makeStep(3, 'LEFT', quarterTurn, 110),
    makeStep(4, 'MAJU', ticks(cornerY - finish.y), 255, true),
  ] }];
}

/**
 * Evaluates whether the current active sensor array matches the user's '0' / 'x' pattern.
 * Note:
 * - '0' in pattern means this sensor point IS READ (checked for line detection)
 * - 'x' in pattern means this sensor point IS NOT READ (ignored)
 */
export function evaluateSensorPatternMatch(
  sensorOnLine: boolean[],
  pattern: string,
  logicOp: PlanLogicOp
): boolean {
  const checkedIndices: number[] = [];
  for (let i = 0; i < pattern.length && i < sensorOnLine.length; i++) {
    if (pattern[i] === '0') {
      checkedIndices.push(i);
    }
  }
  if (checkedIndices.length === 0) return true;

  if (logicOp === 'EQUAL' || logicOp === 'AND') {
    // All '0' (read) sensor points must detect the line
    return checkedIndices.every((idx) => sensorOnLine[idx]);
  }
  if (logicOp === 'OR') {
    // At least one '0' (read) sensor point detects the line
    return checkedIndices.some((idx) => sensorOnLine[idx]);
  }
  if (logicOp === 'XOR') {
    // Exactly an odd number (typically 1) of '0' (read) sensor points detect the line
    const activeCount = checkedIndices.filter((idx) => sensorOnLine[idx]).length;
    return activeCount % 2 === 1;
  }
  return false;
}

/**
 * Generates complete, hardware-ready Arduino C++ (.ino) code from RobotHardwareConfig + RobotPlan list.
 */
export function getRobotActionSpeeds(step: Pick<RobotPlanStep, 'action' | 'speedL' | 'speedR'>) {
  const { action, speedL, speedR } = step;
  if (action === 'PAUSE') return { left: 0, right: 0 };
  if (action === 'MUNDUR') return { left: -Math.abs(speedL), right: -Math.abs(speedR) };
  if (action === 'LEFT' && !(speedL < 0 || (speedL === 0 && speedR > 0))) {
    return { left: -Math.abs(speedL), right: Math.abs(speedR) };
  }
  if (action === 'RIGHT' && !(speedR < 0 || (speedR === 0 && speedL > 0))) {
    return { left: Math.abs(speedL), right: -Math.abs(speedR) };
  }
  return { left: speedL, right: speedR };
}

// Compact instructions are used only when all other settings can be reconstructed.
export function robotInstruction(step: RobotPlanStep) {
  const s = step;
  if (s.brake || s.logicOp !== 'OR') return 'robot_plan_step';
  if (s.action === 'PAUSE' && s.triggerMode === 'MOTION' && s.triggerUnit === 'ms' &&
      !s.speedL && !s.speedR && !s.pidId && !s.speedA && !s.timerValue && s.timerUnit === 'ms' && s.lineColor === 'HITAM') return 'robot_rest';
  if (!s.triggerValue && s.triggerUnit === 'ms' && s.action === 'MAJU' && !s.speedL && !s.speedR &&
      s.pidId === 2 && s.speedA > 0) {
    if (s.triggerMode === 'MOTION' && s.timerValue > 0) return 'robot_follow_time';
    if (s.triggerMode === 'SENSOR' && !s.timerValue && s.timerUnit === 'ms') return 'robot_follow_sensor';
  }
  const pwm = Math.abs(s.speedL);
  if (s.action !== 'PAUSE' && !s.timerValue && s.timerUnit === 'ms' && !s.speedA && !s.pidId &&
      s.lineColor === 'HITAM' && s.speedL === (s.action === 'LEFT' ? -pwm : pwm) &&
      s.speedR === (s.action === 'RIGHT' ? -pwm : pwm)) {
    return s.triggerMode === 'SENSOR' ? 'robot_drive_sensor' : 'robot_drive';
  }
  return 'robot_plan_step';
}

function shortCommand(s: RobotPlanStep, python: boolean): string | null {
  const kind = robotInstruction(s);
  const unit = (u: PlanDurationUnit) => python ? '"' + u + '"' : 'UNIT_' + u.toUpperCase();
  const color = python ? '"' + s.lineColor + '"' : 'LINE_' + s.lineColor;
  const action = python ? '"' + s.action + '"' : 'ACT_' + s.action;
  const mask = '"' + (s.triggerMode === 'MOTION' ? 'MOTION' : s.sensorPattern) + '"';
  if (kind.startsWith('robot_drive')) return `gerak(${s.index}, ${action}, ${Math.abs(s.speedL)}, ${s.triggerValue}, ${unit(s.triggerUnit)}, ${mask})`;
  if (kind === 'robot_rest') return `jeda(${s.index}, ${s.triggerValue})`;
  if (kind.startsWith('robot_follow')) return `ikuti_garis(${s.index}, ${color}, ${s.speedA}, ${s.timerValue}, ${unit(s.timerUnit)}, ${mask})`;
  return null;
}

function describeInstruction(s: RobotPlanStep) {
  const duration = (n: number, u: PlanDurationUnit) => n + ' ' + ({ ms:'ms',enc_l:'pulsa kiri',enc_r:'pulsa kanan' }[u]);
  const move = {MAJU:'Maju', MUNDUR:'Mundur', LEFT:'Putar kiri', RIGHT:'Putar kanan', PAUSE:'Jeda'}[s.action];
  const parts: string[] = [];
  if (s.triggerMode === 'SENSOR') parts.push((s.speedA > 0 ? 'Ikuti garis sampai sensor ' : 'Tunggu sensor ') +
    [...s.sensorPattern].flatMap((v,i) => v === '0' ? [i] : []).join('/') + ' membaca ' + s.lineColor.toLowerCase());
  if (s.triggerValue) parts.push(move + ' ' + duration(s.triggerValue,s.triggerUnit));
  if (s.brake) parts.push('Rem ' + s.brake + ' ms');
  if (s.timerValue) parts.push('Ikuti garis ' + s.lineColor.toLowerCase() + ' ' + duration(s.timerValue,s.timerUnit));
  return parts.join(' → ');
}

export function generateRobotPlanArduinoCode(
  hw: RobotHardwareConfig,
  plans: RobotPlan[],
  activePlanToRun = 1
): string {
  const p = hw.pins;
  const isDirectSensor = hw.sensorCount === 2 || hw.sensorCount === 4 || hw.sensorMode === 'direct';
  const useMux = !isDirectSensor;
  const isMux16 = useMux && hw.sensorMode === 'mux_4067';

  const pidLines = hw.pids
    .map(
      (pid) =>
        `  { ${pid.kp.toFixed(2)}f, ${pid.ki.toFixed(3)}f, ${pid.kd.toFixed(2)}f, ${pid.dt} }, // PID ${pid.id}: ${pid.label}`
    )
    .join('\n');

  const sensorPinSection = useMux
    ? `// Sensor Garis via Multiplexer (${isMux16 ? 'CD74HC4067 16-Ch' : '74HC4051 8-Ch'})
#define MUX_S0 ${p.muxS0}
#define MUX_S1 ${p.muxS1}
#define MUX_S2 ${p.muxS2}
${isMux16 ? `#define MUX_S3 ${p.muxS3}\n` : ''}#define MUX_SIG ${p.muxSig}`
    : `// Sensor Garis Direct Pin (${hw.sensorCount} Sensor - Tanpa Multiplexer)
const int SENSOR_PINS[${hw.sensorCount}] = { ${p.sensorDirectPins.slice(0, hw.sensorCount).join(', ')} };`;

  const encoderSection = hw.hasEncoder
    ? `// Wheel Encoder Interrupt (${hw.encoderPpr} PPR)
#define ENC_L_PIN ${p.encLA}
#define ENC_R_PIN ${p.encRA}
volatile long encLeftCount = 0;
volatile long encRightCount = 0;
void isrEncL() { encLeftCount++; }
void isrEncR() { encRightCount++; }`
    : `// Mode Tanpa Encoder (Timer menggunakan ms)`;

  const ultraSection =
    hw.ultrasonicMode !== 'none'
      ? `// Sensor Ultrasonic HC-SR04
#define ULTRA_TRIG ${p.ultraTrig}
#define ULTRA_ECHO ${p.ultraEcho}
long readUltrasonicCm() {
  digitalWrite(ULTRA_TRIG, LOW); delayMicroseconds(2);
  digitalWrite(ULTRA_TRIG, HIGH); delayMicroseconds(10);
  digitalWrite(ULTRA_TRIG, LOW);
  long dur = pulseIn(ULTRA_ECHO, HIGH, 25000);
  return dur == 0 ? 999 : (dur * 0.034 / 2);
}`
      : '';

  const planFunctions = plans
    .map((plan) => {
      const bodyLines: string[] = [];
      let lastStepIdx = -1;
      for (const item of plan.items) {
        if (item.type === 'step') {
          lastStepIdx = item.index;
          const nextIdx = plan.items.indexOf(item) + 1;
          const nextItem = plan.items[nextIdx];
          const stopAtAction =
            nextItem && nextItem.type === 'stop_here' && nextItem.stage === 'ACTION';
          const stopAtSpeedA =
            nextItem && nextItem.type === 'stop_here' && nextItem.stage === 'SPEED_A';
          const trigVal = item.triggerValue ?? 100;

          bodyLines.push(
            `  // ${item.index} · ${describeInstruction(item)}`
          );
          bodyLines.push(
            !stopAtAction && !stopAtSpeedA && shortCommand(item, false) ? '  ' + shortCommand(item, false) + ';' :
            `  runStep(${item.index}, ACT_${item.action}, ${trigVal}, UNIT_${item.triggerUnit.toUpperCase()}, "${item.triggerMode === 'MOTION' ? 'MOTION' : normalizeSensorPattern(item.sensorPattern, hw.sensorCount)}", OP_${item.logicOp}, ${item.brake}, ${item.speedL}, ${item.speedR}, ${item.pidId}, ${item.speedA}, ${item.timerValue}, UNIT_${item.timerUnit.toUpperCase()}, LINE_${item.lineColor}${stopAtAction ? ', STOP_AT_ACTION' : stopAtSpeedA ? ', STOP_AT_SPEED_A' : ', STOP_NONE'});`
          );
          if (stopAtAction || stopAtSpeedA) {
            bodyLines.push(
              `  // 🛑 Stop Disini pada Index ${lastStepIdx} (Tahap ${stopAtAction ? 'ACTION' : 'SPEED_A'})`
            );
            bodyLines.push(`  stopRobotForever(); return;`);
          }
        } else if (lastStepIdx === -1 || plan.items[plan.items.indexOf(item) - 1]?.type !== 'step') {
          bodyLines.push('  stopRobotForever(); return;');
        }
      }
      if (bodyLines.length === 0) {
        bodyLines.push('  stopMotors();');
      }
      return `void plan${plan.planId}() {\n${bodyLines.join('\n')}\n}`;
    })
    .join('\n\n');

  return `// ============================================================================
// ROBOLAB STUDIO - AUTO-GENERATED ROBOT PLAN & HARDWARE CONFIGURATION
// Board: ${hw.mcu} | Robot: ${hw.robotName} | Sensor: ${hw.sensorCount} (${hw.sensorMode.toUpperCase()})
// Motor: ${hw.motorRpm} RPM (Ø${hw.wheelDiameterMm}mm) | Encoder: ${hw.hasEncoder ? 'YA' : 'TIDAK'} | Ultrasonic: ${hw.ultrasonicMode.toUpperCase()}
// ============================================================================

#define MOTOR_PWM_L ${p.pwmL}
#define MOTOR_DIR_L1 ${p.dirL1}
#define MOTOR_DIR_L2 ${p.dirL2}
#define MOTOR_PWM_R ${p.pwmR}
#define MOTOR_DIR_R1 ${p.dirR1}
#define MOTOR_DIR_R2 ${p.dirR2}
#define NUM_SENSORS ${hw.sensorCount}
#define MOTOR_RPM ${hw.motorRpm}
#ifndef SENSOR_THRESHOLD
#define SENSOR_THRESHOLD ${hw.mcu === 'ESP32 DevKit V1' ? 2048 : 512}
#endif

${sensorPinSection}
${encoderSection}
${ultraSection}

enum ActionType { ACT_MAJU, ACT_MUNDUR, ACT_LEFT, ACT_RIGHT, ACT_PAUSE };
enum LogicOp { OP_EQUAL, OP_AND, OP_OR, OP_XOR };
enum DurationUnit { UNIT_MS, UNIT_ENC_L, UNIT_ENC_R };
enum LineColor { LINE_HITAM, LINE_PUTIH };
enum StopStage { STOP_NONE, STOP_AT_ACTION, STOP_AT_SPEED_A };

// Explicit declarations keep the sketch compatible with Arduino's prototype generation.
void readAllSensors(LineColor lineColor);
bool matchSensorPattern(const char* pattern, LogicOp op, LineColor lineColor);
long readEncoderTicks(DurationUnit unit);
bool usesEncoder(DurationUnit unit);
bool durationPending(long target, DurationUnit unit, unsigned long startMs, long startTicks);
void waitDuration(long target, DurationUnit unit);
void followLine(int baseSpeed, int pidId, LineColor lineColor);
void runStep(int idx, ActionType act, long trigVal, DurationUnit trigUnit,
  const char* pattern, LogicOp op, int brakeMs, int speedL, int speedR,
  int pidId, int speedA, long timerVal, DurationUnit timerUnit, LineColor lineColor, StopStage stopStage);

struct PIDConfig { float kp; float ki; float kd; int dt; };
PIDConfig pidList[5] = {
${pidLines}
};

bool sensorState[NUM_SENSORS];
float pidIntegral = 0, pidLastError = 0;

void setMotorSpeed(int speedL, int speedR) {
  speedL = constrain(speedL, -255, 255);
  speedR = constrain(speedR, -255, 255);
  digitalWrite(MOTOR_DIR_L1, speedL >= 0 ? HIGH : LOW);
  digitalWrite(MOTOR_DIR_L2, speedL >= 0 ? LOW : HIGH);
  analogWrite(MOTOR_PWM_L, abs(speedL));
  digitalWrite(MOTOR_DIR_R1, speedR >= 0 ? HIGH : LOW);
  digitalWrite(MOTOR_DIR_R2, speedR >= 0 ? LOW : HIGH);
  analogWrite(MOTOR_PWM_R, abs(speedR));
}

void stopMotors() { setMotorSpeed(0, 0); }
void stopRobotForever() { stopMotors(); while (true) { delay(100); } }

void readAllSensors(LineColor lineColor) {
  for (int i = 0; i < NUM_SENSORS; i++) {
${
  useMux
    ? `    digitalWrite(MUX_S0, i & 0x01);
    digitalWrite(MUX_S1, (i >> 1) & 0x01);
    digitalWrite(MUX_S2, (i >> 2) & 0x01);
${isMux16 ? '    digitalWrite(MUX_S3, (i >> 3) & 0x01);\n' : ''}    delayMicroseconds(10);
    int raw = analogRead(MUX_SIG);`
    : `    int raw = analogRead(SENSOR_PINS[i]);`
}
    bool isDark = raw >= SENSOR_THRESHOLD;
    sensorState[i] = (lineColor == LINE_HITAM) ? isDark : !isDark;
  }
}

// Pola Poin Sensor: '0' = membaca sensor, 'x' = tidak membaca sensor
bool matchSensorPattern(const char* pattern, LogicOp op, LineColor lineColor) {
  if (pattern[0] == 'M') return true; // MOTION (tidak baca sensor)
  readAllSensors(lineColor);
  int checked = 0, active = 0;
  for (int i = 0; i < NUM_SENSORS && pattern[i] != '\\0'; i++) {
    if (pattern[i] == '0') {
      checked++;
      if (sensorState[i]) active++;
    }
  }
  if (checked == 0) return true;
  if (op == OP_EQUAL || op == OP_AND) return active == checked;
  if (op == OP_OR) return active > 0;
  if (op == OP_XOR) return (active % 2) == 1;
  return false;
}

long readEncoderTicks(DurationUnit unit) {
${hw.hasEncoder ? `  noInterrupts();
  long ticks = unit == UNIT_ENC_L ? encLeftCount : encRightCount;
  interrupts();
  return ticks;` : '  return 0;'}
}

bool usesEncoder(DurationUnit unit) {
  return ${hw.hasEncoder ? 'unit != UNIT_MS' : 'false'};
}

bool durationPending(long target, DurationUnit unit, unsigned long startMs, long startTicks) {
  if (target <= 0) return false;
  if (usesEncoder(unit)) return readEncoderTicks(unit) - startTicks < target;
  return millis() - startMs < (unsigned long)target;
}

void waitDuration(long target, DurationUnit unit) {
  unsigned long startMs = millis();
  long startTicks = usesEncoder(unit) ? readEncoderTicks(unit) : 0;
  while (durationPending(target, unit, startMs, startTicks)) delay(1);
}

void followLine(int baseSpeed, int pidId, LineColor lineColor) {
  if (baseSpeed == 0) { stopMotors(); return; }
  readAllSensors(lineColor);
  if (pidId < 1 || pidId > 5) {
    setMotorSpeed(baseSpeed, baseSpeed);
    return;
  }
  PIDConfig& pid = pidList[pidId - 1];
  float weightedSum = 0;
  int activeCount = 0;
  float half = (NUM_SENSORS - 1) / 2.0f;
  for (int i = 0; i < NUM_SENSORS; i++) {
    if (sensorState[i]) {
      weightedSum += (i - half);
      activeCount++;
    }
  }
  float err = (activeCount > 0) ? (weightedSum / activeCount) : (pidLastError * 0.9f);
  pidIntegral = constrain(pidIntegral + err * (pid.dt / 1000.0f), -30.0f, 30.0f);
  float deriv = (err - pidLastError) / max(0.005f, pid.dt / 1000.0f);
  pidLastError = err;
  float corr = pid.kp * err + pid.ki * pidIntegral + pid.kd * deriv * 0.08f;
  setMotorSpeed(constrain((int)(baseSpeed + corr), -255, 255), constrain((int)(baseSpeed - corr), -255, 255));
}

void runStep(
  int idx, ActionType act, long trigVal, DurationUnit trigUnit,
  const char* pattern, LogicOp op,
  int brakeMs, int speedL, int speedR,
  int pidId, int speedA, long timerVal, DurationUnit timerUnit,
  LineColor lineColor, StopStage stopStage
) {
  // Tahap 1: Evaluasi Sensor: Apakah sensor terdeteksi? Jika belum, telusuri garis atau tunggu
  if (pattern[0] != 'M') {
    while (!matchSensorPattern(pattern, op, lineColor)) {
      if (speedA > 0) {
        followLine(speedA, pidId, lineColor);
        delay(pidId >= 1 && pidId <= 5 ? pidList[pidId - 1].dt : 5);
      } else {
        stopMotors();
        delay(5);
      }
    }
  }

  // Tahap 2: Sensor Terdeteksi -> Jalankan Aksi Index
  int actSpeedL = speedL;
  int actSpeedR = speedR;
  if (act == ACT_PAUSE) {
    actSpeedL = 0;
    actSpeedR = 0;
    trigUnit = UNIT_MS;
    if (trigVal <= 0) trigVal = 100;
  } else if (act == ACT_LEFT && !(speedL < 0 || (speedL == 0 && speedR > 0))) {
    actSpeedL = -abs(speedL);
    actSpeedR = abs(speedR);
  } else if (act == ACT_RIGHT && !(speedR < 0 || (speedR == 0 && speedL > 0))) {
    actSpeedL = abs(speedL);
    actSpeedR = -abs(speedR);
  } else if (act == ACT_MUNDUR) {
    actSpeedL = -abs(speedL);
    actSpeedR = -abs(speedR);
  }
  if (trigVal > 0) {
    setMotorSpeed(actSpeedL, actSpeedR);
    waitDuration(trigVal, trigUnit);
  }
  if (brakeMs > 0) {
    setMotorSpeed(-actSpeedL / 2, -actSpeedR / 2);
    delay(brakeMs);
  }
  stopMotors();

  if (stopStage == STOP_AT_ACTION) {
    stopMotors();
    return;
  }

  // Tahap 3: Lanjut Speed A yaitu Mengikuti Garis selama waktu yang ditentukan / encoder
  if (timerVal > 0) {
    unsigned long startT = millis();
    long startTicks = usesEncoder(timerUnit) ? readEncoderTicks(timerUnit) : 0;
    while (durationPending(timerVal, timerUnit, startT, startTicks)) {
      followLine(speedA, pidId, lineColor);
      delay(pidId >= 1 && pidId <= 5 ? pidList[pidId - 1].dt : 5);
    }
  }

  stopMotors();
}

void gerak(int no, ActionType arah, int pwm, long durasi, DurationUnit unit, const char* sensor) {
  runStep(no, arah, durasi, unit, sensor, OP_OR, 0, arah == ACT_LEFT ? -pwm : pwm,
          arah == ACT_RIGHT ? -pwm : pwm, 0, 0, 0, UNIT_MS, LINE_HITAM, STOP_NONE);
}
void jeda(int no, long ms) {
  runStep(no, ACT_PAUSE, ms, UNIT_MS, "MOTION", OP_OR, 0, 0, 0, 0, 0, 0, UNIT_MS, LINE_HITAM, STOP_NONE);
}
void ikuti_garis(int no, LineColor warna, int pwm, long durasi, DurationUnit unit, const char* sensor) {
  runStep(no, ACT_MAJU, 0, UNIT_MS, sensor, OP_OR, 0, 0, 0, 2, pwm, durasi, unit, warna, STOP_NONE);
}

${planFunctions}

void setup() {
  Serial.begin(115200);
  pinMode(MOTOR_PWM_L, OUTPUT);
  pinMode(MOTOR_DIR_L1, OUTPUT);
  pinMode(MOTOR_DIR_L2, OUTPUT);
  pinMode(MOTOR_PWM_R, OUTPUT);
  pinMode(MOTOR_DIR_R1, OUTPUT);
  pinMode(MOTOR_DIR_R2, OUTPUT);
${
  useMux
    ? `  pinMode(MUX_S0, OUTPUT);
  pinMode(MUX_S1, OUTPUT);
  pinMode(MUX_S2, OUTPUT);
${isMux16 ? '  pinMode(MUX_S3, OUTPUT);\n' : ''}`
    : `  for (int i = 0; i < NUM_SENSORS; i++) { pinMode(SENSOR_PINS[i], INPUT); }\n`
}${
    hw.hasEncoder
      ? `  pinMode(ENC_L_PIN, INPUT_PULLUP);
  pinMode(ENC_R_PIN, INPUT_PULLUP);
  attachInterrupt(digitalPinToInterrupt(ENC_L_PIN), isrEncL, RISING);
  attachInterrupt(digitalPinToInterrupt(ENC_R_PIN), isrEncR, RISING);\n`
      : ''
  }${
    hw.ultrasonicMode !== 'none'
      ? `  pinMode(ULTRA_TRIG, OUTPUT);
  pinMode(ULTRA_ECHO, INPUT);\n`
      : ''
  }
  ${plans.some(plan => plan.planId === activePlanToRun) ? `plan${activePlanToRun}();` : '// No active plan'}
  stopMotors();
}

void loop() {
  // Plan selesai dieksekusi di setup()
}
`;
}

/**
 * Generates equivalent MicroPython (.py) code from RobotHardwareConfig + RobotPlan list.
 */
export function generateRobotPlanPythonCode(
  hw: RobotHardwareConfig,
  plans: RobotPlan[],
  activePlanToRun = 1
): string {
  const p = hw.pins;
  const direct = hw.sensorCount === 2 || hw.sensorCount === 4 || hw.sensorMode === 'direct';
  const esp8266 = hw.mcu === 'NodeMCU / ESP8266';
  const esp32 = hw.mcu === 'ESP32 DevKit V1';
  const nodeMcuPins = [16, 5, 4, 0, 2, 14, 12, 13, 15];
  const gpio = (pin: string) => esp8266 && /^D[0-8]$/.test(pin)
    ? String(nodeMcuPins[Number(pin.slice(1))])
    : /^\d+$/.test(pin) ? String(Number(pin)) : '0';
  const muxPins = [p.muxS0, p.muxS1, p.muxS2, ...(hw.sensorMode === 'mux_4067' ? [p.muxS3] : [])];
  const adc = (pin: string) => esp8266 ? 'ADC(0)' : `make_adc(${gpio(pin)})`;
  const pidEntries = hw.pids
    .map(
      (pid) =>
        `    ${pid.id}: {"kp": ${pid.kp.toFixed(2)}, "ki": ${pid.ki.toFixed(3)}, "kd": ${pid.kd.toFixed(2)}, "dt": ${pid.dt}}, # ${pid.label}`
    )
    .join('\n');

  const planDefs = plans
    .map((plan) => {
      const lines: string[] = [];
      for (let i = 0; i < plan.items.length; i++) {
        const item = plan.items[i];
        if (item.type === 'step') {
          const nextItem = plan.items[i + 1];
          const stopStage =
            nextItem && nextItem.type === 'stop_here' ? nextItem.stage : 'NONE';
          const trigVal = item.triggerValue ?? 100;
          lines.push(
            `    # ${item.index} · ${describeInstruction(item)}`
          );
          lines.push(
            stopStage === 'NONE' && shortCommand(item, true) ? '    ' + shortCommand(item, true) :
            `    run_step(${item.index}, "${item.action}", ${trigVal}, "${item.triggerUnit}", "${item.triggerMode === 'MOTION' ? 'MOTION' : normalizeSensorPattern(item.sensorPattern, hw.sensorCount)}", "${item.logicOp}", ${item.brake}, ${item.speedL}, ${item.speedR}, ${item.pidId}, ${item.speedA}, ${item.timerValue}, "${item.timerUnit}", "${item.lineColor}", "${stopStage}")`
          );
          if (stopStage !== 'NONE') {
            lines.push(`    stop_motors()`);
            lines.push(`    return  # Stop at ${stopStage}`);
          }
        } else if (plan.items[i - 1]?.type !== 'step') {
          lines.push('    stop_motors()', '    return  # Stop here');
        }
      }
      if (lines.length === 0) lines.push('    stop_motors()');
      return `def plan_${plan.planId}():\n${lines.join('\n')}`;
    })
    .join('\n\n');

  return `# ============================================================================
# ROBOLAB STUDIO - AUTO-GENERATED MICROPYTHON ROBOT PLAN
# Board: ${hw.mcu} | Sensor: ${hw.sensorCount} (${(hw.sensorCount === 2 || hw.sensorCount === 4) ? 'Tanpa Multiplexer / Direct' : hw.sensorMode}) | Motor: ${hw.motorRpm} RPM
# ============================================================================
from machine import Pin, PWM, ADC
import time

${!esp8266 && !esp32 ? 'raise RuntimeError("Use the generated Arduino .ino sketch for this board.")\n' : ''}
${esp8266 && direct ? 'raise RuntimeError("Use a multiplexer for multiple analog sensors on ESP8266.")\n' : ''}
NUM_SENSORS = ${hw.sensorCount}
SENSOR_THRESHOLD = 32768
HAS_ENCODER = ${hw.hasEncoder ? 'True' : 'False'}
PID_PROFILES = {
${pidEntries}
}

def make_adc(pin):
    channel = ADC(Pin(pin))
    if hasattr(ADC, "ATTN_11DB"):
        channel.atten(ADC.ATTN_11DB)
    return channel

motor_l = PWM(Pin(${gpio(p.pwmL)}), freq=1000, duty=0)
motor_r = PWM(Pin(${gpio(p.pwmR)}), freq=1000, duty=0)
dir_l = (Pin(${gpio(p.dirL1)}, Pin.OUT), Pin(${gpio(p.dirL2)}, Pin.OUT))
dir_r = (Pin(${gpio(p.dirR1)}, Pin.OUT), Pin(${gpio(p.dirR2)}, Pin.OUT))
${direct
  ? `sensor_channels = [${p.sensorDirectPins.slice(0, hw.sensorCount).map(adc).join(', ')}]`
  : `sensor_channel = ${adc(p.muxSig)}
mux_select = [${muxPins.map(pin => `Pin(${gpio(pin)}, Pin.OUT)`).join(', ')}]`}
encoder_ticks = [0, 0]
pid_integral = 0.0
pid_last_error = 0.0

def on_encoder_left(pin):
    encoder_ticks[0] += 1

def on_encoder_right(pin):
    encoder_ticks[1] += 1

if HAS_ENCODER:
    encoder_left = Pin(${gpio(p.encLA)}, Pin.IN${esp32 && [34, 35, 36, 39].includes(Number(p.encLA)) ? '' : ', Pin.PULL_UP'})
    encoder_right = Pin(${gpio(p.encRA)}, Pin.IN${esp32 && [34, 35, 36, 39].includes(Number(p.encRA)) ? '' : ', Pin.PULL_UP'})
    encoder_left.irq(trigger=Pin.IRQ_RISING, handler=on_encoder_left)
    encoder_right.irq(trigger=Pin.IRQ_RISING, handler=on_encoder_right)

def set_motor_speed(speed_l, speed_r):
    for speed, pwm, direction in ((speed_l, motor_l, dir_l), (speed_r, motor_r, dir_r)):
        value = int(min(255, abs(speed)))
        direction[0].value(int(speed >= 0))
        direction[1].value(int(speed < 0))
        if hasattr(pwm, "duty_u16"):
            pwm.duty_u16(value * 257)
        else:
            pwm.duty(value * 1023 // 255)

def stop_motors():
    set_motor_speed(0, 0)

def read_sensors(line_color):
    states = []
    for index in range(NUM_SENSORS):
${direct ? '        adc = sensor_channels[index]' : `        for bit, pin in enumerate(mux_select):
            pin.value((index >> bit) & 1)
        time.sleep_us(10)
        adc = sensor_channel`}
        raw = adc.read_u16() if hasattr(adc, "read_u16") else adc.read() * ${esp8266 ? 64 : 16}
        dark = raw >= SENSOR_THRESHOLD
        states.append(dark if line_color == "HITAM" else not dark)
    return states

def follow_line(base_speed, pid_id, line_color):
    global pid_integral, pid_last_error
    if base_speed == 0 or pid_id not in PID_PROFILES:
        set_motor_speed(base_speed, base_speed)
        return
    sensors = read_sensors(line_color)
    weights = [i - (NUM_SENSORS - 1) / 2 for i, active in enumerate(sensors) if active]
    error = sum(weights) / len(weights) if weights else pid_last_error * 0.9
    pid = PID_PROFILES[pid_id]
    dt = pid["dt"] / 1000
    pid_integral = max(-30, min(30, pid_integral + error * dt))
    correction = pid["kp"] * error + pid["ki"] * pid_integral + pid["kd"] * (error - pid_last_error) / max(dt, 0.005) * 0.08
    pid_last_error = error
    set_motor_speed(base_speed + correction, base_speed - correction)

def match_sensor_pattern(pattern, logic_op, line_color):
    checked = [active for mark, active in zip(pattern, read_sensors(line_color)) if mark == "0"]
    if not checked:
        return True
    if logic_op == "XOR":
        return sum(checked) % 2 == 1
    return any(checked) if logic_op == "OR" else all(checked)

def duration_counter(unit):
    if HAS_ENCODER and unit in ("enc_l", "enc_r"):
        return encoder_ticks[0 if unit == "enc_l" else 1]
    return time.ticks_ms()

def duration_pending(target, unit, start):
    now = duration_counter(unit)
    elapsed = now - start if HAS_ENCODER and unit in ("enc_l", "enc_r") else time.ticks_diff(now, start)
    return target > elapsed

def wait_duration(target, unit):
    start = duration_counter(unit)
    while duration_pending(target, unit, start):
        time.sleep_ms(1)

def run_step(idx, action, trig_val, trig_unit, pattern, logic_op, brake_ms, speed_l, speed_r, pid_id, speed_a, timer_val, timer_unit, line_color, stop_stage="NONE"):
    # Tahap 1: Evaluasi Sensor: Apakah sensor terdeteksi? Jika belum, telusuri garis atau tunggu
    if pattern != "MOTION":
        while not match_sensor_pattern(pattern, logic_op, line_color):
            if speed_a > 0:
                follow_line(speed_a, pid_id, line_color)
                time.sleep_ms(10)
            else:
                stop_motors()
                time.sleep_ms(10)

    act_l, act_r = speed_l, speed_r
    if action == "PAUSE":
        act_l, act_r = 0, 0
        trig_val, trig_unit = trig_val if trig_val > 0 else 100, "ms"
    elif action == "LEFT" and not (speed_l < 0 or (speed_l == 0 and speed_r > 0)):
        act_l, act_r = -abs(speed_l), abs(speed_r)
    elif action == "RIGHT" and not (speed_r < 0 or (speed_r == 0 and speed_l > 0)):
        act_l, act_r = abs(speed_l), -abs(speed_r)
    elif action == "MUNDUR":
        act_l, act_r = -abs(speed_l), -abs(speed_r)
    if trig_val > 0:
        set_motor_speed(act_l, act_r)
        wait_duration(trig_val, trig_unit)
    if brake_ms > 0:
        set_motor_speed(int(-act_l / 2), int(-act_r / 2))
        time.sleep_ms(brake_ms)
    stop_motors()

    if stop_stage == "ACTION":
        stop_motors()
        return

    # Tahap 3: Lanjut Speed A (Mengikuti Garis) selama waktu yang ditentukan / encoder
    if timer_val > 0:
        start_t = duration_counter(timer_unit)
        while duration_pending(timer_val, timer_unit, start_t):
            follow_line(speed_a, pid_id, line_color)
            time.sleep_ms(PID_PROFILES[pid_id]["dt"] if pid_id in PID_PROFILES else 5)

    stop_motors()

def gerak(no, arah, pwm, durasi, unit, sensor):
    run_step(no, arah, durasi, unit, sensor, "OR", 0, -pwm if arah == "LEFT" else pwm, -pwm if arah == "RIGHT" else pwm, 0, 0, 0, "ms", "HITAM")

def jeda(no, ms):
    run_step(no, "PAUSE", ms, "ms", "MOTION", "OR", 0, 0, 0, 0, 0, 0, "ms", "HITAM")

def ikuti_garis(no, warna, pwm, durasi, unit, sensor):
    run_step(no, "MAJU", 0, "ms", sensor, "OR", 0, 0, 0, 2, pwm, durasi, unit, warna)

${planDefs}

# Run Plan ${activePlanToRun}
stop_motors()
${plans.some(plan => plan.planId === activePlanToRun) ? `plan_${activePlanToRun}()` : '# No active plan'}
stop_motors()
`;
}

/**
 * Parses runStep(...) or run_step(...) calls from Arduino (.ino) or Python (.py) code
 * so manual code edits also drive the 3D Robot Simulator accurately.
 */
export function parseRobotPlansFromCode(
  code: string,
  sensorCount: SensorCount
): { plans: RobotPlan[]; activePlanId: number } | null {
  // Expand only complete instruction lines. Never import a half-edited route.
  if (!code) return null;
  const python = /^def plan_\d+\(/m.test(code);
  let invalid = false;
  code = code.replace(/^([ \t]*)(gerak|jeda|ikuti_garis)\b([^\n]*)/gm, (_, space, name, tail) => {
    const match = tail.match(/^\s*\(([^()]*)\)\s*;?\s*(?:(?:#|\/\/).*)?$/);
    const args = match?.[1].split(',').map((v: string) => v.trim()) ?? [];
    const [id, arg, power, length, unit, mask] = args;
    const fail = () => { invalid = true; return ''; };
    if (!/^\d+$/.test(id)) return fail();
    const pause = name === 'jeda', drive = name === 'gerak';
    const strip = (v: string, prefix: string) => python ? v.replace(/^["'](\w+)["']$/, '$1') : v.replace(prefix, '');
    if (pause ? args.length !== 2 || !/^\d+$/.test(arg) :
        args.length !== 6 || !/^\d+$/.test(power) || +power > 255 || !/^\d+$/.test(length) ||
        !/^"(MOTION|[0x]+)"$/.test(mask) || (mask !== '"MOTION"' && mask.length !== sensorCount + 2)) return fail();
    const action = pause ? 'PAUSE' : drive ? strip(arg,'ACT_') : 'MAJU';
    const color = pause || drive ? 'HITAM' : strip(arg,'LINE_');
    const u = pause ? 'ms' : strip(unit,'UNIT_').toLowerCase();
    if (!/^(MAJU|MUNDUR|LEFT|RIGHT|PAUSE)$/.test(action) || !/^(HITAM|PUTIH)$/.test(color) ||
        !/^(ms|enc_l|enc_r)$/.test(u)) return fail();
    const trig = pause ? arg : drive ? length : 0;
    const trigUnit = drive ? u : 'ms', timerUnit = drive || pause ? 'ms' : u;
    const pattern = pause ? '"MOTION"' : mask;
    const l = drive ? (action === 'LEFT' ? -power : +power) : 0;
    const r = drive ? (action === 'RIGHT' ? -power : +power) : 0;
    const follow = pause || drive ? '0, 0, 0' : '2, ' + power + ', ' + length;
    return space + (python
      ? `run_step(${id}, "${action}", ${trig}, "${trigUnit}", ${pattern}, "OR", 0, ${l}, ${r}, ${follow}, "${timerUnit}", "${color}", "NONE")`
      : `runStep(${id}, ACT_${action}, ${trig}, UNIT_${trigUnit.toUpperCase()}, ${pattern}, OP_OR, 0, ${l}, ${r}, ${follow}, UNIT_${timerUnit.toUpperCase()}, LINE_${color}, STOP_NONE);`);
  });
  if (invalid) return null;
  if (!code.includes('runStep(') && !code.includes('run_step(')) {
    return null;
  }

  const cppCode = python
    ? Array.from(code.matchAll(/^def plan_(\d+)\(\):\s*\n((?:[ \t]+[^\n]*\n?)*)/gm), ([, id, body]) => {
        const calls = Array.from(body.matchAll(/^\s*run_step\(\s*(\d+)\s*,\s*"(\w+)"\s*,\s*(-?\d+)\s*,\s*"(\w+)"\s*,\s*"([^"]*)"\s*,\s*"(\w+)"\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*"(\w+)"\s*,\s*"(\w+)"\s*,\s*"(\w+)"\s*\)/gm),
          ([, index, action, trigger, units, pattern, logic, brake, left, right, pid, speed, timer, timerUnit, line, stop]) =>
            `runStep(${index}, ACT_${action}, ${trigger}, UNIT_${units.toUpperCase()}, "${pattern}", OP_${logic}, ${brake}, ${left}, ${right}, ${pid}, ${speed}, ${timer}, UNIT_${timerUnit.toUpperCase()}, LINE_${line}, STOP_${stop === 'NONE' ? 'NONE' : `AT_${stop}`});`);
        return `void plan${id}() {\n${calls.join('\n')}\n}`;
      }).join('\n')
    : code;

  const plans: RobotPlan[] = [];
  // Match C++ void planN() { ... }
  const cppPlanRegex = /void\s+plan(\d+)\s*\(\s*\)\s*\{([\s\S]*?)\}/g;
  let match: RegExpExecArray | null;
  while ((match = cppPlanRegex.exec(cppCode)) !== null) {
    const planId = parseInt(match[1], 10);
    const body = match[2];
    const items: RobotPlanItem[] = [];
    // New format: runStep(idx, ACT_..., trigVal, UNIT_..., "pattern", OP_..., brake, speedL, speedR, pidId, speedA, timerVal, UNIT_..., LINE_..., STOP_...)
    const newStepRegex =
      /runStep\(\s*(\d+)\s*,\s*ACT_(\w+)\s*,\s*(-?\d+)\s*,\s*UNIT_(\w+)\s*,\s*"([^"]*)"\s*,\s*OP_(\w+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*UNIT_(\w+)\s*,\s*LINE_(\w+)(?:\s*,\s*STOP_(\w+))?\s*\)/g;
    let sm: RegExpExecArray | null;
    while ((sm = newStepRegex.exec(body)) !== null) {
      const rawPat = sm[5];
      const trigMode: PlanTriggerMode = rawPat === 'MOTION' ? 'MOTION' : 'SENSOR';
      const step: RobotPlanStep = {
        type: 'step',
        index: parseInt(sm[1], 10),
        action: (sm[2] as PlanActionType) || 'MAJU',
        triggerValue: parseInt(sm[3], 10) || 0,
        triggerUnit: (sm[4].toLowerCase() as PlanDurationUnit) || 'ms',
        triggerMode: trigMode,
        sensorPattern:
          trigMode === 'MOTION'
            ? getDefaultSensorPattern(sensorCount)
            : normalizeSensorPattern(rawPat, sensorCount),
        logicOp: (sm[6] as PlanLogicOp) || 'EQUAL',
        brake: parseInt(sm[7], 10) || 0,
        speedL: parseInt(sm[8], 10) || 0,
        speedR: parseInt(sm[9], 10) || 0,
        pidId: Number(sm[10]) as RobotPlanStep['pidId'],
        speedA: parseInt(sm[11], 10) || 0,
        timerValue: parseInt(sm[12], 10) || 0,
        timerUnit: (sm[13].toLowerCase() as PlanDurationUnit) || 'ms',
        lineColor: (sm[14] as PlanLineColor) || 'HITAM',
      };
      items.push(step);
      const stopFlag = sm[15];
      if (stopFlag === 'AT_ACTION') {
        items.push({ type: 'stop_here', stage: 'ACTION' });
      } else if (stopFlag === 'AT_SPEED_A') {
        items.push({ type: 'stop_here', stage: 'SPEED_A' });
      }
    }

    // Legacy format fallback if no new-format steps matched
    if (items.length === 0) {
      const legacyStepRegex =
        /runStep\(\s*(\d+)\s*,\s*ACT_(\w+)\s*,\s*"([^"]*)"\s*,\s*OP_(\w+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*(-?\d+)\s*,\s*UNIT_(\w+)\s*,\s*(\d+)\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*UNIT_(\w+)\s*,\s*LINE_(\w+)(?:\s*,\s*STOP_(\w+))?\s*\)/g;
      while ((sm = legacyStepRegex.exec(body)) !== null) {
        const rawPat = sm[3];
        const trigMode: PlanTriggerMode = rawPat === 'MOTION' ? 'MOTION' : 'SENSOR';
        const step: RobotPlanStep = {
          type: 'step',
          index: parseInt(sm[1], 10),
          action: (sm[2] as PlanActionType) || 'MAJU',
          triggerValue: 100,
          triggerUnit: (sm[8].toLowerCase() as PlanDurationUnit) || 'ms',
          triggerMode: trigMode,
          sensorPattern:
            trigMode === 'MOTION'
              ? getDefaultSensorPattern(sensorCount)
              : normalizeSensorPattern(rawPat, sensorCount),
          logicOp: (sm[4] as PlanLogicOp) || 'EQUAL',
          brake: parseInt(sm[5], 10) || 0,
          speedL: parseInt(sm[6], 10) || 0,
          speedR: parseInt(sm[7], 10) || 0,
          pidId: Number(sm[9]) as RobotPlanStep['pidId'],
          speedA: parseInt(sm[10], 10) || 0,
          timerValue: parseInt(sm[11], 10) || 0,
          timerUnit: (sm[12].toLowerCase() as PlanDurationUnit) || 'ms',
          lineColor: (sm[13] as PlanLineColor) || 'HITAM',
        };
        items.push(step);
        const stopFlag = sm[14];
        if (stopFlag === 'AT_ACTION') {
          items.push({ type: 'stop_here', stage: 'ACTION' });
        } else if (stopFlag === 'AT_SPEED_A') {
          items.push({ type: 'stop_here', stage: 'SPEED_A' });
        }
      }
    }

    if (items.length > 0) {
      plans.push({ planId, items });
    }
  }

  const expected = code.match(/^[ \t]*(?:runStep|run_step)\s*\(\s*\d/gm)?.length ?? 0;
  if (plans.reduce((n, plan) => n + plan.items.filter(item => item.type === 'step').length, 0) < expected) return null;
  const callMatch = code.match(/^\s*plan_?(\d+)\s*\(\s*\)\s*;?[^\S\r\n]*$/m);
  const activePlanId = callMatch ? parseInt(callMatch[1], 10) : plans[0]?.planId || 1;
  return plans.length > 0 ? { plans, activePlanId } : null;
}

/**
 * Generates Blockly Workspace XML for RobotHardwareConfig + RobotPlan[],
 * assigning deterministic block IDs so the live glowing highlight works immediately.
 */
export function buildRobotPlanBlocklyXml(
  hw: RobotHardwareConfig,
  plans: RobotPlan[],
  activePlanId = 1
): { xml: string; plansWithBlockIds: RobotPlan[] } {
  const plansWithBlockIds: RobotPlan[] = plans.map((plan) => ({
    ...plan,
    blockId: `block_plan_container_${plan.planId}`,
    items: plan.items.map((it, idx) => ({
      ...it,
      blockId:
        it.blockId ||
        (it.type === 'step'
          ? `block_plan_${plan.planId}_step_${it.index}_${idx}`
          : `block_plan_${plan.planId}_stop_${idx}`),
    })),
  }));

  const buildChainXml = (items: RobotPlanItem[], idx = 0): string => {
    if (idx >= items.length) return '';
    const item = items[idx];
    const nextXml =
      idx + 1 < items.length ? `<next>${buildChainXml(items, idx + 1)}</next>` : '';
    const bid = item.blockId || `block_item_${idx}`;
    if (item.type === 'step') {
      const pat = normalizeSensorPattern(item.sensorPattern, hw.sensorCount);
      const matched = findMatchingSensorPreset(pat, hw.sensorCount);
      const presetVal = matched ? pat : pat;
      const kind = robotInstruction(item);
      if (kind !== 'robot_plan_step') {
        const fields: Record<string, string | number> = {};
        if (kind.endsWith('_sensor')) fields.SENSOR_PRESET = pat;
        if (kind.startsWith('robot_drive')) {
          fields.ACTION = item.action;
          fields.POWER = Math.abs(item.speedL);
          fields.TRIG_VAL = item.triggerValue;
          fields.TRIG_UNIT = item.triggerUnit;
        } else if (kind === 'robot_rest') fields.TRIG_VAL = item.triggerValue;
        else {
          fields.LINE_COLOR = item.lineColor;
          fields.SPEED_A = item.speedA;
          if (kind === 'robot_follow_time') {
            fields.TIMER_VAL = item.timerValue;
            fields.TIMER_UNIT = item.timerUnit;
          }
        }
        return `<block type="${kind}" id="${bid}"><data>${item.index}</data>${Object.entries(fields).map(([name,value]) =>
          `<field name="${name}">${value}</field>`).join('')}${nextXml}</block>`;
      }
      return `<block type="robot_plan_step" id="${bid}">
        <field name="INDEX">${item.index}</field>
        <field name="TRIG_MODE">${item.triggerMode}</field>
        <field name="SENSOR_PRESET">${presetVal}</field>
        <field name="LOGIC_OP">${item.logicOp}</field>
        <field name="ACTION">${item.action}</field>
        <field name="TRIG_VAL">${item.triggerValue ?? 100}</field>
        <field name="TRIG_UNIT">${item.triggerUnit}</field>
        <field name="BRAKE">${item.brake}</field>
        <field name="SPEED_L">${item.speedL}</field>
        <field name="SPEED_R">${item.speedR}</field>
        <field name="PID_ID">${item.pidId}</field>
        <field name="SPEED_A">${item.speedA}</field>
        <field name="TIMER_VAL">${item.timerValue}</field>
        <field name="TIMER_UNIT">${item.timerUnit}</field>
        <field name="LINE_COLOR">${item.lineColor}</field>
        ${nextXml}
      </block>`;
    } else {
      return `<block type="robot_plan_stop" id="${bid}">
        <field name="STOP_STAGE">${item.stage}</field>
        ${nextXml}
      </block>`;
    }
  };

  let yPos = 152;
  const planBlocksXml = plansWithBlockIds
    .map((plan) => {
      const chain = buildChainXml(plan.items, 0);
      const xmlBlock = `<block type="robot_plan_container" id="${plan.blockId}" x="30" y="${yPos}">
        <field name="PLAN_ID">${plan.planId}</field>
        ${chain ? `<statement name="STEPS">${chain}</statement>` : ''}
      </block>`;
      yPos += Math.max(180, plan.items.length * 180 + 90);
      return xmlBlock;
    })
    .join('\n');

  const xml = `<xml xmlns="https://developers.google.com/blockly/xml">
  <block type="arduino_setup" id="block_arduino_setup" x="30" y="20">
    <statement name="STACK">
      <block type="robot_hw_setup" id="block_robot_hw_setup" collapsed="true">
        <field name="PWM_L">${hw.pins.pwmL}</field>
        <field name="PWM_R">${hw.pins.pwmR}</field>
        <field name="MOTOR_RPM">${hw.motorRpm}</field>
        <field name="SENSOR_COUNT">${hw.sensorCount}</field>
        <field name="SENSOR_MODE">${(hw.sensorCount === 2 || hw.sensorCount === 4) ? 'direct' : hw.sensorMode}</field>
        <field name="MUX_SIG">${hw.pins.muxSig}</field>
        <field name="HAS_ENCODER">${hw.hasEncoder ? 'YES' : 'NO'}</field>
        <field name="ENC_L">${hw.pins.encLA}</field>
        <field name="ENC_R">${hw.pins.encRA}</field>
        <next>
          <block type="robot_run_plan" id="block_robot_run_plan">
            <field name="PLAN_ID">${activePlanId}</field>
          </block>
        </next>
      </block>
    </statement>
  </block>
  ${planBlocksXml}
</xml>`;

  return { xml, plansWithBlockIds };
}

import React from 'react';
import {
  Sliders,
  Cpu,
  ListOrdered,
  Activity,
  Plus,
  Trash2,
  Move,
  RefreshCw,
  Crosshair,
  Flag,
  BookmarkPlus,
  Pencil,
  Zap,
  ChevronDown,
  ChevronUp,
  BatteryCharging,
  Monitor,
} from 'lucide-react';
import {
  type RobotHardwareConfig,
  type RobotPlan,
  type RobotPlanStep,
  type RobotMcuId,
  type SensorCount,
  type SensorReadMode,
  type UltrasonicMode,
  type MotorPresetId,
  MOTOR_PRESETS,
  getBoardPinOptions,
  getSensorPresetOptions,
  computeAutoPidProfiles,
} from '../types/robotSimulator';

export type RightInspectorTab = 'gui' | 'plan' | 'pid' | 'hardware';
export type OledMenuPage = 'home' | 'calibrate' | 'plan' | 'pid';

interface RobotSimulatorPanelProps {
  isLight: boolean;
  isRunning: boolean;
  isPaused: boolean;
  rightTab: RightInspectorTab;
  setRightTab: (tab: RightInspectorTab) => void;
  hardwareConfig: RobotHardwareConfig;
  updateHardware: (
    patch: Partial<RobotHardwareConfig>,
    recalcPins?: boolean,
    recalcPids?: boolean
  ) => void;
  plans: RobotPlan[];
  activePlanId: number;
  currentPlan?: RobotPlan;
  steps: RobotPlanStep[];
  chosenStep: number | null;
  setStartStep: (step: number | null) => void;
  onChangePlans: (plans: RobotPlan[], activeId?: number) => void;
  onSyncToCodeAndBlocks: (hw: RobotHardwareConfig, plans: RobotPlan[], activeId: number) => void;
  onToggleRun?: () => void;
  // Plan step editing
  expandedStep: number | null;
  setExpandedStep: React.Dispatch<React.SetStateAction<number | null>>;
  newStepIndex: number | undefined;
  addStep: () => void;
  editStep: (position: number, patch: Partial<Omit<RobotPlanStep, 'type' | 'blockId'>>) => void;
  changeStop: (position: number, stage: '' | 'ACTION' | 'SPEED_A') => void;
  replacePlanItems: (items: RobotPlan['items']) => void;
  // Virtual OLED & calibration
  oledMenuPage: OledMenuPage;
  setOledMenuPage: (p: OledMenuPage) => void;
  oledCursor: number;
  setOledCursor: React.Dispatch<React.SetStateAction<number>>;
  sensorReadings: boolean[];
  sensorAnalog: number[];
  sensorSensitivity: number;
  setSensorSensitivity: (val: number) => void;
  calSlot: number;
  setCalSlot: (slot: number) => void;
  liveSpeeds: { l: number; r: number };
  simElapsedSec: number;
  execStatus: {
    stepIndex: number | null;
    stage: string;
    message: string;
    stoppedByInterrupt: boolean;
  };
  // Positioning & tools
  freeMoveMode: boolean;
  setFreeMoveMode: React.Dispatch<React.SetStateAction<boolean>>;
  isGelengActive: boolean;
  setIsGelengActive: React.Dispatch<React.SetStateAction<boolean>>;
  placementTool: 'none' | 'start' | 'finish' | 'robot' | 'draw_line';
  setPlacementTool: (tool: 'none' | 'start' | 'finish' | 'robot' | 'draw_line') => void;
  initialHeadingDeg: number;
  onHeadingChange: (deg: number) => void;
  onSaveCheckpoint: () => void;
  activeCheckpoint: number;
  robotChassisStyle: 'print_cobalt' | 'print_carbon' | 'print_arctic';
  setRobotChassisStyle: React.Dispatch<React.SetStateAction<'print_cobalt' | 'print_carbon' | 'print_arctic'>>;
  autoFinish: boolean;
  setAutoFinish: React.Dispatch<React.SetStateAction<boolean>>;
  onStartDrawTrack: () => void;
}

const ACTION_TEXT: Record<RobotPlanStep['action'], string> = {
  MAJU: 'Follow Straight',
  MUNDUR: 'Reverse',
  LEFT: 'Turn Left',
  RIGHT: 'Turn Right',
  PAUSE: 'Hold / Pause',
};

export const RobotSimulatorPanel: React.FC<RobotSimulatorPanelProps> = ({
  isLight,
  isRunning,
  isPaused,
  rightTab,
  setRightTab,
  hardwareConfig,
  updateHardware,
  plans,
  activePlanId,
  currentPlan,
  steps,
  chosenStep,
  setStartStep,
  onChangePlans,
  onSyncToCodeAndBlocks,
  onToggleRun,
  expandedStep,
  setExpandedStep,
  newStepIndex,
  addStep,
  editStep,
  changeStop,
  replacePlanItems,
  oledMenuPage,
  setOledMenuPage,
  oledCursor,
  setOledCursor,
  sensorReadings,
  sensorAnalog,
  sensorSensitivity,
  setSensorSensitivity,
  calSlot,
  setCalSlot,
  liveSpeeds,
  simElapsedSec,
  execStatus,
  freeMoveMode,
  setFreeMoveMode,
  isGelengActive,
  setIsGelengActive,
  placementTool,
  setPlacementTool,
  initialHeadingDeg,
  onHeadingChange,
  onSaveCheckpoint,
  activeCheckpoint,
  robotChassisStyle,
  setRobotChassisStyle,
  autoFinish,
  setAutoFinish,
  onStartDrawTrack,
}) => {
  const boardPins = getBoardPinOptions(hardwareConfig.mcu);
  const sensorPresets = getSensorPresetOptions(hardwareConfig.sensorCount);

  const inputCls = `w-full h-8 rounded-lg border px-2 text-xs font-medium outline-none transition ${
    isLight
      ? 'bg-white border-slate-200 text-slate-800 focus:border-sim-500'
      : 'bg-[#090d16] border-slate-800 text-slate-100 focus:border-sim-500'
  }`;

  const cardCls = `rounded-xl border p-3 ${
    isLight ? 'bg-slate-50/80 border-slate-200/90' : 'bg-[#0a0f1a] border-slate-800/90'
  }`;

  const activeStepObj =
    steps.find((s) => s.index === (execStatus.stepIndex ?? chosenStep ?? 0)) ?? steps[0];
  const adcLimit = Math.round((sensorSensitivity / 100) * 4095);
  const avgAdc = sensorAnalog.length
    ? Math.round(sensorAnalog.reduce((a, b) => a + b, 0) / sensorAnalog.length)
    : 0;

  const pages: OledMenuPage[] = ['home', 'calibrate', 'plan', 'pid'];

  const handleKeypad = (key: 'UP' | 'BCK' | 'DW' | 'PL' | 'FR' | 'ENT') => {
    if (key === 'UP') {
      if (oledMenuPage === 'calibrate') {
        setSensorSensitivity(Math.min(90, sensorSensitivity + 5));
      } else if (oledMenuPage === 'plan' && plans.length > 0 && !isRunning) {
        const curIdx = plans.findIndex((p) => p.planId === currentPlan?.planId);
        const prevPlan = plans[(curIdx + plans.length - 1) % plans.length];
        if (prevPlan) onChangePlans(plans, prevPlan.planId);
      } else {
        setOledCursor((c) => (c + 4) % 5);
      }
    } else if (key === 'DW') {
      if (oledMenuPage === 'calibrate') {
        setSensorSensitivity(Math.max(10, sensorSensitivity - 5));
      } else if (oledMenuPage === 'plan' && plans.length > 0 && !isRunning) {
        const curIdx = plans.findIndex((p) => p.planId === currentPlan?.planId);
        const nextPlan = plans[(curIdx + 1) % plans.length];
        if (nextPlan) onChangePlans(plans, nextPlan.planId);
      } else {
        setOledCursor((c) => (c + 1) % 5);
      }
    } else if (key === 'BCK') {
      const idx = pages.indexOf(oledMenuPage);
      setOledMenuPage(pages[(idx + pages.length - 1) % pages.length]);
    } else if (key === 'PL') {
      setOledMenuPage('plan');
    } else if (key === 'FR') {
      setOledMenuPage('calibrate');
    } else if (key === 'ENT') {
      if (oledMenuPage === 'home' && onToggleRun) {
        onToggleRun();
      } else if (oledMenuPage === 'calibrate') {
        setIsGelengActive((v) => !v);
      } else if (oledMenuPage === 'plan') {
        setRightTab('plan');
      } else if (oledMenuPage === 'pid') {
        setRightTab('pid');
      }
    }
  };

  return (
    <aside
      className={`w-full lg:w-[318px] xl:w-[336px] shrink-0 border-t lg:border-t-0 lg:border-l flex flex-col min-h-0 overflow-hidden ${
        isLight
          ? 'bg-white border-slate-200/90 text-slate-800'
          : 'bg-[#0c101a] border-slate-800/90 text-slate-100'
      }`}
    >
      {/* Top Segmented Inspector Tabs (GUI | Plan | PID | Robot) */}
      <div
        className={`shrink-0 px-2.5 pt-2.5 pb-2 border-b ${
          isLight ? 'border-slate-200/80 bg-slate-50/70' : 'border-slate-800/80 bg-[#090d16]'
        }`}
      >
        <div
          className={`grid grid-cols-4 gap-1 p-0.5 rounded-lg border ${
            isLight ? 'bg-slate-200/60 border-slate-200' : 'bg-slate-950 border-slate-800'
          }`}
        >
          {(
            [
              { id: 'gui', label: 'GUI', Icon: Monitor },
              { id: 'plan', label: `Plan (${steps.length})`, Icon: ListOrdered },
              { id: 'pid', label: 'PID', Icon: Sliders },
              { id: 'hardware', label: 'Robot', Icon: Cpu },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = rightTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRightTab(id)}
                className={`py-1.5 px-1.5 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer ${
                  active
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'bg-slate-800 text-white'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {/* ── TAB 1: VIRTUAL ROBOT GUI CONTROLLER (OLED + 6-Key Controller) ── */}
        {rightTab === 'gui' && (
          <>
            {/* Virtual OLED Bezel */}
            <div className="sim-oled rounded-xl border border-slate-800 bg-[#060911] p-3 text-slate-100 shadow-inner space-y-2.5">
              {/* OLED Top Status Strip */}
              <div className="flex items-center justify-between text-[10px] font-mono border-b border-slate-800 pb-1.5">
                <div className="flex items-center gap-1.5 text-emerald-400">
                  <BatteryCharging className="w-3.5 h-3.5" />
                  <span>100%</span>
                </div>
                <span className="text-sim-400 font-bold tracking-wide">
                  {isRunning ? (isPaused ? 'PAUSED' : 'RUNNING PLAN') : oledMenuPage.toUpperCase()}
                </span>
                <span className="text-slate-400">
                  M{String(currentPlan?.planId ?? 1).padStart(2, '0')} · {hardwareConfig.sensorCount}S
                </span>
              </div>

              {/* OLED Screen Body */}
              <div className="min-h-[156px] flex flex-col justify-between gap-2 font-mono">
                {oledMenuPage === 'home' && (
                  <>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <div className="rounded-md bg-slate-900/90 border border-slate-800 px-2 py-1.5">
                        <span className="text-slate-500 block text-[9px]">MEMORY / PLAN</span>
                        <span className="text-sim-300 font-bold text-xs">
                          M{String(currentPlan?.planId ?? 1).padStart(2, '0')} · P
                          {String(activeStepObj?.index ?? 0).padStart(3, '0')}
                        </span>
                      </div>
                      <div className="rounded-md bg-slate-900/90 border border-slate-800 px-2 py-1.5">
                        <span className="text-slate-500 block text-[9px]">SPEED / PID / CAL</span>
                        <span className="text-slate-100 font-bold text-[11px]">
                          {isRunning
                            ? `${liveSpeeds.l}/${liveSpeeds.r}`
                            : `${activeStepObj?.speedL ?? 80}/${activeStepObj?.speedR ?? 80}`}{' '}
                          · P{activeStepObj?.pidId ?? 1} · C{calSlot}
                        </span>
                      </div>
                    </div>

                    {/* Active Rule & Timer Readout */}
                    <div className="rounded-md bg-slate-950 border border-slate-800/90 px-2.5 py-2 space-y-1">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className="text-slate-400">
                          {activeStepObj?.lineColor === 'PUTIH' ? 'White Line' : 'Black Line'} ·{' '}
                          {activeStepObj ? ACTION_TEXT[activeStepObj.action] : 'Idle'}
                        </span>
                        <span className="text-emerald-400 font-bold">{simElapsedSec.toFixed(2)}s</span>
                      </div>
                      <div className="text-[10px] text-sim-300 truncate">{execStatus.message}</div>
                    </div>

                    {/* Real-Time Optical Sensor Array Bar (Black/White segments) */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[9px] text-slate-400">
                        <span>OPTICAL ARRAY ({hardwareConfig.sensorCount} CH)</span>
                        <span>
                          {sensorReadings.map((v) => (v ? '0' : 'x')).join('')}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5 h-5 p-1 rounded bg-slate-950 border border-slate-800">
                        {sensorReadings.map((active, idx) => (
                          <div
                            key={idx}
                            title={`S${idx + 1}: ${active ? 'Garis (0)' : 'Luar (X)'} · ADC ${sensorAnalog[idx] ?? 0}`}
                            className={`flex-1 h-full rounded-[2px] transition-colors ${
                              active ? 'bg-sim-400 shadow-[0_0_6px_rgba(var(--accent-rgb),0.65)]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {oledMenuPage === 'calibrate' && (
                  <>
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-sim-300 font-bold">CALIBRATE · CAL:{calSlot}</span>
                      <span className="text-slate-400">CAL.MANUAL</span>
                    </div>

                    {/* Live Analog Sensor Histogram with Threshold Limit Line */}
                    <div className="relative h-16 rounded-md bg-slate-950 border border-slate-800 px-1.5 pt-1.5 pb-1 flex items-end gap-0.5 overflow-hidden">
                      {/* Horizontal Threshold Limit Line */}
                      <div
                        className="absolute inset-x-0 border-t border-dashed border-rose-500/80 pointer-events-none z-10"
                        style={{ bottom: `${Math.round((adcLimit / 4095) * 100)}%` }}
                      />
                      {sensorAnalog.map((val, idx) => {
                        const pct = Math.max(8, Math.min(100, Math.round((val / 4095) * 100)));
                        const triggered = sensorReadings[idx];
                        return (
                          <div
                            key={idx}
                            className="flex-1 h-full flex items-end"
                            title={`S${idx + 1}: ADC ${val}`}
                          >
                            <div
                              className={`w-full rounded-t-[2px] transition-all duration-75 ${
                                triggered ? 'bg-sim-400' : 'bg-slate-700'
                              }`}
                              style={{ height: `${pct}%` }}
                            />
                          </div>
                        );
                      })}
                    </div>

                    {/* SENSI / READ / LIMIT Readout */}
                    <div className="grid grid-cols-3 gap-1 text-center text-[10px] bg-slate-900/90 border border-slate-800 rounded-md py-1">
                      <div>
                        <span className="text-slate-500 block text-[8.5px]">SENSI</span>
                        <strong className="text-sim-300">{sensorSensitivity}%</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[8.5px]">READ</span>
                        <strong className="text-slate-200">{avgAdc}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[8.5px]">LIMIT</span>
                        <strong className="text-rose-400">{adcLimit}</strong>
                      </div>
                    </div>

                    {/* Sensitivity Manual Slider */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <input
                        type="range"
                        min={10}
                        max={90}
                        step={1}
                        value={sensorSensitivity}
                        onChange={(e) => setSensorSensitivity(Number(e.target.value))}
                        className="flex-1 accent-sim-500 h-1 cursor-pointer"
                        aria-label="Sensitivitas Kalibrasi Sensor"
                      />
                      <div className="flex gap-1">
                        {[1, 2, 3, 4].map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => {
                              setCalSlot(slot);
                              const presetSensi = [42, 50, 58, 66][slot - 1];
                              setSensorSensitivity(presetSensi);
                            }}
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                              calSlot === slot
                                ? 'bg-sim-500 sim-solid-accent text-white'
                                : 'bg-slate-800 text-slate-400 hover:text-white'
                            }`}
                          >
                            C{slot}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {oledMenuPage === 'plan' && (
                  <div className="my-auto space-y-2">
                    <div className="text-[10px] text-sim-400 font-bold">MEMORY &amp; PLAN SELECT</div>
                    <div className="rounded-md bg-slate-900 border border-slate-800 p-2.5 space-y-1 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Active Plan:</span>
                        <strong className="text-white">Plan {currentPlan?.planId ?? 1}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Total Step:</span>
                        <strong className="text-sim-300">{steps.length} langkah</strong>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Start Index:</span>
                        <button
                          type="button"
                          disabled={isRunning || steps.length === 0}
                          onClick={() => {
                            if (steps.length === 0) return;
                            const idx = steps.findIndex((st) => st.index === chosenStep);
                            if (idx === -1) setStartStep(steps[0].index);
                            else if (idx + 1 < steps.length) setStartStep(steps[idx + 1].index);
                            else setStartStep(null);
                          }}
                          title="Klik untuk ganti index mulai"
                          className="text-emerald-400 hover:text-emerald-300 font-bold cursor-pointer disabled:opacity-50"
                        >
                          {chosenStep === null ? 'Awal (#0)' : `Index #${chosenStep}`} ▸
                        </button>
                      </div>
                    </div>
                    <div className="text-[9.5px] text-slate-400">
                      Gunakan UP / DW untuk ganti Plan, ENT untuk edit langkah.
                    </div>
                  </div>
                )}

                {oledMenuPage === 'pid' && (
                  <div className="my-auto space-y-2">
                    <div className="text-[10px] text-sim-400 font-bold">
                      PID PROFILE {oledCursor % 5 + 1} · {hardwareConfig.pids[oledCursor % 5]?.label}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-900 border border-slate-800 p-2 rounded-md text-[11px]">
                      <div>
                        <span className="text-slate-500 block text-[9px]">Kp</span>
                        <strong className="text-white">{hardwareConfig.pids[oledCursor % 5]?.kp}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px]">Ki</span>
                        <strong className="text-white">{hardwareConfig.pids[oledCursor % 5]?.ki}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[9px]">Kd</span>
                        <strong className="text-white">{hardwareConfig.pids[oledCursor % 5]?.kd}</strong>
                      </div>
                    </div>
                    <div className="text-[9.5px] text-slate-400">
                      Tekan UP / DW pilih profil PID 1–5, tekan ENT untuk ubah nilai.
                    </div>
                  </div>
                )}
              </div>

              {/* OLED Footer Hints */}
              <div className="flex items-center justify-between border-t border-slate-800 pt-1.5 text-[9px] font-mono text-slate-500">
                <span>[BCK] MENU</span>
                <span>[FR] CAL</span>
                <span>[PL] PLAN</span>
                <span className="text-sim-400">[ENT] {oledMenuPage === 'home' ? (isRunning ? 'STOP' : 'RUN') : 'OK'}</span>
              </div>
            </div>

            {/* 6-Button Industrial Keypad (UP, BCK, DW, PL, FR, ENT) */}
            <div className={cardCls}>
              <div className="flex items-center justify-between mb-2">
                <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Keypad Robot
                </span>
                <span className="text-[10px] font-mono opacity-60">6-Key Controller</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { key: 'BCK', sub: 'Menu' },
                    { key: 'UP', sub: 'Naik' },
                    { key: 'PL', sub: 'Plan' },
                    { key: 'FR', sub: 'Cal' },
                    { key: 'DW', sub: 'Turun' },
                    { key: 'ENT', sub: 'OK' },
                  ] as const
                ).map((btn) => (
                  <button
                    key={btn.key}
                    type="button"
                    onClick={() => handleKeypad(btn.key)}
                    className={`py-2 px-2 rounded-lg border text-center transition active:scale-[0.97] cursor-pointer ${
                      btn.key === 'ENT'
                        ? 'bg-sim-600 sim-solid-accent hover:bg-sim-500 text-white border-sim-600'
                        : isLight
                        ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                        : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    <div className="text-[11px] font-mono font-bold leading-none">{btn.key}</div>
                    <div className={`text-[9px] mt-0.5 ${btn.key === 'ENT' ? 'text-sim-100' : 'opacity-60'}`}>
                      {btn.sub}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Calibration & Field Positioning Tools */}
            <div className={`${cardCls} space-y-2.5`}>
              <div className="flex items-center justify-between">
                <span className={`text-[11px] font-semibold ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Kalibrasi &amp; Posisi Arena
                </span>
                <span className="text-[10px] font-mono opacity-60">
                  Slot: {activeCheckpoint === 0 ? 'ST' : `CP${activeCheckpoint}`}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => setIsGelengActive((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 ${
                    isGelengActive
                      ? 'bg-sim-600 sim-solid-accent text-white border-sim-600'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{isGelengActive ? 'Stop Geleng' : 'Uji Geleng'}</span>
                </button>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => setFreeMoveMode((v) => !v)}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 ${
                    freeMoveMode
                      ? 'bg-sim-600 sim-solid-accent text-white border-sim-600'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Free Move</span>
                </button>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => setPlacementTool(placementTool === 'start' ? 'none' : 'start')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 ${
                    placementTool === 'start'
                      ? 'bg-sim-600 sim-solid-accent text-white border-sim-600'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  <span>Set Start</span>
                </button>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => setPlacementTool(placementTool === 'finish' ? 'none' : 'finish')}
                  className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 ${
                    placementTool === 'finish'
                      ? 'bg-sim-600 sim-solid-accent text-white border-sim-600'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>Set Finis</span>
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <label className={`flex-1 flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg border text-[11px] ${
                  isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-700'
                }`}>
                  <span className="opacity-70">Sudut Awal</span>
                  <div className="flex items-center gap-0.5 font-mono font-bold">
                    <input
                      type="number"
                      value={initialHeadingDeg}
                      onChange={(e) => onHeadingChange(parseInt(e.target.value, 10) || 0)}
                      className="w-11 bg-transparent text-right outline-none"
                    />
                    <span className="opacity-60">°</span>
                  </div>
                </label>

                <button
                  type="button"
                  disabled={isRunning}
                  onClick={onSaveCheckpoint}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                  title="Simpan posisi robot saat ini ke slot Checkpoint aktif"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>Simpan CP</span>
                </button>
              </div>
            </div>
          </>
        )}

        {/* ── TAB 2: PLAN STEP EDITOR (Docked cleanly without covering track) ── */}
        {rightTab === 'plan' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold">
                  {currentPlan ? `Langkah Plan ${currentPlan.planId}` : 'Langkah Plan'}
                </h4>
                <p className="text-[11px] opacity-65">Klik langkah untuk edit sensor, PWM, rem, &amp; PID.</p>
              </div>
              <button
                type="button"
                onClick={addStep}
                disabled={!currentPlan || isRunning || newStepIndex === undefined}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sim-600 sim-solid-accent hover:bg-sim-500 text-white text-[11px] font-semibold transition cursor-pointer disabled:opacity-45 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>

            {currentPlan?.items.length ? (
              <ol className="space-y-1.5">
                {currentPlan.items.map((item, position) => {
                  if (item.type !== 'step') {
                    return position === 0 || currentPlan.items[position - 1].type === 'stop_here' ? (
                      <li
                        key={position}
                        className="py-1.5 px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-rose-500 font-semibold text-[11px]"
                      >
                        Stop Disini · {item.stage}
                      </li>
                    ) : null;
                  }
                  const active = isRunning && execStatus.stepIndex === item.index;
                  const nextItem = currentPlan.items[position + 1];
                  const isOpen = expandedStep === position;
                  const numericFields = [
                    ['index', 'Langkah', 0, 99],
                    ['triggerValue', 'Durasi', 0, 20000],
                    ['speedL', 'PWM Kiri', -255, 255],
                    ['speedR', 'PWM Kanan', -255, 255],
                    ['brake', 'Rem (ms)', 0, 1000],
                    ['speedA', 'PWM jelajah', -255, 255],
                    ['timerValue', 'Durasi jelajah', 0, 10000],
                  ] as const;
                  const unitOptions = [
                    ['ms', 'ms'],
                    ['enc_l', 'Pulsa kiri'],
                    ['enc_r', 'Pulsa kanan'],
                  ] as const;
                  const choices = [
                    [
                      'action',
                      'Aksi',
                      [
                        ['MAJU', 'Maju'],
                        ['MUNDUR', 'Mundur'],
                        ['LEFT', 'Putar kiri'],
                        ['RIGHT', 'Putar kanan'],
                        ['PAUSE', 'Jeda'],
                      ],
                    ],
                    [
                      'triggerMode',
                      'Pemicu',
                      [
                        ['SENSOR', 'Sensor Garis'],
                        ['MOTION', 'Langsung'],
                      ],
                    ],
                    [
                      'sensorPattern',
                      'Pola Sensor',
                      [
                        ...(sensorPresets.some((p) => p.pattern === item.sensorPattern)
                          ? []
                          : [[item.sensorPattern, item.sensorPattern]]),
                        ...sensorPresets.map((p) => [p.pattern, `${p.label} (${p.pattern})`]),
                      ],
                    ],
                    [
                      'logicOp',
                      'Logika',
                      [
                        ['EQUAL', 'Semua terpilih'],
                        ['AND', 'Semua (AND)'],
                        ['OR', 'Salah satu (OR)'],
                        ['XOR', 'Jumlah ganjil (XOR)'],
                      ],
                    ],
                    ['triggerUnit', 'Satuan', unitOptions],
                    [
                      'pidId',
                      'Profil PID',
                      [
                        ['0', 'Tanpa PID'],
                        ...hardwareConfig.pids.map((p) => [String(p.id), `PID ${p.id} · ${p.label}`]),
                      ],
                    ],
                    ['timerUnit', 'Satuan jelajah', unitOptions],
                    [
                      'lineColor',
                      'Garis',
                      [
                        ['HITAM', 'Hitam'],
                        ['PUTIH', 'Putih'],
                      ],
                    ],
                  ] as const;

                  return (
                    <li
                      key={item.blockId ?? position}
                      className={`rounded-xl border transition overflow-hidden ${
                        active
                          ? 'border-sim-500 bg-sim-500/10'
                          : isLight
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-800 bg-[#0a0f1a]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedStep((v) => (v === position ? null : position))}
                        className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left text-xs cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-[11px] px-1.5 py-0.5 rounded bg-slate-500/15">
                              #{item.index}
                            </span>
                            <span className="font-semibold truncate">{item.action}</span>
                            {nextItem?.type === 'stop_here' && (
                              <span className="text-[10px] font-bold text-rose-500">STOP</span>
                            )}
                          </div>
                          <div className="text-[10px] font-mono opacity-65 mt-0.5 truncate">
                            {item.triggerMode === 'SENSOR' ? item.sensorPattern : 'Langsung'} · PWM {item.speedL}/{item.speedR}
                          </div>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
                        )}
                      </button>

                      {isOpen && (
                        <fieldset
                          disabled={isRunning || !plans.length}
                          className={`px-2.5 pb-2.5 pt-2 border-t grid grid-cols-2 gap-2 text-[11px] ${
                            isLight ? 'border-slate-100' : 'border-slate-800'
                          }`}
                        >
                          {choices.map(([field, label, options]) => (
                            <label key={field} className="space-y-0.5">
                              <span className="text-[10px] opacity-65 block">{label}</span>
                              <select
                                value={item[field]}
                                className={inputCls}
                                onChange={(e) =>
                                  editStep(position, {
                                    [field]: field === 'pidId' ? Number(e.target.value) : e.target.value,
                                  })
                                }
                              >
                                {options.map(([v, txt]) => (
                                  <option key={v} value={v}>
                                    {txt}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                          {numericFields.map(([field, label, min, max]) => (
                            <label key={field} className="space-y-0.5">
                              <span className="text-[10px] opacity-65 block">{label}</span>
                              <input
                                key={item[field]}
                                type="number"
                                min={min}
                                max={max}
                                defaultValue={item[field]}
                                className={inputCls}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') e.currentTarget.blur();
                                }}
                                onBlur={(e) => {
                                  const raw = e.currentTarget.valueAsNumber;
                                  const val = Number.isFinite(raw)
                                    ? Math.min(max, Math.max(min, Math.round(raw)))
                                    : item[field];
                                  e.currentTarget.value = String(val);
                                  if (val !== item[field]) editStep(position, { [field]: val });
                                }}
                              />
                            </label>
                          ))}

                          <label className="col-span-2 space-y-0.5">
                            <span className="text-[10px] opacity-65 block">Berhenti Setelah</span>
                            <select
                              value={nextItem?.type === 'stop_here' ? nextItem.stage : ''}
                              className={inputCls}
                              onChange={(e) =>
                                changeStop(position, e.target.value as '' | 'ACTION' | 'SPEED_A')
                              }
                            >
                              <option value="">Lanjut ke langkah berikutnya</option>
                              <option value="ACTION">Setelah gerakan &amp; rem</option>
                              <option value="SPEED_A">Setelah jelajah</option>
                            </select>
                          </label>

                          <button
                            type="button"
                            onClick={() => {
                              replacePlanItems(
                                currentPlan.items.filter(
                                  (_, i) => i !== position && !(i === position + 1 && nextItem?.type === 'stop_here')
                                )
                              );
                              setExpandedStep(null);
                            }}
                            className="col-span-2 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 text-[11px] font-semibold transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus Langkah</span>
                          </button>
                        </fieldset>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="text-xs opacity-65 py-4 text-center">
                Belum ada langkah pada Plan ini. Klik Tambah untuk mulai menyusun.
              </p>
            )}
          </div>
        )}

        {/* ── TAB 3: PID 1-5 TUNER ── */}
        {rightTab === 'pid' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold">Profil PID (1 – 5)</h4>
                <p className="text-[11px] opacity-65">
                  Motor {hardwareConfig.motorRpm} RPM · {hardwareConfig.sensorCount} Sensor
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateHardware({
                    pids: computeAutoPidProfiles(hardwareConfig.motorRpm, hardwareConfig.sensorCount),
                  })
                }
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Auto PID</span>
              </button>
            </div>

            <div className="space-y-2">
              {hardwareConfig.pids.map((pid, idx) => (
                <div key={pid.id} className={`${cardCls} space-y-2`}>
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span>
                      PID {pid.id} · {pid.label}
                    </span>
                    <span className="text-[10px] font-mono opacity-60">dt {pid.dt}ms</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(
                      [
                        { k: 'kp', label: 'Kp', step: '0.5' },
                        { k: 'ki', label: 'Ki', step: '0.01' },
                        { k: 'kd', label: 'Kd', step: '0.5' },
                        { k: 'dt', label: 'dt', step: '1' },
                      ] as const
                    ).map((f) => (
                      <label key={f.k} className="space-y-0.5">
                        <span className="text-[10px] opacity-65 block">{f.label}</span>
                        <input
                          type="number"
                          step={f.step}
                          value={pid[f.k]}
                          onChange={(e) => {
                            const nextPids = [...hardwareConfig.pids] as RobotHardwareConfig['pids'];
                            const val =
                              f.k === 'dt'
                                ? Math.max(1, parseInt(e.target.value, 10) || 10)
                                : parseFloat(e.target.value) || 0;
                            nextPids[idx] = { ...pid, [f.k]: val };
                            updateHardware({ pids: nextPids });
                          }}
                          className={`${inputCls} font-mono text-center px-1`}
                        />
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 4: HARDWARE & TRACK CONFIGURATION ── */}
        {rightTab === 'hardware' && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold">Konfigurasi Robot</h4>
              <button
                type="button"
                onClick={() => updateHardware({}, true, true)}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                }`}
              >
                <RefreshCw className="w-3 h-3" />
                <span>Auto Pin &amp; PID</span>
              </button>
            </div>

            <div className={`${cardCls} space-y-2.5`}>
              <label className="block space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Jenis Robot</span>
                <select
                  value={hardwareConfig.preset}
                  onChange={(e) => {
                    const preset = e.target.value as RobotHardwareConfig['preset'];
                    const robotName =
                      preset === 'line_follower'
                        ? 'Robot Line Follower'
                        : preset === 'maze_solver'
                        ? 'Maze Solver Pro'
                        : 'Robot Bebas';
                    updateHardware({ preset, robotName });
                  }}
                  className={inputCls}
                >
                  <option value="line_follower">Line Follower</option>
                  <option value="maze_solver">Maze Solver Pro</option>
                  <option value="free_robot">Robot Bebas (Custom)</option>
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Mikrokontroler</span>
                <select
                  value={hardwareConfig.mcu}
                  onChange={(e) => updateHardware({ mcu: e.target.value as RobotMcuId }, true, false)}
                  className={inputCls}
                >
                  <option value="Arduino Uno">Arduino Uno</option>
                  <option value="Arduino Nano">Arduino Nano</option>
                  <option value="Arduino Mega">Arduino Mega</option>
                  <option value="ESP32 DevKit V1">ESP32 DevKit V1</option>
                  <option value="NodeMCU / ESP8266">NodeMCU / ESP8266</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Sensor Garis</span>
                  <select
                    value={hardwareConfig.sensorCount}
                    onChange={(e) => {
                      const sc = parseInt(e.target.value, 10) as SensorCount;
                      const mode: SensorReadMode =
                        sc === 2 || sc === 4
                          ? 'direct'
                          : sc >= 6
                          ? 'mux_4067'
                          : hardwareConfig.sensorMode === 'direct'
                          ? 'mux_4051'
                          : hardwareConfig.sensorMode;
                      updateHardware({ sensorCount: sc, sensorMode: mode }, true, true);
                    }}
                    className={inputCls}
                  >
                    {[2, 4, 5, 6, 8, 12, 14, 16].map((n) => (
                      <option key={n} value={n}>
                        {n} Sensor
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Mode Baca</span>
                  <select
                    value={hardwareConfig.sensorMode}
                    disabled={hardwareConfig.sensorCount === 2 || hardwareConfig.sensorCount === 4 || hardwareConfig.sensorCount > 8}
                    onChange={(e) => updateHardware({ sensorMode: e.target.value as SensorReadMode }, true, false)}
                    className={inputCls}
                  >
                    <option value="mux_4067">CD74HC4067 (16 kanal)</option>
                    <option value="mux_4051">74HC4051 (8 kanal)</option>
                    <option value="direct">Pin langsung</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Motor DC</span>
                <select
                  value={hardwareConfig.motorPreset}
                  onChange={(e) => {
                    const mp = e.target.value as MotorPresetId;
                    const info = MOTOR_PRESETS[mp];
                    updateHardware(
                      { motorPreset: mp, motorRpm: info.rpm, wheelDiameterMm: info.wheelMm },
                      false,
                      true
                    );
                  }}
                  className={inputCls}
                >
                  {Object.entries(MOTOR_PRESETS).map(([id, m]) => (
                    <option key={id} value={id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">RPM Motor</span>
                  <input
                    type="number"
                    min={50}
                    max={3000}
                    value={hardwareConfig.motorRpm}
                    onChange={(e) =>
                      updateHardware(
                        { motorPreset: 'custom', motorRpm: Math.max(50, Math.min(3000, parseInt(e.target.value, 10) || 300)) },
                        false,
                        true
                      )
                    }
                    className={`${inputCls} font-mono`}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Diameter Roda (mm)</span>
                  <input
                    type="number"
                    min={20}
                    max={120}
                    value={hardwareConfig.wheelDiameterMm}
                    onChange={(e) =>
                      updateHardware({ wheelDiameterMm: Math.max(20, Math.min(120, parseInt(e.target.value, 10) || 34)) })
                    }
                    className={`${inputCls} font-mono`}
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Encoder Roda</span>
                  <select
                    value={hardwareConfig.hasEncoder ? 'yes' : 'no'}
                    onChange={(e) => updateHardware({ hasEncoder: e.target.value === 'yes' })}
                    className={inputCls}
                  >
                    <option value="yes">Aktif (L &amp; R)</option>
                    <option value="no">Nonaktif (ms)</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider opacity-65">Ultrasonik</span>
                  <select
                    value={hardwareConfig.ultrasonicMode}
                    onChange={(e) => updateHardware({ ultrasonicMode: e.target.value as UltrasonicMode })}
                    className={inputCls}
                  >
                    <option value="none">Tidak Ada</option>
                    <option value="front">1 Depan</option>
                    <option value="three">3 Arah</option>
                  </select>
                </label>
              </div>
              {hardwareConfig.hasEncoder && (
                <label className="block space-y-1">
                  <span className="text-[10px] font-semibold tracking-wider">Pulsa encoder per putaran (PPR)</span>
                  <input type="number" min={1} max={4000}
                    value={hardwareConfig.encoderPpr}
                    onChange={e => updateHardware({ encoderPpr: Math.max(1, Math.min(4000, Number(e.target.value) || 1)) })}
                    className={`${inputCls} font-mono`} />
                  <span className="text-[10px] opacity-70">Program contoh dikalibrasi untuk 360 PPR dan roda 40 mm.</span>
                </label>
              )}

            </div>

            {/* Chassis, Scale, Draw Track & Auto Finish */}
            <div className={`${cardCls} space-y-2`}>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setRobotChassisStyle((s) =>
                      s === 'print_cobalt' ? 'print_carbon' : s === 'print_carbon' ? 'print_arctic' : 'print_cobalt'
                    )
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  Sasis: {robotChassisStyle === 'print_cobalt' ? '3D Cobalt' : robotChassisStyle === 'print_carbon' ? '3D Carbon' : '3D Putih'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const scales = [0.85, 1.0, 1.25, 1.45];
                    const nextScale = scales[(scales.indexOf(hardwareConfig.robotScale) + 1) % scales.length] || 1.0;
                    updateHardware({ robotScale: nextScale });
                  }}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  Skala: {hardwareConfig.robotScale}×
                </button>
                <button
                  type="button"
                  onClick={onStartDrawTrack}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    placementTool === 'draw_line'
                      ? 'bg-sim-600 sim-solid-accent text-white border-sim-600'
                      : isLight
                      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
                      : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-200'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>Gambar Jalur</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAutoFinish((v) => !v)}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                    autoFinish
                      ? 'bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                      : isLight
                      ? 'bg-white border-slate-200 text-slate-500'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  Auto Finis: {autoFinish ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Pinout Summary */}
            <div className={`${cardCls} space-y-2 font-mono text-[11px]`}>
              <div className="font-sans text-[10px] font-semibold uppercase tracking-wider opacity-65">
                Alokasi Pin ({hardwareConfig.mcu})
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[10px] opacity-65 block">PWM L</span>
                  <select
                    value={hardwareConfig.pins.pwmL}
                    onChange={(e) => updateHardware({ pins: { ...hardwareConfig.pins, pwmL: e.target.value } })}
                    className={inputCls}
                  >
                    {boardPins.pwmPins.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-0.5">
                  <span className="text-[10px] opacity-65 block">PWM R</span>
                  <select
                    value={hardwareConfig.pins.pwmR}
                    onChange={(e) => updateHardware({ pins: { ...hardwareConfig.pins, pwmR: e.target.value } })}
                    className={inputCls}
                  >
                    {boardPins.pwmPins.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="text-[10.5px] opacity-80 leading-relaxed pt-1 border-t border-slate-500/15">
                {hardwareConfig.sensorMode !== 'direct' && hardwareConfig.sensorCount > 4
                  ? `Mux: S0..S${hardwareConfig.sensorMode === 'mux_4067' ? '3' : '2'} (${hardwareConfig.pins.muxS0},${hardwareConfig.pins.muxS1},${hardwareConfig.pins.muxS2}${hardwareConfig.sensorMode === 'mux_4067' ? `,${hardwareConfig.pins.muxS3}` : ''}) · SIG ${hardwareConfig.pins.muxSig}`
                  : `Direct: [${hardwareConfig.pins.sensorDirectPins.slice(0, hardwareConfig.sensorCount).join(', ')}]`}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Panel Footer: Sync to IDE Code & Blocks */}
      <div
        className={`shrink-0 p-2.5 border-t ${
          isLight ? 'border-slate-200/80 bg-slate-50/70' : 'border-slate-800/80 bg-[#090d16]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSyncToCodeAndBlocks(hardwareConfig, plans, activePlanId)}
          className={`w-full py-2 px-3 rounded-lg border text-xs font-semibold transition cursor-pointer inline-flex items-center justify-center gap-1.5 ${
            isLight
              ? 'sim-solid-neutral bg-slate-900 hover:bg-slate-800 text-white border-slate-900'
              : 'bg-sim-600 sim-solid-accent hover:bg-sim-500 text-white border-sim-600'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span>Sinkronkan ke Blok &amp; Kode (.ino)</span>
        </button>
      </div>
    </aside>
  );
};

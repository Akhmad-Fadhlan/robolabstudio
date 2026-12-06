import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Play,
  Pause,
  Square,
  RotateCcw,
  Maximize2,
  Minimize2,
  Upload,
  CheckCircle2,
  OctagonAlert,
  PanelRightClose,
  PanelRightOpen,
  Route,
  FileText,
  Download,
  ZoomIn,
  ZoomOut,
  X,
} from 'lucide-react';
import {
  type RobotHardwareConfig,
  type RobotPlan,
  type RobotPlanStep,
  type ActiveExecutionHighlight,
  getDefaultSensorPattern,
  getRobotActionSpeeds,
  estimateRobotPins,
  computeAutoPidProfiles,
  evaluateSensorPatternMatch,
  normalizeSensorPattern,
  parseRobotPlansFromCode,
} from '../types/robotSimulator';
import { RobotSimulatorPanel } from './RobotSimulatorPanel';

interface RobotArena3DProps {
  isRunning: boolean;
  onToggleRun?: () => void;
  onRunComplete?: () => void;
  hardwareConfig: RobotHardwareConfig;
  onChangeHardwareConfig: (next: RobotHardwareConfig) => void;
  plans: RobotPlan[];
  activePlanId: number;
  onChangePlans: (plans: RobotPlan[], activePlanId?: number) => void;
  onSyncToCodeAndBlocks: (hw: RobotHardwareConfig, plans: RobotPlan[], activePlanId: number) => void;
  onHighlightChange?: (highlight: ActiveExecutionHighlight) => void;
  code?: string;
  theme?: 'dark' | 'light';
}

type CameraViewMode = '3d_persp' | '2d_top' | 'chase_cam' | 'pov_cam';
type PlacementTool = 'none' | 'start' | 'finish' | 'robot' | 'draw_line';

interface TrackPreset {
  id: string;
  name: string;
  pdfUrl?: string;
  type: 'empty' | 'oval' | 'maze' | 'pro' | 'technowars' | 'krpy' | 'custom_pdf';
  customCanvas?: HTMLCanvasElement;
}

interface CheckpointPose {
  x: number;
  y: number;
  deg: number;
  stepIndex: number | null;
  saved: boolean;
}

const TRACK_W = 1200;
const TRACK_H = 800;

export const RobotArena3D: React.FC<RobotArena3DProps> = ({
  isRunning,
  onToggleRun,
  onRunComplete,
  hardwareConfig,
  onChangeHardwareConfig,
  plans,
  activePlanId,
  onChangePlans,
  onSyncToCodeAndBlocks,
  onHighlightChange,
  code = '',
  theme = 'dark',
}) => {
  const isLight = theme === 'light';
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('chase_cam');
  const [camYaw, setCamYaw] = useState<number>(-0.32); // radians (3d_persp orbit)
  const [camPitch, setCamPitch] = useState<number>(0.78); // tilt (3d_persp)
  const [camZoom, setCamZoom] = useState<number>(1.0); // 2d_top & 3d_persp zoom
  // IDLINEBOT-style Chase Cam & Robot Cam parameters (2.5x · 45° · 100°)
  const [chaseZoom, setChaseZoom] = useState<number>(2.5);
  const [chaseTiltDeg, setChaseTiltDeg] = useState<number>(45);
  const [chaseFovDeg, setChaseFovDeg] = useState<number>(100);
  const [chaseYawOffset, setChaseYawOffset] = useState<number>(0);
  const [chaseFollowHeading, setChaseFollowHeading] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Track & Arena state
  const [tracks, setTracks] = useState<TrackPreset[]>([
    { id: 'empty', name: 'Arena Kosong (Gambar Sendiri)', type: 'empty' },
    {
      id: 'oval',
      name: 'Oval latihan',
      type: 'oval',
      pdfUrl: '/tracks/track-basic-oval.pdf',
    },
    {
      id: 'maze',
      name: 'Labirin perempatan',
      type: 'maze',
      pdfUrl: '/tracks/track-perempatan-maze.pdf',
    },
    {
      id: 'pro',
      name: 'Lintasan kompetisi',
      type: 'pro',
      pdfUrl: '/tracks/track-lomba-pro.pdf',
    },
    {
      id: 'technowars',
      name: 'Ichibot Technowars Track',
      type: 'technowars',
    },
    {
      id: 'krpy',
      name: 'Ichibot KRPY Championship',
      type: 'krpy',
    },
  ]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>('maze');
  const [placementTool, setPlacementTool] = useState<PlacementTool>('none');
  const [autoFinish, setAutoFinish] = useState<boolean>(true);
  const [customSegments, setCustomSegments] = useState<Array<{ x1: number; y1: number; x2: number; y2: number }>>([
    { x1: 200, y1: 640, x2: 200, y2: 220 },
    { x1: 200, y1: 220, x2: 650, y2: 220 },
    { x1: 650, y1: 220, x2: 650, y2: 520 },
    { x1: 650, y1: 520, x2: 980, y2: 520 },
    { x1: 980, y1: 520, x2: 980, y2: 180 },
  ]);
  const [lastDrawPoint, setLastDrawPoint] = useState<{ x: number; y: number } | null>(null);

  // Start & Finish coordinates in track space (1200 x 800)
  const [startPos, setStartPos] = useState<{ x: number; y: number }>({ x: 155, y: 665 });
  const [finishPos, setFinishPos] = useState<{ x: number; y: number }>({ x: 1035, y: 155 });
  const [initialHeadingDeg, setInitialHeadingDeg] = useState<number>(-90); // -90 = facing UP

  // Docked right engineering inspector & modals
  const [rightTab, setRightTab] = useState<'gui' | 'plan' | 'pid' | 'hardware'>('gui');
  const [showRightPanel, setShowRightPanel] = useState<boolean>(true);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [robotChassisStyle, setRobotChassisStyle] = useState<'idlinebot' | 'ichibot' | 'classic'>('idlinebot');
  const [showTrail, setShowTrail] = useState<boolean>(true);
  const [freeMoveMode, setFreeMoveMode] = useState<boolean>(false);
  const [isGelengActive, setIsGelengActive] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [resetStartOnStop, setResetStartOnStop] = useState<boolean>(false);
  const [sensorSensitivity, setSensorSensitivity] = useState<number>(50); // 10..90% optical threshold
  const [calSlot, setCalSlot] = useState<number>(1); // CAL:1..4
  const [sensorAnalog, setSensorAnalog] = useState<number[]>(
    Array(hardwareConfig.sensorCount).fill(3800)
  );
  const [activeCheckpoint, setActiveCheckpoint] = useState<number>(0); // 0 = ST, 1..6 = CP1..CP6
  const [checkpoints, setCheckpoints] = useState<Record<number, CheckpointPose>>({
    1: { x: 155, y: 520, deg: -90, stepIndex: 0, saved: true },
    2: { x: 155, y: 340, deg: 0, stepIndex: 1, saved: true },
    3: { x: 420, y: 340, deg: -90, stepIndex: 2, saved: true },
    4: { x: 720, y: 155, deg: 90, stepIndex: 3, saved: true },
    5: { x: 720, y: 520, deg: 0, stepIndex: 4, saved: true },
  });
  const [oledMenuPage, setOledMenuPage] = useState<'home' | 'calibrate' | 'plan' | 'pid'>('home');
  const [oledCursor, setOledCursor] = useState<number>(0);

  const [playbackRate, setPlaybackRate] = useState(1);
  const [startStep, setStartStep] = useState<number | null>(null);
  const [results, setResults] = useState<{ trackId: string; planId: number; seconds: number }[]>([]);
  const currentPlan = React.useMemo(() => {
    const parsed = plans.length ? null : parseRobotPlansFromCode(code, hardwareConfig.sensorCount);
    const available = plans.length ? plans : parsed?.plans ?? [];
    const planId = activePlanId || parsed?.activePlanId || 1;
    return available.find(plan => plan.planId === planId) ?? available[0];
  }, [plans, activePlanId, code, hardwareConfig.sensorCount]);
  const steps = currentPlan?.items.filter(item => item.type === 'step') ?? [];
  const chosenStep = steps.some(step => step.index === startStep) ? startStep : null;
  const trackResults = results.filter(result => result.trackId === selectedTrackId && result.planId === currentPlan?.planId);

  const replacePlanItems = (items: RobotPlan['items']) => {
    if (!currentPlan || isRunning) return;
    onChangePlans(plans.map(plan => plan.planId === currentPlan.planId ? { ...plan, items } : plan), currentPlan.planId);
  };

  const editStep = (position: number, patch: Partial<Omit<RobotPlanStep, 'type' | 'blockId'>>) => {
    if (!currentPlan) return;
    replacePlanItems(currentPlan.items.map((item, index) =>
      index === position && item.type === 'step' ? { ...item, ...patch } : item
    ));
  };

  const changeStop = (position: number, stage: '' | 'ACTION' | 'SPEED_A') => {
    if (!currentPlan || isRunning) return;
    const items = [...currentPlan.items];
    const next = items[position + 1];
    const previousStop = next?.type === 'stop_here' ? next : undefined;
    items.splice(position + 1, previousStop ? 1 : 0, ...(stage ? [{ ...previousStop, type: 'stop_here' as const, stage }] : []));
    replacePlanItems(items);
  };

  const newStepIndex = Array.from({ length: 100 }, (_, index) => index).find(index => !steps.some(step => step.index === index));
  const addStep = () => {
    if (!currentPlan || newStepIndex === undefined) return;
    const items: RobotPlan['items'] = [...currentPlan.items, {
      type: 'step', index: newStepIndex, triggerMode: 'MOTION', sensorPattern: getDefaultSensorPattern(hardwareConfig.sensorCount),
      logicOp: 'OR', action: 'MAJU', triggerValue: 500, triggerUnit: 'ms', brake: 0,
      speedL: 80, speedR: 80, pidId: 0, speedA: 0, timerValue: 0, timerUnit: 'ms', lineColor: 'HITAM',
    }];
    replacePlanItems(items);
    setExpandedStep(items.length - 1);
  };
  const [expandedStep, setExpandedStep] = useState<number | null>(null);

  // Robot live state
  const [, setRobotPose] = useState<{ x: number; y: number; theta: number }>({
    x: 155,
    y: 665,
    theta: -Math.PI / 2,
  });
  const [simElapsedSec, setSimElapsedSec] = useState<number>(0);
  const [sensorReadings, setSensorReadings] = useState<boolean[]>(
    Array(hardwareConfig.sensorCount).fill(false)
  );
  const [encoderLeft, setEncoderLeft] = useState<number>(0);
  const [encoderRight, setEncoderRight] = useState<number>(0);
  const [ultrasonicCm, setUltrasonicCm] = useState<number>(120);
  const [liveSpeeds, setLiveSpeeds] = useState<{ l: number; r: number }>({ l: 0, r: 0 });
  const [execStatus, setExecStatus] = useState<{
    stepIndex: number | null;
    stage: string;
    message: string;
    stoppedByInterrupt: boolean;
  }>({
    stepIndex: null,
    stage: 'READY',
    message: 'Siap menjalankan Plan',
    stoppedByInterrupt: false,
  });

  // Trail history & step transition markers
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);
  const stepMarkersRef = useRef<Array<{ x: number; y: number; stepIndex: number; action: string }>>([]);
  const viewportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackSurfaceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackImageDataRef = useRef<ImageData | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const canvas = viewportCanvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        canvas.width = Math.round(width);
        canvas.height = Math.round(height);
      }
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Mutable simulation physics state inside RAF
  const simStateRef = useRef({
    x: 155,
    y: 665,
    theta: -Math.PI / 2,
    elapsedMs: 0,
    encL: 0,
    encR: 0,
    itemCursor: 0,
    subStage: 'WAIT_TRIGGER' as 'WAIT_TRIGGER' | 'ACTION' | 'BRAKE' | 'SPEED_A' | 'DONE',
    stageStartMs: 0,
    stageStartEncL: 0,
    stageStartEncR: 0,
    pidIntegral: 0,
    pidLastErr: 0,
    pidLastUpdateMs: -Infinity,
    pidCorrection: 0,
    wheelAngle: 0,
    finished: false,
  });

  // Drag orbit state & smooth chase/robot camera tracker
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });
  const smoothCamRef = useRef<{ x: number; y: number; theta: number; initialized: boolean }>({
    x: 155,
    y: 665,
    theta: -Math.PI / 2,
    initialized: false,
  });

  // Rebuild offscreen 1200x800 track surface canvas whenever selectedTrackId or customSegments change
  const rebuildTrackSurface = useCallback(() => {
    let off = trackSurfaceCanvasRef.current;
    if (!off) {
      off = document.createElement('canvas');
      off.width = TRACK_W;
      off.height = TRACK_H;
      trackSurfaceCanvasRef.current = off;
    }
    const ctx = off.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    const currentTrack = tracks.find((t) => t.id === selectedTrackId) || tracks[0];

    // If custom uploaded PDF canvas is present, draw it directly
    if (currentTrack.type === 'custom_pdf' && currentTrack.customCanvas) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, TRACK_W, TRACK_H);
      ctx.drawImage(currentTrack.customCanvas, 0, 0, TRACK_W, TRACK_H);
      trackImageDataRef.current = ctx.getImageData(0, 0, TRACK_W, TRACK_H);
      return;
    }

    // White base floor
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, TRACK_W, TRACK_H);

    // Subtle floor grid (light enough so sensors don't mistake it for a black line)
    ctx.strokeStyle = '#e8eef5';
    ctx.lineWidth = 1;
    for (let gx = 60; gx < TRACK_W; gx += 60) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, TRACK_H);
      ctx.stroke();
    }
    for (let gy = 60; gy < TRACK_H; gy += 60) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(TRACK_W, gy);
      ctx.stroke();
    }

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (currentTrack.type === 'empty') {
      // Draw user's custom line segments
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      for (const seg of customSegments) {
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(seg.x2, seg.y2);
        ctx.stroke();
      }
    } else if (currentTrack.type === 'oval') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(205, 645);
      ctx.lineTo(205, 180);
      ctx.lineTo(580, 180);
      ctx.lineTo(580, 410);
      ctx.lineTo(985, 410);
      ctx.lineTo(985, 175);
      ctx.stroke();

      // Checkpoint crossbars
      ctx.beginPath();
      ctx.moveTo(140, 380);
      ctx.lineTo(270, 380);
      ctx.moveTo(510, 300);
      ctx.lineTo(650, 300);
      ctx.stroke();
    } else if (currentTrack.type === 'maze') {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      const cols = [155, 420, 720, 1035];
      for (const cx of cols) {
        ctx.beginPath();
        ctx.moveTo(cx, 155);
        ctx.lineTo(cx, 665);
        ctx.stroke();
      }
      const rows = [520, 340];
      for (const ry of rows) {
        ctx.beginPath();
        ctx.moveTo(95, ry);
        ctx.lineTo(1095, ry);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(155, 155);
      ctx.lineTo(720, 155);
      ctx.moveTo(420, 665);
      ctx.lineTo(1035, 665);
      ctx.stroke();
    } else if (currentTrack.type === 'pro') {
      // Inverse black zone on top-right
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(660, 90, 460, 280);

      // Main black line on white floor
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(145, 660);
      ctx.lineTo(145, 160);
      ctx.lineTo(380, 160);
      ctx.lineTo(380, 560);
      ctx.lineTo(560, 560);
      ctx.lineTo(560, 230);
      ctx.lineTo(660, 230);
      ctx.stroke();

      // Intersections
      const crosses = [
        [85, 440, 205, 440],
        [85, 280, 205, 280],
        [320, 360, 440, 360],
        [500, 410, 620, 410],
      ];
      for (const [x1, y1, x2, y2] of crosses) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // White line inside black zone
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(660, 230);
      ctx.lineTo(1035, 230);
      ctx.lineTo(1035, 370);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(780, 170);
      ctx.lineTo(780, 290);
      ctx.moveTo(920, 170);
      ctx.lineTo(920, 290);
      ctx.stroke();

      // Exit black line to finish
      ctx.strokeStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(1035, 370);
      ctx.lineTo(1035, 635);
      ctx.moveTo(975, 500);
      ctx.lineTo(1095, 500);
      ctx.stroke();
    } else if (currentTrack.type === 'technowars') {
      // Ichibot Technowars Competition Track: Start bottom-left -> S-curve -> 90° acute turns -> inverse zone -> chicane -> Finish
      // Inverse black zone top-center
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(460, 80, 320, 210);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(150, 670);
      ctx.lineTo(150, 420);
      ctx.arc(240, 420, 90, Math.PI, 0, false);
      ctx.lineTo(330, 560);
      ctx.lineTo(480, 560);
      ctx.lineTo(480, 350);
      ctx.lineTo(260, 350);
      ctx.lineTo(260, 185);
      ctx.lineTo(460, 185);
      ctx.stroke();

      // White line inside inverse black zone
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(460, 185);
      ctx.lineTo(620, 185);
      ctx.lineTo(620, 125);
      ctx.lineTo(720, 125);
      ctx.lineTo(720, 290);
      ctx.stroke();
      // Crossbar inside inverse zone
      ctx.beginPath();
      ctx.moveTo(560, 185);
      ctx.lineTo(560, 245);
      ctx.stroke();

      // Continue black line out of inverse zone -> zig-zag chicane -> finish
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(720, 290);
      ctx.lineTo(720, 430);
      ctx.lineTo(860, 350);
      ctx.lineTo(860, 580);
      ctx.lineTo(1035, 580);
      ctx.lineTo(1035, 165);
      ctx.stroke();

      // Index trigger crossbars
      const twCrosses = [
        [95, 530, 205, 530],
        [370, 500, 370, 620],
        [200, 265, 320, 265],
        [660, 360, 780, 360],
        [975, 420, 1095, 420],
        [975, 280, 1095, 280],
      ];
      for (const [x1, y1, x2, y2] of twCrosses) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    } else if (currentTrack.type === 'krpy') {
      // Ichibot KRPY Championship Track: High-speed technical circuit with loops, acute turns & intersections
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 20;
      ctx.beginPath();
      ctx.moveTo(160, 665);
      ctx.lineTo(160, 160);
      ctx.lineTo(440, 160);
      ctx.lineTo(320, 360);
      ctx.lineTo(560, 360);
      ctx.lineTo(560, 160);
      ctx.lineTo(840, 160);
      ctx.arc(840, 270, 110, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(560, 380);
      ctx.lineTo(560, 620);
      ctx.lineTo(1030, 620);
      ctx.lineTo(1030, 165);
      ctx.stroke();

      const krpyCrosses = [
        [100, 480, 220, 480],
        [100, 290, 220, 290],
        [680, 105, 680, 215],
        [500, 500, 620, 500],
        [780, 560, 780, 680],
        [970, 380, 1090, 380],
      ];
      for (const [x1, y1, x2, y2] of krpyCrosses) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    trackImageDataRef.current = ctx.getImageData(0, 0, TRACK_W, TRACK_H);
  }, [selectedTrackId, tracks, customSegments]);

  useEffect(() => {
    rebuildTrackSurface();
  }, [rebuildTrackSurface]);

  // Adjust default Start/Finish and Checkpoints when switching preset track
  const handleSelectTrack = (id: string) => {
    setSelectedTrackId(id);
    setActiveCheckpoint(0);
    if (id !== 'empty' && !['oval', 'maze', 'pro', 'technowars', 'krpy'].includes(id)) return;
    setInitialHeadingDeg(-90);
    if (id === 'oval') {
      setStartPos({ x: 205, y: 645 });
      setFinishPos({ x: 985, y: 175 });
      setCheckpoints({
        1: { x: 205, y: 380, deg: -90, stepIndex: 0, saved: true },
        2: { x: 205, y: 180, deg: 0, stepIndex: 1, saved: true },
        3: { x: 580, y: 300, deg: 90, stepIndex: 2, saved: true },
        4: { x: 780, y: 410, deg: 0, stepIndex: 3, saved: true },
        5: { x: 985, y: 320, deg: -90, stepIndex: 4, saved: true },
      });
      resetRobotToStart(205, 645, -90);
    } else if (id === 'maze') {
      setStartPos({ x: 155, y: 665 });
      setFinishPos({ x: 1035, y: 155 });
      setCheckpoints({
        1: { x: 155, y: 520, deg: -90, stepIndex: 0, saved: true },
        2: { x: 155, y: 340, deg: 0, stepIndex: 1, saved: true },
        3: { x: 420, y: 340, deg: -90, stepIndex: 2, saved: true },
        4: { x: 720, y: 155, deg: 90, stepIndex: 3, saved: true },
        5: { x: 720, y: 520, deg: 0, stepIndex: 4, saved: true },
      });
      resetRobotToStart(155, 665, -90);
    } else if (id === 'pro') {
      setStartPos({ x: 145, y: 660 });
      setFinishPos({ x: 1035, y: 635 });
      setCheckpoints({
        1: { x: 145, y: 440, deg: -90, stepIndex: 0, saved: true },
        2: { x: 380, y: 360, deg: 90, stepIndex: 1, saved: true },
        3: { x: 560, y: 410, deg: -90, stepIndex: 2, saved: true },
        4: { x: 780, y: 230, deg: 0, stepIndex: 3, saved: true },
        5: { x: 1035, y: 500, deg: 90, stepIndex: 4, saved: true },
      });
      resetRobotToStart(145, 660, -90);
    } else if (id === 'technowars') {
      setStartPos({ x: 150, y: 670 });
      setFinishPos({ x: 1035, y: 165 });
      setCheckpoints({
        1: { x: 150, y: 530, deg: -90, stepIndex: 0, saved: true },
        2: { x: 370, y: 560, deg: 0, stepIndex: 1, saved: true },
        3: { x: 260, y: 265, deg: -90, stepIndex: 2, saved: true },
        4: { x: 560, y: 185, deg: 0, stepIndex: 3, saved: true },
        5: { x: 720, y: 360, deg: 90, stepIndex: 4, saved: true },
        6: { x: 1035, y: 420, deg: -90, stepIndex: 5, saved: true },
      });
      resetRobotToStart(150, 670, -90);
    } else if (id === 'krpy') {
      setStartPos({ x: 160, y: 665 });
      setFinishPos({ x: 1030, y: 165 });
      setCheckpoints({
        1: { x: 160, y: 480, deg: -90, stepIndex: 0, saved: true },
        2: { x: 440, y: 160, deg: 120, stepIndex: 1, saved: true },
        3: { x: 560, y: 260, deg: -90, stepIndex: 2, saved: true },
        4: { x: 780, y: 620, deg: 0, stepIndex: 3, saved: true },
        5: { x: 1030, y: 380, deg: -90, stepIndex: 4, saved: true },
      });
      resetRobotToStart(160, 665, -90);
    } else if (id === 'empty') {
      setStartPos({ x: 200, y: 640 });
      setFinishPos({ x: 980, y: 180 });
      resetRobotToStart(200, 640, -90);
    }
  };

  const resetRobotToStart = useCallback(
    (sx = startPos.x, sy = startPos.y, deg = initialHeadingDeg) => {
      const rad = (deg * Math.PI) / 180;
      simStateRef.current = {
        x: sx,
        y: sy,
        theta: rad,
        elapsedMs: 0,
        encL: 0,
        encR: 0,
        itemCursor: 0,
        subStage: 'WAIT_TRIGGER',
        stageStartMs: 0,
        stageStartEncL: 0,
        stageStartEncR: 0,
        pidIntegral: 0,
        pidLastErr: 0,
        pidLastUpdateMs: -Infinity,
        pidCorrection: 0,
        wheelAngle: 0,
        finished: false,
      };
      trailRef.current = [{ x: sx, y: sy }];
      stepMarkersRef.current = [];
      setIsGelengActive(false);
      setRobotPose({ x: sx, y: sy, theta: rad });
      setSimElapsedSec(0);
      setEncoderLeft(0);
      setEncoderRight(0);
      setLiveSpeeds({ l: 0, r: 0 });
      setExecStatus({
        stepIndex: null,
        stage: 'READY',
        message: 'Siap menjalankan Plan',
        stoppedByInterrupt: false,
      });
      onHighlightChange?.({
        running: false,
        planId: null,
        stepIndex: null,
        stage: null,
        blockId: null,
      });
    },
    [startPos.x, startPos.y, initialHeadingDeg, onHighlightChange]
  );

  // Sample pixel darkness on offscreen track bitmap (uses calibrated optical sensitivity threshold)
  const sensorAnalogRef = useRef<number[]>(Array(hardwareConfig.sensorCount).fill(3800));
  const sampleSensorsAtPose = useCallback(
    (rx: number, ry: number, rTheta: number, lineColor: 'HITAM' | 'PUTIH'): boolean[] => {
      const img = trackImageDataRef.current;
      const count = hardwareConfig.sensorCount;
      const results: boolean[] = Array(count).fill(false);
      const analogVals: number[] = Array(count).fill(3800);
      if (!img) return results;

      const rScale = (hardwareConfig.robotScale || 1.0) * 1.18;
      const sensorWingWidth =
        count === 2 ? 16 : count === 4 ? 24 : Math.max(33, Math.min(44, 24 + count * 1.6));
      const sSpan = count === 2 ? 16 : count === 4 ? 30 : (sensorWingWidth - 5) * 2;
      const lumaThreshold = Math.round((sensorSensitivity / 100) * 230);

      const cosT = Math.cos(rTheta);
      const sinT = Math.sin(rTheta);

      for (let i = 0; i < count; i++) {
        const frac = count <= 1 ? 0 : i / (count - 1) - 0.5;
        const ly = frac * sSpan;
        const lx = 35 - Math.abs(frac) * 5;
        const sx = Math.round(rx + (lx * cosT - ly * sinT) * rScale);
        const sy = Math.round(ry + (lx * sinT + ly * cosT) * rScale);

        if (sx >= 0 && sx < TRACK_W && sy >= 0 && sy < TRACK_H) {
          const idx = (sy * TRACK_W + sx) * 4;
          const r = img.data[idx];
          const g = img.data[idx + 1];
          const b = img.data[idx + 2];
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          // 12-bit optical ADC reading (0 = deep black, 4095 = pure white)
          analogVals[i] = Math.round((luma / 255) * 4095);
          const isDark = luma < lumaThreshold;
          results[i] = lineColor === 'HITAM' ? isDark : !isDark;
        }
      }
      sensorAnalogRef.current = analogVals;
      return results;
    },
    [hardwareConfig.sensorCount, hardwareConfig.robotScale, sensorSensitivity]
  );

  // Upload PDF or Image Track handler (renders via pdf.js CDN or fallback vector/image parser)
  const handleUploadTrackFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    try {
      const offCanvas = document.createElement('canvas');
      offCanvas.width = TRACK_W;
      offCanvas.height = TRACK_H;
      const ctx = offCanvas.getContext('2d');
      if (!ctx) return;

      if (file.type.startsWith('image/')) {
        const bitmap = await createImageBitmap(file);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, TRACK_W, TRACK_H);
        ctx.drawImage(bitmap, 0, 0, TRACK_W, TRACK_H);
      } else {
        // Load PDF using pdf.js from CDN if available, else parse stream commands
        const arrayBuf = await file.arrayBuffer();
        let renderedViaPdfJs = false;
        try {
          if (!(window as any).pdfjsLib) {
            await new Promise<void>((resolve, reject) => {
              const sc = document.createElement('script');
              sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
              sc.onload = () => resolve();
              sc.onerror = () => reject(new Error('CDN offline'));
              document.head.appendChild(sc);
            });
          }
          const pdfjsLib = (window as any).pdfjsLib;
          if (pdfjsLib) {
            pdfjsLib.GlobalWorkerOptions.workerSrc =
              'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
            const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuf }).promise;
            const page = await pdfDoc.getPage(1);
            const vp = page.getViewport({ scale: 2.0 });
            const tempCanvas = document.createElement('canvas');
            tempCanvas.width = vp.width;
            tempCanvas.height = vp.height;
            await page.render({ canvasContext: tempCanvas.getContext('2d')!, viewport: vp }).promise;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, TRACK_W, TRACK_H);
            ctx.drawImage(tempCanvas, 0, 0, TRACK_W, TRACK_H);
            renderedViaPdfJs = true;
          }
        } catch (_) {}

        if (!renderedViaPdfJs) {
          // Offline fallback vector stream interpreter for standard PDF tracks
          const text = new TextDecoder('latin1').decode(new Uint8Array(arrayBuf));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, TRACK_W, TRACK_H);
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 18;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const streamMatch = text.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
          if (streamMatch) {
            const lines = streamMatch[1].split('\n');
            ctx.beginPath();
            for (const ln of lines) {
              const parts = ln.trim().split(/\s+/);
              const cmd = parts[parts.length - 1];
              if (cmd === 'm' && parts.length >= 3) {
                ctx.moveTo(parseFloat(parts[0]), TRACK_H - parseFloat(parts[1]));
              } else if (cmd === 'l' && parts.length >= 3) {
                ctx.lineTo(parseFloat(parts[0]), TRACK_H - parseFloat(parts[1]));
              } else if (cmd === 'S') {
                ctx.stroke();
                ctx.beginPath();
              }
            }
          }
        }
      }

      const newId = `pdf_${Date.now()}`;
      const newTrack: TrackPreset = {
        id: newId,
        name: `📄 ${file.name.replace(/\.pdf$/i, '')}`,
        type: 'custom_pdf',
        customCanvas: offCanvas,
      };
      setTracks((prev) => [...prev, newTrack]);
      setSelectedTrackId(newId);
    } catch (err) {
      console.error('Gagal memuat file arena PDF:', err);
    }
  };

  // Jump to or save a Checkpoint (ST, CP1..CP9) like Ichibot Simulator
  const handleJumpToCheckpoint = useCallback(
    (cpId: number) => {
      if (isRunning) return;
      setActiveCheckpoint(cpId);
      if (cpId === 0) {
        setStartStep(null);
        resetRobotToStart(startPos.x, startPos.y, initialHeadingDeg);
        return;
      }
      const cp = checkpoints[cpId];
      if (cp && cp.saved) {
        if (cp.stepIndex !== null && steps.some((st) => st.index === cp.stepIndex)) {
          setStartStep(cp.stepIndex);
        }
        resetRobotToStart(cp.x, cp.y, cp.deg);
      } else {
        // Save current robot pose to this unassigned CP slot
        const deg = Math.round((simStateRef.current.theta * 180) / Math.PI);
        setCheckpoints((prev) => ({
          ...prev,
          [cpId]: {
            x: Math.round(simStateRef.current.x),
            y: Math.round(simStateRef.current.y),
            deg,
            stepIndex: chosenStep,
            saved: true,
          },
        }));
      }
    },
    [isRunning, startPos.x, startPos.y, initialHeadingDeg, checkpoints, steps, chosenStep, resetRobotToStart]
  );

  const handleSaveCurrentToCheckpoint = useCallback(() => {
    const targetCp = activeCheckpoint >= 1 && activeCheckpoint <= 9 ? activeCheckpoint : 1;
    const deg = Math.round((simStateRef.current.theta * 180) / Math.PI);
    setCheckpoints((prev) => ({
      ...prev,
      [targetCp]: {
        x: Math.round(simStateRef.current.x),
        y: Math.round(simStateRef.current.y),
        deg,
        stepIndex: chosenStep,
        saved: true,
      },
    }));
    setActiveCheckpoint(targetCp);
    setExecStatus((prev) => ({
      ...prev,
      message: `📍 Posisi robot & langkah disimpan ke CP${targetCp} (${Math.round(simStateRef.current.x)}, ${Math.round(simStateRef.current.y)}, ${deg}°)`,
    }));
  }, [activeCheckpoint, chosenStep]);

  // Free Move keyboard control (Arrow keys + Shift for fine precision when simulation is not running)
  useEffect(() => {
    if (!freeMoveMode || isRunning) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const stepPx = e.shiftKey ? 3 : 12;
      const stepRad = ((e.shiftKey ? 3 : 10) * Math.PI) / 180;
      const s = simStateRef.current;
      let handled = false;
      if (e.key === 'ArrowUp') {
        s.x = Math.max(35, Math.min(TRACK_W - 35, s.x + Math.cos(s.theta) * stepPx));
        s.y = Math.max(35, Math.min(TRACK_H - 35, s.y + Math.sin(s.theta) * stepPx));
        handled = true;
      } else if (e.key === 'ArrowDown') {
        s.x = Math.max(35, Math.min(TRACK_W - 35, s.x - Math.cos(s.theta) * stepPx));
        s.y = Math.max(35, Math.min(TRACK_H - 35, s.y - Math.sin(s.theta) * stepPx));
        handled = true;
      } else if (e.key === 'ArrowLeft') {
        s.theta -= stepRad;
        handled = true;
      } else if (e.key === 'ArrowRight') {
        s.theta += stepRad;
        handled = true;
      }
      if (handled) {
        e.preventDefault();
        setRobotPose({ x: s.x, y: s.y, theta: s.theta });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [freeMoveMode, isRunning]);

  // Geleng (Check Sensor) oscillation animation when paused
  useEffect(() => {
    if (!isGelengActive || isRunning) return;
    const baseTheta = simStateRef.current.theta;
    const startT = performance.now();
    let timer = 0;
    const animateGeleng = (now: number) => {
      const elapsed = (now - startT) / 1000;
      if (elapsed > 2.4) {
        simStateRef.current.theta = baseTheta;
        setRobotPose((p) => ({ ...p, theta: baseTheta }));
        setIsGelengActive(false);
        return;
      }
      const offset = Math.sin(elapsed * Math.PI * 3.5) * ((28 * Math.PI) / 180);
      simStateRef.current.theta = baseTheta + offset;
      setRobotPose((p) => ({ ...p, theta: baseTheta + offset }));
      timer = requestAnimationFrame(animateGeleng);
    };
    timer = requestAnimationFrame(animateGeleng);
    return () => {
      cancelAnimationFrame(timer);
      simStateRef.current.theta = baseTheta;
    };
  }, [isGelengActive, isRunning]);

  // Reset simulation state when isRunning transitions from false -> true
  useEffect(() => {
    if (isRunning) {
      setIsGelengActive(false);
      setIsPaused(false);
      const cp = activeCheckpoint >= 1 ? checkpoints[activeCheckpoint] : null;
      const spawnX = cp?.saved ? cp.x : startPos.x;
      const spawnY = cp?.saved ? cp.y : startPos.y;
      const spawnDeg = cp?.saved ? cp.deg : initialHeadingDeg;
      const rad = (spawnDeg * Math.PI) / 180;
      const cursor = chosenStep === null ? 0 : (currentPlan?.items.findIndex(item => item.type === 'step' && item.index === chosenStep) ?? 0);
      simStateRef.current = {
        x: spawnX,
        y: spawnY,
        theta: rad,
        elapsedMs: 0,
        encL: 0,
        encR: 0,
        itemCursor: Math.max(0, cursor),
        subStage: 'WAIT_TRIGGER',
        stageStartMs: 0,
        stageStartEncL: 0,
        stageStartEncR: 0,
        pidIntegral: 0,
        pidLastErr: 0,
        pidLastUpdateMs: -Infinity,
        pidCorrection: 0,
        wheelAngle: 0,
        finished: false,
      };
      trailRef.current = [{ x: spawnX, y: spawnY }];
      stepMarkersRef.current = [{ x: spawnX, y: spawnY, stepIndex: chosenStep ?? 0, action: 'START' }];
      setPlacementTool('none');
      setShowPdfModal(false);
      setExecStatus({ stepIndex: null, stage: 'READY', message: 'Simulasi berjalan', stoppedByInterrupt: false });
      setSimElapsedSec(0);
      setEncoderLeft(0);
      setEncoderRight(0);
      setLiveSpeeds({ l: 0, r: 0 });
    } else {
      setIsPaused(false);
      if (resetStartOnStop) {
        const cp = activeCheckpoint >= 1 ? checkpoints[activeCheckpoint] : null;
        const rx = cp?.saved ? cp.x : startPos.x;
        const ry = cp?.saved ? cp.y : startPos.y;
        const rdeg = cp?.saved ? cp.deg : initialHeadingDeg;
        resetRobotToStart(rx, ry, rdeg);
      }
      onHighlightChange?.({
        running: false,
        planId: null,
        stepIndex: null,
        stage: null,
        blockId: null,
      });
    }
  }, [isRunning]);

  // Main Simulation Physics + Step Index Execution + 3D Renderer Loop
  useEffect(() => {
    let rafId: number;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dtMs = Math.min(40, Math.max(4, now - lastTime)) * playbackRate;
      lastTime = now;

      const s = simStateRef.current;

      if (isRunning && !isPaused && !s.finished && currentPlan && currentPlan.items.length > 0) {
        const items = currentPlan.items;
        const currentItem = items[s.itemCursor];

        if (!currentItem) {
          s.finished = true;
          setLiveSpeeds({ l: 0, r: 0 });
          setExecStatus({
            stepIndex: null,
            stage: 'FINISHED',
            message: `Plan ${currentPlan.planId} selesai (${(s.elapsedMs / 1000).toFixed(2)}s)`,
            stoppedByInterrupt: false,
          });
          onHighlightChange?.({
            running: false,
            planId: currentPlan.planId,
            stepIndex: null,
            stage: 'FINISHED',
            blockId: null,
          });
        } else if (currentItem.type === 'stop_here') {
          // Direct stop_here item reached
          s.finished = true;
          setLiveSpeeds({ l: 0, r: 0 });
          setExecStatus({
            stepIndex: s.itemCursor,
            stage: 'STOPPED',
            message: `Stop disini (${currentItem.stage})`,
            stoppedByInterrupt: true,
          });
          onHighlightChange?.({
            running: true,
            planId: currentPlan.planId,
            stepIndex: null,
            stage: 'STOPPED',
            blockId: currentItem.blockId || null,
            stoppedByInterrupt: true,
          });
        } else {
          // Execute RobotPlanStep
          const step: RobotPlanStep = currentItem;
          const nextItem = items[s.itemCursor + 1];
          const hasStopAfterAction =
            nextItem?.type === 'stop_here' && nextItem.stage === 'ACTION';
          const hasStopAfterSpeedA =
            nextItem?.type === 'stop_here' && nextItem.stage === 'SPEED_A';

          const sensors = sampleSensorsAtPose(s.x, s.y, s.theta, step.lineColor);
          setSensorReadings(previous =>
            previous.length === sensors.length && previous.every((value, index) => value === sensors[index])
              ? previous : sensors
          );

          let cmdSpeedL = 0;
          let cmdSpeedR = 0;

          // Calculate PID steering correction if PID 1..5 is selected
          const computePidCorrection = (): number => {
            if (step.pidId < 1 || step.pidId > 5) return 0;
            const pid = hardwareConfig.pids[step.pidId - 1];
            if (!pid) return 0;
            if (s.elapsedMs - s.pidLastUpdateMs < pid.dt) return s.pidCorrection;
            s.pidLastUpdateMs = s.elapsedMs;

            let weightedSum = 0;
            let activeCount = 0;
            const half = ( sensors.length - 1 ) / 2;
            for (let i = 0; i < sensors.length; i++) {
              if (sensors[i]) {
                weightedSum += i - half;
                activeCount++;
              }
            }
            const err = activeCount > 0 ? weightedSum / activeCount : s.pidLastErr * 0.9;
            const dt = pid.dt / 1000;
            s.pidIntegral = Math.max(-30, Math.min(30, s.pidIntegral + err * dt));
            const deriv = (err - s.pidLastErr) / Math.max(0.005, dt);
            s.pidLastErr = err;
            s.pidCorrection = pid.kp * err + pid.ki * s.pidIntegral + pid.kd * deriv * 0.08;
            return s.pidCorrection;
          };

          const hasDurationElapsed = (targetVal: number, unit: 'ms' | 'enc_l' | 'enc_r'): boolean => {
            if (targetVal <= 0) return true;
            if (hardwareConfig.hasEncoder && unit === 'enc_l') {
              return Math.abs(s.encL - s.stageStartEncL) >= targetVal;
            }
            if (hardwareConfig.hasEncoder && unit === 'enc_r') {
              return Math.abs(s.encR - s.stageStartEncR) >= targetVal;
            }
            return s.elapsedMs - s.stageStartMs >= targetVal;
          };

          // ── 1. EVALUASI SENSOR TERLEBIH DAHULU: Apakah sensor (...) terdeteksi? ──
          if (s.subStage === 'WAIT_TRIGGER') {
            if (step.triggerMode === 'MOTION') {
              // Motion tanpa sensor: Langsung lanjut mengeksekusi aksi pada index
              s.subStage = 'ACTION';
              s.stageStartMs = s.elapsedMs;
              s.stageStartEncL = s.encL;
              s.stageStartEncR = s.encR;
            } else {
              // Evaluasi kecocokan sensor terlebih dahulu sebelum melakukan aksi apapun
              const patternMatched =
                evaluateSensorPatternMatch(
                  sensors,
                  normalizeSensorPattern(step.sensorPattern, hardwareConfig.sensorCount),
                  step.logicOp
                );

              if (patternMatched) {
                // JIKA SENSOR TERDETEKSI -> Langsung jalankan Aksi pada index!
                s.subStage = 'ACTION';
                s.stageStartMs = s.elapsedMs;
                s.stageStartEncL = s.encL;
                s.stageStartEncR = s.encR;
              } else {
                // JIKA BELUM TERDETEKSI:
                // Robot membaca sensor terlebih dahulu (BUKAN menjalankan aksi).
                // Hanya bergerak menelusuri garis jika user menentukan speedA > 0. Jika speedA === 0, robot diam menunggu sensor.
                const cruiseSpeed = step.speedA > 0 ? step.speedA : 0;
                if (cruiseSpeed > 0) {
                  const pidCorr = computePidCorrection();
                  cmdSpeedL = Math.max(-255, Math.min(255, cruiseSpeed + pidCorr));
                  cmdSpeedR = Math.max(-255, Math.min(255, cruiseSpeed - pidCorr));
                } else {
                  cmdSpeedL = 0;
                  cmdSpeedR = 0;
                }

                setExecStatus({
                  stepIndex: step.index,
                  stage: 'WAIT_TRIGGER',
                  message: `🔍 Index #${step.index} [MEMBACA SENSOR: ${step.sensorPattern}] · Menunggu Terdeteksi`,
                  stoppedByInterrupt: false,
                });
              }
            }
          }

          // ── 2. AKSI PADA INDEX (HANYA DIEKSEKUSI JIKA SENSOR SUDAH TERDETEKSI ATAU MOTION) ──
          if (s.subStage === 'ACTION') {
            const trigVal = step.action === 'PAUSE' && step.triggerValue <= 0 ? 100 : step.triggerValue;
            setExecStatus({
              stepIndex: step.index,
              stage: 'ACTION',
              message: `▶ Index #${step.index} [AKSI: ${step.action} ${trigVal} ${step.triggerUnit.toUpperCase()}] · Speed L:${step.speedL} R:${step.speedR}`,
              stoppedByInterrupt: false,
            });

            const direction = getRobotActionSpeeds(step);
            cmdSpeedL = direction.left;
            cmdSpeedR = direction.right;

            // Cek apakah aksi sudah selesai sesuai durasi / encoder yang ditentukan
            const actionDone = hasDurationElapsed(trigVal, step.action === 'PAUSE' ? 'ms' : step.triggerUnit);

            if (actionDone) {
              cmdSpeedL = 0;
              cmdSpeedR = 0;
              // Aksi pada index selesai -> Lanjut ke tahap Pengereman
              s.subStage = 'BRAKE';
              s.stageStartMs = s.elapsedMs;
              s.stageStartEncL = s.encL;
              s.stageStartEncR = s.encR;
            }
          } else if (s.subStage === 'BRAKE') {
            // ── 3. PENGEREMAN ──
            const brakeMs = step.brake;
            const direction = getRobotActionSpeeds(step);
            if (!hasDurationElapsed(brakeMs, 'ms')) {
              cmdSpeedL = Math.trunc(-direction.left / 2);
              cmdSpeedR = Math.trunc(-direction.right / 2);
            }

            setExecStatus({
              stepIndex: step.index,
              stage: 'BRAKE',
              message: `🛑 Index #${step.index} [PENGEREMAN: ${brakeMs}ms]`,
              stoppedByInterrupt: false,
            });

            if (s.elapsedMs - s.stageStartMs >= brakeMs) {
              if (hasStopAfterAction) {
                s.finished = true;
                setLiveSpeeds({ l: 0, r: 0 });
                setExecStatus({
                  stepIndex: step.index,
                  stage: 'STOPPED (ACTION)',
                  message: `🛑 Diinterupsi pada Index #${step.index} (Tahap Action)`,
                  stoppedByInterrupt: true,
                });
                onHighlightChange?.({
                  running: true,
                  planId: currentPlan.planId,
                  stepIndex: step.index,
                  stage: 'STOPPED',
                  blockId: nextItem?.blockId || step.blockId || null,
                  stoppedByInterrupt: true,
                });
              } else {
                // Pengereman selesai -> Lanjut ke tahap menjalankan Speed A (mengikuti garis)
                s.subStage = 'SPEED_A';
                s.stageStartMs = s.elapsedMs;
                s.stageStartEncL = s.encL;
                s.stageStartEncR = s.encR;
              }
            }
          } else if (s.subStage === 'SPEED_A') {
            // ── 4. MENJALANKAN SPEED A MENGIKUTI GARIS SELAMA WAKTU/ENCODER YANG DITENTUKAN ──
            setExecStatus({
              stepIndex: step.index,
              stage: 'SPEED_A',
              message: `⚡ Index #${step.index} [SPEED A: ${step.speedA}] · Mengikuti Garis · Timer ${step.timerValue} ${step.timerUnit.toUpperCase()}`,
              stoppedByInterrupt: false,
            });

            // Selalu mengikuti garis menggunakan kontrol PID saat Speed A
            if (!hasDurationElapsed(step.timerValue, step.timerUnit) && step.speedA !== 0) {
              const pidCorr = computePidCorrection();
              cmdSpeedL = Math.max(-255, Math.min(255, step.speedA + pidCorr));
              cmdSpeedR = Math.max(-255, Math.min(255, step.speedA - pidCorr));
            }

            if (hasDurationElapsed(step.timerValue, step.timerUnit)) {
              if (hasStopAfterSpeedA) {
                s.finished = true;
                setLiveSpeeds({ l: 0, r: 0 });
                setExecStatus({
                  stepIndex: step.index,
                  stage: 'STOPPED (SPEED A)',
                  message: `🛑 Diinterupsi pada Index #${step.index} (Tahap Speed A)`,
                  stoppedByInterrupt: true,
                });
                onHighlightChange?.({
                  running: true,
                  planId: currentPlan.planId,
                  stepIndex: step.index,
                  stage: 'STOPPED',
                  blockId: nextItem?.blockId || step.blockId || null,
                  stoppedByInterrupt: true,
                });
              } else {
                // ── 5. BERPINDAH KE INDEX BERIKUTNYA ──
                s.itemCursor += 1;
                s.subStage = 'WAIT_TRIGGER';
                s.stageStartMs = s.elapsedMs;
                s.stageStartEncL = s.encL;
                s.stageStartEncR = s.encR;
                const nextStepItem = items[s.itemCursor];
                if (nextStepItem && nextStepItem.type === 'step') {
                  stepMarkersRef.current.push({
                    x: s.x,
                    y: s.y,
                    stepIndex: nextStepItem.index,
                    action: nextStepItem.action,
                  });
                }
              }
            }
          }

          // Broadcast live running block highlight to Blockly
          if (!s.finished) {
            onHighlightChange?.({
              running: true,
              planId: currentPlan.planId,
              stepIndex: step.index,
              stage: s.subStage === 'SPEED_A' ? 'SPEED_A' : s.subStage === 'BRAKE' ? 'BRAKE' : s.subStage === 'ACTION' ? 'ACTION' : 'SENSOR',
              blockId: step.blockId || null,
            });
          }

          // Differential drive kinematics calibrated to Motor RPM & Wheel Diameter
          // v_max (px/s) proportional to RPM * wheelDiameterMm
          const rpmScale = (hardwareConfig.motorRpm / 300) * (hardwareConfig.wheelDiameterMm / 34);
          const maxPxPerSec = 175 * rpmScale;
          const vL = (cmdSpeedL / 255) * maxPxPerSec;
          const vR = (cmdSpeedR / 255) * maxPxPerSec;
          const dtSec = dtMs / 1000;

          const vLinear = (vL + vR) / 2;
          const wheelBasePx = 42 * (hardwareConfig.robotScale || 1.0);
          const omega = (vL - vR) / wheelBasePx;

          s.x = Math.max(35, Math.min(TRACK_W - 35, s.x + vLinear * Math.cos(s.theta) * dtSec));
          s.y = Math.max(35, Math.min(TRACK_H - 35, s.y + vLinear * Math.sin(s.theta) * dtSec));
          s.theta += omega * dtSec;
          s.elapsedMs += dtMs;
          s.wheelAngle += (vLinear * dtSec) * 0.15;

          // Update wheel encoders based on RPM & PPR
          const revsPerSecL = (Math.abs(cmdSpeedL) / 255) * (hardwareConfig.motorRpm / 60);
          const revsPerSecR = (Math.abs(cmdSpeedR) / 255) * (hardwareConfig.motorRpm / 60);
          s.encL += revsPerSecL * hardwareConfig.encoderPpr * dtSec;
          s.encR += revsPerSecR * hardwareConfig.encoderPpr * dtSec;

          // Ultrasonic distance to arena walls
          const distToWallX = Math.cos(s.theta) > 0 ? (TRACK_W - s.x) / Math.cos(s.theta) : -s.x / Math.cos(s.theta);
          const distToWallY = Math.sin(s.theta) > 0 ? (TRACK_H - s.y) / Math.sin(s.theta) : -s.y / Math.sin(s.theta);
          const minWallPx = Math.max(5, Math.min(Math.abs(distToWallX), Math.abs(distToWallY)));
          setUltrasonicCm(Math.min(400, Math.round(minWallPx * 0.25)));

          // Trail recording
          const lastPt = trailRef.current[trailRef.current.length - 1];
          if (!lastPt || Math.hypot(s.x - lastPt.x, s.y - lastPt.y) > 6) {
            trailRef.current.push({ x: s.x, y: s.y });
            if (trailRef.current.length > 500) trailRef.current.shift();
          }

          // Check auto-finish proximity
          if (autoFinish && Math.hypot(s.x - finishPos.x, s.y - finishPos.y) < 38) {
            s.finished = true;
            if (chosenStep === null) {
              setResults(previous => [
                { trackId: selectedTrackId, planId: currentPlan.planId, seconds: s.elapsedMs / 1000 },
                ...previous.slice(0, 29),
              ]);
            }
            setExecStatus({
              stepIndex: step.index,
              stage: 'FINISH',
              message: `Finis tercapai · ${(s.elapsedMs / 1000).toFixed(2)}s`,
              stoppedByInterrupt: false,
            });
          }

          setRobotPose({ x: s.x, y: s.y, theta: s.theta });
          setSimElapsedSec(s.elapsedMs / 1000);
          setEncoderLeft(Math.round(s.encL));
          setEncoderRight(Math.round(s.encR));
          setLiveSpeeds(s.finished ? { l: 0, r: 0 } : { l: Math.round(cmdSpeedL), r: Math.round(cmdSpeedR) });
          setSensorAnalog(sensorAnalogRef.current);
        }
      } else if (!isRunning) {
        // Sample sensors passively when idle so LEDs & calibration bars react live
        const passiveSensors = sampleSensorsAtPose(s.x, s.y, s.theta, 'HITAM');
        setSensorReadings(previous =>
          previous.length === passiveSensors.length && previous.every((value, index) => value === passiveSensors[index])
            ? previous : passiveSensors
        );
        const nextAnalog = sensorAnalogRef.current;
        setSensorAnalog(prev =>
          prev.length === nextAnalog.length && prev.every((v, i) => Math.abs(v - nextAnalog[i]) < 40)
            ? prev
            : nextAnalog
        );
      }

      // Render the final frame and let the workspace release its running state.
      renderArenaViewport();
      if (isRunning && s.finished && onRunComplete) {
        onRunComplete();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    const renderArenaViewport = () => {
      const canvas = viewportCanvasRef.current;
      const trackSurface = trackSurfaceCanvasRef.current;
      if (!canvas || !trackSurface) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        const targetW = Math.round(rect.width);
        const targetH = Math.round(rect.height);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cw = canvas.width;
      const ch = canvas.height;
      const s = simStateRef.current;
      const rScale = (hardwareConfig.robotScale || 1.0) * 1.18;
      const isPerspCam = cameraMode === 'chase_cam' || cameraMode === 'pov_cam';

      // Smoothly update chase/robot camera tracker (snap on reset/teleport, silky lerp during motion)
      const sc = smoothCamRef.current;
      const jumpDist = Math.hypot(s.x - sc.x, s.y - sc.y);
      if (!sc.initialized || jumpDist > 120) {
        sc.x = s.x;
        sc.y = s.y;
        sc.theta = s.theta;
        sc.initialized = true;
      } else {
        const posAlpha = cameraMode === 'pov_cam' ? 0.48 : 0.18;
        const rotAlpha = cameraMode === 'pov_cam' ? 0.36 : 0.13;
        sc.x += (s.x - sc.x) * posAlpha;
        sc.y += (s.y - sc.y) * posAlpha;
        let dTheta = s.theta - sc.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;
        sc.theta += dTheta * rotAlpha;
      }

      // Build exact orthonormal 3D perspective camera basis (R = right, U = up, F = forward)
      interface PerspCam {
        cx: number;
        cy: number;
        cz: number;
        Fx: number;
        Fy: number;
        Fz: number;
        Rx: number;
        Ry: number;
        Rz: number;
        Ux: number;
        Uy: number;
        Uz: number;
        focal: number;
        cyScreen: number;
        nearPlane: number;
        horizonY: number;
      }

      let perspCam: PerspCam | null = null;
      if (isPerspCam) {
        const clampedFov = Math.max(58, Math.min(125, chaseFovDeg));
        const focal = (cw * 0.5) / Math.tan(((clampedFov * Math.PI) / 180) * 0.5);
        if (cameraMode === 'pov_cam') {
          // Onboard / Over-Nose Kamera Robot: mounted behind OLED looking forward over sensor wing
          const hHeading = sc.theta + chaseYawOffset * 0.35;
          const hCos = Math.cos(hHeading);
          const hSin = Math.sin(hHeading);
          const povTiltDeg = Math.max(60, Math.min(82, 78 + (chaseTiltDeg - 45) * 0.25));
          const povTilt = (povTiltDeg * Math.PI) / 180;
          const sinT = Math.sin(povTilt);
          const cosT = Math.cos(povTilt);
          const zoomNorm = Math.max(0.7, Math.min(1.55, chaseZoom / 2.5));
          const camBack = (74 / zoomNorm) * rScale;
          const camHeight = (46 / Math.sqrt(zoomNorm)) * rScale;
          const cyScreen = ch * 0.44;
          const horizonY = cyScreen - (cosT / Math.max(0.05, sinT)) * focal;
          perspCam = {
            cx: sc.x - hCos * camBack,
            cy: sc.y - hSin * camBack,
            cz: camHeight,
            Fx: hCos * sinT,
            Fy: hSin * sinT,
            Fz: -cosT,
            Rx: -hSin,
            Ry: hCos,
            Rz: 0,
            Ux: hCos * cosT,
            Uy: hSin * cosT,
            Uz: sinT,
            focal,
            cyScreen,
            nearPlane: 10,
            horizonY,
          };
        } else {
          // IDLINEBOT-style 3D Chase Cam (default 2.5x · 45° · 100°)
          const hHeading = chaseFollowHeading ? sc.theta + chaseYawOffset : -Math.PI / 2 + chaseYawOffset;
          const hCos = Math.cos(hHeading);
          const hSin = Math.sin(hHeading);
          const tiltRad = (Math.max(8, Math.min(76, chaseTiltDeg)) * Math.PI) / 180;
          const sinT = Math.sin(tiltRad);
          const cosT = Math.cos(tiltRad);
          const lookAhead = chaseFollowHeading ? 18 * rScale : 0;
          const tx = sc.x + Math.cos(sc.theta) * lookAhead;
          const ty = sc.y + Math.sin(sc.theta) * lookAhead;
          const tz = 6 * rScale;
          const dist = 420 / Math.max(0.65, chaseZoom);
          const cyScreen = ch * 0.52;
          const horizonY = cyScreen - (cosT / Math.max(0.05, sinT)) * focal;
          perspCam = {
            cx: tx - hCos * dist * sinT,
            cy: ty - hSin * dist * sinT,
            cz: tz + dist * cosT,
            Fx: hCos * sinT,
            Fy: hSin * sinT,
            Fz: -cosT,
            Rx: -hSin,
            Ry: hCos,
            Rz: 0,
            Ux: hCos * cosT,
            Uy: hSin * cosT,
            Uz: sinT,
            focal,
            cyScreen,
            nearPlane: 12,
            horizonY,
          };
        }
      }

      // Transform a 3D world point into perspective camera space
      const toCamSpace = (cam: PerspCam, wx: number, wy: number, wz: number) => {
        const dx = wx - cam.cx;
        const dy = wy - cam.cy;
        const dz = wz - cam.cz;
        return {
          x: dx * cam.Rx + dy * cam.Ry + dz * cam.Rz,
          y: dx * cam.Ux + dy * cam.Uy + dz * cam.Uz,
          z: dx * cam.Fx + dy * cam.Fy + dz * cam.Fz,
        };
      };

      const projectCamPoint = (cam: PerspCam, cxp: number, cyp: number, czp: number) => {
        const zSafe = Math.max(cam.nearPlane, czp);
        const scale = cam.focal / zSafe;
        return {
          sx: cw * 0.5 + cxp * scale,
          sy: cam.cyScreen - cyp * scale,
          scale,
          camZ: czp,
        };
      };

      // Background adapting to Light / Dark theme & Studio Horizon for Chase / Robot Cam
      if (perspCam) {
        const hy = Math.max(0, Math.min(ch, perspCam.horizonY));
        if (hy > 0) {
          const skyGrad = ctx.createLinearGradient(0, 0, 0, hy);
          if (isLight) {
            skyGrad.addColorStop(0, '#dfe7f1');
            skyGrad.addColorStop(1, '#eef2f7');
          } else {
            skyGrad.addColorStop(0, '#070c17');
            skyGrad.addColorStop(1, '#111a2c');
          }
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, cw, hy + 2);
        }
        const floorGrad = ctx.createLinearGradient(0, hy, 0, ch);
        if (isLight) {
          floorGrad.addColorStop(0, '#e8edf4');
          floorGrad.addColorStop(1, '#f1f5f9');
        } else {
          floorGrad.addColorStop(0, '#0d1424');
          floorGrad.addColorStop(1, '#090e1a');
        }
        ctx.fillStyle = floorGrad;
        ctx.fillRect(0, hy, cw, ch - hy);
      } else {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
        if (isLight) {
          bgGrad.addColorStop(0, '#e8eef6');
          bgGrad.addColorStop(1, '#eef2f6');
        } else {
          bgGrad.addColorStop(0, '#08101e');
          bgGrad.addColorStop(1, '#050912');
        }
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, cw, ch);
      }

      // Project 3D world point (wx in 0..TRACK_W, wy in 0..TRACK_H, wz height) to 2D screen
      const project3D = (wx: number, wy: number, wz = 0): { sx: number; sy: number; scale: number } => {
        if (cameraMode === '2d_top') {
          const fitScale = Math.min((cw - 60) / TRACK_W, (ch - 60) / TRACK_H) * camZoom;
          return {
            sx: cw / 2 + (wx - TRACK_W / 2) * fitScale,
            sy: ch / 2 + (wy - TRACK_H / 2) * fitScale - wz * fitScale,
            scale: fitScale,
          };
        }

        if (perspCam) {
          const cp = toCamSpace(perspCam, wx, wy, wz);
          const p = projectCamPoint(perspCam, cp.x, cp.y, cp.z);
          return { sx: p.sx, sy: p.sy, scale: p.scale };
        }

        // Default: 3D Axonometric Orbit (matches affine floor surface 100% pixel-for-pixel)
        const cx = wx - TRACK_W / 2;
        const cy = wy - TRACK_H / 2;
        const cosY = Math.cos(camYaw);
        const sinY = Math.sin(camYaw);
        const rx = cx * cosY - cy * sinY;
        const ry = cx * sinY + cy * cosY;

        const baseScale = Math.min(cw / 1420, ch / 860) * camZoom;
        const sx = cw * 0.50 + rx * baseScale;
        const sy = ch * 0.50 + ry * Math.cos(camPitch) * baseScale - wz * baseScale;
        return { sx, sy, scale: baseScale };
      };

      if (perspCam) {
        const cam = perspCam;

        // Helper: draw near-plane clipped 3D world line segment
        const drawPerspSegment = (
          x1: number,
          y1: number,
          z1: number,
          x2: number,
          y2: number,
          z2: number
        ) => {
          const a = toCamSpace(cam, x1, y1, z1);
          const b = toCamSpace(cam, x2, y2, z2);
          if (a.z < cam.nearPlane && b.z < cam.nearPlane) return;
          let ax = a.x, ay = a.y, az = a.z;
          let bx = b.x, by = b.y, bz = b.z;
          if (az < cam.nearPlane) {
            const t = (cam.nearPlane - az) / (bz - az);
            ax += (bx - ax) * t;
            ay += (by - ay) * t;
            az = cam.nearPlane;
          } else if (bz < cam.nearPlane) {
            const t = (cam.nearPlane - bz) / (az - bz);
            bx += (ax - bx) * t;
            by += (ay - by) * t;
            bz = cam.nearPlane;
          }
          const pa = projectCamPoint(cam, ax, ay, az);
          const pb = projectCamPoint(cam, bx, by, bz);
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();
        };

        // 1. Clean Subtle Engineering Studio Floor Grid extending around the arena
        ctx.save();
        ctx.strokeStyle = isLight ? 'rgba(148, 163, 184, 0.24)' : 'rgba(51, 65, 85, 0.28)';
        ctx.lineWidth = 1;
        const gridMinX = -400;
        const gridMaxX = TRACK_W + 400;
        const gridMinY = -400;
        const gridMaxY = TRACK_H + 400;
        const gridStep = 100;
        for (let gx = gridMinX; gx <= gridMaxX; gx += gridStep) {
          drawPerspSegment(gx, gridMinY, 0, gx, gridMaxY, 0);
        }
        for (let gy = gridMinY; gy <= gridMaxY; gy += gridStep) {
          drawPerspSegment(gridMinX, gy, 0, gridMaxX, gy, 0);
        }
        ctx.restore();

        // 2. Perspective-Exact Subdivided Textured Track Surface (near-plane clipped triangles)
        type MeshVert = { cx: number; cy: number; cz: number; u: number; v: number };

        const drawTexturedTriangle = (
          p0: { sx: number; sy: number; u: number; v: number },
          p1: { sx: number; sy: number; u: number; v: number },
          p2: { sx: number; sy: number; u: number; v: number }
        ) => {
          // Quick viewport bounds cull
          const minX = Math.min(p0.sx, p1.sx, p2.sx);
          const maxX = Math.max(p0.sx, p1.sx, p2.sx);
          const minY = Math.min(p0.sy, p1.sy, p2.sy);
          const maxY = Math.max(p0.sy, p1.sy, p2.sy);
          if (maxX < -20 || minX > cw + 20 || maxY < -20 || minY > ch + 20) return;

          const du1 = p1.u - p0.u;
          const dv1 = p1.v - p0.v;
          const du2 = p2.u - p0.u;
          const dv2 = p2.v - p0.v;
          const det = du1 * dv2 - du2 * dv1;
          if (Math.abs(det) < 1e-6) return;

          const invDet = 1 / det;
          const dx1 = p1.sx - p0.sx;
          const dy1 = p1.sy - p0.sy;
          const dx2 = p2.sx - p0.sx;
          const dy2 = p2.sy - p0.sy;

          const a = (dx1 * dv2 - dx2 * dv1) * invDet;
          const b = (dy1 * dv2 - dy2 * dv1) * invDet;
          const c = (du1 * dx2 - du2 * dx1) * invDet;
          const d = (du1 * dy2 - du2 * dy1) * invDet;
          const e = p0.sx - a * p0.u - c * p0.v;
          const f = p0.sy - b * p0.u - d * p0.v;

          // Expand clip polygon by 0.65px from centroid to eliminate sub-pixel seams
          const mx = (p0.sx + p1.sx + p2.sx) / 3;
          const my = (p0.sy + p1.sy + p2.sy) / 3;
          const expand = (px: number, py: number) => {
            const vx = px - mx;
            const vy = py - my;
            const len = Math.hypot(vx, vy) || 1;
            return [px + (vx / len) * 0.65, py + (vy / len) * 0.65] as const;
          };
          const [e0x, e0y] = expand(p0.sx, p0.sy);
          const [e1x, e1y] = expand(p1.sx, p1.sy);
          const [e2x, e2y] = expand(p2.sx, p2.sy);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(e0x, e0y);
          ctx.lineTo(e1x, e1y);
          ctx.lineTo(e2x, e2y);
          ctx.closePath();
          ctx.clip();
          ctx.setTransform(a, b, c, d, e, f);
          ctx.drawImage(trackSurface, 0, 0);
          ctx.restore();
        };

        const renderTrackQuad = (u0: number, v0: number, u1: number, v1: number) => {
          const c0 = toCamSpace(cam, u0, v0, 0);
          const c1 = toCamSpace(cam, u1, v0, 0);
          const c2 = toCamSpace(cam, u1, v1, 0);
          const c3 = toCamSpace(cam, u0, v1, 0);

          const near = cam.nearPlane;
          if (c0.z < near && c1.z < near && c2.z < near && c3.z < near) return;

          if (c0.z >= near && c1.z >= near && c2.z >= near && c3.z >= near) {
            const p0 = projectCamPoint(cam, c0.x, c0.y, c0.z);
            const p1 = projectCamPoint(cam, c1.x, c1.y, c1.z);
            const p2 = projectCamPoint(cam, c2.x, c2.y, c2.z);
            const p3 = projectCamPoint(cam, c3.x, c3.y, c3.z);
            const minX = Math.min(p0.sx, p1.sx, p2.sx, p3.sx);
            const maxX = Math.max(p0.sx, p1.sx, p2.sx, p3.sx);
            const minY = Math.min(p0.sy, p1.sy, p2.sy, p3.sy);
            const maxY = Math.max(p0.sy, p1.sy, p2.sy, p3.sy);
            if (maxX < -30 || minX > cw + 30 || maxY < -30 || minY > ch + 30) return;

            drawTexturedTriangle(
              { sx: p0.sx, sy: p0.sy, u: u0, v: v0 },
              { sx: p1.sx, sy: p1.sy, u: u1, v: v0 },
              { sx: p2.sx, sy: p2.sy, u: u1, v: v1 }
            );
            drawTexturedTriangle(
              { sx: p0.sx, sy: p0.sy, u: u0, v: v0 },
              { sx: p2.sx, sy: p2.sy, u: u1, v: v1 },
              { sx: p3.sx, sy: p3.sy, u: u0, v: v1 }
            );
            return;
          }

          // Clip quad against nearPlane (Sutherland-Hodgman)
          const poly: MeshVert[] = [
            { cx: c0.x, cy: c0.y, cz: c0.z, u: u0, v: v0 },
            { cx: c1.x, cy: c1.y, cz: c1.z, u: u1, v: v0 },
            { cx: c2.x, cy: c2.y, cz: c2.z, u: u1, v: v1 },
            { cx: c3.x, cy: c3.y, cz: c3.z, u: u0, v: v1 },
          ];
          const clipped: MeshVert[] = [];
          for (let i = 0; i < poly.length; i++) {
            const cur = poly[i];
            const nxt = poly[(i + 1) % poly.length];
            const curIn = cur.cz >= near;
            const nxtIn = nxt.cz >= near;
            if (curIn) clipped.push(cur);
            if (curIn !== nxtIn) {
              const t = (near - cur.cz) / (nxt.cz - cur.cz);
              clipped.push({
                cx: cur.cx + (nxt.cx - cur.cx) * t,
                cy: cur.cy + (nxt.cy - cur.cy) * t,
                cz: near,
                u: cur.u + (nxt.u - cur.u) * t,
                v: cur.v + (nxt.v - cur.v) * t,
              });
            }
          }
          if (clipped.length < 3) return;
          const screenClipped = clipped.map((v) => {
            const p = projectCamPoint(cam, v.cx, v.cy, v.cz);
            return { sx: p.sx, sy: p.sy, u: v.u, v: v.v };
          });
          for (let k = 1; k < screenClipped.length - 1; k++) {
            drawTexturedTriangle(screenClipped[0], screenClipped[k], screenClipped[k + 1]);
          }
        };

        const meshCols = 24;
        const meshRows = 16;
        const cellW = TRACK_W / meshCols;
        const cellH = TRACK_H / meshRows;
        for (let r = 0; r < meshRows; r++) {
          const v0 = r * cellH;
          const v1 = v0 + cellH;
          for (let col = 0; col < meshCols; col++) {
            const u0 = col * cellW;
            const u1 = u0 + cellW;
            const midX = (u0 + u1) * 0.5;
            const midY = (v0 + v1) * 0.5;
            const nearRobot = Math.hypot(midX - s.x, midY - s.y) < (cameraMode === 'pov_cam' ? 280 : 190);
            if (nearRobot) {
              // Adaptive 2x2 subdivision near robot/camera for razor-sharp sub-pixel alignment
              const um = (u0 + u1) * 0.5;
              const vm = (v0 + v1) * 0.5;
              renderTrackQuad(u0, v0, um, vm);
              renderTrackQuad(um, v0, u1, vm);
              renderTrackQuad(u0, vm, um, v1);
              renderTrackQuad(um, vm, u1, v1);
            } else {
              renderTrackQuad(u0, v0, u1, v1);
            }
          }
        }

        // Crisp subtle arena mat perimeter line
        ctx.save();
        ctx.strokeStyle = isLight ? 'rgba(100, 116, 139, 0.45)' : 'rgba(100, 116, 139, 0.4)';
        ctx.lineWidth = 2;
        drawPerspSegment(0, 0, 0.3, TRACK_W, 0, 0.3);
        drawPerspSegment(TRACK_W, 0, 0.3, TRACK_W, TRACK_H, 0.3);
        drawPerspSegment(TRACK_W, TRACK_H, 0.3, 0, TRACK_H, 0.3);
        drawPerspSegment(0, TRACK_H, 0.3, 0, 0, 0.3);
        ctx.restore();

        // 3. Projected Floor Overlays (START, FINIS, Checkpoints, Trail, Ultrasonic)
        const drawFloorPolygon = (
          pts: Array<[number, number]>,
          fillStyle: string,
          strokeStyle?: string,
          lineWidth = 1.5
        ) => {
          const camPts = pts.map(([wx, wy]) => toCamSpace(cam, wx, wy, 0.4));
          if (camPts.some((p) => p.z < cam.nearPlane)) return;
          const sPts = camPts.map((p) => projectCamPoint(cam, p.x, p.y, p.z));
          ctx.beginPath();
          sPts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
          ctx.closePath();
          ctx.fillStyle = fillStyle;
          ctx.fill();
          if (strokeStyle) {
            ctx.strokeStyle = strokeStyle;
            ctx.lineWidth = lineWidth;
            ctx.stroke();
          }
        };

        // START zone (IDLINEBOT-style clean perpendicular start ticks + subtle pad)
        drawFloorPolygon(
          [
            [startPos.x - 32, startPos.y - 32],
            [startPos.x + 32, startPos.y - 32],
            [startPos.x + 32, startPos.y + 32],
            [startPos.x - 32, startPos.y + 32],
          ],
          'rgba(56, 189, 248, 0.14)',
          'rgba(2, 132, 199, 0.72)',
          1.8
        );
        const startC = toCamSpace(cam, startPos.x, startPos.y + 44, 0.5);
        if (startC.z >= cam.nearPlane) {
          const sp = projectCamPoint(cam, startC.x, startC.y, startC.z);
          ctx.fillStyle = isLight ? '#0369a1' : '#38bdf8';
          ctx.font = `700 ${Math.max(10, Math.min(16, Math.round(11 * sp.scale * 0.5)))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.fillText('START', sp.sx, sp.sy);
          ctx.textAlign = 'start';
        }

        // FINISH zone (crisp emerald ring)
        const finPts: Array<[number, number]> = [];
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          finPts.push([finishPos.x + Math.cos(a) * 34, finishPos.y + Math.sin(a) * 34]);
        }
        drawFloorPolygon(finPts, 'rgba(16, 185, 129, 0.18)', 'rgba(5, 150, 105, 0.85)', 2);
        const finC = toCamSpace(cam, finishPos.x, finishPos.y - 44, 0.5);
        if (finC.z >= cam.nearPlane) {
          const fp = projectCamPoint(cam, finC.x, finC.y, finC.z);
          ctx.fillStyle = isLight ? '#047857' : '#34d399';
          ctx.font = `700 ${Math.max(10, Math.min(16, Math.round(11 * fp.scale * 0.5)))}px ui-monospace, monospace`;
          ctx.textAlign = 'center';
          ctx.fillText('FINIS', fp.sx, fp.sy);
          ctx.textAlign = 'start';
        }

        // Checkpoints (IDLINEBOT-style perpendicular gray/sky tick bars flanking the track)
        Object.entries(checkpoints).forEach(([cpKey, cp]) => {
          if (!cp.saved) return;
          const isCurrentCp = activeCheckpoint === Number(cpKey);
          const cpRad = (cp.deg * Math.PI) / 180;
          const px = -Math.sin(cpRad);
          const py = Math.cos(cpRad);
          ctx.save();
          ctx.strokeStyle = isCurrentCp ? '#0284c7' : isLight ? '#64748b' : '#94a3b8';
          ctx.lineWidth = isCurrentCp ? 3.5 : 2.5;
          ctx.lineCap = 'round';
          // Two perpendicular tick bars flanking the line (just like IDLINEBOT!)
          drawPerspSegment(cp.x + px * 16, cp.y + py * 16, 0.5, cp.x + px * 40, cp.y + py * 40, 0.5);
          drawPerspSegment(cp.x - px * 16, cp.y - py * 16, 0.5, cp.x - px * 40, cp.y - py * 40, 0.5);
          ctx.restore();
          const cpC = toCamSpace(cam, cp.x + px * 50, cp.y + py * 50, 0.6);
          if (cpC.z >= cam.nearPlane) {
            const pt = projectCamPoint(cam, cpC.x, cpC.y, cpC.z);
            ctx.fillStyle = isCurrentCp ? '#0284c7' : isLight ? '#475569' : '#cbd5e1';
            ctx.font = '700 10px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`CP${cpKey}`, pt.sx, pt.sy + 3);
            ctx.textAlign = 'start';
          }
        });

        // Robot movement trajectory trail & step markers
        if (showTrail && trailRef.current.length > 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(22, 163, 74, 0.85)';
          ctx.lineWidth = cameraMode === 'pov_cam' ? 4 : 3.2;
          ctx.lineCap = 'round';
          const pts = trailRef.current;
          for (let i = 1; i < pts.length; i++) {
            drawPerspSegment(pts[i - 1].x, pts[i - 1].y, 0.6, pts[i].x, pts[i].y, 0.6);
          }
          ctx.restore();

          stepMarkersRef.current.forEach((mk) => {
            const mc = toCamSpace(cam, mk.x, mk.y, 1.0);
            if (mc.z < cam.nearPlane) return;
            const mp = projectCamPoint(cam, mc.x, mc.y, mc.z);
            const rad = Math.max(5.5, Math.min(11, 5.5 * mp.scale * 0.45));
            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(mp.sx, mp.sy, rad, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 9px ui-monospace, monospace';
            ctx.textAlign = 'center';
            ctx.fillText(`${mk.stepIndex}`, mp.sx, mp.sy + 3);
            ctx.textAlign = 'start';
          });
        }

        // Ultrasonic Raycast Cone
        if (hardwareConfig.ultrasonicMode !== 'none') {
          const angles =
            hardwareConfig.ultrasonicMode === 'three'
              ? [s.theta - 0.6, s.theta, s.theta + 0.6]
              : [s.theta];
          for (const ang of angles) {
            const conePts: Array<[number, number]> = [[s.x, s.y]];
            for (let k = -4; k <= 4; k++) {
              const a = ang + (k / 4) * 0.18;
              conePts.push([s.x + Math.cos(a) * 110, s.y + Math.sin(a) * 110]);
            }
            drawFloorPolygon(conePts, 'rgba(56, 189, 248, 0.15)', 'rgba(56, 189, 248, 0.55)', 1.2);
          }
        }
      } else {
        // ── 2D TOP-DOWN & 3D AXONOMETRIC TABLE RENDERER ──
        const wallMargin = 38;
        const wallHeight = 32;
        const outerCornersBase = [
          project3D(-wallMargin, -wallMargin, 0),
          project3D(TRACK_W + wallMargin, -wallMargin, 0),
          project3D(TRACK_W + wallMargin, TRACK_H + wallMargin, 0),
          project3D(-wallMargin, TRACK_H + wallMargin, 0),
        ];
        const outerCornersTop = [
          project3D(-wallMargin, -wallMargin, wallHeight),
          project3D(TRACK_W + wallMargin, -wallMargin, wallHeight),
          project3D(TRACK_W + wallMargin, TRACK_H + wallMargin, wallHeight),
          project3D(-wallMargin, TRACK_H + wallMargin, wallHeight),
        ];
        const innerCornersTop = [
          project3D(0, 0, wallHeight),
          project3D(TRACK_W, 0, wallHeight),
          project3D(TRACK_W, TRACK_H, wallHeight),
          project3D(0, TRACK_H, wallHeight),
        ];

        ctx.save();
        ctx.fillStyle = isLight ? 'rgba(15, 23, 42, 0.14)' : 'rgba(0, 0, 0, 0.55)';
        ctx.beginPath();
        outerCornersBase.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy + 18) : ctx.lineTo(pt.sx, pt.sy + 18)));
        ctx.closePath();
        ctx.fill();

        for (let i = 0; i < 4; i++) {
          const next = (i + 1) % 4;
          ctx.fillStyle = isLight
            ? i % 2 === 0 ? '#94a3b8' : '#cbd5e1'
            : i % 2 === 0 ? '#1e293b' : '#334155';
          ctx.beginPath();
          ctx.moveTo(outerCornersBase[i].sx, outerCornersBase[i].sy);
          ctx.lineTo(outerCornersBase[next].sx, outerCornersBase[next].sy);
          ctx.lineTo(outerCornersTop[next].sx, outerCornersTop[next].sy);
          ctx.lineTo(outerCornersTop[i].sx, outerCornersTop[i].sy);
          ctx.closePath();
          ctx.fill();
        }

        ctx.fillStyle = isLight ? '#cbd5e1' : '#3b4a63';
        ctx.beginPath();
        outerCornersTop.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
        ctx.closePath();
        ctx.fill();

        const p00 = project3D(0, 0, 0);
        const p10 = project3D(TRACK_W, 0, 0);
        const p01 = project3D(0, TRACK_H, 0);

        ctx.save();
        ctx.beginPath();
        const c0 = p00;
        const c1 = p10;
        const c2 = project3D(TRACK_W, TRACK_H, 0);
        const c3 = p01;
        ctx.moveTo(c0.sx, c0.sy);
        ctx.lineTo(c1.sx, c1.sy);
        ctx.lineTo(c2.sx, c2.sy);
        ctx.lineTo(c3.sx, c3.sy);
        ctx.closePath();
        ctx.clip();

        const a = (p10.sx - p00.sx) / TRACK_W;
        const b = (p10.sy - p00.sy) / TRACK_W;
        const c = (p01.sx - p00.sx) / TRACK_H;
        const d = (p01.sy - p00.sy) / TRACK_H;
        ctx.setTransform(a, b, c, d, p00.sx, p00.sy);
        ctx.drawImage(trackSurface, 0, 0);

        ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2.5;
        ctx.fillRect(startPos.x - 34, startPos.y - 34, 68, 68);
        ctx.strokeRect(startPos.x - 34, startPos.y - 34, 68, 68);
        ctx.fillStyle = '#0369a1';
        ctx.font = 'bold 14px ui-monospace, monospace';
        ctx.fillText('START', startPos.x - 24, startPos.y + 52);

        ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
        ctx.strokeStyle = '#059669';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(finishPos.x, finishPos.y, 36, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#047857';
        ctx.font = 'bold 14px ui-monospace, monospace';
        ctx.fillText('FINIS', finishPos.x - 21, finishPos.y - 44);

        Object.entries(checkpoints).forEach(([cpKey, cp]) => {
          if (!cp.saved) return;
          const isCurrentCp = activeCheckpoint === Number(cpKey);
          ctx.fillStyle = isCurrentCp ? 'rgba(2, 132, 199, 0.24)' : 'rgba(100, 116, 139, 0.16)';
          ctx.strokeStyle = isCurrentCp ? '#0284c7' : '#64748b';
          ctx.lineWidth = isCurrentCp ? 2.5 : 1.5;
          ctx.beginPath();
          ctx.arc(cp.x, cp.y, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isCurrentCp ? '#0369a1' : '#475569';
          ctx.font = 'bold 11px ui-monospace, monospace';
          ctx.fillText(`CP${cpKey}`, cp.x - 11, cp.y + 4);
        });

        if (showTrail && trailRef.current.length > 1) {
          ctx.strokeStyle = 'rgba(22, 163, 74, 0.85)';
          ctx.lineWidth = 4.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          trailRef.current.forEach((pt, idx) =>
            idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)
          );
          ctx.stroke();

          stepMarkersRef.current.forEach((mk) => {
            ctx.fillStyle = '#0284c7';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(mk.x, mk.y, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 9px monospace';
            ctx.fillText(`${mk.stepIndex}`, mk.x - (mk.stepIndex >= 10 ? 5.5 : 3), mk.y + 3);
          });
        }

        if (hardwareConfig.ultrasonicMode !== 'none') {
          const angles =
            hardwareConfig.ultrasonicMode === 'three'
              ? [s.theta - 0.6, s.theta, s.theta + 0.6]
              : [s.theta];
          for (const ang of angles) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.arc(s.x, s.y, 110, ang - 0.18, ang + 0.18);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }

        ctx.restore();

        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 2;
        ctx.beginPath();
        innerCornersTop.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // ============================================================================
      // REALISTIC 3D LINE FOLLOWER ROBOT RENDERER (IDLINEBOT Blue PCB, Ichibot Pro, Classic)
      // ============================================================================
      const isIdlinebotStyle = robotChassisStyle === 'idlinebot';
      const isIchibotStyle = robotChassisStyle === 'ichibot' || isIdlinebotStyle;

      const localToWorld = (lx: number, ly: number) => ({
        wx: s.x + lx * rScale * Math.cos(s.theta) - ly * rScale * Math.sin(s.theta),
        wy: s.y + lx * rScale * Math.sin(s.theta) + ly * rScale * Math.cos(s.theta),
      });

      // Helper to render any 3D extruded polygon in robot local coordinates (lx, ly)
      const drawExtrudedLocalPoly = (
        localPts: Array<[number, number]>,
        zBase: number,
        zTop: number,
        topFill: string,
        sideFillA: string,
        sideFillB: string,
        strokeColor?: string,
        strokeWidth = 1.2
      ) => {
        const worldPts = localPts.map(([lx, ly]) => localToWorld(lx, ly));
        const base2D = worldPts.map((p) => project3D(p.wx, p.wy, zBase * rScale));
        const top2D = worldPts.map((p) => project3D(p.wx, p.wy, zTop * rScale));

        // Side faces
        for (let i = 0; i < localPts.length; i++) {
          const next = (i + 1) % localPts.length;
          ctx.fillStyle = i % 2 === 0 ? sideFillA : sideFillB;
          ctx.beginPath();
          ctx.moveTo(base2D[i].sx, base2D[i].sy);
          ctx.lineTo(base2D[next].sx, base2D[next].sy);
          ctx.lineTo(top2D[next].sx, top2D[next].sy);
          ctx.lineTo(top2D[i].sx, top2D[i].sy);
          ctx.closePath();
          ctx.fill();
        }

        // Top face
        ctx.fillStyle = topFill;
        ctx.beginPath();
        top2D.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
        ctx.closePath();
        ctx.fill();
        if (strokeColor) {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = strokeWidth;
          ctx.stroke();
        }
        return { base2D, top2D };
      };

      const sensorWingWidth =
        hardwareConfig.sensorCount === 2
          ? 18
          : hardwareConfig.sensorCount === 4
          ? 26
          : Math.max(35, Math.min(46, 25 + hardwareConfig.sensorCount * 1.55));
      const sSpan =
        hardwareConfig.sensorCount === 2
          ? 18
          : hardwareConfig.sensorCount === 4
          ? 32
          : (sensorWingWidth - 4.5) * 2;

      if (isIchibotStyle) {
        if (cameraMode === '2d_top') {
          // ── HIGH-PRECISION CURVED BEZIER 2D TOP-DOWN ICHIBOT ULTIMATE 5 RENDERER ──
          const fitScale = Math.min((cw - 60) / TRACK_W, (ch - 60) / TRACK_H) * camZoom;
          const robotCenter = project3D(s.x, s.y, 0);
          ctx.save();
          ctx.translate(robotCenter.sx, robotCenter.sy);
          ctx.rotate(s.theta);
          ctx.scale(fitScale * rScale, fitScale * rScale);

          const sw = sensorWingWidth;

          // 1. Soft Ambient Ground Drop Shadow
          ctx.save();
          ctx.shadowColor = 'rgba(2, 6, 23, 0.55)';
          ctx.shadowBlur = 14;
          ctx.shadowOffsetY = 3;
          ctx.fillStyle = 'rgba(2, 6, 23, 0.32)';
          ctx.beginPath();
          ctx.moveTo(43.5, 0);
          ctx.bezierCurveTo(43.5, -sw * 0.55, 36, -sw * 1.02, 23, -sw * 1.02);
          ctx.lineTo(19, -sw * 0.85);
          ctx.quadraticCurveTo(25, -14, 15, -12);
          ctx.bezierCurveTo(10, -25, -4, -29, -24, -29);
          ctx.bezierCurveTo(-33, -26, -37, -14, -37, 0);
          ctx.bezierCurveTo(-37, 14, -33, 26, -24, 29);
          ctx.bezierCurveTo(-4, 29, 10, 25, 15, 12);
          ctx.quadraticCurveTo(25, 14, 19, sw * 0.85);
          ctx.lineTo(23, sw * 1.02);
          ctx.bezierCurveTo(36, sw * 1.02, 43.5, sw * 0.55, 43.5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // 2. Crimson-Red Competition Rear Wheels + Silver Machined Aluminum Hubs + Brass N20 Gearboxes
          for (const side of [-1, 1]) {
            const ySign = side;
            // Brass N20 Gearbox & Silver Motor Bracket
            ctx.fillStyle = '#eab308';
            ctx.strokeStyle = '#a16207';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.roundRect(-21.5, ySign > 0 ? 11.5 : -19.5, 17, 8, 1.5);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = '#cbd5e1';
            ctx.strokeStyle = '#64748b';
            ctx.beginPath();
            ctx.roundRect(-18, ySign > 0 ? 17.5 : -21.5, 11, 4, 1);
            ctx.fill();
            ctx.stroke();

            // Competition Rubber Tire with Rounded Shoulders
            const tireY = ySign > 0 ? 20.5 : -32;
            const tireGrad = ctx.createLinearGradient(-25, tireY, 4, tireY + 11.5);
            if (isIdlinebotStyle) {
              tireGrad.addColorStop(0, '#0f172a');
              tireGrad.addColorStop(0.5, '#334155');
              tireGrad.addColorStop(1, '#0f172a');
            } else {
              tireGrad.addColorStop(0, '#991b1b');
              tireGrad.addColorStop(0.5, '#ef4444');
              tireGrad.addColorStop(1, '#7f1d1d');
            }
            ctx.fillStyle = tireGrad;
            ctx.strokeStyle = isIdlinebotStyle ? '#64748b' : '#fca5a5';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.roundRect(-25, tireY, 29, 11.5, 3.2);
            ctx.fill();
            ctx.stroke();

            // Silver Machined Outer Wheel Rim Cap
            ctx.fillStyle = '#e2e8f0';
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.roundRect(-21, ySign > 0 ? 29.2 : -31.7, 21, 2.4, 1);
            ctx.fill();
            ctx.stroke();

            // Animated Tire Tread Grooves
            ctx.strokeStyle = isIdlinebotStyle ? 'rgba(2, 6, 23, 0.85)' : 'rgba(69, 10, 10, 0.78)';
            ctx.lineWidth = 1.3;
            const treadPhase = ((s.wheelAngle * 5.5) % 5.5 + 5.5) % 5.5;
            for (let tx = -22 + treadPhase; tx <= 1.5; tx += 5.5) {
              ctx.beginPath();
              ctx.moveTo(tx, tireY + 1.2);
              ctx.lineTo(tx - 1.2, tireY + 10.3);
              ctx.stroke();
            }
          }

          // 3. Smooth Curved Competition PCB Main Chassis (IDLINEBOT Blue PCB / Ichibot Matte Black)
          const pcbGrad = ctx.createLinearGradient(-36, -26, 28, 26);
          if (isIdlinebotStyle) {
            pcbGrad.addColorStop(0, '#1d4ed8');
            pcbGrad.addColorStop(0.5, '#2563eb');
            pcbGrad.addColorStop(1, '#1e40af');
          } else {
            pcbGrad.addColorStop(0, '#090d16');
            pcbGrad.addColorStop(0.5, '#151c2c');
            pcbGrad.addColorStop(1, '#0b101b');
          }
          ctx.fillStyle = pcbGrad;
          ctx.strokeStyle = isIdlinebotStyle ? '#93c5fd' : '#e2e8f0';
          ctx.lineWidth = 1.35;

          ctx.beginPath();
          ctx.moveTo(27, -7.2);
          ctx.lineTo(27, 7.2);
          // Neck curving smoothly into right tactile button wing
          ctx.bezierCurveTo(21, 7.8, 17, 10.5, 13.5, 17.5);
          ctx.bezierCurveTo(10.5, 23.5, 6.5, 26.2, 0, 26.2);
          ctx.bezierCurveTo(-3.5, 26.2, -4.5, 21.5, -5.5, 19.6);
          // Right wheel bay cutout
          ctx.lineTo(-23.5, 19.6);
          // Rear right bumper lobe
          ctx.bezierCurveTo(-25, 24.8, -28.5, 25.5, -31.5, 21.5);
          // Smooth curved rear tail bridge
          ctx.bezierCurveTo(-35.5, 15, -36.8, 7.5, -36.8, 0);
          ctx.bezierCurveTo(-36.8, -7.5, -35.5, -15, -31.5, -21.5);
          // Rear left bumper lobe
          ctx.bezierCurveTo(-28.5, -25.5, -25, -24.8, -23.5, -19.6);
          // Left wheel bay cutout
          ctx.lineTo(-5.5, -19.6);
          ctx.bezierCurveTo(-4.5, -21.5, -3.5, -26.2, 0, -26.2);
          // Left tactile button wing curving back to neck
          ctx.bezierCurveTo(6.5, -26.2, 10.5, -23.5, 13.5, -17.5);
          ctx.bezierCurveTo(17, -10.5, 21, -7.8, 27, -7.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Inner cyan/silver PCB silkscreen accent contour
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 0.7;
          ctx.stroke();

          // 4. Sweeping Crescent Front Sensor Wing with Signature Hook Tips
          const wingGrad = ctx.createLinearGradient(20, -sw, 44, sw);
          if (isIdlinebotStyle) {
            wingGrad.addColorStop(0, '#1e40af');
            wingGrad.addColorStop(0.5, '#2563eb');
            wingGrad.addColorStop(1, '#1e3a8a');
          } else {
            wingGrad.addColorStop(0, '#0a0e18');
            wingGrad.addColorStop(0.5, '#172033');
            wingGrad.addColorStop(1, '#0a0e18');
          }
          ctx.fillStyle = wingGrad;
          ctx.strokeStyle = isIdlinebotStyle ? '#bfdbfe' : '#f8fafc';
          ctx.lineWidth = 1.35;

          ctx.beginPath();
          // Front curved nose tip
          ctx.moveTo(43.8, 0);
          ctx.bezierCurveTo(43.8, -sw * 0.44, 39.2, -sw * 0.88, 30.5, -sw * 1.02);
          // Left hook tip
          ctx.bezierCurveTo(25.5, -sw * 1.06, 20.5, -sw * 0.98, 19.5, -sw * 0.86);
          ctx.bezierCurveTo(19.2, -sw * 0.78, 23.5, -sw * 0.76, 26.2, -sw * 0.72);
          // Inner crescent curve back to neck
          ctx.bezierCurveTo(29.5, -sw * 0.45, 29.2, -12, 24.5, -7.2);
          ctx.lineTo(24.5, 7.2);
          ctx.bezierCurveTo(29.2, 12, 29.5, sw * 0.45, 26.2, sw * 0.72);
          // Right hook tip
          ctx.bezierCurveTo(23.5, sw * 0.76, 19.2, sw * 0.78, 19.5, sw * 0.86);
          ctx.bezierCurveTo(20.5, sw * 0.98, 25.5, sw * 1.06, 30.5, sw * 1.02);
          ctx.bezierCurveTo(39.2, sw * 0.88, 43.8, sw * 0.44, 43.8, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // 5. Metallic M3 Mounting Standoffs / Screws with Phillips Cross
          const screws: Array<[number, number]> = [
            [27.5, -6.5],
            [27.5, 6.5],
            [33, -sw * 0.72],
            [33, sw * 0.72],
            [-27, -14],
            [-27, 14],
          ];
          for (const [sx, sy] of screws) {
            ctx.fillStyle = '#e2e8f0';
            ctx.strokeStyle = '#475569';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(sx, sy, 1.85, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = '#64748b';
            ctx.lineWidth = 0.45;
            ctx.beginPath();
            ctx.moveTo(sx - 1, sy);
            ctx.lineTo(sx + 1, sy);
            ctx.moveTo(sx, sy - 1);
            ctx.lineTo(sx, sy + 1);
            ctx.stroke();
          }

          // 6. White ICHIBOT DRIVER HUB Bar + 4-Color Ribbon Wires to Left & Right Motors
          const ribbonColors = ['#eab308', '#f97316', '#ef4444', '#3b82f6'];
          for (const side of [-1, 1]) {
            ribbonColors.forEach((col, wIdx) => {
              ctx.strokeStyle = col;
              ctx.lineWidth = 1.15;
              ctx.beginPath();
              ctx.moveTo(-12.5 - wIdx * 0.9, side * (12.2 + wIdx * 0.4));
              ctx.quadraticCurveTo(
                -18.5 - wIdx * 1.1,
                side * (16.8 + wIdx * 0.5),
                -14.5 - wIdx * 1.2,
                side * 19.8
              );
              ctx.stroke();
            });
          }

          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.roundRect(-17.5, -13.5, 6.2, 27, 1.8);
          ctx.fill();
          ctx.stroke();

          ctx.save();
          ctx.rotate(-Math.PI / 2);
          ctx.fillStyle = '#0f172a';
          ctx.font = '900 3.1px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('ICHIBOT HUB', 0, -14.4);
          ctx.restore();

          // 7. Central Blue-Bezel 128x64 OLED Display Module with Crisp Telemetry Text
          ctx.fillStyle = '#1d4ed8';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.roundRect(-10.2, -10.8, 22.4, 21.6, 2.4);
          ctx.fill();
          ctx.stroke();

          // Inner Black OLED Glass Screen
          ctx.fillStyle = '#020617';
          ctx.beginPath();
          ctx.roundRect(-8.4, -9.4, 18.8, 18.8, 1.5);
          ctx.fill();

          // Readable OLED Screen Telemetry rotated upright along chassis
          ctx.save();
          ctx.rotate(-Math.PI / 2);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#fde047';
          ctx.font = '900 3.2px monospace';
          ctx.fillText('ICHIBOT 5S', 0, -4.8);
          ctx.fillStyle = '#38bdf8';
          ctx.font = '800 2.9px monospace';
          ctx.fillText(`P:${currentPlan?.planId ?? 1} IDX:${execStatus.stepIndex ?? chosenStep ?? 0}`, 0, 0.2);
          ctx.fillStyle = isRunning ? '#4ade80' : '#94a3b8';
          ctx.font = '800 2.7px monospace';
          ctx.fillText(isRunning ? `${liveSpeeds.l}/${liveSpeeds.r}` : 'READY', 0, 4.8);
          ctx.restore();

          // 8. 6 Tactile Push Buttons on Left & Right Wings (UPL/OKL/DWNL green, UPR/OKR/DWNR red)
          const btnPositions: Array<{ x: number; labelL: string; labelR: string }> = [
            { x: 7.2, labelL: 'UPL', labelR: 'UPR' },
            { x: 1.8, labelL: 'OKL', labelR: 'OKR' },
            { x: -3.6, labelL: 'DWN', labelR: 'DWN' },
          ];
          for (const btn of btnPositions) {
            // Silver SMD switch base Left
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(btn.x - 2.1, -20.1, 4.2, 4.2);
            // Green Tactile Cap Left
            ctx.fillStyle = '#10b981';
            ctx.strokeStyle = '#ecfdf5';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(btn.x, -18, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Silver SMD switch base Right
            ctx.fillStyle = '#cbd5e1';
            ctx.fillRect(btn.x - 2.1, 15.9, 4.2, 4.2);
            // Red Tactile Cap Right
            ctx.fillStyle = '#ef4444';
            ctx.strokeStyle = '#fef2f2';
            ctx.lineWidth = 0.6;
            ctx.beginPath();
            ctx.arc(btn.x, 18, 1.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Rear Tail Bridge Glow Badge
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(-30.5, 0, 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 0.7;
          ctx.stroke();

          ctx.restore();
        } else {
          // ── ICHIBOT ULTIMATE 5 3D EXTRUDED PERSPECTIVE RENDERER ──
          const ichiShadow: Array<[number, number]> = [
            [44, 0],
            [38, -sensorWingWidth * 0.72],
            [24, -sensorWingWidth],
            [18, -sensorWingWidth * 0.92],
            [16, -15],
            [4, -27],
            [-26, -32],
            [-34, -18],
            [-36, 0],
            [-34, 18],
            [-26, 32],
            [4, 27],
            [16, 15],
            [18, sensorWingWidth * 0.92],
            [24, sensorWingWidth],
            [38, sensorWingWidth * 0.72],
          ];
          const shadow2D = ichiShadow.map(([lx, ly]) => {
            const wp = localToWorld(lx, ly);
            return project3D(wp.wx, wp.wy, 0.5);
          });
          ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
          ctx.beginPath();
          shadow2D.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy + 3) : ctx.lineTo(pt.sx, pt.sy + 3)));
          ctx.closePath();
          ctx.fill();

          for (const side of [-1, 1]) {
            const yInner = side * 20.5;
            const yOuter = side * 31.5;

            drawExtrudedLocalPoly(
              [
                [-3, side * 12],
                [-3, yInner],
                [-22, yInner],
                [-22, side * 12],
              ],
              4,
              13,
              '#cbd5e1',
              '#64748b',
              '#94a3b8',
              '#f8fafc',
              0.9
            );

            drawExtrudedLocalPoly(
              [
                [4, yInner],
                [4, yOuter],
                [-25, yOuter],
                [-25, yInner],
              ],
              1,
              19.5,
              isIdlinebotStyle ? '#1e293b' : '#dc2626',
              isIdlinebotStyle ? '#0f172a' : '#991b1b',
              isIdlinebotStyle ? '#334155' : '#b91c1c',
              isIdlinebotStyle ? '#64748b' : '#fca5a5',
              1.1
            );

            drawExtrudedLocalPoly(
              [
                [-1, yOuter - side * 2.2],
                [-1, yOuter - side * 0.3],
                [-20, yOuter - side * 0.3],
                [-20, yOuter - side * 2.2],
              ],
              5,
              15.5,
              '#e2e8f0',
              '#94a3b8',
              '#cbd5e1',
              '#475569',
              0.8
            );

            ctx.strokeStyle = isIdlinebotStyle ? '#020617' : '#450a0a';
            ctx.lineWidth = 1.5;
            const treadPhase = ((s.wheelAngle * 6) % 6 + 6) % 6;
            for (let tx = -22 + treadPhase; tx <= 2; tx += 6) {
              const pA = localToWorld(tx, yInner + side * 1.1);
              const pB = localToWorld(tx, yOuter - side * 1.1);
              const sA = project3D(pA.wx, pA.wy, 19.9 * rScale);
              const sB = project3D(pB.wx, pB.wy, 19.9 * rScale);
              ctx.beginPath();
              ctx.moveTo(sA.sx, sA.sy);
              ctx.lineTo(sB.sx, sB.sy);
              ctx.stroke();
            }
          }

          // Draw crescent sensor wing BEFORE main chassis body for clean front-to-back depth order in Chase/Robot Cam
          const crescentPts: Array<[number, number]> = [
            [43.5, 0],
            [42.2, -sensorWingWidth * 0.28],
            [39.5, -sensorWingWidth * 0.56],
            [35.5, -sensorWingWidth * 0.82],
            [30, -sensorWingWidth],
            [21, -sensorWingWidth],
            [19.5, -sensorWingWidth * 0.85],
            [25.5, -sensorWingWidth * 0.76],
            [28.5, -sensorWingWidth * 0.45],
            [28.5, -11.5],
            [24, -7.5],
            [24, 7.5],
            [28.5, 11.5],
            [28.5, sensorWingWidth * 0.45],
            [25.5, sensorWingWidth * 0.76],
            [19.5, sensorWingWidth * 0.85],
            [21, sensorWingWidth],
            [30, sensorWingWidth],
            [35.5, sensorWingWidth * 0.82],
            [39.5, sensorWingWidth * 0.56],
            [42.2, sensorWingWidth * 0.28],
          ];
          drawExtrudedLocalPoly(
            crescentPts,
            3.5,
            11.2,
            isIdlinebotStyle ? '#1d4ed8' : '#0c101a',
            isIdlinebotStyle ? '#172554' : '#020617',
            isIdlinebotStyle ? '#1e40af' : '#1e293b',
            isIdlinebotStyle ? '#93c5fd' : '#e2e8f0',
            1.35
          );

          const deltaBodyPts: Array<[number, number]> = [
            [26, -7.5],
            [26, 7.5],
            [18, 9.5],
            [13, 18],
            [7, 25],
            [-2, 26],
            [-4, 19.5],
            [-24, 19.5],
            [-26, 25],
            [-32, 21],
            [-35, 11],
            [-36.5, 0],
            [-35, -11],
            [-32, -21],
            [-26, -25],
            [-24, -19.5],
            [-4, -19.5],
            [-2, -26],
            [7, -25],
            [13, -18],
            [18, -9.5],
          ];
          drawExtrudedLocalPoly(
            deltaBodyPts,
            5,
            12.5,
            isIdlinebotStyle ? '#2563eb' : '#111622',
            isIdlinebotStyle ? '#1e3a8a' : '#060911',
            isIdlinebotStyle ? '#1d4ed8' : '#1e293b',
            isIdlinebotStyle ? '#93c5fd' : '#94a3b8',
            1.45
          );

          drawExtrudedLocalPoly(
            [
              [-11, -13],
              [-11, 13],
              [-16.5, 13],
              [-16.5, -13],
            ],
            12.6,
            15.5,
            '#f8fafc',
            '#cbd5e1',
            '#94a3b8',
            '#475569',
            0.9
          );

          const ribbonColors = ['#eab308', '#f97316', '#ef4444', '#3b82f6'];
          for (const side of [-1, 1]) {
            ribbonColors.forEach((col, wIdx) => {
              const startW = localToWorld(-13 - wIdx * 0.8, side * (11 + wIdx * 0.5));
              const midW = localToWorld(-18 - wIdx * 1.1, side * (16.5 + wIdx * 0.6));
              const endW = localToWorld(-14 - wIdx * 1.3, side * 19.5);
              const p0 = project3D(startW.wx, startW.wy, 13.8 * rScale);
              const p1 = project3D(midW.wx, midW.wy, 14.2 * rScale);
              const p2 = project3D(endW.wx, endW.wy, 13.2 * rScale);
              ctx.strokeStyle = col;
              ctx.lineWidth = 1.35;
              ctx.beginPath();
              ctx.moveTo(p0.sx, p0.sy);
              ctx.quadraticCurveTo(p1.sx, p1.sy, p2.sx, p2.sy);
              ctx.stroke();
            });
          }

          drawExtrudedLocalPoly(
            [
              [11, -9.5],
              [11, 9.5],
              [-9.5, 9.5],
              [-9.5, -9.5],
            ],
            12.6,
            16.5,
            '#050914',
            '#0f172a',
            '#1e293b',
            '#38bdf8',
            1.25
          );

          // Crisp projected OLED telemetry graphic lines on the 3D robot screen
          const oledLines: Array<{ x: number; y1: number; y2: number; color: string; width: number }> = [
            { x: 7.2, y1: -6.8, y2: 6.8, color: '#38bdf8', width: 2.2 },
            { x: 3.4, y1: -6.8, y2: 4.5, color: '#e2e8f0', width: 1.8 },
            { x: -0.6, y1: -6.8, y2: 6.8, color: isRunning ? '#22d3ee' : '#64748b', width: 1.6 },
            { x: -4.8, y1: -6.8, y2: 2.2, color: isRunning ? '#4ade80' : '#475569', width: 1.8 },
          ];
          for (const ln of oledLines) {
            const wA = localToWorld(ln.x, ln.y1);
            const wB = localToWorld(ln.x, ln.y2);
            const pA = project3D(wA.wx, wA.wy, 16.8 * rScale);
            const pB = project3D(wB.wx, wB.wy, 16.8 * rScale);
            ctx.strokeStyle = ln.color;
            ctx.lineWidth = Math.max(1.2, ln.width * Math.min(1.6, pA.scale * 0.45));
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(pA.sx, pA.sy);
            ctx.lineTo(pB.sx, pB.sy);
            ctx.stroke();
          }

          const btnOffsets = [6.5, 1.5, -3.5];
          for (const bx of btnOffsets) {
            const bLeft = localToWorld(bx, -17.5);
            const pLeft = project3D(bLeft.wx, bLeft.wy, 13.8 * rScale);
            ctx.fillStyle = isIdlinebotStyle ? '#0f172a' : '#10b981';
            ctx.strokeStyle = isIdlinebotStyle ? '#93c5fd' : '#ecfdf5';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(pLeft.sx, pLeft.sy, Math.max(1.8, 2.5 * pLeft.scale * rScale), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            const bRight = localToWorld(bx, 17.5);
            const pRight = project3D(bRight.wx, bRight.wy, 13.8 * rScale);
            ctx.fillStyle = isIdlinebotStyle ? '#0f172a' : '#ef4444';
            ctx.strokeStyle = isIdlinebotStyle ? '#93c5fd' : '#fef2f2';
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.arc(pRight.sx, pRight.sy, Math.max(1.8, 2.5 * pRight.scale * rScale), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          const rearLogo = localToWorld(-30.5, 0);
          const pRearLogo = project3D(rearLogo.wx, rearLogo.wy, 13.2 * rScale);
          ctx.fillStyle = isRunning ? '#22d3ee' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(pRearLogo.sx, pRearLogo.sy, Math.max(1.8, 2.4 * pRearLogo.scale), 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // ── CLASSIC T-HAMMERHEAD COMPETITION CHASSIS ──
        const shadowOutline: Array<[number, number]> = [
          [44, -18],
          [36, -34],
          [24, -34],
          [21, -13],
          [8, -13],
          [8, -30],
          [-28, -30],
          [-34, -22],
          [-34, 22],
          [-28, 30],
          [8, 30],
          [8, 13],
          [21, 13],
          [24, 34],
          [36, 34],
          [44, 18],
        ];
        const shadow2D = shadowOutline.map(([lx, ly]) => {
          const wp = localToWorld(lx, ly);
          return project3D(wp.wx, wp.wy, 0.5);
        });
        ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
        ctx.beginPath();
        shadow2D.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy + 3) : ctx.lineTo(pt.sx, pt.sy + 3)));
        ctx.closePath();
        ctx.fill();

        for (const side of [-1, 1]) {
          const yInner = side * 22;
          const yOuter = side * 32;
          const gearInner = side * 11;
          const gearOuter = side * 22;
          drawExtrudedLocalPoly(
            [
              [-4, gearInner],
              [-4, gearOuter],
              [-23, gearOuter],
              [-23, gearInner],
            ],
            4,
            14,
            '#8b9599',
            '#4a555c',
            '#66737a',
            '#dbe6e8',
            1
          );
          drawExtrudedLocalPoly(
            [
              [6, yInner],
              [6, yOuter],
              [-24, yOuter],
              [-24, yInner],
            ],
            1,
            20,
            '#111827',
            '#090d16',
            '#1e293b',
            '#475569',
            1.2
          );
        }

        const mainDeckPts: Array<[number, number]> = [
          [27, -9],
          [27, 9],
          [7, 14],
          [4, 22],
          [-24, 22],
          [-31, 14],
          [-31, -14],
          [-24, -22],
          [4, -22],
          [7, -14],
        ];
        drawExtrudedLocalPoly(mainDeckPts, 5, 13, '#2a3e45', '#14282d', '#24363c', '#5f797c', 1.5);

        const innerW = Math.min(13, sensorWingWidth - 3);
        const frontWingPts: Array<[number, number]> = [
          [44, -sensorWingWidth * 0.48],
          [37, -sensorWingWidth],
          [25, -sensorWingWidth],
          [23, -innerW],
          [23, innerW],
          [25, sensorWingWidth],
          [37, sensorWingWidth],
          [44, sensorWingWidth * 0.48],
        ];
        drawExtrudedLocalPoly(frontWingPts, 3, 11, '#0f172a', '#020617', '#1e293b', '#648b89', 1.6);
      }

      // Optional Ultrasonic Sensor HC-SR04 ("Mata Robot") if enabled
      if (hardwareConfig.ultrasonicMode !== 'none') {
        drawExtrudedLocalPoly(
          [
            [24, -10],
            [24, 10],
            [18, 10],
            [18, -10],
          ],
          13,
          24,
          '#0284c7',
          '#0369a1',
          '#075985',
          '#7dd3fc',
          1
        );
        for (const eyeY of [-5.5, 5.5]) {
          const eyeW = localToWorld(25.5, eyeY);
          const eye2D = project3D(eyeW.wx, eyeW.wy, 19 * rScale);
          ctx.fillStyle = '#e2e8f0';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(eye2D.sx, eye2D.sy, Math.max(2.5, 4 * eye2D.scale * rScale), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Forward Direction Arrow on Robot Nose Bridge
      const arrowPts = [
        localToWorld(24, 0),
        localToWorld(15, -4.8),
        localToWorld(15, 4.8),
      ].map((p) => project3D(p.wx, p.wy, 14.5 * rScale));
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      arrowPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.sx, pt.sy) : ctx.lineTo(pt.sx, pt.sy)));
      ctx.closePath();
      ctx.fill();

      // Front Sensor Array LEDs (IDLINEBOT: glowing Cyan '#22d3ee', Ichibot: Magenta-Red '#ff1e56', Classic: Emerald '#22c55e')
      const sCount = hardwareConfig.sensorCount;
      for (let i = 0; i < sCount; i++) {
        const frac = sCount <= 1 ? 0 : i / (sCount - 1) - 0.5;
        // Sweeping crescent curve along the front sensor wing
        const ly = frac * sSpan;
        const lx = 36 - Math.pow(Math.abs(frac) * 1.4, 1.55) * 6.5;
        const spWorld = localToWorld(lx, ly);
        const isOnLine = sensorReadings[i];

        // Floor projection beam dot
        const floor2d = project3D(spWorld.wx, spWorld.wy, 1);
        ctx.fillStyle = isOnLine
          ? isIdlinebotStyle
            ? 'rgba(34, 211, 238, 0.55)'
            : isIchibotStyle
            ? 'rgba(255, 30, 86, 0.52)'
            : 'rgba(34, 197, 94, 0.45)'
          : 'rgba(148, 163, 184, 0.16)';
        ctx.beginPath();
        ctx.arc(floor2d.sx, floor2d.sy, Math.max(2.0, 3.6 * floor2d.scale * rScale), 0, Math.PI * 2);
        ctx.fill();

        // Top PCB LED indicator with bright halo when detecting line ('0')
        const sp2d = project3D(spWorld.wx, spWorld.wy, 11.8 * rScale);
        if (isOnLine) {
          ctx.fillStyle = isIdlinebotStyle
            ? 'rgba(56, 189, 248, 0.52)'
            : isIchibotStyle
            ? 'rgba(255, 0, 68, 0.55)'
            : 'rgba(34, 197, 94, 0.45)';
          ctx.beginPath();
          ctx.arc(sp2d.sx, sp2d.sy, Math.max(4.5, 7.2 * sp2d.scale * rScale), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isOnLine
          ? isIdlinebotStyle
            ? '#22d3ee'
            : isIchibotStyle
            ? '#ff1e56'
            : '#22c55e'
          : isIdlinebotStyle
          ? '#0f172a'
          : '#1e293b';
        ctx.strokeStyle = isOnLine ? '#ffffff' : isIdlinebotStyle ? '#38bdf8' : '#94a3b8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sp2d.sx, sp2d.sy, Math.max(2.4, 3.6 * sp2d.scale * rScale), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    isRunning,
    isPaused,
    currentPlan,
    chosenStep,
    selectedTrackId,
    playbackRate,
    hardwareConfig,
    cameraMode,
    camYaw,
    camPitch,
    camZoom,
    chaseZoom,
    chaseTiltDeg,
    chaseFovDeg,
    chaseYawOffset,
    chaseFollowHeading,
    startPos,
    finishPos,
    autoFinish,
    sensorReadings,
    sampleSensorsAtPose,
    onHighlightChange,
    onRunComplete,
    isLight,
    robotChassisStyle,
    showTrail,
    checkpoints,
    activeCheckpoint,
  ]);

  // Convert click on canvas to exact 2D track coordinates (inverting the 3D/2D camera floor projection)
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isRunning) return;
    const effectiveTool = placementTool !== 'none' ? placementTool : freeMoveMode ? 'robot' : 'none';
    if (effectiveTool === 'none') return;
    const canvas = viewportCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cw = canvas.width;
    const ch = canvas.height;
    const sx = ((e.clientX - rect.left) / rect.width) * cw;
    const sy = ((e.clientY - rect.top) / rect.height) * ch;

    let clickX = ((e.clientX - rect.left) / rect.width) * TRACK_W;
    let clickY = ((e.clientY - rect.top) / rect.height) * TRACK_H;

    if (cameraMode === 'chase_cam' || cameraMode === 'pov_cam') {
      // Exact 3D ray-to-floor (wz = 0) intersection matching perspCam in tick()
      const sc = smoothCamRef.current;
      const rScaleCam = (hardwareConfig.robotScale || 1.0) * 1.18;
      const clampedFov = Math.max(58, Math.min(125, chaseFovDeg));
      const focal = (cw * 0.5) / Math.tan(((clampedFov * Math.PI) / 180) * 0.5);

      let cx: number, cy: number, cz: number;
      let hCos: number, hSin: number, sinT: number, cosT: number, cyScreen: number;

      if (cameraMode === 'pov_cam') {
        const hHeading = sc.theta + chaseYawOffset * 0.35;
        hCos = Math.cos(hHeading);
        hSin = Math.sin(hHeading);
        const povTilt = (Math.max(60, Math.min(82, 78 + (chaseTiltDeg - 45) * 0.25)) * Math.PI) / 180;
        sinT = Math.sin(povTilt);
        cosT = Math.cos(povTilt);
        const zoomNorm = Math.max(0.7, Math.min(1.55, chaseZoom / 2.5));
        const camBack = (74 / zoomNorm) * rScaleCam;
        cx = sc.x - hCos * camBack;
        cy = sc.y - hSin * camBack;
        cz = (46 / Math.sqrt(zoomNorm)) * rScaleCam;
        cyScreen = ch * 0.44;
      } else {
        const hHeading = chaseFollowHeading ? sc.theta + chaseYawOffset : -Math.PI / 2 + chaseYawOffset;
        hCos = Math.cos(hHeading);
        hSin = Math.sin(hHeading);
        const tiltRad = (Math.max(8, Math.min(76, chaseTiltDeg)) * Math.PI) / 180;
        sinT = Math.sin(tiltRad);
        cosT = Math.cos(tiltRad);
        const lookAhead = chaseFollowHeading ? 18 * rScaleCam : 0;
        const tx = sc.x + Math.cos(sc.theta) * lookAhead;
        const ty = sc.y + Math.sin(sc.theta) * lookAhead;
        const dist = 420 / Math.max(0.65, chaseZoom);
        cx = tx - hCos * dist * sinT;
        cy = ty - hSin * dist * sinT;
        cz = 6 * rScaleCam + dist * cosT;
        cyScreen = ch * 0.52;
      }

      const Fx = hCos * sinT, Fy = hSin * sinT, Fz = -cosT;
      const Rx = -hSin, Ry = hCos;
      const Ux = hCos * cosT, Uy = hSin * cosT, Uz = sinT;
      const ndcX = (sx - cw * 0.5) / focal;
      const ndcY = (cyScreen - sy) / focal;
      const rayX = Fx + ndcX * Rx + ndcY * Ux;
      const rayY = Fy + ndcX * Ry + ndcY * Uy;
      const rayZ = Fz + ndcY * Uz;
      if (rayZ < -1e-4) {
        const t = -cz / rayZ;
        clickX = cx + t * rayX;
        clickY = cy + t * rayY;
      }
    } else {
      const projectFloorPoint = (wx: number, wy: number): { sx: number; sy: number } => {
        if (cameraMode === '2d_top') {
          const fitScale = Math.min((cw - 60) / TRACK_W, (ch - 60) / TRACK_H) * camZoom;
          return {
            sx: cw / 2 + (wx - TRACK_W / 2) * fitScale,
            sy: ch / 2 + (wy - TRACK_H / 2) * fitScale,
          };
        }
        const cx = wx - TRACK_W / 2;
        const cy = wy - TRACK_H / 2;
        const cosY = Math.cos(camYaw);
        const sinY = Math.sin(camYaw);
        const rx = cx * cosY - cy * sinY;
        const ry = cx * sinY + cy * cosY;
        const baseScale = Math.min(cw / 1420, ch / 860) * camZoom;
        return {
          sx: cw * 0.50 + rx * baseScale,
          sy: ch * 0.50 + ry * Math.cos(camPitch) * baseScale,
        };
      };

      const p00 = projectFloorPoint(0, 0);
      const p10 = projectFloorPoint(TRACK_W, 0);
      const p01 = projectFloorPoint(0, TRACK_H);

      const a = (p10.sx - p00.sx) / TRACK_W;
      const b = (p10.sy - p00.sy) / TRACK_W;
      const c = (p01.sx - p00.sx) / TRACK_H;
      const d = (p01.sy - p00.sy) / TRACK_H;
      const det = a * d - b * c;
      if (Math.abs(det) > 1e-8) {
        const dx = sx - p00.sx;
        const dy = sy - p00.sy;
        clickX = (d * dx - c * dy) / det;
        clickY = (-b * dx + a * dy) / det;
      }
    }

    const tx = Math.max(36, Math.min(TRACK_W - 36, Math.round(clickX)));
    const ty = Math.max(36, Math.min(TRACK_H - 36, Math.round(clickY)));

    if (effectiveTool === 'start') {
      setStartPos({ x: tx, y: ty });
      resetRobotToStart(tx, ty, initialHeadingDeg);
      setPlacementTool('none');
    } else if (effectiveTool === 'finish') {
      setFinishPos({ x: tx, y: ty });
      setPlacementTool('none');
    } else if (effectiveTool === 'robot') {
      simStateRef.current.x = tx;
      simStateRef.current.y = ty;
      setRobotPose((p) => ({ ...p, x: tx, y: ty }));
      if (!freeMoveMode) setPlacementTool('none');
    } else if (effectiveTool === 'draw_line') {
      if (!lastDrawPoint) {
        setLastDrawPoint({ x: tx, y: ty });
      } else {
        setCustomSegments((prev) => [...prev, { x1: lastDrawPoint.x, y1: lastDrawPoint.y, x2: tx, y2: ty }]);
        setLastDrawPoint({ x: tx, y: ty });
      }
    }
  };

  // Update hardware helper that also triggers auto-PID & smart pin estimator
  const updateHardware = (patch: Partial<RobotHardwareConfig>, recalcPins = false, recalcPids = false) => {
    const merged: RobotHardwareConfig = { ...hardwareConfig, ...patch };
    if (merged.sensorCount === 2 || merged.sensorCount === 4) {
      merged.sensorMode = 'direct';
    }
    if (recalcPins) {
      merged.pins = estimateRobotPins(merged.mcu, merged.sensorCount, merged.sensorMode);
    }
    if (recalcPids) {
      merged.pids = computeAutoPidProfiles(merged.motorRpm, merged.sensorCount);
    }
    onChangeHardwareConfig(merged);
  };

  const barBtn = `inline-flex items-center gap-1.5 h-8 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer disabled:opacity-45 ${
    isLight
      ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700'
      : 'bg-[#111725] hover:bg-slate-800 border-slate-800 text-slate-200'
  }`;

  const barSelect = `h-8 rounded-lg border px-2.5 text-xs font-semibold outline-none cursor-pointer transition disabled:opacity-45 ${
    isLight
      ? 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
      : 'bg-[#111725] border-slate-800 text-slate-100 hover:border-slate-700'
  }`;

  return (
    <div
      className={`${
        isFullscreen ? 'fixed inset-0 z-[9999]' : 'w-full h-full relative'
      } flex flex-col ${
        isLight ? 'bg-[#f4f6fa] text-slate-800' : 'bg-[#070a12] text-slate-100'
      } select-none overflow-hidden transition-colors`}
    >
      {/* Hidden File Input for PDF / Track Upload */}
      <input
        ref={pdfInputRef}
        type="file"
        accept=".pdf,image/*"
        onChange={handleUploadTrackFile}
        className="hidden"
      />

      {/* ── SLIM TOP ENGINEERING TOOLBAR (Single clean row, zero emoji clutter) ── */}
      <header
        className={`shrink-0 border-b px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
          isLight
            ? 'bg-white border-slate-200/90'
            : 'bg-[#0c101a] border-slate-800/90'
        }`}
      >
        {/* Left: Track Selection & PDF Tools */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <select
            value={selectedTrackId}
            disabled={isRunning}
            aria-label="Lintasan"
            onChange={(event) => handleSelectTrack(event.target.value)}
            className={barSelect}
          >
            {tracks.map((track) => (
              <option key={track.id} value={track.id}>
                {track.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={isRunning}
            onClick={() => pdfInputRef.current?.click()}
            className={barBtn}
            title="Upload file PDF atau gambar lintasan kustom"
          >
            <Upload className="w-3.5 h-3.5 opacity-75" />
            <span className="hidden sm:inline">Upload PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPdfModal((v) => !v)}
            className={`${barBtn} ${
              showPdfModal ? (isLight ? '!bg-slate-900 !text-white !border-slate-900' : '!bg-slate-100 !text-slate-900 !border-slate-100') : ''
            }`}
            title="Paket contoh lintasan PDF siap pakai"
          >
            <FileText className="w-3.5 h-3.5 opacity-75" />
            <span className="hidden md:inline">Contoh Track</span>
          </button>
        </div>

        {/* Right: Camera, Zoom, Playback Speed, Trail, Fullscreen & Inspector Toggle */}
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={cameraMode}
            aria-label="Kamera"
            onChange={(e) => setCameraMode(e.target.value as CameraViewMode)}
            className={barSelect}
          >
            <option value="chase_cam">Chase Cam</option>
            <option value="pov_cam">Kamera Robot</option>
            <option value="3d_persp">3D Perspektif</option>
            <option value="2d_top">2D Atas</option>
          </select>

          <div
            className={`inline-flex items-center rounded-lg border overflow-hidden h-8 ${
              isLight ? 'bg-white border-slate-200' : 'bg-[#111725] border-slate-800'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (cameraMode === 'chase_cam' || cameraMode === 'pov_cam') {
                  setChaseZoom((z) => Math.max(0.8, Number((z - 0.25).toFixed(2))));
                } else {
                  setCamZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))));
                }
              }}
              className={`px-1.5 h-full transition cursor-pointer ${
                isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-slate-800 text-slate-300'
              }`}
              title="Perkecil tampilan"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-[11px] font-mono font-semibold opacity-80">
              {cameraMode === 'chase_cam' || cameraMode === 'pov_cam'
                ? `${chaseZoom.toFixed(1)}×`
                : `${Math.round(camZoom * 100)}%`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (cameraMode === 'chase_cam' || cameraMode === 'pov_cam') {
                  setChaseZoom((z) => Math.min(4.0, Number((z + 0.25).toFixed(2))));
                } else {
                  setCamZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))));
                }
              }}
              className={`px-1.5 h-full transition cursor-pointer ${
                isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-slate-800 text-slate-300'
              }`}
              title="Perbesar tampilan"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <select
            value={playbackRate}
            aria-label="Laju simulasi"
            onChange={(event) => setPlaybackRate(Number(event.target.value))}
            className={`${barSelect} font-mono`}
            title="Kecepatan jalannya simulasi"
          >
            <option value={0.1}>0.1×</option>
            <option value={0.25}>0.25×</option>
            <option value={0.5}>0.5×</option>
            <option value={1}>1.0×</option>
            <option value={2}>2.0×</option>
          </select>

          <button
            type="button"
            onClick={() => setShowTrail((v) => !v)}
            className={`${barBtn} ${
              showTrail
                ? isLight
                  ? '!bg-sky-50 !border-sky-300 !text-sky-700'
                  : '!bg-sky-500/15 !border-sky-500/40 !text-sky-300'
                : ''
            }`}
            title="Tampilkan atau sembunyikan jejak lintasan robot"
          >
            <Route className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Jejak</span>
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className={barBtn}
            title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowRightPanel((v) => !v)}
            className={`${barBtn} ${
              showRightPanel
                ? isLight
                  ? '!bg-slate-900 !text-white !border-slate-900'
                  : '!bg-slate-800 !text-white !border-slate-700'
                : ''
            }`}
            title={showRightPanel ? 'Sembunyikan panel kontrol kanan' : 'Tampilkan panel kontrol kanan'}
          >
            {showRightPanel ? <PanelRightClose className="w-3.5 h-3.5" /> : <PanelRightOpen className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* ── MAIN WORKSPACE SPLIT: LEFT ARENA VIEWPORT + RIGHT DOCKED CONTROLLER PANEL ── */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* LEFT: ARENA VIEWPORT + BOTTOM RUN CONFIG & TRANSPORT DOCK */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {/* Unobstructed 3D/2D Track Canvas */}
          <div className="relative flex-1 min-h-[260px] w-full overflow-hidden">
            {/* Minimal Top-Right Floating Timer & Live Status HUD */}
            <div className="absolute top-3 right-3 z-20 flex items-center gap-2 pointer-events-none">
              {trackResults.length > 0 && (
                <div
                  className={`px-2.5 py-1 rounded-lg border font-mono text-[11px] font-semibold backdrop-blur-sm ${
                    isLight
                      ? 'bg-white/90 border-slate-200 text-emerald-700 shadow-2xs'
                      : 'bg-[#0b101b]/90 border-slate-800 text-emerald-400'
                  }`}
                >
                  Best: {Math.min(...trackResults.map((r) => r.seconds)).toFixed(2)}s
                </div>
              )}
              <div
                className={`px-3 py-1 rounded-lg border font-mono text-xs font-bold backdrop-blur-sm flex items-center gap-2 ${
                  isLight
                    ? 'bg-white/92 border-slate-200 text-slate-900 shadow-2xs'
                    : 'bg-[#0b101b]/90 border-slate-800 text-slate-100'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isRunning
                      ? isPaused
                        ? 'bg-amber-500'
                        : 'bg-emerald-500 animate-pulse'
                      : 'bg-slate-400'
                  }`}
                />
                <span>Time: {simElapsedSec.toFixed(2)} s</span>
              </div>
            </div>

            {/* Clean PDF Samples Modal Overlay (only when explicitly opened) */}
            {showPdfModal && (
              <div
                className={`absolute top-3 left-3 right-3 z-30 max-w-2xl rounded-xl border p-4 shadow-xl backdrop-blur-md ${
                  isLight
                    ? 'bg-white/95 border-slate-200 text-slate-800'
                    : 'bg-[#0c101a]/95 border-slate-800 text-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-500/15">
                  <div>
                    <h4 className="text-xs font-bold">Contoh Lintasan PDF Siap Pakai</h4>
                    <p className="text-[11px] opacity-65">
                      Klik lintasan untuk langsung dimuat di arena atau unduh file PDF-nya untuk dicetak.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPdfModal(false)}
                    className={`p-1 rounded-lg cursor-pointer ${
                      isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                    }`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'oval', label: 'Basic Oval', href: '/tracks/track-basic-oval.pdf' },
                    { id: 'maze', label: 'Perempatan Maze', href: '/tracks/track-perempatan-maze.pdf' },
                    { id: 'pro', label: 'Lintasan Lomba Pro', href: '/tracks/track-lomba-pro.pdf' },
                  ].map((sample) => (
                    <div
                      key={sample.id}
                      className={`rounded-lg border p-2.5 flex items-center justify-between gap-2 ${
                        isLight ? 'bg-slate-50 border-slate-200' : 'bg-[#090d16] border-slate-800'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectTrack(sample.id);
                          setShowPdfModal(false);
                        }}
                        className="text-xs font-semibold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer text-left truncate"
                      >
                        {sample.label}
                      </button>
                      <a
                        href={sample.href}
                        download
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-semibold shrink-0 ${
                          isLight
                            ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                            : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <Download className="w-3 h-3" />
                        PDF
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <canvas
              ref={viewportCanvasRef}
              width={1280}
              height={760}
              aria-label="Lintasan robot"
              onClick={handleCanvasClick}
              onMouseDown={(e) => {
                if (placementTool !== 'none') return;
                dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
              }}
              onMouseMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.lastX;
                const dy = e.clientY - dragRef.current.lastY;
                dragRef.current.lastX = e.clientX;
                dragRef.current.lastY = e.clientY;
                if (cameraMode === '3d_persp') {
                  setCamYaw((y) => y + dx * 0.006);
                  setCamPitch((p) => Math.max(0.3, Math.min(1.35, p + dy * 0.005)));
                } else if (cameraMode === 'chase_cam' || cameraMode === 'pov_cam') {
                  setChaseYawOffset((y) => y + dx * 0.007);
                  setChaseTiltDeg((t) => Math.max(8, Math.min(76, Math.round(t - dy * 0.25))));
                }
              }}
              onMouseUp={() => {
                dragRef.current.active = false;
              }}
              onMouseLeave={() => {
                dragRef.current.active = false;
              }}
              onWheel={(e) => {
                if (cameraMode === 'chase_cam' || cameraMode === 'pov_cam') {
                  setChaseZoom((z) => Math.max(0.8, Math.min(4.0, Number((z - e.deltaY * 0.0012).toFixed(2)))));
                } else {
                  setCamZoom((z) => Math.max(0.55, Math.min(2.2, z - e.deltaY * 0.0008)));
                }
              }}
              className={`w-full h-full block ${
                placementTool !== 'none' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
              }`}
            />

            {/* IDLINEBOT-Style Bottom-Left Camera Controls (2.5x · 45° · 100° · Follow) */}
            {(cameraMode === 'chase_cam' || cameraMode === 'pov_cam') && (
              <div
                className={`absolute bottom-3 left-3 z-20 flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg border backdrop-blur-sm text-[11px] font-mono ${
                  isLight
                    ? 'bg-white/90 border-slate-200 text-slate-700 shadow-xs'
                    : 'bg-[#0b101b]/88 border-slate-800 text-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    const presets = [1.5, 2.0, 2.5, 3.2];
                    const next = presets.find((p) => p > chaseZoom + 0.05) ?? presets[0];
                    setChaseZoom(next);
                  }}
                  title="Klik untuk ganti preset Zoom (atau scroll mouse)"
                  className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer transition ${
                    isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  {chaseZoom.toFixed(1)}×
                </button>
                <span className="opacity-30">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const tilts = [20, 45, 62, 72];
                    const next = tilts.find((t) => t > chaseTiltDeg + 3) ?? tilts[0];
                    setChaseTiltDeg(next);
                  }}
                  title="Klik untuk ganti sudut kemiringan kamera (atau drag vertikal)"
                  className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer transition ${
                    isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  {chaseTiltDeg}°
                </button>
                <span className="opacity-30">·</span>
                <button
                  type="button"
                  onClick={() => {
                    const fovs = [80, 100, 115];
                    const next = fovs.find((f) => f > chaseFovDeg + 4) ?? fovs[0];
                    setChaseFovDeg(next);
                  }}
                  title="Klik untuk ganti FOV lensa kamera"
                  className={`px-1.5 py-0.5 rounded font-semibold cursor-pointer transition ${
                    isLight ? 'hover:bg-slate-100' : 'hover:bg-slate-800'
                  }`}
                >
                  {chaseFovDeg}°
                </button>
                {cameraMode === 'chase_cam' && (
                  <>
                    <span className="opacity-30">·</span>
                    <button
                      type="button"
                      onClick={() => {
                        setChaseFollowHeading((v) => !v);
                        setChaseYawOffset(0);
                      }}
                      title="Ikuti arah hadap robot atau kunci orientasi lintasan seperti mode kalibrasi"
                      className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold cursor-pointer transition ${
                        chaseFollowHeading
                          ? isLight
                            ? 'bg-sky-100 text-sky-700'
                            : 'bg-sky-500/20 text-sky-300'
                          : isLight
                          ? 'hover:bg-slate-100 text-slate-600'
                          : 'hover:bg-slate-800 text-slate-400'
                      }`}
                    >
                      {chaseFollowHeading ? 'Follow Arah' : 'Sudut Tetap'}
                    </button>
                  </>
                )}
                {(Math.abs(chaseYawOffset) > 0.05 || chaseTiltDeg !== 45 || chaseZoom !== 2.5) && (
                  <button
                    type="button"
                    onClick={() => {
                      setChaseZoom(2.5);
                      setChaseTiltDeg(45);
                      setChaseFovDeg(100);
                      setChaseYawOffset(0);
                    }}
                    title="Reset sudut kamera ke standar (2.5× · 45° · 100°)"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-sans font-semibold cursor-pointer transition ${
                      isLight ? 'hover:bg-slate-100 text-slate-500' : 'hover:bg-slate-800 text-slate-400'
                    }`}
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            {/* Minimal Onboard Sensor Strip HUD in Kamera Robot (POV) */}
            {cameraMode === 'pov_cam' && placementTool === 'none' && (
              <div
                className={`absolute bottom-3 right-3 z-20 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border backdrop-blur-sm pointer-events-none ${
                  isLight
                    ? 'bg-white/90 border-slate-200 text-slate-700 shadow-xs'
                    : 'bg-[#0b101b]/90 border-slate-800 text-slate-200'
                }`}
              >
                <span className="text-[10px] font-mono font-semibold opacity-65">SENSOR</span>
                <div className="flex items-center gap-0.5">
                  {sensorReadings.map((on, idx) => (
                    <span
                      key={idx}
                      className={`w-2 h-3 rounded-[2px] transition-colors ${
                        on
                          ? 'bg-cyan-400 shadow-[0_0_6px_rgba(34,211,238,0.8)]'
                          : isLight
                          ? 'bg-slate-200'
                          : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Placement Mode Banner */}
            {placementTool !== 'none' && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-slate-900 text-white border border-slate-700 text-xs font-semibold shadow-lg flex items-center gap-3">
                <span>
                  {placementTool === 'start' && 'Klik pada lantai arena untuk memindahkan titik START'}
                  {placementTool === 'finish' && 'Klik pada lantai arena untuk memindahkan titik FINIS'}
                  {placementTool === 'robot' && 'Klik pada lantai arena untuk memindahkan posisi Robot'}
                  {placementTool === 'draw_line' && 'Klik titik-titik pada arena untuk menggambar garis lintasan'}
                </span>
                <button
                  type="button"
                  onClick={() => setPlacementTool('none')}
                  className="px-2.5 py-0.5 rounded-full bg-sky-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            )}
          </div>

          {/* ── BOTTOM VIEWPORT CONTROL & TRANSPORT BAR (IDLINEBOT-style) ── */}
          <div
            className={`shrink-0 border-t px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 text-xs ${
              isLight
                ? 'bg-white border-slate-200/90 text-slate-700'
                : 'bg-[#0c101a] border-slate-800/90 text-slate-200'
            }`}
          >
            {/* Left: MEMORY/PLAN + START AT (ST/CP) + START INDEX */}
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-55">Memory / Plan</span>
                <select
                  value={currentPlan?.planId ?? ''}
                  disabled={isRunning || !plans.length}
                  aria-label="Plan"
                  onChange={(event) => {
                    setStartStep(null);
                    onChangePlans(plans, Number(event.target.value));
                  }}
                  className={`${barSelect} h-7 text-[11px]`}
                >
                  {!currentPlan && <option value="">Belum ada Plan</option>}
                  {(plans.length ? plans : currentPlan ? [currentPlan] : []).map((plan) => (
                    <option key={plan.planId} value={plan.planId}>
                      Memory {String(plan.planId).padStart(2, '0')} (Plan {plan.planId})
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-55">Start At</span>
                <select
                  value={activeCheckpoint}
                  disabled={isRunning}
                  aria-label="Titik Start atau Checkpoint"
                  onChange={(e) => handleJumpToCheckpoint(Number(e.target.value))}
                  className={`${barSelect} h-7 text-[11px] font-mono`}
                >
                  <option value={0}>ST (Start Utama)</option>
                  {[1, 2, 3, 4, 5, 6].map((cpId) => (
                    <option key={cpId} value={cpId}>
                      CP {String(cpId).padStart(2, '0')} {checkpoints[cpId]?.saved ? '' : '(Kosong)'}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-0.5">
                <span className="text-[9px] font-bold uppercase tracking-wider opacity-55">Start Index</span>
                <select
                  value={chosenStep ?? ''}
                  disabled={isRunning || !steps.length}
                  aria-label="Mulai dari langkah"
                  onChange={(event) =>
                    setStartStep(event.target.value === '' ? null : Number(event.target.value))
                  }
                  className={`${barSelect} h-7 text-[11px] font-mono`}
                >
                  <option value="">Awal (#0)</option>
                  {steps.map((step, index) => (
                    <option key={index} value={step.index}>
                      Index #{step.index}
                    </option>
                  ))}
                </select>
              </label>

              {/* Compact Live Telemetry Strip */}
              <div
                className={`hidden xl:flex items-center gap-2.5 self-end h-7 px-2.5 rounded-lg border font-mono text-[11px] ${
                  isLight ? 'bg-slate-50 border-slate-200 text-slate-600' : 'bg-[#090d16] border-slate-800 text-slate-300'
                }`}
              >
                <span>
                  PWM <strong className={isLight ? 'text-slate-900' : 'text-white'}>{liveSpeeds.l}/{liveSpeeds.r}</strong>
                </span>
                {hardwareConfig.hasEncoder && (
                  <>
                    <span className="opacity-30">|</span>
                    <span>
                      ENC <strong>{encoderLeft}/{encoderRight}</strong>
                    </span>
                  </>
                )}
                {hardwareConfig.ultrasonicMode !== 'none' && (
                  <>
                    <span className="opacity-30">|</span>
                    <span>
                      ULTRA <strong>{ultrasonicCm}cm</strong>
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Right: Transport Controls (Run/Stop, Pause, Reset, Reset Start: ON/OFF) */}
            <div className="flex flex-wrap items-center gap-1.5 self-end">
              {onToggleRun && (
                <button
                  type="button"
                  disabled={!isRunning && !steps.length}
                  onClick={onToggleRun}
                  className={`inline-flex items-center gap-1.5 h-8 px-4 rounded-lg text-xs font-semibold text-white transition cursor-pointer disabled:opacity-45 ${
                    isRunning
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-sky-600 hover:bg-sky-500'
                  }`}
                >
                  {isRunning ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                  <span>{isRunning ? 'Stop' : 'Run'}</span>
                </button>
              )}

              {isRunning && (
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    isPaused
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => resetRobotToStart()}
                disabled={isRunning}
                className={barBtn}
                title="Kembalikan robot ke posisi Start"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={() => setResetStartOnStop((v) => !v)}
                className={`${barBtn} ${
                  resetStartOnStop
                    ? isLight
                      ? '!bg-sky-50 !border-sky-300 !text-sky-700'
                      : '!bg-sky-500/15 !border-sky-500/40 !text-sky-300'
                    : ''
                }`}
                title="Jika ON, robot otomatis kembali ke posisi Start/CP saat berhenti"
              >
                <span>Reset Start: {resetStartOnStop ? 'ON' : 'OFF'}</span>
              </button>

              {/* Compact Status Pill */}
              <div
                className={`hidden 2xl:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-[11px] font-medium ${
                  execStatus.stoppedByInterrupt
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                    : isLight
                    ? 'border-slate-200 bg-slate-50 text-slate-600'
                    : 'border-slate-800 bg-[#090d16] text-slate-300'
                }`}
              >
                {execStatus.stoppedByInterrupt ? (
                  <OctagonAlert className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                )}
                <span className="truncate max-w-[200px]">{execStatus.message}</span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: CLEAN DOCKED ROBOT CONTROLLER & ENGINEERING INSPECTOR */}
        {showRightPanel && (
          <RobotSimulatorPanel
            isLight={isLight}
            isRunning={isRunning}
            isPaused={isPaused}
            rightTab={rightTab}
            setRightTab={setRightTab}
            hardwareConfig={hardwareConfig}
            updateHardware={updateHardware}
            plans={plans}
            activePlanId={activePlanId}
            currentPlan={currentPlan}
            steps={steps}
            chosenStep={chosenStep}
            setStartStep={setStartStep}
            onChangePlans={onChangePlans}
            onSyncToCodeAndBlocks={onSyncToCodeAndBlocks}
            onToggleRun={onToggleRun}
            expandedStep={expandedStep}
            setExpandedStep={setExpandedStep}
            newStepIndex={newStepIndex}
            addStep={addStep}
            editStep={editStep}
            changeStop={changeStop}
            replacePlanItems={replacePlanItems}
            oledMenuPage={oledMenuPage}
            setOledMenuPage={setOledMenuPage}
            oledCursor={oledCursor}
            setOledCursor={setOledCursor}
            sensorReadings={sensorReadings}
            sensorAnalog={sensorAnalog}
            sensorSensitivity={sensorSensitivity}
            setSensorSensitivity={setSensorSensitivity}
            calSlot={calSlot}
            setCalSlot={setCalSlot}
            liveSpeeds={liveSpeeds}
            simElapsedSec={simElapsedSec}
            execStatus={execStatus}
            freeMoveMode={freeMoveMode}
            setFreeMoveMode={setFreeMoveMode}
            isGelengActive={isGelengActive}
            setIsGelengActive={setIsGelengActive}
            placementTool={placementTool}
            setPlacementTool={setPlacementTool}
            initialHeadingDeg={initialHeadingDeg}
            onHeadingChange={(val) => {
              setInitialHeadingDeg(val);
              resetRobotToStart(startPos.x, startPos.y, val);
            }}
            onSaveCheckpoint={handleSaveCurrentToCheckpoint}
            activeCheckpoint={activeCheckpoint}
            robotChassisStyle={robotChassisStyle}
            setRobotChassisStyle={setRobotChassisStyle}
            autoFinish={autoFinish}
            setAutoFinish={setAutoFinish}
            onStartDrawTrack={() => {
              setSelectedTrackId('empty');
              setLastDrawPoint(null);
              setPlacementTool(placementTool === 'draw_line' ? 'none' : 'draw_line');
            }}
          />
        )}
      </div>
    </div>
  );
};
export default RobotArena3D;

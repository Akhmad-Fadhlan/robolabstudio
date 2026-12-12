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
  advanceRobotDrive,
  getRobotOpticalLayout,
  ROBOT_AXLE_OFFSET,
  robotDriveGeometry,
  DEFAULT_ROBOT_TRACK,
} from '../types/robotSimulator';
import { RobotSimulatorPanel } from './RobotSimulatorPanel';
import {
  createRobotArenaThreeScene,
  type RobotArenaThreeController,
  type RobotCameraMode,
  type RobotChassisFinish,
} from './simulator/robotArenaThreeScene';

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

type CameraViewMode = RobotCameraMode;
type PlacementTool = 'none' | 'start' | 'finish' | 'robot' | 'draw_line';

interface TrackPreset {
  id: string;
  name: string;
  pdfUrl?: string;
  type: 'empty' | 'oval' | 'maze' | 'pro' | 'slalom' | 'championship' | 'custom_pdf';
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
  // Chase Cam & Robot Cam parameters (2.5x · 45° · 100°)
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
      name: 'Oval Latihan',
      type: 'oval',
      pdfUrl: '/tracks/track-basic-oval.pdf',
    },
    {
      id: 'maze',
      name: 'Labirin Perempatan',
      type: 'maze',
      pdfUrl: '/tracks/track-perempatan-maze.pdf',
    },
    {
      id: 'pro',
      name: 'Lintasan Kompetisi',
      type: 'pro',
      pdfUrl: '/tracks/track-lomba-pro.pdf',
    },
    {
      id: 'slalom',
      name: 'Sirkuit Slalom Nasional',
      type: 'slalom',
    },
    {
      id: 'championship',
      name: 'Sirkuit Kejuaraan Pro',
      type: 'championship',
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
  const [startPos, setStartPos] = useState<{ x: number; y: number }>({ x: DEFAULT_ROBOT_TRACK.start.x, y: DEFAULT_ROBOT_TRACK.start.y });
  const [finishPos, setFinishPos] = useState<{ x: number; y: number }>({ ...DEFAULT_ROBOT_TRACK.finish });
  const [initialHeadingDeg, setInitialHeadingDeg] = useState<number>(DEFAULT_ROBOT_TRACK.start.deg); // -90 = facing UP

  // Docked right engineering inspector & modals
  const [rightTab, setRightTab] = useState<'gui' | 'plan' | 'pid' | 'hardware'>('gui');
  const [showRightPanel, setShowRightPanel] = useState<boolean>(true);
  const [showPdfModal, setShowPdfModal] = useState<boolean>(false);
  const [robotChassisStyle, setRobotChassisStyle] = useState<RobotChassisFinish>('print_cobalt');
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
    2: { x: 155, y: 340, deg: -90, stepIndex: 1, saved: true },
    3: { x: 155, y: 340, deg: 0, stepIndex: 2, saved: true },
    4: { x: 1035, y: 340, deg: 0, stepIndex: 3, saved: true },
    5: { x: 1035, y: 340, deg: -90, stepIndex: 4, saved: true },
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
  const trackResults = results.filter(result => result.trackId === selectedTrackId).sort((a,b) => a.seconds - b.seconds);
  const rankedStart = useRef(false);
  useEffect(() => { setResults([]); }, [startPos.x, startPos.y, finishPos.x, finishPos.y, initialHeadingDeg, customSegments, selectedTrackId]);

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
  const addStep = (preset: Partial<Omit<RobotPlanStep, 'type' | 'blockId' | 'index'>> = {}) => {
    if (!currentPlan || newStepIndex === undefined) return;
    const items: RobotPlan['items'] = [...currentPlan.items, {
      type: 'step', index: newStepIndex, triggerMode: 'MOTION', sensorPattern: getDefaultSensorPattern(hardwareConfig.sensorCount),
      logicOp: 'OR', action: 'MAJU', triggerValue: 500, triggerUnit: 'ms', brake: 0,
      speedL: 80, speedR: 80, pidId: 0, speedA: 0, timerValue: 0, timerUnit: 'ms', lineColor: 'HITAM', ...preset,
    }];
    replacePlanItems(items);
    setExpandedStep(items.length - 1);
  };
  const [expandedStep, setExpandedStep] = useState<number | null>(null);

  // Robot live state
  const [, setRobotPose] = useState<{ x: number; y: number; theta: number }>({
    x: DEFAULT_ROBOT_TRACK.start.x,
    y: DEFAULT_ROBOT_TRACK.start.y,
    theta: DEFAULT_ROBOT_TRACK.start.deg * Math.PI / 180,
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
    message: 'Siap menjalankan program',
    stoppedByInterrupt: false,
  });

  // Trail history & step transition markers
  const trailRef = useRef<Array<{ x: number; y: number }>>([]);
  const stepMarkersRef = useRef<Array<{ x: number; y: number; stepIndex: number; action: string }>>([]);
  const viewportCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeSceneRef = useRef<RobotArenaThreeController | null>(null);
  const viewportSizeRef = useRef<{ width: number; height: number }>({ width: 960, height: 600 });
  const trackSurfaceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackImageDataRef = useRef<ImageData | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Mount Three.js WebGL PBR CAD scene once and observe viewport CSS dimensions
  useEffect(() => {
    const canvas = viewportCanvasRef.current;
    if (!canvas) return;
    const ctrl = createRobotArenaThreeScene(canvas, trackSurfaceCanvasRef.current);
    threeSceneRef.current = ctrl;

    const updateSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        viewportSizeRef.current = {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      }
    };
    updateSize();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        if (width > 20 && height > 20) {
          viewportSizeRef.current = { width: Math.round(width), height: Math.round(height) };
        }
      });
      observer.observe(canvas);
    }
    return () => {
      observer?.disconnect();
      ctrl.dispose();
      threeSceneRef.current = null;
    };
  }, []);

  // Mutable simulation physics state inside RAF
  const simStateRef = useRef({
    x: DEFAULT_ROBOT_TRACK.start.x,
    y: DEFAULT_ROBOT_TRACK.start.y,
    theta: DEFAULT_ROBOT_TRACK.start.deg * Math.PI / 180,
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
    motorSpeedL: 0,
    motorSpeedR: 0,
    wheelAngleL: 0,
    wheelAngleR: 0,
    finished: false,
  });

  // Drag orbit state
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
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
    } else if (currentTrack.type === 'slalom') {
      // National Slalom Competition Track: Start bottom-left -> S-curve -> 90° acute turns -> inverse zone -> chicane -> Finish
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
    } else if (currentTrack.type === 'championship') {
      // Pro Championship Track: High-speed technical circuit with loops, acute turns & intersections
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

      const champCrosses = [
        [100, 480, 220, 480],
        [100, 290, 220, 290],
        [680, 105, 680, 215],
        [500, 500, 620, 500],
        [780, 560, 780, 680],
        [970, 380, 1090, 380],
      ];
      for (const [x1, y1, x2, y2] of champCrosses) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    }

    trackImageDataRef.current = ctx.getImageData(0, 0, TRACK_W, TRACK_H);
    threeSceneRef.current?.setTrackCanvas(off);
    threeSceneRef.current?.markTrackDirty();
  }, [selectedTrackId, tracks, customSegments]);

  useEffect(() => {
    rebuildTrackSurface();
  }, [rebuildTrackSurface]);

  // Adjust default Start/Finish and Checkpoints when switching preset track
  const handleSelectTrack = (id: string) => {
    setSelectedTrackId(id);
    setActiveCheckpoint(0);
    if (id !== 'empty' && !['oval', 'maze', 'pro', 'slalom', 'championship'].includes(id)) return;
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
      setStartPos({ x: DEFAULT_ROBOT_TRACK.start.x, y: DEFAULT_ROBOT_TRACK.start.y });
      setFinishPos({ ...DEFAULT_ROBOT_TRACK.finish });
      setCheckpoints({
        1: { x: 155, y: 520, deg: -90, stepIndex: 0, saved: true },
        2: { x: 155, y: 340, deg: -90, stepIndex: 1, saved: true },
        3: { x: 155, y: 340, deg: 0, stepIndex: 2, saved: true },
        4: { x: 1035, y: 340, deg: 0, stepIndex: 3, saved: true },
        5: { x: 1035, y: 340, deg: -90, stepIndex: 4, saved: true },
      });
      resetRobotToStart(DEFAULT_ROBOT_TRACK.start.x, DEFAULT_ROBOT_TRACK.start.y, DEFAULT_ROBOT_TRACK.start.deg);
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
    } else if (id === 'slalom') {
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
    } else if (id === 'championship') {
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
        motorSpeedL: 0,
        motorSpeedR: 0,
        wheelAngleL: 0,
        wheelAngleR: 0,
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
        message: 'Siap menjalankan program',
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

      const rScale = robotDriveGeometry(hardwareConfig).scale;
      const { sensors } = getRobotOpticalLayout(count);
      const lumaThreshold = Math.round((sensorSensitivity / 100) * 230);
      const cosT = Math.cos(rTheta);
      const sinT = Math.sin(rTheta);

      for (let i = 0; i < count; i++) {
        // The simulation origin is the axle, 12 model units behind the chassis origin.
        const lx = sensors[i].x + ROBOT_AXLE_OFFSET;
        const ly = sensors[i].z;
        const sx = Math.round(rx + (lx * cosT - ly * sinT) * rScale);
        const sy = Math.round(ry + (lx * sinT + ly * cosT) * rScale);
        if (sx < 0 || sx >= TRACK_W || sy < 0 || sy >= TRACK_H) continue;
        // Average a small optical footprint instead of sampling a single pixel.
        let total = 0;
        let samples = 0;
        for (const dx of [-2, 0, 2]) {
          for (const dy of [-2, 0, 2]) {
            const px = Math.max(0, Math.min(TRACK_W - 1, sx + dx));
            const py = Math.max(0, Math.min(TRACK_H - 1, sy + dy));
            const idx = (py * TRACK_W + px) * 4;
            total += 0.299 * img.data[idx] + 0.587 * img.data[idx + 1] + 0.114 * img.data[idx + 2];
            samples++;
          }
        }
        const luma = total / samples;
        analogVals[i] = Math.round((luma / 255) * 4095);
        const isDark = luma < lumaThreshold;
        results[i] = lineColor === 'HITAM' ? isDark : !isDark;
      }
      sensorAnalogRef.current = analogVals;
      return results;
    },
    [hardwareConfig.sensorCount, hardwareConfig.robotScale, hardwareConfig.wheelDiameterMm, sensorSensitivity]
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
        name: file.name.replace(/\.pdf$/i, ''),
        type: 'custom_pdf',
        customCanvas: offCanvas,
      };
      setTracks((prev) => [...prev, newTrack]);
      setSelectedTrackId(newId);
    } catch (err) {
      console.error('Gagal memuat file arena PDF:', err);
    }
  };

  // Jump to or save a Checkpoint (ST, CP1..CP6)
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
      rankedStart.current = !cp?.saved && chosenStep === null;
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
        motorSpeedL: 0,
        motorSpeedR: 0,
        wheelAngleL: 0,
        wheelAngleR: 0,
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
            message: `Program ${currentPlan.planId} selesai (${(s.elapsedMs / 1000).toFixed(2)}s)`,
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
              return Math.abs(s.encL - s.stageStartEncL) >= targetVal - 1e-6;
            }
            if (hardwareConfig.hasEncoder && unit === 'enc_r') {
              return Math.abs(s.encR - s.stageStartEncR) >= targetVal - 1e-6;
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
                  message: `Langkah ${step.index} · Menunggu pola sensor ${step.sensorPattern}`,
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
              message: `Langkah ${step.index} · ${{MAJU:"Maju",MUNDUR:"Mundur",LEFT:"Putar kiri",RIGHT:"Putar kanan",PAUSE:"Jeda"}[step.action]} selama ${trigVal} ${step.triggerUnit === 'ms' ? 'ms' : step.triggerUnit === 'enc_l' ? 'pulsa kiri' : 'pulsa kanan'} · PWM ${step.speedL}/${step.speedR}`,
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
              message: `Langkah ${step.index} · Rem ${brakeMs} ms`,
              stoppedByInterrupt: false,
            });

            if (s.elapsedMs - s.stageStartMs >= brakeMs) {
              if (hasStopAfterAction) {
                s.finished = true;
                setLiveSpeeds({ l: 0, r: 0 });
                setExecStatus({
                  stepIndex: step.index,
                  stage: 'STOPPED (ACTION)',
                  message: `Diinterupsi pada Index #${step.index} (Tahap Action)`,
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
              message: `Langkah ${step.index} · Ikuti garis, PWM ${step.speedA} · ${step.timerValue} ${step.timerUnit === 'ms' ? 'ms' : step.timerUnit === 'enc_l' ? 'pulsa kiri' : 'pulsa kanan'}`,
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
                  message: `Diinterupsi pada Index #${step.index} (Tahap Speed A)`,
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

          // Motor motion, wheel rotation and encoder pulses share the same geometry.
          // Limit travel in encoder-controlled phases so frame rate cannot overshoot a turn.
          const unit = s.subStage === 'ACTION' && step.action !== 'PAUSE' ? step.triggerUnit
            : s.subStage === 'SPEED_A' ? step.timerUnit : 'ms';
          const target = s.subStage === 'ACTION' ? step.triggerValue : step.timerValue;
          const limit: Parameters<typeof advanceRobotDrive>[5] = hardwareConfig.hasEncoder && (unit === 'enc_l' || unit === 'enc_r')
            ? { unit, remaining: target - (unit === 'enc_l' ? s.encL - s.stageStartEncL : s.encR - s.stageStartEncR) }
            : undefined;
          const motion = advanceRobotDrive(s, hardwareConfig, s.finished ? 0 : cmdSpeedL, s.finished ? 0 : cmdSpeedR, dtMs, limit);
          Object.assign(s, motion);
          s.x = Math.max(35, Math.min(TRACK_W - 35, s.x));
          s.y = Math.max(35, Math.min(TRACK_H - 35, s.y));
          s.elapsedMs += dtMs;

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
            if (rankedStart.current) {
              setResults(previous => [
                { trackId: selectedTrackId, planId: currentPlan.planId, seconds: s.elapsedMs / 1000 },
                ...previous.slice(0, 29),
              ]);
            }
            setExecStatus({
              stepIndex: step.index,
              stage: 'FINISH',
              message: `Finish tercapai · ${(s.elapsedMs / 1000).toFixed(2)}s`,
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
      const threeCtrl = threeSceneRef.current;
      const trackSurface = trackSurfaceCanvasRef.current;
      if (!threeCtrl || !trackSurface) return;
      const s = simStateRef.current;
      const { width, height } = viewportSizeRef.current;
      if (width < 20 || height < 20) return;

      threeCtrl.render({
        width,
        height,
        isLight,
        cameraMode,
        camYaw,
        camPitch,
        camZoom,
        chaseZoom,
        chaseTiltDeg,
        chaseFovDeg,
        chaseYawOffset,
        chaseFollowHeading,
        robotX: s.x,
        robotY: s.y,
        robotTheta: s.theta,
        robotScale: hardwareConfig.robotScale || 1.0,
        wheelDiameterMm: hardwareConfig.wheelDiameterMm,
        wheelAngleL: s.wheelAngleL,
        wheelAngleR: s.wheelAngleR,
        chassisFinish: robotChassisStyle,
        sensorCount: hardwareConfig.sensorCount,
        sensorReadings,
        hasEncoder: hardwareConfig.hasEncoder,
        ultrasonicMode: hardwareConfig.ultrasonicMode,
        isRunning,
        planId: currentPlan?.planId ?? 1,
        stepIndex: execStatus.stepIndex ?? chosenStep ?? 0,
        speedL: liveSpeeds.l,
        speedR: liveSpeeds.r,
        startPos,
        finishPos,
        checkpoints: Object.entries(checkpoints)
          .filter(([, cp]) => cp.saved)
          .map(([cpKey, cp]) => ({
            id: Number(cpKey),
            x: cp.x,
            y: cp.y,
            deg: cp.deg,
            active: activeCheckpoint === Number(cpKey),
          })),
        showTrail,
        trail: trailRef.current,
        stepMarkers: stepMarkersRef.current,
      });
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

  // Convert click on WebGL canvas to exact 2D track coordinates via Three.js Raycaster
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isRunning) return;
    const effectiveTool = placementTool !== 'none' ? placementTool : freeMoveMode ? 'robot' : 'none';
    if (effectiveTool === 'none') return;
    const canvas = viewportCanvasRef.current;
    const threeCtrl = threeSceneRef.current;
    if (!canvas || !threeCtrl) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const normY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const hit = threeCtrl.unprojectFloor(normX, normY);
    if (!hit) return;

    const tx = Math.max(36, Math.min(TRACK_W - 36, Math.round(hit.x)));
    const ty = Math.max(36, Math.min(TRACK_H - 36, Math.round(hit.y)));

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
    } else if (merged.sensorCount > 8) {
      merged.sensorMode = 'mux_4067';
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
      style={{
        '--sim-solid-fill': 'color-mix(in srgb, var(--accent-primary, #2563eb) 60%, black)',
        '--sim-solid-hover': 'color-mix(in srgb, var(--accent-primary, #2563eb) 50%, black)',
      } as React.CSSProperties}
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
              showPdfModal ? (isLight ? 'sim-solid-neutral !bg-slate-900 !text-white !border-slate-900' : '!bg-slate-100 !text-slate-900 !border-slate-100') : ''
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
                if (cameraMode === 'chase_cam') {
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
              {cameraMode === 'chase_cam'
                ? `${chaseZoom.toFixed(1)}×`
                : `${Math.round(camZoom * 100)}%`}
            </span>
            <button
              type="button"
              onClick={() => {
                if (cameraMode === 'chase_cam') {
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
                  ? '!bg-sim-50 !border-sim-300 !text-sim-700'
                  : '!bg-sim-500/15 !border-sim-500/40 !text-sim-300'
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
                  ? 'sim-solid-neutral !bg-slate-900 !text-white !border-slate-900'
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
                <details className="relative pointer-events-auto text-xs tabular-nums">
                  <summary className="sim-solid-accent cursor-pointer rounded-lg px-3 py-2 font-semibold">
                    Rekor {trackResults[0].seconds.toFixed(2)} dtk
                  </summary>
                  <div className={`absolute top-full mt-1 right-0 w-52 p-3 rounded-xl shadow-lg border ${isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-700 text-slate-100'}`}>
                    <strong>Waktu terbaik sesi ini</strong>
                    <ol className="mt-2">
                      {trackResults.slice(0,5).map((race,i) => (
                        <li key={i} className="flex justify-between py-1.5 border-t border-slate-500/20">
                          <span>{i+1}. Program {race.planId}</span><b>{race.seconds.toFixed(2)} dtk</b>
                        </li>
                      ))}
                    </ol>
                    <p className="opacity-80 mt-1">Dari start penuh · Maks. 30 percobaan terakhir</p>
                  </div>
                </details>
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
                        className="text-xs font-semibold text-sim-600 dark:text-sim-400 hover:underline cursor-pointer text-left truncate"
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
                  setCamYaw((y) => y - dx * 0.006);
                  setCamPitch((p) => Math.max(0.28, Math.min(1.38, p + dy * 0.005)));
                } else if (cameraMode === 'chase_cam') {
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
                if (cameraMode === 'chase_cam') {
                  setChaseZoom((z) => Math.max(0.8, Math.min(4.0, Number((z - e.deltaY * 0.0012).toFixed(2)))));
                } else {
                  setCamZoom((z) => Math.max(0.55, Math.min(2.2, z - e.deltaY * 0.0008)));
                }
              }}
              className={`w-full h-full block ${
                placementTool !== 'none' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
              }`}
            />

            {/* Bottom-Left Camera Controls (2.5x · 45° · 100° · Follow) */}
            {cameraMode === 'chase_cam' && (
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
                        ? 'bg-sim-100 text-sim-700'
                        : 'bg-sim-500/20 text-sim-300'
                      : isLight
                      ? 'hover:bg-slate-100 text-slate-600'
                      : 'hover:bg-slate-800 text-slate-400'
                  }`}
                >
                  {chaseFollowHeading ? 'Follow Arah' : 'Sudut Tetap'}
                </button>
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

            {/* Placement Mode Banner */}
            {placementTool !== 'none' && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full sim-solid-neutral bg-slate-900 text-white border border-slate-700 text-xs font-semibold shadow-lg flex items-center gap-3">
                <span>
                  {placementTool === 'start' && 'Klik pada lantai arena untuk memindahkan titik START'}
                  {placementTool === 'finish' && 'Klik pada lantai arena untuk memindahkan titik FINIS'}
                  {placementTool === 'robot' && 'Klik pada lantai arena untuk memindahkan posisi Robot'}
                  {placementTool === 'draw_line' && 'Klik titik-titik pada arena untuk menggambar garis lintasan'}
                </span>
                <button
                  type="button"
                  onClick={() => setPlacementTool('none')}
                  className="px-2.5 py-0.5 rounded-full bg-sim-500 sim-solid-accent text-white font-bold text-[11px] cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            )}
          </div>

          {/* ── BOTTOM VIEWPORT CONTROL & TRANSPORT BAR ── */}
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
                      ? 'sim-solid-rose bg-rose-600 hover:bg-rose-500'
                      : 'sim-solid-accent bg-sim-600 hover:bg-sim-500'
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
                      ? 'bg-emerald-600 sim-solid-emerald hover:bg-emerald-500 text-white'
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
                      ? '!bg-sim-50 !border-sim-300 !text-sim-700'
                      : '!bg-sim-500/15 !border-sim-500/40 !text-sim-300'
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
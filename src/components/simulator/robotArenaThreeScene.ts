import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { getRobotOpticalLayout, robotDriveGeometry, ROBOT_AXLE_OFFSET, ROBOT_REFERENCE_WHEEL_RADIUS, ROBOT_REFERENCE_WHEEL_MM, type UltrasonicMode } from '../../types/robotSimulator';

export type RobotCameraMode = 'chase_cam' | '3d_persp' | '2d_top';
export type RobotChassisFinish = 'print_cobalt' | 'print_carbon' | 'print_arctic';

export interface ArenaCheckpointMarker {
  id: number;
  x: number;
  y: number;
  deg: number;
  active: boolean;
}

export interface ArenaFrameState {
  width: number;
  height: number;
  isLight: boolean;
  cameraMode: RobotCameraMode;
  camYaw: number;
  camPitch: number;
  camZoom: number;
  chaseZoom: number;
  chaseTiltDeg: number;
  chaseFovDeg: number;
  chaseYawOffset: number;
  chaseFollowHeading: boolean;
  // Robot pose & telemetry
  robotX: number;
  robotY: number;
  robotTheta: number;
  robotScale: number;
  wheelDiameterMm: number;
  wheelAngleL: number;
  wheelAngleR: number;
  chassisFinish: RobotChassisFinish;
  sensorCount: number;
  sensorReadings: boolean[];
  hasEncoder: boolean;
  ultrasonicMode: UltrasonicMode;
  isRunning: boolean;
  planId: number;
  stepIndex: number;
  speedL: number;
  speedR: number;
  // Arena overlays
  startPos: { x: number; y: number };
  finishPos: { x: number; y: number };
  checkpoints: ArenaCheckpointMarker[];
  showTrail: boolean;
  trail: Array<{ x: number; y: number }>;
  stepMarkers: Array<{ x: number; y: number; stepIndex: number }>;
}

export interface RobotArenaThreeController {
  render: (state: ArenaFrameState) => void;
  setTrackCanvas: (trackCanvas: HTMLCanvasElement) => void;
  markTrackDirty: () => void;
  unprojectFloor: (normX: number, normY: number) => { x: number; y: number } | null;
  dispose: () => void;
}

const TRACK_W = 1200;
const TRACK_H = 800;

interface FinishSpec {
  frame: number;
  frameAccent: number;
  wing: number;
  rim: number;
  rimDark: number;
  ledOn: number;
  ledOff: number;
  roughness: number;
  metalness: number;
  tag: string;
}

const FINISH_SPECS: Record<RobotChassisFinish, FinishSpec> = {
  print_cobalt: {
    frame: 0x2563eb,
    frameAccent: 0x1d4ed8,
    wing: 0x1e40af,
    rim: 0xdbeafe,
    rimDark: 0x334155,
    ledOn: 0x22d3ee,
    ledOff: 0x0f172a,
    roughness: 0.42,
    metalness: 0.08,
    tag: 'ROBOLAB LF',
  },
  print_carbon: {
    frame: 0x27303f,
    frameAccent: 0x3b475c,
    wing: 0x1b2230,
    rim: 0xcbd5e1,
    rimDark: 0x1e293b,
    ledOn: 0x38bdf8,
    ledOff: 0x0b1120,
    roughness: 0.48,
    metalness: 0.14,
    tag: 'ROBOLAB CF',
  },
  print_arctic: {
    frame: 0xe2e8f0,
    frameAccent: 0xcbd5e1,
    wing: 0xdbe2ea,
    rim: 0x475569,
    rimDark: 0x1e293b,
    ledOn: 0x0284c7,
    ledOff: 0x1e293b,
    roughness: 0.36,
    metalness: 0.05,
    tag: 'ROBOLAB SLA',
  },
};

function createStudioGridTexture(isLight: boolean): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isLight ? '#edf1f7' : '#0b111e';
    ctx.fillRect(0, 0, size, size);

    // Subtle secondary subdivision grid
    ctx.strokeStyle = isLight ? 'rgba(148, 163, 184, 0.14)' : 'rgba(51, 65, 85, 0.22)';
    ctx.lineWidth = 1;
    for (let i = 64; i < size; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, size);
      ctx.moveTo(0, i);
      ctx.lineTo(size, i);
      ctx.stroke();
    }

    // Crisp major tile grid
    ctx.strokeStyle = isLight ? 'rgba(100, 116, 139, 0.24)' : 'rgba(71, 85, 105, 0.38)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, size - 1.5, size - 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTextLabelSprite(text: string, color: string, bg: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 56;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(6, 6, 148, 44, 10);
    ctx.fill();
    ctx.font = '700 24px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 80, 29);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(42, 14.5, 1);
  return sp;
}

export function createRobotArenaThreeScene(
  canvas: HTMLCanvasElement,
  initialTrackCanvas: HTMLCanvasElement | null
): RobotArenaThreeController {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  // Studio PBR Environment map for realistic brushed metal, brass, silicone & OLED reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.58;

  // Cameras (Perspective for Chase & 3D Orbit, Orthographic for 2D Top)
  const perspCamera = new THREE.PerspectiveCamera(45, 16 / 10, 2, 6500);
  const orthoCamera = new THREE.OrthographicCamera(-650, 650, 450, -450, 10, 4000);
  let activeCamera: THREE.Camera = perspCamera;

  // Studio Three-Point Lighting
  const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x94a3b8, 0.85);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffffff, 1.75);
  keyLight.position.set(420, 520, 280);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.35;
  keyLight.shadow.camera.near = 60;
  keyLight.shadow.camera.far = 1600;
  keyLight.shadow.camera.left = -260;
  keyLight.shadow.camera.right = 260;
  keyLight.shadow.camera.top = 260;
  keyLight.shadow.camera.bottom = -260;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(0xdbeafe, 0.65);
  rimLight.position.set(-400, 320, -350);
  scene.add(rimLight);

  // Infinite Studio Floor with subtle engineering grid
  let currentThemeIsLight: boolean | null = null;
  let studioGridTex = createStudioGridTexture(true);
  const studioFloorMat = new THREE.MeshStandardMaterial({
    map: studioGridTex,
    roughness: 0.92,
    metalness: 0.02,
  });
  const studioFloor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), studioFloorMat);
  studioFloor.rotation.x = -Math.PI / 2;
  studioFloor.position.set(TRACK_W / 2, -0.4, TRACK_H / 2);
  studioFloor.receiveShadow = true;
  scene.add(studioFloor);

  // Subtle chamfered arena board edge frame (sleek 4mm aluminum trim, zero blocking tall walls!)
  const arenaPlinthMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.55,
    metalness: 0.25,
  });
  const arenaPlinth = new THREE.Mesh(
    new RoundedBoxGeometry(TRACK_W + 24, 3.2, TRACK_H + 24, 2, 1.0),
    arenaPlinthMat
  );
  arenaPlinth.position.set(TRACK_W / 2, -1.65, TRACK_H / 2);
  arenaPlinth.receiveShadow = true;
  scene.add(arenaPlinth);

  // Competition Track Surface Mat (1200 x 800 mapped 1:1 to trackCanvas)
  let trackTexture: THREE.CanvasTexture | null = null;
  const trackMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.86,
    metalness: 0.02,
  });
  const trackPlane = new THREE.Mesh(new THREE.PlaneGeometry(TRACK_W, TRACK_H), trackMat);
  trackPlane.rotation.x = -Math.PI / 2;
  trackPlane.position.set(TRACK_W / 2, 0.05, TRACK_H / 2);
  trackPlane.receiveShadow = true;
  scene.add(trackPlane);

  const setTrackCanvas = (tc: HTMLCanvasElement) => {
    if (trackTexture) {
      if (trackTexture.image === tc) {
        trackTexture.needsUpdate = true;
        return;
      }
      trackTexture.dispose();
    }
    const tex = new THREE.CanvasTexture(tc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy());
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    trackTexture = tex;
    trackMat.map = tex;
    trackMat.needsUpdate = true;
  };
  if (initialTrackCanvas) {
    setTrackCanvas(initialTrackCanvas);
  }

  // ── ARENA OVERLAY MARKERS (START, FINIS, CHECKPOINTS, TRAIL, STEP MARKERS, ULTRASONIC CONE) ──
  const overlayGroup = new THREE.Group();
  scene.add(overlayGroup);

  // START pad & crisp outline
  const startGroup = new THREE.Group();
  const startFill = new THREE.Mesh(
    new THREE.PlaneGeometry(68, 68),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    })
  );
  startFill.rotation.x = -Math.PI / 2;
  startFill.position.y = 0.22;
  const startBorder = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-34, 0.28, -34),
      new THREE.Vector3(34, 0.28, -34),
      new THREE.Vector3(34, 0.28, 34),
      new THREE.Vector3(-34, 0.28, 34),
    ]),
    new THREE.LineBasicMaterial({ color: 0x0284c7 })
  );
  const startSprite = createTextLabelSprite('START', '#0369a1', 'rgba(255,255,255,0.88)');
  startSprite.position.set(0, 6, 48);
  startGroup.add(startFill, startBorder, startSprite);
  overlayGroup.add(startGroup);

  // FINISH ring & label
  const finishGroup = new THREE.Group();
  const finDisc = new THREE.Mesh(
    new THREE.CircleGeometry(34, 36),
    new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    })
  );
  finDisc.rotation.x = -Math.PI / 2;
  finDisc.position.y = 0.22;
  const finRing = new THREE.Mesh(
    new THREE.RingGeometry(32.5, 35.5, 36),
    new THREE.MeshBasicMaterial({ color: 0x059669, side: THREE.DoubleSide })
  );
  finRing.rotation.x = -Math.PI / 2;
  finRing.position.y = 0.28;
  const finSprite = createTextLabelSprite('FINIS', '#047857', 'rgba(255,255,255,0.88)');
  finSprite.position.set(0, 6, -48);
  finishGroup.add(finDisc, finRing, finSprite);
  overlayGroup.add(finishGroup);

  // Checkpoints dynamic container
  const cpGroup = new THREE.Group();
  overlayGroup.add(cpGroup);
  let lastCpSignature = '';

  const rebuildCheckpoints = (cps: ArenaCheckpointMarker[]) => {
    const sig = cps.map((c) => `${c.id}:${c.x}:${c.y}:${c.deg}:${c.active ? 1 : 0}`).join('|');
    if (sig === lastCpSignature) return;
    lastCpSignature = sig;

    while (cpGroup.children.length) {
      const ch = cpGroup.children.pop()!;
      ch.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
    }

    for (const cp of cps) {
      const g = new THREE.Group();
      g.position.set(cp.x, 0.3, cp.y);
      g.rotation.y = -(cp.deg * Math.PI) / 180;

      const tickMat = new THREE.MeshBasicMaterial({
        color: cp.active ? 0x0284c7 : 0x64748b,
      });
      // Two clean flanking tick bars perpendicular to track line
      for (const side of [-1, 1]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 22), tickMat);
        bar.position.set(0, 0, side * 27);
        g.add(bar);
      }
      const badge = createTextLabelSprite(
        `CP${cp.id}`,
        cp.active ? '#ffffff' : '#334155',
        cp.active ? 'rgba(2,132,199,0.92)' : 'rgba(255,255,255,0.86)'
      );
      badge.scale.set(28, 10, 1);
      badge.position.set(0, 5, 48);
      g.add(badge);
      cpGroup.add(g);
    }
  };

  // Trail line (pre-allocated dynamic Float32Array buffer for zero-GC 60 FPS trail updates)
  const MAX_TRAIL_PTS = 3000;
  const trailPositions = new Float32Array(MAX_TRAIL_PTS * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
  trailGeo.setDrawRange(0, 0);
  const trailLine = new THREE.Line(
    trailGeo,
    new THREE.LineBasicMaterial({ color: 0x16a34a, transparent: true, opacity: 0.85 })
  );
  overlayGroup.add(trailLine);

  // Step transition discs along trail
  const stepMarkerGroup = new THREE.Group();
  overlayGroup.add(stepMarkerGroup);
  let lastStepMarkerCount = 0;

  // Ultrasonic subtle floor scan cones
  const ultraConeGroup = new THREE.Group();
  overlayGroup.add(ultraConeGroup);
  const buildConeMesh = (angleOffset: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    const r = 105;
    for (let k = -5; k <= 5; k++) {
      const a = angleOffset + (k / 5) * 0.19;
      shape.lineTo(Math.cos(a) * r, -Math.sin(a) * r);
    }
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    m.position.y = 0.35;
    return m;
  };
  const coneCenter = buildConeMesh(0);
  const coneLeft = buildConeMesh(-0.6);
  const coneRight = buildConeMesh(0.6);
  ultraConeGroup.add(coneCenter, coneLeft, coneRight);

  // ============================================================================
  // CAD 3D-PRINTED COMPETITION LINE FOLLOWER ROBOT ASSEMBLY
  // ============================================================================
  const robotRoot = new THREE.Group();
  scene.add(robotRoot);

  // Shared PBR Materials updated dynamically when chassis finish changes
  const frameMat = new THREE.MeshStandardMaterial({
    color: FINISH_SPECS.print_cobalt.frame,
    roughness: 0.42,
    metalness: 0.08,
  });
  const frameAccentMat = new THREE.MeshStandardMaterial({
    color: FINISH_SPECS.print_cobalt.frameAccent,
    roughness: 0.44,
    metalness: 0.1,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: FINISH_SPECS.print_cobalt.wing,
    roughness: 0.42,
    metalness: 0.08,
  });
  const pcbMat = new THREE.MeshStandardMaterial({
    color: 0x0b1526,
    roughness: 0.38,
    metalness: 0.22,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x181d26,
    roughness: 0.78,
    metalness: 0.04,
  });
  const treadMat = new THREE.MeshStandardMaterial({
    color: 0x10141c,
    roughness: 0.88,
    metalness: 0.02,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: FINISH_SPECS.print_cobalt.rim,
    roughness: 0.24,
    metalness: 0.78,
  });
  const rimDarkMat = new THREE.MeshStandardMaterial({
    color: FINISH_SPECS.print_cobalt.rimDark,
    roughness: 0.35,
    metalness: 0.65,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd8e0ea,
    roughness: 0.22,
    metalness: 0.9,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.08,
    metalness: 0.96,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a63a,
    roughness: 0.28,
    metalness: 0.86,
  });
  const lipoMat = new THREE.MeshStandardMaterial({
    color: 0x141923,
    roughness: 0.56,
    metalness: 0.12,
  });
  const chipMat = new THREE.MeshStandardMaterial({
    color: 0x11151d,
    roughness: 0.4,
    metalness: 0.18,
  });
  const tactCapMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.15,
  });
  const ultraPcbMat = new THREE.MeshStandardMaterial({
    color: 0x0369a1,
    roughness: 0.42,
    metalness: 0.15,
  });

  // Helper to extrude a 2D shape in robot (localX, localZ) coordinates upward along +Y with real CAD bevels
  const createFlatExtrudedMesh = (
    shape: THREE.Shape,
    depth: number,
    yBase: number,
    mat: THREE.Material,
    bevel = 0.65
  ): THREE.Mesh => {
    const geom = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(0.4, depth - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 24,
    });
    geom.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geom, mat);
    mesh.position.y = yBase + bevel;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  // ── 1. SCULPTED 3D-PRINTED UNIBODY MAIN CHASSIS (with recessed wheel bays & truss cutouts) ──
  const buildMainChassis = () => {
    const shape = new THREE.Shape();
    // Drawn in (x = localX forward, y = -localZ): symmetric aerodynamic competition line-follower frame
    shape.moveTo(20.5, -8.2);
    shape.quadraticCurveTo(16.5, -13.5, 9.5, -17.8);
    shape.quadraticCurveTo(4.0, -19.8, -0.5, -19.6);
    // Right wheel bay recess
    shape.lineTo(-2.5, -17.8);
    shape.lineTo(-22.5, -17.8);
    shape.lineTo(-24.5, -19.2);
    // Smooth tapered aerodynamic rear tail bumper
    shape.quadraticCurveTo(-32.5, -16.2, -35.8, -6.5);
    shape.quadraticCurveTo(-37.2, 0, -35.8, 6.5);
    shape.quadraticCurveTo(-32.5, 16.2, -24.5, 19.2);
    // Left wheel bay recess
    shape.lineTo(-22.5, 17.8);
    shape.lineTo(-2.5, 17.8);
    shape.lineTo(-0.5, 19.6);
    shape.quadraticCurveTo(4.0, 19.8, 9.5, 17.8);
    shape.quadraticCurveTo(16.5, 13.5, 20.5, 8.2);
    shape.closePath();

    // Weight-reduction triangular 3D-print cutouts on rear deck flanks
    for (const sign of [-1, 1]) {
      const hole = new THREE.Path();
      hole.moveTo(-26, sign * 11.5);
      hole.lineTo(-31.2, sign * 7.5);
      hole.lineTo(-26, sign * 5.2);
      hole.closePath();
      shape.holes.push(hole);
    }

    const chassis = createFlatExtrudedMesh(shape, 5.4, 4.4, frameMat, 0.7);
    robotRoot.add(chassis);

    // Side sculpted 3D-printed stiffening rails + rear diffuser spoiler rib
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(20, 2.2, 2.4, 2, 0.5), frameAccentMat);
      rail.position.set(1.5, 10.6, side * 16.6);
      rail.castShadow = true;
      rail.receiveShadow = true;
      robotRoot.add(rail);
    }

    // Rear chrome steel ball-caster housing + polished ball bearing
    const casterHousing = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 3.6, 3.4, 20), frameAccentMat);
    casterHousing.position.set(-30.8, 3.8, 0);
    casterHousing.castShadow = true;
    robotRoot.add(casterHousing);

    const casterBall = new THREE.Mesh(new THREE.SphereGeometry(3.15, 20, 16), chromeMat);
    casterBall.position.set(-30.8, 3.15, 0);
    casterBall.castShadow = true;
    robotRoot.add(casterBall);
  };
  buildMainChassis();

  // ── 2. REAL TURNED SILICONE COMPETITION WHEELS + CNC 5-SPOKE ALLOY HUBS + N20 GEARMOTORS ──
  const buildWheelAssembly = (side: -1 | 1): { wheelSpinGroup: THREE.Group; encoderGroup: THREE.Group; mount: THREE.Group } => {
    const axleX = -ROBOT_AXLE_OFFSET;
    const axleY = ROBOT_REFERENCE_WHEEL_RADIUS;
    const mount = new THREE.Group();
    robotRoot.add(mount);

    // Brushed stainless-steel cylindrical N20 motor body
    const motorCan = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 11.2, 22), steelMat);
    motorCan.rotation.x = Math.PI / 2;
    motorCan.position.set(axleX, axleY, side * 11.4);
    motorCan.castShadow = true;
    motorCan.receiveShadow = true;
    mount.add(motorCan);

    // Rear black plastic motor end-cap
    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 1.8, 20), chipMat);
    endCap.rotation.x = Math.PI / 2;
    endCap.position.set(axleX, axleY, side * 5.6);
    mount.add(endCap);

    // Spinning magnetic encoder disc on inner motor tail shaft
    const encoderGroup = new THREE.Group();
    encoderGroup.position.set(axleX, axleY, side * 4.2);
    const encDisc = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 1.1, 18), chipMat);
    encDisc.rotation.x = Math.PI / 2;
    encoderGroup.add(encDisc);
    for (let p = 0; p < 6; p++) {
      const a = (p / 6) * Math.PI * 2;
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.6, 1.25), steelMat);
      pole.position.set(Math.cos(a) * 2.1, Math.sin(a) * 2.1, 0);
      pole.rotation.z = a;
      encoderGroup.add(pole);
    }
    mount.add(encoderGroup);

    // Machined solid brass N20 reduction gearbox block
    const gearbox = new THREE.Mesh(new RoundedBoxGeometry(9.0, 9.0, 4.4, 2, 0.7), brassMat);
    gearbox.position.set(axleX, axleY, side * 18.6);
    gearbox.castShadow = true;
    gearbox.receiveShadow = true;
    mount.add(gearbox);

    // 3D-printed contoured N20 motor clamp bridge with twin M2 hex bolts
    const clampBridge = new THREE.Mesh(new RoundedBoxGeometry(10.6, 7.2, 4.2, 2, 0.9), frameAccentMat);
    clampBridge.position.set(axleX, axleY + 2.4, side * 14.0);
    clampBridge.castShadow = true;
    mount.add(clampBridge);
    for (const bx of [-3.4, 3.4]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.0, 6), steelMat);
      bolt.position.set(axleX + bx, axleY + 6.3, side * 14.0);
      mount.add(bolt);
    }

    // Stainless steel D-shaft coupling gearbox to wheel hub
    const axleShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 5.2, 16), steelMat);
    axleShaft.rotation.x = Math.PI / 2;
    axleShaft.position.set(axleX, axleY, side * 22.0);
    mount.add(axleShaft);

    // Rotating wheel group centered at (axleX, axleY, side * 26.0)
    const wheelSpinGroup = new THREE.Group();
    wheelSpinGroup.position.set(axleX, axleY, side * 26.0);

    // Turned Silicone Competition Tire Profile via LatheGeometry (rounded barrel shoulders!)
    const halfW = 4.9;
    const outerR = 12.2;
    const rimR = 8.1;
    const lathePts = [
      new THREE.Vector2(rimR, -halfW),
      new THREE.Vector2(outerR - 0.9, -halfW),
      new THREE.Vector2(outerR - 0.15, -halfW + 0.75),
      new THREE.Vector2(outerR, -halfW + 1.8),
      new THREE.Vector2(outerR, halfW - 1.8),
      new THREE.Vector2(outerR - 0.15, halfW - 0.75),
      new THREE.Vector2(outerR - 0.9, halfW),
      new THREE.Vector2(rimR, halfW),
      new THREE.Vector2(rimR, -halfW),
    ];
    const tireGeo = new THREE.LatheGeometry(lathePts, 36);
    tireGeo.rotateX(Math.PI / 2);
    const tireMesh = new THREE.Mesh(tireGeo, tireMat);
    tireMesh.castShadow = true;
    tireMesh.receiveShadow = true;
    wheelSpinGroup.add(tireMesh);

    // 18 subtle molded rubber tread bars around circumference so rolling motion is crisp
    const treadGeo = new THREE.BoxGeometry(0.85, 0.42, halfW * 1.52);
    for (let t = 0; t < 18; t++) {
      const a = (t / 18) * Math.PI * 2;
      const rib = new THREE.Mesh(treadGeo, treadMat);
      rib.position.set(Math.cos(a) * outerR, Math.sin(a) * outerR, 0);
      rib.rotation.z = a + Math.PI / 2;
      wheelSpinGroup.add(rib);
    }

    // CNC-Machined Alloy Wheel Rim Barrel + Beveled Outer Lip
    const innerHubBarrel = new THREE.Mesh(new THREE.CylinderGeometry(rimR, rimR, halfW * 1.72, 28), rimDarkMat);
    innerHubBarrel.rotation.x = Math.PI / 2;
    wheelSpinGroup.add(innerHubBarrel);

    const outerRimLip = new THREE.Mesh(new THREE.TorusGeometry(rimR - 0.2, 0.72, 12, 32), rimMat);
    outerRimLip.position.z = side * (halfW - 0.4);
    wheelSpinGroup.add(outerRimLip);

    // 5 Sculpted 3D CNC Wheel Spokes on the outer face
    const spokeGeo = new RoundedBoxGeometry(1.5, rimR - 1.8, 1.3, 2, 0.35);
    for (let sp = 0; sp < 5; sp++) {
      const a = (sp / 5) * Math.PI * 2;
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      const midR = (rimR + 2.0) * 0.48;
      spoke.position.set(Math.cos(a) * midR, Math.sin(a) * midR, side * (halfW - 0.9));
      spoke.rotation.z = a + Math.PI / 2;
      wheelSpinGroup.add(spoke);
    }

    // Center CNC boss + stainless steel M2 axle locknut
    const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(3.0, 3.2, 1.8, 18), rimMat);
    hubBoss.rotation.x = Math.PI / 2;
    hubBoss.position.z = side * (halfW - 0.65);
    wheelSpinGroup.add(hubBoss);

    const axleNut = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 1.4, 6), chromeMat);
    axleNut.rotation.x = Math.PI / 2;
    axleNut.position.z = side * (halfW + 0.1);
    wheelSpinGroup.add(axleNut);

    mount.add(wheelSpinGroup);
    return { wheelSpinGroup, encoderGroup, mount };
  };

  const leftDrive = buildWheelAssembly(-1);
  const rightDrive = buildWheelAssembly(1);

  // ── 3. REAR 2S LiPo BATTERY PACK + 3D-PRINTED CRADLE & CONTORURED STRAP ──
  const buildBatteryPack = () => {
    const lipo = new THREE.Mesh(new RoundedBoxGeometry(13.8, 7.6, 21.6, 3, 1.3), lipoMat);
    lipo.position.set(-22.8, 13.6, 0);
    lipo.castShadow = true;
    lipo.receiveShadow = true;
    robotRoot.add(lipo);

    // Subtle metallic technical label band on top of LiPo
    const labelStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(5.5, 14.5),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.35 })
    );
    labelStrip.rotation.x = -Math.PI / 2;
    labelStrip.position.set(-25.8, 17.46, 0);
    robotRoot.add(labelStrip);

    // 3D-printed contoured battery retention strap wrapping over the pack
    const strapTop = new THREE.Mesh(new RoundedBoxGeometry(3.8, 1.1, 23.4, 2, 0.35), frameAccentMat);
    strapTop.position.set(-20.4, 17.65, 0);
    strapTop.castShadow = true;
    robotRoot.add(strapTop);
    for (const side of [-1, 1]) {
      const strapSide = new THREE.Mesh(new RoundedBoxGeometry(3.8, 8.2, 1.1, 2, 0.3), frameAccentMat);
      strapSide.position.set(-20.4, 13.8, side * 11.2);
      robotRoot.add(strapSide);
    }

    // Smooth curved twin silicone power leads (red + black) into controller PCB
    const wireSpecs = [
      { zOff: -4.2, color: 0xdc2626 },
      { zOff: -1.8, color: 0x1e293b },
    ];
    for (const w of wireSpecs) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-16.0, 15.2, w.zOff),
        new THREE.Vector3(-13.8, 16.0, w.zOff - 1.5),
        new THREE.Vector3(-11.4, 12.6, w.zOff - 1.8),
      ]);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 14, 0.72, 8, false),
        new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.6, metalness: 0.05 })
      );
      tube.castShadow = true;
      robotRoot.add(tube);
    }
  };
  buildBatteryPack();

  // ── 4. MAIN CONTROLLER PCB DECK + REAL SMD ELECTRONICS + TILTED LIVE OLED ──
  const oledCanvas = document.createElement('canvas');
  oledCanvas.width = 256;
  oledCanvas.height = 160;
  const oledCtx = oledCanvas.getContext('2d');
  const oledTexture = new THREE.CanvasTexture(oledCanvas);
  oledTexture.colorSpace = THREE.SRGBColorSpace;
  let lastOledSignature = '';

  const updateOledTexture = (
    tag: string,
    planId: number,
    stepIndex: number,
    isRunning: boolean,
    speedL: number,
    speedR: number,
    sensors: boolean[]
  ) => {
    const bits = sensors.map((v) => (v ? '1' : '0')).join('');
    const sig = `${tag}|${planId}|${stepIndex}|${isRunning ? 1 : 0}|${speedL}|${speedR}|${bits}`;
    if (sig === lastOledSignature || !oledCtx) return;
    lastOledSignature = sig;

    oledCtx.fillStyle = '#040812';
    oledCtx.fillRect(0, 0, 256, 160);

    // Top status bar
    oledCtx.fillStyle = '#0c1b33';
    oledCtx.fillRect(0, 0, 256, 34);
    oledCtx.fillStyle = '#38bdf8';
    oledCtx.font = 'bold 20px ui-monospace, monospace';
    oledCtx.textAlign = 'left';
    oledCtx.textBaseline = 'middle';
    oledCtx.fillText(tag, 12, 18);

    oledCtx.fillStyle = isRunning ? '#4ade80' : '#94a3b8';
    oledCtx.textAlign = 'right';
    oledCtx.font = 'bold 17px ui-monospace, monospace';
    oledCtx.fillText(isRunning ? 'RUN' : 'RDY', 244, 18);

    // Plan & Step readout
    oledCtx.textAlign = 'left';
    oledCtx.fillStyle = '#f8fafc';
    oledCtx.font = 'bold 28px ui-monospace, monospace';
    oledCtx.fillText(`P${String(planId).padStart(2, '0')}  #${String(stepIndex).padStart(2, '0')}`, 14, 68);

    // PWM L / R bar
    oledCtx.fillStyle = '#94a3b8';
    oledCtx.font = 'bold 18px ui-monospace, monospace';
    oledCtx.fillText(`PWM L:${speedL}  R:${speedR}`, 14, 104);

    // Live sensor bar at bottom of OLED
    const count = Math.max(1, sensors.length);
    const padX = 12;
    const availW = 256 - padX * 2;
    const gap = 3;
    const barW = Math.max(4, (availW - gap * (count - 1)) / count);
    for (let i = 0; i < count; i++) {
      oledCtx.fillStyle = sensors[i] ? '#22d3ee' : '#1e293b';
      oledCtx.fillRect(padX + i * (barW + gap), 126, barW, 22);
    }

    oledTexture.needsUpdate = true;
  };

  const buildControllerAndOled = () => {
    // 4 Hexagonal Brass M3 Standoffs supporting the Controller PCB
    for (const [sx, sz] of [
      [12.5, -10.0],
      [12.5, 10.0],
      [-10.2, -10.0],
      [-10.2, 10.0],
    ] as Array<[number, number]>) {
      const standoff = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.2, 6), brassMat);
      standoff.position.set(sx, 10.2, sz);
      robotRoot.add(standoff);
      const screwHead = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.7, 12), steelMat);
      screwHead.position.set(sx, 12.6, sz);
      robotRoot.add(screwHead);
    }

    // Matte Dark Controller PCB Deck
    const mainPcb = new THREE.Mesh(new RoundedBoxGeometry(26.5, 1.7, 23.0, 2, 0.45), pcbMat);
    mainPcb.position.set(1.2, 11.55, 0);
    mainPcb.castShadow = true;
    mainPcb.receiveShadow = true;
    robotRoot.add(mainPcb);

    // QFP Microcontroller IC Package on front edge of PCB
    const mcuChip = new THREE.Mesh(new RoundedBoxGeometry(6.8, 1.1, 6.8, 2, 0.25), chipMat);
    mcuChip.position.set(10.6, 12.8, 0);
    robotRoot.add(mcuChip);
    // QFP leads hug each side of the chip; solder joints and decoupling capacitors
    // give the electronics deck an actual assembled PCB appearance.
    for (let n = 0; n < 8; n++) {
      const offset = (n - 3.5) * 0.66;
      for (const side of [-1, 1]) {
        const leadA = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.22, 0.28), steelMat);
        leadA.position.set(10.6 + side * 3.65, 12.46, offset);
        robotRoot.add(leadA);
        const leadB = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 1.15), steelMat);
        leadB.position.set(10.6 + offset, 12.46, side * 3.65);
        robotRoot.add(leadB);
      }
    }
    for (let n = 0; n < 5; n++) {
      const cap = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.5, 0.8, 1, 0.08), brassMat);
      cap.position.set(7.6 + n * 1.15, 12.65, -5.2);
      robotRoot.add(cap);
    }

    // Metallic USB-C Port on rear-right PCB edge
    const usbPort = new THREE.Mesh(new RoundedBoxGeometry(4.5, 2.1, 5.4, 2, 0.5), steelMat);
    usbPort.position.set(-11.2, 13.0, 6.5);
    robotRoot.add(usbPort);

    // 6 Realistic Miniature SMD Tactile Micro-Switches (3 Left, 3 Right)
    for (const bx of [5.8, 0.8, -4.2]) {
      for (const side of [-1, 1]) {
        const base = new THREE.Mesh(new RoundedBoxGeometry(2.5, 0.9, 2.5, 2, 0.2), steelMat);
        base.position.set(bx, 12.75, side * 9.8);
        robotRoot.add(base);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.78, 0.85, 0.7, 14), tactCapMat);
        cap.position.set(bx, 13.45, side * 9.8);
        robotRoot.add(cap);
      }
    }

    // Ergonomic Tilted 0.96" OLED Module on Sculpted 3D-Printed Bracket (tilted 24° toward Chase Cam!)
    const oledMount = new THREE.Group();
    oledMount.position.set(-0.2, 14.6, 0);
    oledMount.rotation.z = 0.42; // tilts top surface cleanly backward toward -X (Chase Cam)

    const oledHousing = new THREE.Mesh(new RoundedBoxGeometry(15.2, 2.4, 17.2, 2, 0.65), frameMat);
    oledHousing.castShadow = true;
    oledHousing.receiveShadow = true;
    oledMount.add(oledHousing);

    const oledBezel = new THREE.Mesh(new RoundedBoxGeometry(13.6, 0.7, 15.6, 2, 0.3), chipMat);
    oledBezel.position.y = 1.25;
    oledMount.add(oledBezel);

    // Live CanvasTexture OLED Glass Face (rotated so text reads upright from behind the robot!)
    const oledScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(14.4, 12.2),
      new THREE.MeshStandardMaterial({
        map: oledTexture,
        emissiveMap: oledTexture,
        emissive: 0xffffff,
        emissiveIntensity: 0.85,
        roughness: 0.14,
        metalness: 0.1,
      })
    );
    oledScreen.rotation.x = -Math.PI / 2;
    oledScreen.rotation.z = -Math.PI / 2;
    oledScreen.position.y = 1.65;
    oledMount.add(oledScreen);

    // Support pedestal legs underneath angled OLED housing
    const oledPedestal = new THREE.Mesh(new RoundedBoxGeometry(10.5, 3.2, 13.5, 2, 0.5), frameAccentMat);
    oledPedestal.position.set(0.6, 13.2, 0);
    oledPedestal.castShadow = true;
    robotRoot.add(oledPedestal);
    robotRoot.add(oledMount);
  };
  buildControllerAndOled();

  // ── 5. DYNAMIC FRONT A-FRAME SENSOR BOOM + CURVED SENSOR WING + EXACT SMD LED ARRAY ──
  const sensorWingGroup = new THREE.Group();
  robotRoot.add(sensorWingGroup);
  let builtSensorCount = -1;
  let sensorLedMeshes: Array<{ dome: THREE.Mesh; mat: THREE.MeshStandardMaterial; floorDot: THREE.Mesh; floorMat: THREE.MeshBasicMaterial }> = [];

  const rebuildSensorWing = (sensorCount: number, finish: FinishSpec) => {
    if (builtSensorCount === sensorCount) return;
    builtSensorCount = sensorCount;

    for (const led of sensorLedMeshes) {
      led.mat.dispose();
      led.floorMat.dispose();
    }
    const disposed = new Set<THREE.BufferGeometry>();
    while (sensorWingGroup.children.length) {
      const ch = sensorWingGroup.children[0];
      sensorWingGroup.remove(ch);
      ch.traverse((obj) => {
        if (obj instanceof THREE.Mesh && !disposed.has(obj.geometry)) {
          disposed.add(obj.geometry);
          obj.geometry.dispose();
        }
      });
    }
    sensorLedMeshes = [];

    const { wingWidth: wingW, sensors } = getRobotOpticalLayout(sensorCount);

    // Twin Tapered 3D-Printed Carbon/PLA A-Frame Boom Arms (open center window so track line shows through!)
    for (const side of [-1, 1]) {
      const armShape = new THREE.Shape();
      armShape.moveTo(14.0, -side * 5.2);
      armShape.lineTo(14.0, -side * 12.2);
      armShape.lineTo(31.8, -side * (wingW * 0.50));
      armShape.lineTo(34.2, -side * (wingW * 0.34));
      armShape.closePath();
      const arm = createFlatExtrudedMesh(armShape, 3.0, 4.4, frameMat, 0.45);
      sensorWingGroup.add(arm);

      // Raised stiffening spine along each A-frame strut
      const ribShape = new THREE.Shape();
      ribShape.moveTo(15.5, -side * 7.2);
      ribShape.lineTo(15.5, -side * 9.8);
      ribShape.lineTo(31.8, -side * (wingW * 0.44));
      ribShape.lineTo(32.8, -side * (wingW * 0.38));
      ribShape.closePath();
      const rib = createFlatExtrudedMesh(ribShape, 1.5, 7.2, frameAccentMat, 0.25);
      sensorWingGroup.add(rib);
    }

    // Sweeping Crescent Optical Sensor Wing Profile
    const buildWingShape = (inset: number): THREE.Shape => {
      const w = wingW - inset;
      const sh = new THREE.Shape();
      sh.moveTo(43.2 - inset * 0.7, 0);
      sh.bezierCurveTo(43.2 - inset * 0.7, -w * 0.44, 38.5, -w * 0.88, 30.2, -w);
      sh.lineTo(25.0 + inset * 0.5, -w * 0.94);
      sh.bezierCurveTo(29.8, -w * 0.50, 32.2, -w * 0.24, 33.0 + inset * 0.4, 0);
      sh.bezierCurveTo(32.2, w * 0.24, 29.8, w * 0.50, 25.0 + inset * 0.5, w * 0.94);
      sh.lineTo(30.2, w);
      sh.bezierCurveTo(38.5, w * 0.88, 43.2 - inset * 0.7, w * 0.44, 43.2 - inset * 0.7, 0);
      sh.closePath();
      return sh;
    };

    // Low-profile Matte Dark Optical Sensor PCB (2.2mm ground clearance!)
    const sensorPcb = createFlatExtrudedMesh(buildWingShape(0), 1.8, 2.2, pcbMat, 0.25);
    sensorWingGroup.add(sensorPcb);

    // Sculpted Beveled 3D-Printed Glare Shroud Cap on top of sensor PCB
    const sensorShroud = createFlatExtrudedMesh(buildWingShape(1.1), 2.1, 4.0, wingMat, 0.4);
    sensorWingGroup.add(sensorShroud);

    // 4 Brass M3 Bolts securing A-frame arms to sensor wing
    for (const side of [-1, 1]) {
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.9, 6), brassMat);
      bolt.position.set(32.0, 6.45, side * (wingW * 0.42));
      sensorWingGroup.add(bolt);
    }

    // Sensor cable connector and ribbon harness, routed above the rear edge of the PCB.
    const connector = new THREE.Mesh(new RoundedBoxGeometry(3.3, 2.0, 9.0, 2, 0.25), chipMat);
    connector.position.set(31.8, 5.8, 0);
    connector.castShadow = true;
    sensorWingGroup.add(connector);
    for (let i = 0; i < 5; i++) {
      const lateral = (i - 2) * 1.18;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(30.6, 6.3, lateral),
        new THREE.Vector3(25.5, 7.0, lateral),
        new THREE.Vector3(19.2, 9.4, lateral),
        new THREE.Vector3(14.0, 12.5, lateral),
      ]);
      const ribbon = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.42, 6, false), i === 0 ? brassMat : chipMat);
      ribbon.castShadow = true;
      sensorWingGroup.add(ribbon);
    }
    if (sensorCount > 8) {
      const mux = new THREE.Mesh(new RoundedBoxGeometry(3.4, 0.9, 7.2, 2, 0.18), chipMat);
      mux.position.set(38.6, 6.15, 0);
      sensorWingGroup.add(mux);
      for (let i = 0; i < 8; i++) {
        for (const side of [-1, 1]) {
          const lead = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.2, 0.28), steelMat);
          lead.position.set(38.6 + side * 1.83, 5.95, (i - 3.5) * 0.77);
          sensorWingGroup.add(lead);
        }
      }
    }

    // Exact SMD Optical Sensor LEDs aligned with sampleSensorsAtPose() coordinates
    const smdHousingGeo = new RoundedBoxGeometry(1.8, 0.7, 1.5, 1, 0.15);
    const domeGeo = new THREE.SphereGeometry(1.1, 12, 10);
    const floorDotGeo = new THREE.CircleGeometry(2.0, 16);
    floorDotGeo.rotateX(-Math.PI / 2);

    for (let i = 0; i < sensorCount; i++) {
      const { x: lx, z: lz } = sensors[i];

      const smdBase = new THREE.Mesh(smdHousingGeo, chipMat);
      smdBase.position.set(lx, 6.2, lz);
      smdBase.castShadow = true;
      sensorWingGroup.add(smdBase);

      // Two copper pads and the underside emitter/receiver package are visible from low angles.
      for (const offset of [-0.9, 0.9]) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.2, 1.2), brassMat);
        pad.position.set(lx + offset, 2.1, lz);
        sensorWingGroup.add(pad);
      }
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.8), chipMat);
      receiver.position.set(lx, 1.8, lz);
      sensorWingGroup.add(receiver);

      const ledMat = new THREE.MeshStandardMaterial({
        color: finish.ledOff,
        emissive: finish.ledOn,
        emissiveIntensity: 0.0,
        roughness: 0.2,
        metalness: 0.1,
      });
      const dome = new THREE.Mesh(domeGeo, ledMat);
      dome.scale.set(1, 0.55, 1);
      dome.position.set(lx, 6.65, lz);
      sensorWingGroup.add(dome);

      const floorMat = new THREE.MeshBasicMaterial({
        color: finish.ledOn,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const floorDot = new THREE.Mesh(floorDotGeo, floorMat);
      floorDot.position.set(lx, 0.32, lz);
      sensorWingGroup.add(floorDot);

      sensorLedMeshes.push({ dome, mat: ledMat, floorDot, floorMat });
    }
  };

  // ── 6. OPTIONAL HC-SR04 ULTRASONIC MODULE (Clean forward-facing acoustic barrels on front mast!) ──
  const ultrasonicGroup = new THREE.Group();
  const buildUltrasonicModule = () => {
    // Slim 3D-printed front bracket mast completely clear of OLED
    const mast = new THREE.Mesh(new RoundedBoxGeometry(2.6, 5.2, 10.5, 2, 0.4), frameAccentMat);
    mast.position.set(18.0, 12.2, 0);
    mast.castShadow = true;
    ultrasonicGroup.add(mast);

    // Blue HC-SR04 vertical PCB facing +X (forward)
    const usPcb = new THREE.Mesh(new RoundedBoxGeometry(1.6, 8.8, 18.8, 2, 0.35), ultraPcbMat);
    usPcb.position.set(19.6, 17.2, 0);
    usPcb.castShadow = true;
    ultrasonicGroup.add(usPcb);

    // Twin protruding brushed-aluminum cylindrical acoustic transducers facing FORWARD (+X)
    for (const side of [-1, 1]) {
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 4.2, 24), steelMat);
      barrel.rotation.z = Math.PI / 2;
      barrel.position.set(22.1, 17.2, side * 5.2);
      barrel.castShadow = true;
      ultrasonicGroup.add(barrel);

      const grille = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 0.6, 20), chipMat);
      grille.rotation.z = Math.PI / 2;
      grille.position.set(24.1, 17.2, side * 5.2);
      ultrasonicGroup.add(grille);
    }
  };
  buildUltrasonicModule();
  robotRoot.add(ultrasonicGroup);

  // Smooth Chase Camera State
  const smoothCam = { x: 155, y: 665, theta: -Math.PI / 2, initialized: false };
  const raycaster = new THREE.Raycaster();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  let appliedFinish: RobotChassisFinish | null = null;
  let lastViewportW = 0;
  let lastViewportH = 0;

  const render = (st: ArenaFrameState) => {
    // 1. Resize renderer cleanly without reallocating on unchanged frames
    if (st.width > 10 && st.height > 10 && (st.width !== lastViewportW || st.height !== lastViewportH)) {
      lastViewportW = st.width;
      lastViewportH = st.height;
      renderer.setSize(st.width, st.height, false);
    }

    // 2. Theme-aware studio environment
    if (currentThemeIsLight !== st.isLight) {
      currentThemeIsLight = st.isLight;
      const bgHex = st.isLight ? 0xeaf0f6 : 0x090f1c;
      scene.background = new THREE.Color(bgHex);
      scene.fog = new THREE.Fog(bgHex, 1400, 3800);
      hemiLight.color.setHex(st.isLight ? 0xffffff : 0xcbd5e1);
      hemiLight.groundColor.setHex(st.isLight ? 0x94a3b8 : 0x1e293b);
      hemiLight.intensity = st.isLight ? 0.92 : 0.65;
      keyLight.intensity = st.isLight ? 1.75 : 1.55;
      arenaPlinthMat.color.setHex(st.isLight ? 0xcbd5e1 : 0x1e293b);

      studioGridTex.dispose();
      studioGridTex = createStudioGridTexture(st.isLight);
      studioFloorMat.map = studioGridTex;
      studioFloorMat.needsUpdate = true;
    }

    // 3. Apply 3D-printed chassis filament finish
    const finish = FINISH_SPECS[st.chassisFinish];
    if (appliedFinish !== st.chassisFinish) {
      appliedFinish = st.chassisFinish;
      frameMat.color.setHex(finish.frame);
      frameMat.roughness = finish.roughness;
      frameMat.metalness = finish.metalness;
      frameAccentMat.color.setHex(finish.frameAccent);
      frameAccentMat.roughness = finish.roughness + 0.02;
      wingMat.color.setHex(finish.wing);
      rimMat.color.setHex(finish.rim);
      rimDarkMat.color.setHex(finish.rimDark);
    }

    // 4. Rebuild dynamic sensor wing only when sensorCount changes
    rebuildSensorWing(st.sensorCount, finish);

    // 5. Update Robot Transform, Wheel Rotation, Sensor LEDs, Encoders & Live OLED
    const { scale: rScale } = robotDriveGeometry(st);
    const frontOffset = ROBOT_AXLE_OFFSET * rScale;
    robotRoot.position.set(
      st.robotX + frontOffset * Math.cos(st.robotTheta), 0,
      st.robotY + frontOffset * Math.sin(st.robotTheta)
    );
    robotRoot.rotation.set(0, -st.robotTheta, 0);
    robotRoot.scale.set(rScale, rScale, rScale);

    // Match configured wheel diameter, keep tire contact on the floor and motor shaft aligned.
    const wheelScale = st.wheelDiameterMm / ROBOT_REFERENCE_WHEEL_MM;
    for (const drive of [leftDrive, rightDrive]) {
      drive.mount.position.y = ROBOT_REFERENCE_WHEEL_RADIUS * (wheelScale - 1);
      drive.wheelSpinGroup.scale.set(wheelScale, wheelScale, 1);
    }

    // Independent differential wheel rotation (moving forward +X rolls clockwise = -Z)
    leftDrive.wheelSpinGroup.rotation.z = -st.wheelAngleL;
    rightDrive.wheelSpinGroup.rotation.z = -st.wheelAngleR;
    leftDrive.encoderGroup.visible = st.hasEncoder;
    rightDrive.encoderGroup.visible = st.hasEncoder;
    if (st.hasEncoder) {
      leftDrive.encoderGroup.rotation.z = -st.wheelAngleL;
      rightDrive.encoderGroup.rotation.z = -st.wheelAngleR;
    }

    ultrasonicGroup.visible = st.ultrasonicMode !== 'none';

    for (let i = 0; i < sensorLedMeshes.length; i++) {
      const on = Boolean(st.sensorReadings[i]);
      const led = sensorLedMeshes[i];
      led.mat.color.setHex(on ? finish.ledOn : finish.ledOff);
      led.mat.emissive.setHex(finish.ledOn);
      led.mat.emissiveIntensity = on ? 2.1 : 0.0;
      led.floorMat.color.setHex(finish.ledOn);
      led.floorMat.opacity = on ? 0.45 : 0.0;
    }

    updateOledTexture(
      finish.tag,
      st.planId,
      st.stepIndex,
      st.isRunning,
      st.speedL,
      st.speedR,
      st.sensorReadings
    );

    // 6. Update Arena Overlays
    startGroup.position.set(st.startPos.x, 0, st.startPos.y);
    finishGroup.position.set(st.finishPos.x, 0, st.finishPos.y);
    rebuildCheckpoints(st.checkpoints);

    // Ultrasonic cones follow robot pose
    ultraConeGroup.visible = st.ultrasonicMode !== 'none';
    if (ultraConeGroup.visible) {
      ultraConeGroup.position.set(st.robotX, 0, st.robotY);
      ultraConeGroup.rotation.y = -st.robotTheta;
      coneLeft.visible = st.ultrasonicMode === 'three';
      coneRight.visible = st.ultrasonicMode === 'three';
    }

    // Dynamic green robot trajectory trail
    trailLine.visible = st.showTrail && st.trail.length > 1;
    if (trailLine.visible) {
      const count = Math.min(MAX_TRAIL_PTS, st.trail.length);
      const startIdx = st.trail.length - count;
      for (let i = 0; i < count; i++) {
        const pt = st.trail[startIdx + i];
        trailPositions[i * 3] = pt.x;
        trailPositions[i * 3 + 1] = 0.42;
        trailPositions[i * 3 + 2] = pt.y;
      }
      trailGeo.attributes.position.needsUpdate = true;
      trailGeo.setDrawRange(0, count);
    }

    // Step transition markers along trail
    stepMarkerGroup.visible = st.showTrail && st.stepMarkers.length > 0;
    if (st.stepMarkers.length !== lastStepMarkerCount) {
      lastStepMarkerCount = st.stepMarkers.length;
      while (stepMarkerGroup.children.length) {
        const ch = stepMarkerGroup.children.pop()!;
        ch.traverse((obj) => {
          if (obj instanceof THREE.Mesh) obj.geometry.dispose();
        });
      }
      for (const mk of st.stepMarkers) {
        const ring = new THREE.Mesh(
          new THREE.CylinderGeometry(5.5, 5.5, 0.5, 18),
          new THREE.MeshBasicMaterial({ color: 0x0284c7 })
        );
        ring.position.set(mk.x, 0.5, mk.y);
        stepMarkerGroup.add(ring);
      }
    }

    // 7. Update Camera & Crisp Shadow Frustum
    const aspect = Math.max(0.4, st.width / Math.max(1, st.height));

    if (st.cameraMode === 'chase_cam') {
      const jump = Math.hypot(st.robotX - smoothCam.x, st.robotY - smoothCam.y);
      if (!smoothCam.initialized || jump > 120) {
        smoothCam.x = st.robotX;
        smoothCam.y = st.robotY;
        smoothCam.theta = st.robotTheta;
        smoothCam.initialized = true;
      } else {
        smoothCam.x += (st.robotX - smoothCam.x) * 0.18;
        smoothCam.y += (st.robotY - smoothCam.y) * 0.18;
        let dTheta = st.robotTheta - smoothCam.theta;
        while (dTheta > Math.PI) dTheta -= Math.PI * 2;
        while (dTheta < -Math.PI) dTheta += Math.PI * 2;
        smoothCam.theta += dTheta * 0.13;
      }

      const hHeading = st.chaseFollowHeading
        ? smoothCam.theta + st.chaseYawOffset
        : -Math.PI / 2 + st.chaseYawOffset;
      const hCos = Math.cos(hHeading);
      const hSin = Math.sin(hHeading);
      const tiltRad = (Math.max(8, Math.min(76, st.chaseTiltDeg)) * Math.PI) / 180;
      const sinT = Math.sin(tiltRad);
      const cosT = Math.cos(tiltRad);

      const lookAhead = st.chaseFollowHeading ? 16 * rScale : 0;
      const tx = smoothCam.x + Math.cos(smoothCam.theta) * lookAhead;
      const tz = smoothCam.y + Math.sin(smoothCam.theta) * lookAhead;
      const ty = 8 * rScale;

      // Convert horizontal FOV preference (60..120°) to vertical FOV cleanly
      const clampedHFov = Math.max(55, Math.min(120, st.chaseFovDeg));
      const vFovRad = 2 * Math.atan(Math.tan(((clampedHFov * Math.PI) / 180) * 0.5) / aspect);
      perspCamera.fov = Math.max(24, Math.min(78, (vFovRad * 180) / Math.PI));
      perspCamera.aspect = aspect;
      perspCamera.updateProjectionMatrix();

      const dist = 420 / Math.max(0.65, st.chaseZoom);
      perspCamera.position.set(tx - hCos * dist * sinT, ty + dist * cosT, tz - hSin * dist * sinT);
      perspCamera.up.set(0, 1, 0);
      perspCamera.lookAt(tx, ty, tz);
      activeCamera = perspCamera;

      // Keep tight crisp shadow frustum centered on the robot
      keyLight.position.set(st.robotX - 160, 290, st.robotY - 140);
      keyLight.target.position.set(st.robotX, 0, st.robotY);
      keyLight.shadow.camera.left = -220;
      keyLight.shadow.camera.right = 220;
      keyLight.shadow.camera.top = 220;
      keyLight.shadow.camera.bottom = -220;
      keyLight.shadow.camera.updateProjectionMatrix();
    } else if (st.cameraMode === '3d_persp') {
      perspCamera.fov = 38;
      perspCamera.aspect = aspect;
      perspCamera.updateProjectionMatrix();

      const dist = 1280 / Math.max(0.5, st.camZoom);
      const pitch = Math.max(0.28, Math.min(1.38, st.camPitch));
      const yaw = st.camYaw;
      const cx = TRACK_W / 2;
      const cz = TRACK_H / 2;
      perspCamera.position.set(
        cx + Math.sin(yaw) * Math.cos(pitch) * dist,
        Math.sin(pitch) * dist,
        cz + Math.cos(yaw) * Math.cos(pitch) * dist
      );
      perspCamera.up.set(0, 1, 0);
      perspCamera.lookAt(cx, 0, cz);
      activeCamera = perspCamera;

      keyLight.position.set(cx - 350, 750, cz - 300);
      keyLight.target.position.set(cx, 0, cz);
      keyLight.shadow.camera.left = -760;
      keyLight.shadow.camera.right = 760;
      keyLight.shadow.camera.top = 560;
      keyLight.shadow.camera.bottom = -560;
      keyLight.shadow.camera.updateProjectionMatrix();
    } else {
      // 2D Top-Down Orthographic Blueprint View
      const padW = (TRACK_W + 90) / Math.max(0.5, st.camZoom);
      const padH = (TRACK_H + 90) / Math.max(0.5, st.camZoom);
      let halfW = padW / 2;
      let halfH = padH / 2;
      if (aspect > padW / padH) {
        halfW = halfH * aspect;
      } else {
        halfH = halfW / aspect;
      }
      orthoCamera.left = -halfW;
      orthoCamera.right = halfW;
      orthoCamera.top = halfH;
      orthoCamera.bottom = -halfH;
      orthoCamera.position.set(TRACK_W / 2, 950, TRACK_H / 2);
      orthoCamera.up.set(0, 0, -1);
      orthoCamera.lookAt(TRACK_W / 2, 0, TRACK_H / 2);
      orthoCamera.updateProjectionMatrix();
      activeCamera = orthoCamera;

      keyLight.position.set(TRACK_W / 2 - 260, 720, TRACK_H / 2 - 220);
      keyLight.target.position.set(TRACK_W / 2, 0, TRACK_H / 2);
      keyLight.shadow.camera.left = -760;
      keyLight.shadow.camera.right = 760;
      keyLight.shadow.camera.top = 560;
      keyLight.shadow.camera.bottom = -560;
      keyLight.shadow.camera.updateProjectionMatrix();
    }

    renderer.render(scene, activeCamera);
  };

  const unprojectFloor = (normX: number, normY: number): { x: number; y: number } | null => {
    raycaster.setFromCamera(new THREE.Vector2(normX, normY), activeCamera);
    const hit = new THREE.Vector3();
    if (!raycaster.ray.intersectPlane(floorPlane, hit)) return null;
    return { x: hit.x, y: hit.z };
  };

  const dispose = () => {
    renderer.dispose();
    pmrem.dispose();
    envTex.dispose();
    studioGridTex.dispose();
    oledTexture.dispose();
    if (trackTexture) trackTexture.dispose();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m.dispose());
      }
    });
  };

  return {
    render,
    setTrackCanvas,
    markTrackDirty: () => {
      if (trackTexture) trackTexture.needsUpdate = true;
    },
    unprojectFloor,
    dispose,
  };
}

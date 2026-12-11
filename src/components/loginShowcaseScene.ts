import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mountLoginShowcase(host: HTMLElement, onReady: (value: boolean) => void) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 32);
  camera.position.set(.75, 1.35, 8);
  camera.lookAt(0, .37, 0);
  scene.add(new T.HemisphereLight(0xfffbef, 0x8aa9c3, 2));
  const key = new T.DirectionalLight(0xfffcf5, 2.4);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const material = (color: number) => new T.MeshStandardMaterial({ color, roughness: .35 });
  const ivory = material(0xfff6e6), blue = material(0x278ed2), glass = material(0x101e32);
  const cyan = new T.MeshBasicMaterial({ color: 0x65efff });
  const pcb = material(0x122e43), metal = material(0xaab8bf), gold = material(0xe6b451);
  const resin = material(0x9c6440);
  const robot = new T.Group();
  scene.add(robot);
  function box(parent: T.Group, mat: T.Material, x:number,y:number,z:number,w:number,h:number,d:number,r:number) {
    const mesh = new T.Mesh(new RoundedBoxGeometry(w,h,d,4,r), mat);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function oval(parent:T.Group, mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) {
    const mesh = new T.Mesh(new T.SphereGeometry(1,32,24),mat);
    mesh.position.set(x,y,z); mesh.scale.set(w,h,d); parent.add(mesh);
    return mesh;
  }
  function arc(parent:T.Group, points:T.Vector3[], radius:number, mat:T.Material) {
    parent.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),20,radius,10,false),mat));
  }
  const head = new T.Group();
  head.position.set(.16,1.08,0); head.rotation.z = -.055; robot.add(head);
  box(head,ivory,0,0,0,1.94,1.45,1.18,.46);
  box(head,glass,0,0,.48,1.64,1.13,.45,.32);
  for (const side of [-1,1]) {
    oval(head,blue,side*.94,-.01,0,.135,.29,.29);
    const x = side*.42;
    arc(head,[new T.Vector3(x-.16,.04,.719),new T.Vector3(x,.19,.723),new T.Vector3(x+.16,.04,.719)],.045,cyan);
  }
  arc(head,[new T.Vector3(-.18,-.16,.716),new T.Vector3(0,-.25,.72),new T.Vector3(.18,-.16,.716)],.038,cyan);
  box(head,blue,.46,.77,0,.07,.32,.07,.03);
  oval(head,blue,.46,.96,0,.13,.13,.13);
  oval(robot,ivory,.12,-.27,0,.78,.82,.52);
  box(robot,blue,.12,-.02,.5,.35,.16,.07,.06);
  const arm = new T.Group();
  arm.position.set(-.53,-.24,0); robot.add(arm);
  oval(arm,blue,-.19,.09,0,.23,.20,.22);
  oval(arm,ivory,-.39,.28,0,.22,.34,.23).rotation.z=.7;
  oval(arm,blue,-.61,.47,.03,.18,.16,.18);
  oval(arm,ivory,-.69,.66,.06,.23,.23,.13);
  for (let i=0;i<4;i++) oval(arm,ivory,-.88+i*.105,.85+.07*Math.sin(i),.06,.061,.16,.07).rotation.z=.25-i*.1;
  oval(robot,blue,.86,-.22,.07,.23,.25,.24);
  oval(robot,ivory,.94,-.47,.26,.23,.30,.26);
  box(robot,ivory,0,-1.18,.26,2.85,.21,1.12,.10);
  const board = new T.Group();
  board.position.set(.2,-.72,.58); board.rotation.z=-.055; robot.add(board);
  box(board,pcb,0,0,0,1.53,.64,.10,.06);
  box(board,metal,.22,.01,.066,.52,.40,.06,.025);
  box(board,metal,-.76,0,.04,.18,.26,.16,.03);
  for (let i=0;i<13;i++) for (const y of [-.25,.25]) {
    const x=-.66+i*.11;
    oval(board,gold,x,y,.055,.037,.037,.012);
    oval(board,glass,x,y,.065,.018,.018,.008);
  }
  for (let i=0;i<5;i++) box(board,metal,-.55+i*.055,.10,.07,.032,.07,.03,.007);
  const label = document.createElement('canvas'); label.width=256; label.height=100;
  const ctx=label.getContext('2d')!;
  ctx.fillStyle='#152939'; ctx.font='bold 48px sans-serif'; ctx.textAlign='center'; ctx.fillText('ESP32',128,70);
  const texture=new T.CanvasTexture(label);
  const badge=new T.Mesh(new T.PlaneGeometry(.45,.18),new T.MeshBasicMaterial({map:texture,transparent:true}));
  badge.position.set(.22,.015,.1); board.add(badge);
  oval(robot,ivory,.99,-.63,.61,.17,.22,.16);
  for(const x of [-1.05,-.95]) box(robot,metal,x,-.91,.60,.025,.35,.025,.008);
  oval(robot,resin,-1,-.68,.60,.135,.18,.135);
  box(robot,resin,-1,-.79,.60,.29,.06,.26,.028);

  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let lost=false, frame=0;
  const start=performance.now();
  const draw=() => { if(!lost) renderer.render(scene,camera); };
  const animate=(now:number) => {
    const t=Math.min(1,(now-start)/1700);
    arm.rotation.z=motion.matches ? 0 : Math.sin(t*Math.PI*4)*Math.sin(t*Math.PI)*.24;
    draw();
    if(t<1 && !motion.matches && !lost) frame=requestAnimationFrame(animate);
  };
  const resize=() => {
    const w=host.clientWidth, h=host.clientHeight;
    if(!w || !h || lost) return;
    const half=Math.max(1.89,1.76*h/w);
    camera.top=half; camera.bottom=-half; camera.right=half*w/h; camera.left=-camera.right;
    camera.updateProjectionMatrix(); renderer.setSize(w,h,false); draw();
  };
  const lose=(e:Event)=>{e.preventDefault();lost=true;cancelAnimationFrame(frame);onReady(false);};
  const restore=()=>{lost=false;resize();onReady(true);};
  const canvas=renderer.domElement;
  canvas.addEventListener('webglcontextlost',lose); canvas.addEventListener('webglcontextrestored',restore);
  host.append(canvas);
  const observer=new ResizeObserver(resize); observer.observe(host);
  resize(); frame=requestAnimationFrame(animate); onReady(true);
  return {
    setLed(on:boolean) {
      resin.color.setHex(on?0xffc32e:0x9c6440); resin.emissive.setHex(on?0xffaf14:0);
      resin.emissiveIntensity=on?1.2:0; head.rotation.z=on ? .065 : -.055;
      draw();
    },
    dispose() {
      cancelAnimationFrame(frame); observer.disconnect();
      canvas.removeEventListener('webglcontextlost',lose); canvas.removeEventListener('webglcontextrestored',restore);
      const materials=new Set<T.Material>();
      scene.traverse(obj=>{if(obj instanceof T.Mesh){obj.geometry.dispose();materials.add(obj.material);}});
      materials.forEach(mat=>mat.dispose()); texture.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}

import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mountLoginShowcase(host: HTMLElement, onReady: (value: boolean) => void, onPress: () => void) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 32);
  camera.position.set(.42, 2.2, 8);
  camera.lookAt(0, .28, 0);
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
  let disposed = false;
  const crestTexture = new T.TextureLoader().load(import.meta.env.BASE_URL + 'robolab-logo-mark.svg',
    () => { if (!disposed) draw(); });
  crestTexture.colorSpace = T.SRGBColorSpace;
  box(robot,ivory,.12,-.06,.51,.53,.52,.08,.08);
  const crest = new T.Mesh(new T.PlaneGeometry(.48,.48),
    new T.MeshBasicMaterial({ map:crestTexture, transparent:true }));
  crest.position.set(.12,-.06,.555); robot.add(crest);
  const arm = new T.Group();
  arm.position.set(-.53,-.24,0); robot.add(arm);
  oval(arm,blue,-.19,.09,0,.23,.20,.22);
  oval(arm,ivory,-.39,.28,0,.22,.34,.23).rotation.z=.7;
  oval(arm,blue,-.61,.47,.03,.18,.16,.18);
  oval(arm,ivory,-.69,.66,.06,.23,.23,.13);
  for (let i=0;i<4;i++) oval(arm,ivory,-.88+i*.105,.85+.07*Math.sin(i),.06,.061,.16,.07).rotation.z=.25-i*.1;
  oval(robot,blue,.86,-.22,.07,.23,.25,.24);
  oval(robot,ivory,.94,-.47,.26,.23,.30,.26);
  box(robot,ivory,0,-1.38,.59,3.32,.26,1.72,.12);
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
  // The palm sits behind the board; the thumb and fingertips wrap over its rim.
  oval(board,blue,.78,.08,-.12,.18,.19,.14);
  oval(board,ivory,.84,-.02,-.02,.18,.27,.18);
  oval(board,ivory,.71,.16,.105,.18,.089,.085).rotation.z=-.45;
  for (let i=0;i<3;i++) oval(board,ivory,.79-i*.09,-.24,.08,.06,.105,.065);

  const red=material(0xc92429), black=material(0x222936), amber=material(0xeeac32);
  const switchBody=box(robot,glass,1.10,-1.15,1.02,.46,.18,.42,.04);
  box(robot,metal,1.10,-1.046,1.02,.43,.045,.39,.025);
  const cap=oval(robot,glass,1.10,-.986,1.02,.146,.090,.146);
  for(const x of [.93,1.27]) for(const z of [.87,1.17]) {
    box(robot,metal,x,-1.21,z,.055,.08,.10,.014);
    oval(robot,gold,x,-1.02,z,.026,.013,.026);
  }
  const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  const pin=(index:number)=>board.localToWorld(point(-.66+index*.11,-.25,.07));
  const wire=(mat:T.Material, ...points:T.Vector3[])=>arc(robot,points,.026,mat);
  // Each jumper ends at a header hole or a component lead on the plinth.
  const a=point(-.95,-1.19,.60), k=point(-1.05,-1.19,.60);
  wire(red,pin(2),point(-.30,-1.12,.81),point(-.49,-1.20,1.08),point(-.66,-1.20,1.08));
  box(robot,metal,-.76,-1.20,1.08,.23,.022,.022,.008);
  const resistor=box(robot,material(0xe0b577),-.76,-1.20,1.08,.17,.074,.074,.03);
  for(const offset of [-.048,-.018,.030]) box(robot,material(0x81392c),resistor.position.x+offset,-1.20,1.08,.012,.076,.076,.004);
  wire(red,point(-.87,-1.20,1.08),point(-.93,-1.20,1.02),a);
  wire(black,pin(4),point(-.10,-1.14,.82),point(-.42,-1.20,1.29),point(-1.08,-1.20,1.24),k);
  wire(amber,pin(9),point(.55,-1.13,.73),point(.68,-1.21,.92),point(.93,-1.21,.87));
  wire(black,pin(11),point(.88,-1.16,.64),point(1.27,-1.21,.70),point(1.27,-1.21,.87));
  const ray = new T.Raycaster();
  const hitSwitch = (event:PointerEvent) => {
    const rect=host.getBoundingClientRect();
    ray.setFromCamera(new T.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
    return ray.intersectObjects([cap,switchBody]).length>0;
  };
  const clickSwitch=(event:PointerEvent)=>{ if(hitSwitch(event)) onPress(); };
  const hoverSwitch=(event:PointerEvent)=>{host.style.cursor=hitSwitch(event)?'pointer':'';};
  host.addEventListener('pointerup',clickSwitch);
  host.addEventListener('pointermove',hoverSwitch);
  for(const x of [-1.05,-.95]) box(robot,metal,x,-1.0,.60,.025,.41,.025,.008);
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
    const half=Math.max(2.02,1.85*h/w);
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
      cap.position.y=on ? -1.018 : -.986;
      resin.emissiveIntensity=on?1.2:0; head.rotation.z=on ? .065 : -.055;
      draw();
    },
    dispose() {
      disposed=true; cancelAnimationFrame(frame); observer.disconnect();
      host.removeEventListener('pointerup',clickSwitch); host.removeEventListener('pointermove',hoverSwitch); host.style.cursor='';
      canvas.removeEventListener('webglcontextlost',lose); canvas.removeEventListener('webglcontextrestored',restore);
      const materials=new Set<T.Material>();
      scene.traverse(obj=>{if(obj instanceof T.Mesh){obj.geometry.dispose();materials.add(obj.material);}});
      materials.forEach(mat=>mat.dispose()); texture.dispose(); crestTexture.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}

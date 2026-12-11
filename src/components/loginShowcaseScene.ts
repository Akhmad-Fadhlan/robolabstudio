import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mountLoginShowcase(host: HTMLElement, onReady: (value: boolean) => void, onPress: () => void) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .1, 32);
  camera.position.set(.12, 4.1, 8);
  camera.lookAt(0, -1.19, .56);
  scene.add(new T.HemisphereLight(0xfffbef, 0x8aa9c3, 2));
  const key = new T.DirectionalLight(0xfffcf5, 2.4);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const material = (color: number) => new T.MeshStandardMaterial({ color, roughness: .35 });
  const ivory = material(0xfff6e6), glass = material(0x101e32);
  const metal = material(0xaab8bf), gold = material(0xe6b451);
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
  // The rendered circuit sits in front of the illustrated mascot.
  box(robot,ivory,0,-1.49,.59,3.32,.48,1.72,.14);
  const holes = new T.InstancedMesh(new T.BoxGeometry(.037,.006,.052), material(0xc1ac91), 25*7);
  const matrix = new T.Matrix4();
  for (let row=0; row<7; row++) {
    for (let col=0; col<25; col++) {
      holes.setMatrixAt(row*25+col,matrix.makeTranslation(-1.44+col*.12,-1.247,-.05+row*.19));
    }
  }
  robot.add(holes);
  const red=material(0xc92429), black=material(0x222936), amber=material(0xeeac32);
  const switchBody=box(robot,glass,1.10,-1.15,1.02,.46,.18,.42,.04);
  box(robot,metal,1.10,-1.046,1.02,.43,.045,.39,.025);
  const cap=oval(robot,glass,1.10,-.986,1.02,.146,.090,.146);
  for(const x of [.93,1.27]) for(const z of [.87,1.17]) {
    box(robot,metal,x,-1.21,z,.055,.08,.10,.014);
    oval(robot,gold,x,-1.02,z,.026,.013,.026);
  }
  const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
  const esp = new T.Group();
  esp.position.set(.15,-1.12,.17);
  esp.rotation.x = -Math.PI / 2;
  robot.add(esp);
  box(esp,material(0x142637),0,0,0,1.48,.69,.065,.045);
  box(esp,metal,-.71,0,.06,.20,.27,.13,.024);
  box(esp,glass,-.79,0,.09,.08,.18,.07,.012);
  box(esp,metal,.19,0,.055,.51,.39,.047,.015);
  const print=document.createElement('canvas');
  print.width=256; print.height=96;
  const ink=print.getContext('2d')!;
  ink.font='bold 62px sans-serif'; ink.fillStyle='#152534';
  ink.textAlign='center'; ink.fillText('ESP32',128,69);
  const lettering=new T.CanvasTexture(print);
  const nameplate=new T.Mesh(new T.PlaneGeometry(.48,.20),new T.MeshBasicMaterial({map:lettering,transparent:true}));
  nameplate.position.set(.19,0,.081); esp.add(nameplate);
  const pinX=(index:number)=>-.60+index*.10;
  for(const y of [-.28,.28]) {
    box(esp,glass,0,y,-.075,1.32,.08,.11,.02);
    for(let i=0;i<13;i++) {
      const x=pinX(i);
      oval(esp,gold,x,y,.038,.031,.03,.008);
      oval(esp,glass,x,y,.045,.014,.014,.006);
    }
  }
  for(let i=0;i<4;i++) box(esp,metal,-.51+i*.071,.11,.046,.033,.072,.03,.006);
  const pin=(index:number)=>esp.localToWorld(point(pinX(index),-.28,.052));
  const wire=(mat:T.Material, ...points:T.Vector3[])=>arc(robot,points,.026,mat);
  // Each jumper ends at a header hole or a component lead on the plinth.
  const a=point(-.95,-1.19,.60), k=point(-1.05,-1.19,.60);
  wire(red,pin(2),point(-.36,-1.07,.60),point(-.46,-1.18,1.03),point(-.66,-1.20,1.08));
  box(robot,metal,-.76,-1.20,1.08,.23,.022,.022,.008);
  const resistor=box(robot,material(0xe0b577),-.76,-1.20,1.08,.17,.074,.074,.03);
  for(const offset of [-.048,-.018,.030]) box(robot,material(0x81392c),resistor.position.x+offset,-1.20,1.08,.012,.076,.076,.004);
  wire(red,point(-.87,-1.20,1.08),point(-.93,-1.20,1.02),a);
  wire(black,pin(4),point(-.11,-1.09,.68),point(-.26,-1.19,1.24),point(-1.08,-1.20,1.24),k);
  wire(amber,pin(9),point(.50,-1.09,.61),point(.67,-1.18,.80),point(.93,-1.21,.87));
  wire(black,pin(11),point(.78,-1.13,.54),point(1.25,-1.19,.67),point(1.27,-1.21,.87));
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

  let lost=false;
  const draw=() => { if(!lost) renderer.render(scene,camera); };
  const resize=() => {
    const w=host.clientWidth, h=host.clientHeight;
    if(!w || !h || lost) return;
    const half=Math.max(.89,1.76*h/w);
    camera.top=half; camera.bottom=-half; camera.right=half*w/h; camera.left=-camera.right;
    camera.updateProjectionMatrix(); renderer.setSize(w,h,false); draw();
  };
  const lose=(e:Event)=>{e.preventDefault();lost=true;onReady(false);};
  const restore=()=>{lost=false;resize();onReady(true);};
  const canvas=renderer.domElement;
  canvas.addEventListener('webglcontextlost',lose); canvas.addEventListener('webglcontextrestored',restore);
  host.append(canvas);
  const observer=new ResizeObserver(resize); observer.observe(host);
  resize(); onReady(true);
  return {
    setLed(on:boolean) {
      resin.color.setHex(on?0xffc32e:0x9c6440); resin.emissive.setHex(on?0xffaf14:0);
      cap.position.y=on ? -1.018 : -.986;
      resin.emissiveIntensity=on?1.2:0;
      draw();
    },
    dispose() {
      observer.disconnect();
      host.removeEventListener('pointerup',clickSwitch); host.removeEventListener('pointermove',hoverSwitch); host.style.cursor='';
      canvas.removeEventListener('webglcontextlost',lose); canvas.removeEventListener('webglcontextrestored',restore);
      const materials=new Set<T.Material>();
      scene.traverse(obj=>{if(obj instanceof T.Mesh){obj.geometry.dispose();materials.add(obj.material);}});
      materials.forEach(mat=>mat.dispose()); lettering.dispose(); renderer.dispose(); canvas.remove();
    },
  };
}

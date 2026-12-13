import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

type Point = [number,number,number];
const pi = Math.PI;
export function mountLanding(host: HTMLElement, tab:number, accent:string, toggle:()=>void, failed:()=>void) {
  const renderer = new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const canvas=renderer.domElement;
  const compact=matchMedia('(max-width: 720px)').matches || navigator.hardwareConcurrency<=4;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,compact?1:1.6));
  const scene=new T.Scene(), root=new T.Group(), camera=new T.OrthographicCamera(-4,4,3,-3,.1,80);
  scene.add(root);
  const room=new RoomEnvironment(), pm=new T.PMREMGenerator(renderer);
  const env=pm.fromScene(room,.05);
  scene.environment=env.texture;
  scene.environmentIntensity=.84;
  pm.dispose(); room.dispose();
  const key=new T.DirectionalLight(0xfff5e7,2.2);
  key.position.set(-4,7,4);
  const rim=new T.DirectionalLight(0xbadfff,2.5);
  rim.position.set(3,3,-5);
  scene.add(key,rim,new T.HemisphereLight(0xf1f7ff,0xbac7e0,1.1));
  const mats=new Map<string,T.MeshStandardMaterial>();
  function mat(c:string) {
    if(!mats.has(c)){
      const metal=['#bac5d3','#dca24b','#66758b'].includes(c);
      mats.set(c,new T.MeshStandardMaterial({color:c,roughness:metal ? .26:.46,metalness:metal ? .85:.12}));
    }
    return mats.get(c)!;
  }
  const black='#111927',rubber='#232734',silver='#bac5d3',gold='#dca24b',white='#ecf2fe',wire='#ea3244';
  const blue=accent;
  const geo=new Map<string,T.BufferGeometry>();
  function shape(id:string,create:()=>T.BufferGeometry,c:string,p:Point,parent:T.Object3D=root){
    if(!geo.has(id)) geo.set(id,create());
    const obj=new T.Mesh(geo.get(id)!,mat(c)); obj.position.set(...p);parent.add(obj);return obj;
  }
  function box(c:string,p:Point,d:Point,r=0,parent:T.Object3D=root){
    return shape('b'+d+':'+r,()=>r?new RoundedBoxGeometry(...d,2,r):new T.BoxGeometry(...d),c,p,parent);
  }
  function cyl(c:string,p:Point,r:number,h:number,axis='y',parent:T.Object3D=root){
    const o=shape('c'+r+':'+h,()=>new T.CylinderGeometry(r,r,h,40),c,p,parent);
    if(axis==='x')o.rotation.z=pi/2;
    if(axis==='z')o.rotation.x=pi/2;
    return o;
  }
  function ball(c:string,p:Point,d:Point,parent:T.Object3D=root) {
    const o=shape('ball',()=>new T.SphereGeometry(1,16,12),c,p,parent);o.scale.set(...d);return o;
  }
  function tube(c:string,r:number,...pts:Point[]){
    return shape('t'+geo.size,()=>new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v=>new T.Vector3(...v))),48,r,10,false),c,[0,0,0]);
  }
  function group(p:Point){const g=new T.Group();g.position.set(...p);root.add(g);return g;}
  function screw(x:number,y:number,z:number,parent:T.Object3D=root){
    cyl(silver,[x,y,z],.081,.055,'y',parent);
    box(black,[x,y+.028,z],[.102,.005,.021],0,parent).rotation.y=.5;
  }
  const lift:[T.Object3D,number,number][]=[];
  const fan=group([0,0,0]), rain=group([0,0,0]);
  const led=mat('#fa1730'), light=new T.PointLight(0xff240c,0,1.4);
  root.add(light);
  function board(){
    const pcb=group([0,0,0]);
    box(blue,[0,0,0],[3.98,.115,2.84],.055,pcb);
    for(const x of [-1.78,1.78])for(const z of [-1.19,1.19])screw(x,.06,z,pcb);
    for(const side of [-1,1]){
      for(let i=0;i<16;i++){
        const x=-1.27+i*.18+(i>=8 ? .1:0),z=side*1.23;
        box(black,[x,.27,z],[.177,.42,.18],.012,pcb);
        box('#04050a',[x,.482,z],[.095,.006,.095],0,pcb);
        box(white,[x,.063,side*1.04],[.024,.006,.08],0,pcb);
      }
    }
    box(silver,[-1.77,.4,-.61],[.91,.68,.73],.07,pcb);
    box(black,[-2.23,.4,-.61],[.02,.48,.51],.01,pcb);
    box(white,[-2.25,.4,-.61],[.04,.19,.28],0,pcb);
    cyl(black,[-1.8,.32,.8],.235,.76,'x',pcb);
    cyl(silver,[-2.185,.32,.8],.12,.02,'x',pcb);
    box(black,[.54,.22,.51],[2.45,.29,.52],.046,pcb);
    for(let i=0;i<14;i++)for(const z of [.21,.81])box(silver,[-.59+i*.173,.148,z],[.066,.18,.08],.009,pcb);
    for(const x of [-1.15,-.82]){
      cyl('#384157',[x,.28,.67],.145,.45,'y',pcb);
      cyl(silver,[x,.51,.67],.136,.021,'y',pcb);
    }
    box(silver,[-.93,.13,-.39],[.46,.14,.26],.06,pcb);
    for(let i=0;i<10;i++)box(i%2?gold:black,[.92+i%5*.155,.107,-.77+Math.floor(i/5)*.32],[.097,.086,.17],0,pcb);
    const glow=mat('#01cfbb');glow.emissive.set('#00e4c5');
    box('#01cfbb',[-.68,.11,-.82],[.12,.08,.075],0,pcb);
    const label=document.createElement('canvas');label.width=512;label.height=256;
    const ctx=label.getContext('2d')!;ctx.fillStyle='white';ctx.font='bold 92px Arial';ctx.textAlign='center';ctx.fillText('UNO',256,160);
    const print=shape('label',()=>new T.PlaneGeometry(1.34,.67), '#fefefe',[.23,.063,-.43],pcb);
    print.rotation.x=-pi/2;print.material.map=new T.CanvasTexture(label);print.material.transparent=true;
    return pcb;
  }
  // Each assembly moves as a unit, preserving local pin and cable alignment.
  const stages:{node:T.Group,offset:Point,delay:number}[]=[];
  let boundary=root.children.length;
  function stage(offset:Point,delay:number){
    const parts=root.children.slice(boundary);
    const node=group([0,0,0]);
    node.add(...parts);
    stages.push({node,offset,delay});
    boundary=root.children.length;
  }
  const wheels:T.Group[]=[];
  if(tab===1){
    const pcb=board();pcb.position.set(-.45,-.44,-1.08);
    stage([-.65,.68,-.48],0);
    box(white,[.74,-.5,1.64],[3.96,.47,1.91],.095);
    box('#abb5c9',[.74,-.263,1.64],[3.81,.012,.06]);
    for(let i=0;i<22;i++)for(let row=0;row<10;row++){
      box('#485264',[-1.045+i*.17,-.26,.83+row*.164+(row>=5 ? .13:0)],[.074,.012,.075]);
    }
    for(const [c,z] of [[wire,.72],[blue,2.55]] as const)box(c,[.74,-.255,z],[3.67,.01,.022]);
    stage([.54,.34,.44],.09);
    // Jumper to resistor, resistor to LED anode, cathode back to ground.
    for(const [x,end,h,c] of [[-.82,1,1.52,wire],[-1.36,16,1.93,black]] as const){
      box(black,[x,.22,-2.31],[.14,.55,.14],.015);
      const ex=-1.045+end*.17;
      box(black,[ex,-.08,.83],[.14,.36,.14],.014);
      tube(c,.054,[x,.42,-2.31],[x,h,-1.98],[ex,h-.16,.35],[ex,.08,.83]);
    }
    stage([0,1.1,0],.52);
    tube(silver,.022,[-.875,-.26,1.32],[-.8,.03,1.32],[.96,.03,1.32],[.995,-.26,1.32]);
    cyl('#dcb381',[.08,.03,1.32],.12,.77,'x');
    for(const [x,c] of [[-.16,wire],[-.04,wire],[.09,'#623725'],[.31,gold]] as const)cyl(c,[x,.03,1.32],.123,.045,'x');
    stage([0,.9,0],.21);
    for(const x of [.995,1.675])tube(silver,.026,[x,-.26,1.486],[x,.04,1.486],[1.335+(x-1.335)*.42,.32,1.486]);
    cyl('#fa1730',[1.335,.54,1.486],.265,.48);
    cyl('#fa1730',[1.335,.33,1.486],.309,.09);
    ball('#fa1730',[1.335,.78,1.486],[.266,.266,.266]);
    stage([0,1.22,0],.34);
    light.position.set(1.335,.34,1.77);
    tube(blue,.145,[-2.68,-.04,-1.69],[-3.15,-.05,-1.69],[-3.51,-.42,-1.3],[-3.54,-.58,-.5]);
    stage([-.65,0,0],.44);
  } else if(tab===0){
    const pcb=board();pcb.scale.setScalar(.71);pcb.position.y=.67;lift.push([pcb,.67,1.08]);
    for(const y of [-.69,.33]){
      const plate=box(blue,[0,y,0],[3.58,.16,3.53],.08);if(y>0)lift.push([plate,y,.62]);
      for(const x of [-1.52,1.52])for(const z of [-1.5,1.5]){screw(x,y+.09,z);cyl(gold,[x,-.16,z],.075,.98)}
    }
    for(const side of [-1,1]){
      const wheel=group([side*2.2,-.41,-.12]);wheels.push(wheel);lift.push([wheel,-.41,0]);
      cyl(black,[0,0,0],1.065,.72,'x',wheel);
      for(let i=0;i<36;i++){
        const a=i*pi/18;box(rubber,[0,1.066*Math.cos(a),1.066*Math.sin(a)],[.7,.089,.14],.024,wheel).rotation.x=a;
      }
      for(const [r,c,x] of [[.82,blue,.367],[.65,black,.38],[.38,blue,.397],[.19,silver,.427]] as const)cyl(c,[side*x,0,0],r,.06,'x',wheel);
      for(let i=0;i<6;i++)box(blue,[side*.42,0,0],[.085,.098,1.4],.03,wheel).rotation.x=i*pi/6;
      cyl(silver,[side*1.26,-.32,1.53],.26,.59,'z');
      box(black,[side*.82,-.21,0],[1.38,.57,1.3],.08);
      tube(side===1?wire:'#ffad16',.05,[side*.82,-.21,-.52],[side*1.65,.2,-.84],[side*1.52,1.55,-1.24],[side*.8,1,-.87]);
    }
    const sonar=group([0,.8,1.52]);lift.push([sonar,.8,.53]);
    box(blue,[0,0,0],[1.96,.89,.1],.045,sonar);
    for(const x of [-.49,.49]){
      cyl(silver,[x,0,.23],.386,.48,'z',sonar);cyl(black,[x,0,.48],.316,.025,'z',sonar);
      for(let i=-4;i<=4;i++)box('#566071',[x+i*.064,0,.498],[.012,Math.sqrt(.09-(i*.064)**2)*2,.01],0,sonar);
    }
    const strip=group([0,-.96,2]);lift.push([strip,-.96,-.39]);
    box(black,[0,0,0],[3.44,.14,.62],.065,strip);
    for(let i=0;i<16;i++)box('#01cfbb',[-1.5+i*.2,.091,.12],[.079,.055,.148],0,strip);
    box(black,[0,.63,-1.37],[2.56,.43,.64],.12);
  } else {
    box(blue,[0,-1.67,0],[5.1,.22,3.75],.11);box(white,[0,-1.51,0],[5,.18,3.66],.08);
    stage([0,-.55,0],0);
    const glass=mat('#85cdf9');glass.transparent=true;glass.opacity=.14;glass.depthWrite=false;glass.side=T.DoubleSide;
    for(const x of [-2.36,2.36]){
      for(const z of [-1.68,1.68])box(silver,[x,-.25,z],[.092,2.47,.092],.018);
      box(silver,[x,.98,0],[.1,.1,3.5]);box('#85cdf9',[x,-.22,0],[.015,2.34,3.32]);
      box('#85cdf9',[x/2,1.48,0],[2.55,.023,3.36]).rotation.z=-Math.sign(x)*.4;
    }
    for(const z of [-1.68,0,1.68]){
      box(silver,[0,.98,z],[4.79,.09,.09]);
      for(const x of [-1.18,1.18])box(silver,[x,1.48,z],[2.62,.085,.085]).rotation.z=-Math.sign(x)*.4;
    }
    box(silver,[0,1.98,0],[.1,.1,3.49]);
    stage([0,.78,0],.39);
    box(black,[0,1.19,1.69],[.8,.78,.105],.055);fan.position.set(0,1.19,1.77);
    cyl(silver,[0,0,0],.091,.14,'z',fan);
    for(let i=0;i<6;i++){
      const a=i*pi/3;ball('#66758b',[.21*Math.cos(a),.21*Math.sin(a),.04],[.16,.066,.036],fan).rotation.z=a+.28;
    }
    stage([0,.25,.86],.55);
    stages[stages.length-1].node.add(fan);
    for(let k=0;k<4;k++){
      const x=-1.05+k*.9;
      for(const z of [-1.16,1.16])cyl(silver,[x,-1.19,z],.05,.48);
      box(white,[x,-.89,0],[.76,.31,3.01],.09);
      for(let j=0;j<5;j++){
        const z=-1.15+j*.57;
        cyl(black,[x,-.73,z],.188,.08);
        for(let n=0;n<9;n++){
          const a=n*2.4+j*.8+k,dist=n<6 ? .15:.056;
          const leaf=ball(['#35812d','#68b822','#91cd39'][n%3],[x+dist*Math.cos(a),-.56+(n>5 ? .085:0),z+dist*Math.sin(a)],[.12,.225,.07]);
          leaf.rotation.set(0,-a,n<6?-.86:-.3,'YXZ');
        }
      }
    }
    stage([0,1.2,0],.12);
    cyl(white,[0,.66,0],.057,4.1,'x');cyl(white,[-2,.05,0],.057,1.27);
    tube(white,.054,[-2,-.56,0],[-2,-.59,.84],[-2,-.84,1.02]);
    box('#85cdf9',[-1.95,-1.03,1],[.72,.8,.99],.036);
    box('#38bdf8',[-1.95,-1.14,1],[.66,.52,.93],.03);
    box(white,[-2,.04,1.5],[.68,.62,.16],.042);
    const controller=board();controller.scale.setScalar(.147);controller.position.set(-2,.04,1.61);controller.rotation.x=pi/2;
    const drops=[];
    for(let i=0;i<4;i++){
      const x=-1.05+i*.9;cyl(blue,[x,.58,0],.059,.15);
      for(let j=0;j<145;j++){
        const t=j/145,a=j*2.4;drops.push(x+.31*t*Math.cos(a),.51-t*.91,.31*t*Math.sin(a));
      }
    }
    stage([-.6,.48,0],.26);
    const mist=new T.BufferGeometry();mist.setAttribute('position',new T.Float32BufferAttribute(drops,3));
    rain.add(new T.Points(mist,new T.PointsMaterial({size:.032,color:0x84dcff,transparent:true,opacity:.91})));
  }

  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const base=[-.54,.42,-.53][tab];
  const tilt=[.47,.69,.34][tab];
  camera.position.set(0,12*Math.sin(tilt),12*Math.cos(tilt));
  camera.lookAt(0,0,0);
  root.rotation.y=base;
  let angle=base,spin=0,drag=false,last=0,moved=0,frame=0,previous=0,live=true;
  let active=tab!==0,amount=0,width=0,height=0;
  const start=performance.now();
  const ease=(x:number)=>{
    const u=Math.max(0,Math.min(1,x));
    return u*u*(3-2*u);
  };
  let px=0,py=0,yaw=0,pitch=0,skip=false;
  const page=host.closest('.rl-front');
  function lighting(){
    const dark=page?.getAttribute('data-theme')==='dark';
    scene.environmentIntensity=dark ? .63:.84;
    rim.color.set(0xbadfff).lerp(new T.Color(accent),dark ? .55:.22);
    rim.intensity=dark?3.5:2.5;
    wake();
  }
  const theme=new MutationObserver(lighting);
  if(page)theme.observe(page,{attributes:true,attributeFilter:['data-theme']});
  lighting();
  const resize=()=>{
    width=host.clientWidth;height=host.clientHeight;
    if(!width||!height)return;
    const ratio=width/height;
    const span=Math.max([5.7,6.48,5.75][tab],[6.65,7.65,6.55][tab]/ratio);
    camera.left=-span*ratio/2;camera.right=-camera.left;
    camera.top=span/2;camera.bottom=-span/2;camera.updateProjectionMatrix();
    renderer.setSize(width,height,false);wake();
  };
  function render(now:number){
    frame=0;
    if(!live||document.hidden||!width||!height)return;
    const dt=Math.min(.07,(now-previous)/1000);previous=now;
    const intro=motion.matches||skip?1:Math.min(1,Math.max(0,(now-start)/(compact?1450:2350)));
    const smooth=motion.matches?1:1-Math.exp(-dt*9);
    spin+=((angle-base)-spin)*smooth;
    amount+=((active?1:0)-amount)*smooth;
    yaw+=((motion.matches?0:px)-yaw)*smooth;
    pitch+=((motion.matches?0:py)-pitch)*smooth;
    const enter=ease(intro/.82);
    const focus=tab===0?Math.sin(pi*ease((intro-.42)/.58)):0;
    const turn=tab===0 ? .42*Math.sin(pi*enter):0;
    root.rotation.y=base+spin+yaw+turn+(tab===0?-.32:.66)*(1-enter);
    root.scale.setScalar((.79+.21*enter)*(1-(tab===0?amount*.12:0)));
    const elevation=tilt+pitch+.16*(1-enter)-.25*focus;
    camera.position.set(0,12*Math.sin(elevation),12*Math.cos(elevation));
    camera.lookAt(0,-.37*focus,.85*focus);
    camera.zoom=1+.17*focus;
    camera.updateProjectionMatrix();
    for(const {node,offset,delay} of stages){
      const progress=ease((intro-delay)/.43);
      node.visible=progress>0;
      node.scale.setScalar(.72+.28*progress);
      node.position.set(...offset).multiplyScalar(1-progress);
    }
    if(tab===0){
      root.position.x=-.56*(1-enter);
      root.position.z=-1.68*(1-enter);
      wheels.forEach((wheel,i)=>{wheel.rotation.x=(1.78*enter+(i? -1:1)*2.2*turn)/1.11});

      for(const [part,y,h] of lift){
        part.position.y=y+amount*h;
        if(h===0)part.position.x=Math.sign(part.position.x)*(2.2+.65*amount);
      }
      root.position.y=-.29*amount;
    }else if(tab===1){
      const powered=active&&intro>=.95;
      led.emissive.set(powered?0xff2100:0x190000);led.emissiveIntensity=powered?1.65:.2;light.intensity=powered?1.75:0;
    }else{
      rain.visible=active&&intro>.96;
      if(!motion.matches){fan.rotation.z-=dt*5;rain.position.y=-((now%330)/330)*.08;}
    }
    renderer.render(scene,camera);
    if(intro<1||(!motion.matches&&(Math.abs(px-yaw)+Math.abs(py-pitch)>.001))||Math.abs(angle-base-spin)>.001||Math.abs(Number(active)-amount)>.001||(tab===2&&!motion.matches))wake();
  }
  function wake(){if(!frame&&live&&!document.hidden)frame=requestAnimationFrame(render);}
  canvas.style.touchAction='none';
  canvas.onpointerleave=()=>{px=py=0;wake()};
  canvas.onpointerdown=e=>{skip=true;px=py=0;wake();drag=true;moved=0;last=e.clientX;canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{
    if(!drag){
      if(e.pointerType==='mouse'&&!motion.matches){
        const rect=canvas.getBoundingClientRect();
        px=(e.clientX-rect.left-rect.width/2)*.32/rect.width;
        py=(rect.top+rect.height/2-e.clientY)*.18/rect.height;
        wake();
      }
      return;
    }
    const delta=e.clientX-last;last=e.clientX;moved+=Math.abs(delta);
    angle+=delta*.012;wake();
  };
  canvas.onpointerup=()=>{if(drag&&moved<5)toggle();drag=false};
  canvas.onpointercancel=()=>{drag=false};
  const lost=(e:Event)=>{e.preventDefault();live=false;failed()};
  canvas.addEventListener('webglcontextlost',lost);
  document.addEventListener('visibilitychange',wake);motion.addEventListener('change',wake);
  host.append(canvas);
  const observer=new ResizeObserver(resize);observer.observe(host);resize();
  return {
    setActive(value:boolean){if(value!==active)skip=true;active=value;wake()},
    rotate(direction:number){skip=true;angle+=direction*pi/4;wake()},
    dispose(){
      live=false;cancelAnimationFrame(frame);observer.disconnect();theme.disconnect();
      document.removeEventListener('visibilitychange',wake);motion.removeEventListener('change',wake);
      canvas.removeEventListener('webglcontextlost',lost);
      geo.forEach(g=>g.dispose());mats.forEach(m=>{m.map?.dispose();m.dispose()});
      rain.children.forEach(o=>{if(o instanceof T.Points){o.geometry.dispose();o.material.dispose()}});
      env.dispose();renderer.dispose();renderer.forceContextLoss();canvas.remove();
    }
  };
}

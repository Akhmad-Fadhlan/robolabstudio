import {Plus,Minus,Layers,MousePointer2,Move,RotateCw,Scaling,SlidersHorizontal,Home,Scan,Lock,Unlock,Eye,EyeOff,FolderOpen,Undo2,Redo2,BoxSelect,Sparkles} from 'lucide-react'
import {ScultaCadPanel} from './ScultaCadPanel'
import {wireExample,booleanBox,climate,shapes,scene,scenes,copies,type Piece} from './designKit'
import './Design.css'
import {TransformControls} from 'three/examples/jsm/controls/TransformControls.js'
import {solve,equipment,terminals,contact,type Point,type Cable,type Unit} from './labPower'
import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

import {WokwiPart} from './simulator/WokwiPart'
const ignorePins=()=>{}
const structure:Record<string,string>={...shapes,customMesh:'Model 3D',floor:'Lantai',wall:'Dinding',glass:'Panel kaca',door:'Pintu',roof:'Atap pelana',plant:'Tanaman',tank:'Tandon',frame:'Tiang',beam:'Balok',bed:'Bak tanam',pipe:'Pipa irigasi',bench:'Meja kerja',window:'Jendela',fan:'Ventilasi pasif',path:'Jalur batu',panel:'Panel surya',spray:'Nosel air',brick:'Dinding bata',mesh:'Jaring serangga',shade:'Paranet',flat:'Atap datar',slope:'Atap miring',gutter:'Talang air',brace:'Pengaku silang',rack:'Rak tanam',stairs:'Tangga',tray:'Baki semai',elbow:'Siku pipa',tee:'Pipa T',cabinet:'Boks kontrol',duct:'Kanal kabel',rail:'Pagar',potplant:'Pot tanah'}
const electronics:Record<string,string>={led:'LED',servo:'Servo SG90',dht11:'DHT11',ultrasonic:'HC-SR04',pot:'Potensiometer',button:'Tombol',motor:'Motor DC',lcd:'LCD 16×2 I²C',rfid:'RFID RC522'}
type Item=Piece
type Mode='translate'|'scale'|'rotate'|'off'
const axes=['x','y','z'] as const
type Axis=typeof axes[number]
const degrees=Math.PI/180
const scaleOf=(o:Item)=>new T.Vector3(o.sx??1,o.sy??1,o.sz??1)
const rotationOf=(o:Item)=>new T.Euler((o.rx??0)*degrees,o.r*Math.PI/2,(o.rz??0)*degrees,'YXZ')
const anchorOf=(o:Item,v:T.Vector3)=>v.multiply(scaleOf(o)).applyEuler(rotationOf(o)).add(new T.Vector3(o.x,o.y,o.z))
const clampScale=(v:number)=>Number.isFinite(v)?Math.min(500,Math.max(.001,v)):1
const tidy=(n:number)=>Number(n.toFixed(2))
function Numeric({name,n,step,apply}:{name:string,n:number,step:number,apply:(v:number)=>void}){
 const [draft,write]=useState<string|null>(null)
 return <input aria-label={name} title={name} type="number" step={step} value={draft??tidy(n)}
  onChange={e=>write(e.target.value)}
  onBlur={e=>{const v=e.currentTarget.valueAsNumber;if(draft!==null&&Number.isFinite(v))apply(v);write(null)}}
  onKeyDown={e=>{e.stopPropagation();if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape')write(null)}}/>
}
function intervalGap(min:number,max:number,lo:number,hi:number){
 return Math.max(0,min-hi,lo-max)
}
function shiftGap(min:number,max:number,lo:number,hi:number,distance:number){
 return min+max>=lo+hi?hi+distance-min:lo-distance-max
}
type Device={id:string,k:string,value?:number,color?:string,status?:string,input?:string,links?:{key:string,name:string,target:string,bad:boolean,color:string}[]}
type Props={workspace?:'Design'|'Wiring'|'Code'|'Simulate',scope:string,running:boolean,power:string[],ground:string[],signals:string[],high:string[],contacts:string[],catalog:Record<string,string>,connect:(key:string,target:string,color:string)=>void,adjust:(id:string,value:number)=>void,openCircuit:()=>void,auto?:()=>void,devices:Device[],board:string,asset:string,light:boolean,add:(k:string)=>string|undefined,
 sensors:{temp:number,humidity?:number,distance:number},change?:(v:any)=>void,pot:(id:string,n:number)=>void,press:(id:string,b:boolean)=>void}
export function model(k:string,texture:T.Texture){
 const g=new T.Group()
 function part(geometry:T.BufferGeometry,c:string,x:number,y:number,z:number,a=1){
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color:c,transparent:a<1,opacity:a,depthWrite:a===1}))
  m.position.set(x,y,z);g.add(m);return m
 }
 const box=(w:number,h:number,d:number,c:string,x=0,y=h/2,z=0,a=1)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,a)
 const round=(r:number,h:number,c:string,x=0,y=h/2,z=0)=>part(new T.CylinderGeometry(r,r,h,32),c,x,y,z)
 const steel='#b5c9d6',dark='#23364a',blue='#1464bb'
 const clay='#119baf',wood='#cb9360'
 if(k==='cube')box(1,1,1,clay)
 if(k==='ball')part(new T.SphereGeometry(.5,32,24),clay,0,.5,0)
 if(k==='cone')part(new T.ConeGeometry(.5,1,32),'#ec9256',0,.5,0)
 if(k==='cylinder'||k==='hexagon')part(new T.CylinderGeometry(.5,.5,1,k==='hexagon'?6:40),clay,0,.5,0)
 if(k==='ring')part(new T.TorusGeometry(.38,.12,16,48),'#8158cd',0,.12,0).rotation.x=Math.PI/2
 if(k==='tube'||k==='plate'||k==='gear'){
  const shape=new T.Shape()
  if(k==='plate'){shape.moveTo(-.5,-.5);shape.lineTo(.5,-.5);shape.lineTo(.5,.5);shape.lineTo(-.5,.5);shape.closePath()}
  else if(k==='tube')shape.absarc(0,0,.5,0,2*Math.PI,false)
  else for(let i=0;i<=64;i++){const a=i*Math.PI/32,r=i%4<2?.5:.42;if(!i)shape.moveTo(r,0);else shape.lineTo(r*Math.cos(a),r*Math.sin(a))}
  for(const [x,y] of k==='plate'?[[-.4,-.4],[.4,-.4],[-.4,.4],[.4,.4]]:[[0,0]]){
    const h=new T.Path();h.absarc(x,y,k==='plate'?.045:k==='gear'?.11:.42,0,2*Math.PI,true);shape.holes.push(h)
  }
  part(new T.ExtrudeGeometry(shape,{depth:k==='tube'?1:.2,bevelEnabled:false}),clay,0,0,0).rotation.x=-Math.PI/2
 }
 if(k==='wedge'){
  const s=new T.Shape();s.moveTo(-.5,0);s.lineTo(.5,0);s.lineTo(-.5,1);s.closePath()
  part(new T.ExtrudeGeometry(s,{depth:1,bevelEnabled:false}),'#e8a541',0,0,-.5)
 }
 if(k==='chair'||k==='sofa'){
  const w=k==='chair'?.55:2,c=k==='chair'?wood:'#5978af'
  box(w,.15,.57,c,0,.4);box(w,.55,.12,c,0,.7,-.25)
  for(const x of [-1,1])for(const z of [-.2,.2])box(.07,.34,.07,dark,x*(w/2-.065),.17,z)
  if(k==='sofa')for(const x of [-.94,.94])box(.12,.26,.6,c,x,.56)
 }
 if(k==='shelf'){for(const x of [-.48,.48])box(.04,1.5,.34,wood,x);for(let i=0;i<5;i++)box(1,.04,.34,wood,0,.03+.36*i)}
 if(k==='tree'){round(.09,1,wood);part(new T.IcosahedronGeometry(.53,1),'#409365',0,1.2,0)}
 if(k==='street'){box(1,.06,1,'#455162');for(const x of [-.35,0,.35])box(.2,.005,.024,'white',x,.062)}
 if(k==='pole'){round(.05,2,dark);box(.08,.08,.6,dark,0,2,.27);box(.24,.09,.35,'#ffdf83',0,1.94,.47)}
 if(k==='barrier'){box(.27,1,.27,steel);box(2,.12,.12,'white',1,.9);for(let i=0;i<5;i++)box(.2,.123,.124,'#d54c46',.26+i*.38,.9)}
 if(k==='belt'){box(2,.16,.78,dark,0,.7);for(let i=0;i<12;i++)round(.06,.81,steel,-.9+i*.16,.74).rotation.x=Math.PI/2;for(const x of [-.85,.85])box(.1,.64,.7,steel,x)}
 if(k==='wheel'){round(.5,.24,dark,0,.5).rotation.z=Math.PI/2;round(.33,.26,steel,0,.5).rotation.z=Math.PI/2;round(.11,.28,clay,0,.5).rotation.z=Math.PI/2}
 if(k==='exhaust'){
  box(.78,.78,.12,dark,0,.39,0)
  round(.35,.07,steel,0,.39,.07).rotation.x=Math.PI/2
  const rotor=new T.Group();rotor.name='rotor';rotor.position.set(0,.39,.14);g.add(rotor)
  for(let i=0;i<7;i++){
   const a=i*Math.PI*2/7
   const blade=part(new T.SphereGeometry(.08,16,10),'#243549',.18*Math.cos(a),.18*Math.sin(a),0)
   blade.scale.set(1.92,.83,.34);blade.rotation.z=a+.38;rotor.add(blade)
  }
  round(.095,.08,dark,0,.39,.16).rotation.x=Math.PI/2
  for(const x of [-.34,.34])for(const y of [.05,.73])round(.025,.02,steel,x,y,.07).rotation.x=Math.PI/2
 }
 if(k==='relay'){
  box(.72,.44,.045,'#146b54')
  box(.34,.31,.2,blue,0,.22,.12)
  for(const s of [-1,1])for(const y of [.09,.22,.35]){
   box(.12,.115,.12,s===1?'#20ac83':dark,s*.28,y,.08)
   round(.03,.03,steel,s*.28,y,.15).rotation.x=Math.PI/2
  }
  box(.065,.032,.028,'#ab3345',0,.405,.06).name='state'
 }
 if(k==='pump'||k==='valve'){
  round(.18,.36,k==='pump'?blue:'#364253',0,.2)
  round(.065,.68,'#cc9447',0,.15,0).rotation.z=Math.PI/2
  round(.13,.07,steel,0,.405)
  round(.06,.025,'#436172',0,.45).name='state'
 }
 if(k==='grow'||k==='supply'){
  box(.78,.32,.12,steel)
  for(let i=0;i<9;i++)box(.035,.2,.03,dark,(i-4)*.075,.16,.065)
  box(k==='grow'?.72:.08,k==='grow'?.22:.04,.04,'#c5cad2',0,.16,.09).name='state'
 }
 if(k==='brick')for(let j=0;j<8;j++)for(let i=0;i<3;i++)box(.329,.194,.085,(i+j)%2?'#ba7152':'#a9583c',(i-1)/3,j*.2+.1)
 if(k==='mesh'){for(let i=0;i<=10;i++)box(.014,1.6,.016,steel,i/10-.5);for(let i=0;i<=16;i++)box(1,.014,.016,steel,0,i/10)}
 if(k==='shade'||k==='flat'||k==='slope'){
  box(1,.06,1,k==='shade'?'#316a4a':steel,0,1.62,0,k==='shade'?.67:1).rotation.x=k==='slope'?.26:0
 }
 if(k==='gutter'){box(1,.04,.16,steel);for(const z of [-.08,.08])box(1,.1,.02,steel,0,.05,z)}
 if(k==='brace')box(.06,1.85,.06,dark,0,.8).rotation.z=.55
 if(k==='rack'||k==='stairs')for(let i=0;i<4;i++){
  box(.94,.06,k==='rack'?.5:.26,'#bc916d',0,.12+i*(k==='rack'?.4:.16),k==='rack'?0:.36-i*.24)
  if(k==='rack')for(const x of [-.44,.44])for(const z of [-.2,.2])box(.04,.4,.04,dark,x,.2+i*.4,z)
 }
 if(k==='tray'){box(.96,.1,.56,'#354c4a');for(let i=0;i<5;i++)for(let j=0;j<3;j++)round(.073,.08,'#693e24',.18*(i-2),.1,.17*(j-1))}
 if(k==='elbow'||k==='tee'){round(.05,k==='tee'?.9:.45,steel,k==='tee'?0:-.225,.06).rotation.z=Math.PI/2;round(.05,.45,steel,0,.06,.225).rotation.x=Math.PI/2}
 if(k==='cabinet'){box(.68,.83,.23,steel);box(.59,.73,.04,'#e2e9ea',0,.415,.13);box(.04,.18,.04,dark,.21,.4,.16)}
 if(k==='duct'){box(1,.09,.06,steel);box(.98,.065,.025,'#e1e6ea',0,.045,.04)}
 if(k==='rail'){for(const x of [-.46,.46])box(.05,.7,.05,dark,x);for(const y of [.26,.65])box(1,.06,.06,steel,0,y)}
 if(k==='potplant'){round(.28,.38,'#a65936');round(.31,.08,'#d07847',0,.39);round(.275,.02,'#543023',0,.44)}
 if(k==='frame')box(.075,1.6,.075,steel)
 if(k==='beam')box(1,.075,.075,steel,0,1.57)
 if(k==='bed'){box(.98,.24,.65,'#a56941');box(.91,.02,.58,'#533527',0,.24)}
 if(k==='pipe'){round(.048,1,steel,0,.055).rotation.z=Math.PI/2;for(const x of [-.4,.4])box(.06,.12,.12,blue,x)}
 if(k==='spray'){round(.025,.5,steel);round(.085,.08,blue,0,.5)}
 if(k==='path')for(const x of [-.32,0,.32])box(.3,.045,.88,'#8f9b9e',x)
 if(k==='bench'){box(1,.08,.58,'#c69058',0,.7);for(const x of [-.41,.41])for(const z of [-.2,.2])box(.05,.69,.05,dark,x,.345,z)}
 if(k==='window'){box(1,.75,.035,'#91e0ff',0,.4,0,.42);for(const y of [.03,.77])box(1,.05,.07,steel,0,y);for(const x of [-.475,0,.475])box(.05,.8,.07,steel,x)}
 if(k==='panel'){box(.96,.05,.69,steel);for(let a=-2;a<=2;a++)for(let j=-1;j<=1;j++)box(.17,.02,.2,'#193978',a*.184,.06,j*.213)}
 if(k==='fan'){box(.66,.66,.05,steel);round(.29,.05,dark,0,.33,.05).rotation.x=Math.PI/2;for(let i=0;i<3;i++)box(.07,.51,.04,steel,0,.33,.1).rotation.z=i*Math.PI/3}
 if(k==='motor'){round(.17,.45,steel,0,.2).rotation.x=Math.PI/2;round(.04,.22,dark,0,.2,.31).rotation.x=Math.PI/2;box(.29,.28,.1,'#edac35',0,.2,-.22)}
 if(k==='lcd'){box(.95,.46,.08,'#126953');box(.84,.34,.09,dark,0,.23,.04);box(.74,.24,.04,blue,0,.23,.09)}
 if(k==='rfid'){box(.7,.04,.94,blue);for(let i=0;i<4;i++){for(const x of [-1,1])box(.008,.01,.39-i*.03,steel,x*(.31-i*.015),.05,.22);for(const z of [-1,1])box(.62-i*.03,.01,.008,steel,0,.05,.22+z*(.195-i*.015))}box(.2,.04,.2,dark,0,.06,-.2)}
 if(k.startsWith('wokwi-')){
  box(.68,.045,.48,'#167764')
  for(let i=0;i<4;i++)box(.025,.025,.16,steel,(i-1.5)*.1,.04,.3)
  if(k.includes('pir-motion'))part(new T.SphereGeometry(.19),'white',0,.12,0)
  else if(k.includes('buzzer')||k.includes('gas')){round(.18,.22,k.includes('gas')?steel:dark);round(.04,.02,steel,0,.23)}
  else if(k.includes('photoresistor')){round(.16,.09,'#ffc87a',0,.1);for(let i=-2;i<=2;i++)box(.02,.01,.2,'#963819',i*.045,.15)}
  else {box(.25,.08,.22,dark,0,.09);for(const x of [-.24,.24])box(.06,.04,.13,steel,x,.07)}
 }
 if(k==='floor') box(.99,.06,.99,'#bc9269',0,-.03)
 if(['glass','wall','door'].includes(k)){
  for(const x of [-.47,.47])box(.06,1.6,.08,dark,x)
  box(1,.07,.08,dark,0,1.57)
  box(.9,1.52,.04,k==='glass'?'#8ae8ff':k==='wall'?'#faf1dd':'#985939',0,.76,0,k==='glass'?.27:1)
  if(k==='door')box(.1,.06,.1,'#ffcc55',.3,.75,.06)
 }
 if(k==='roof')for(const s of [-1,1]){
  const m=box(.59,.04,1,'#75d7ed',s*.25,1.74,0,.32);m.rotation.z=-s*.52
  for(const z of [-.48,.48])box(.59,.05,.04,dark,s*.25,1.74,z).rotation.z=m.rotation.z
 }
 if(k==='plant'){
  round(.26,.28,'#b35432');round(.23,.02,'#573624',0,.28)
  for(let i=0;i<7;i++){
   const a=i*2.4,l=part(new T.SphereGeometry(.1),i%2?'#64ba54':'#148353',Math.sin(a)*.13,.45+i*.04,Math.cos(a)*.13)
   l.scale.set(.8,2.4,.55);l.rotation.set(.74,a,0,'YXZ')
  }
 }
 if(k==='tank'){round(.4,1,blue);round(.26,.07,dark,0,1.035)}
 if(k==='board'){
  box(.94,.04,.72,dark)
  const face=box(.94,.006,.72,'white',0,.045);face.material.map=texture
 }
 if(k==='led'){
  for(const x of [-.05,.05])box(.018,.28,.018,steel,x)
  round(.15,.04,'#7f1d1d',0,.28)
  part(new T.CapsuleGeometry(.13,.14), '#ef4444',0,.43,0).name='lamp'
 }
 if(k==='servo'){
  box(.44,.43,.24,blue);box(.6,.04,.24,blue,0,.33);round(.09,.12,steel,0,.47)
  box(.68,.04,.08,'white',0,.55).name='horn'
 }
 if(k==='ultrasonic'){
  box(.8,.38,.05,blue)
  for(const x of [-.22,.22])for(const [i,c] of [steel,dark].entries())
   round(i?.115:.15,i?.02:.2,c,x,.2,i?.23:.12).rotation.x=Math.PI/2
 }
 if(k==='dht11'){
  box(.39,.5,.2,'#109fed',0,.41)
  for(let i=0;i<4;i++)box(.02,.16,.02,steel,(i-1.5)*.085)
  for(let i=0;i<6;i++)for(const x of [-.085,.085])box(.13,.03,.01,dark,x,.26+i*.06,.101)
 }
 if(k==='button'){box(.36,.15,.36,steel);round(.11,.14,dark,0,.2).name='cap'}
 if(k==='pot'){round(.2,.16,steel);round(.14,.23,dark,0,.27);box(.025,.01,.24,'white',0,.39).name='dial'}
 return g
}
export default function Lab3D(p:Props){
 const host=useRef<HTMLDivElement>(null)
 const [pictures,setPictures]=useState<Record<string,string>>({})
 const [category,tab]=useState(4)
 const [folded,fold]=useState(()=>typeof window!=='undefined'&&window.innerWidth<680)
 const drag=useRef<{pointer:number,x:number,y:number,started:boolean}|undefined>(undefined)
 const preview=useRef<(k?:string,x?:number,y?:number)=>Point&{r:number}|undefined>(()=>undefined)
 const [query,search]=useState('')
 const catalog={...electronics,...p.catalog}
 const key='robolab.design.v2.'+JSON.stringify([p.scope,p.board])
 const [initial]=useState(()=>{try{return JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{return {}}})
 const [items,set]=useState<Item[]>(()=>Array.isArray(initial.items)?initial.items:[])

 const [sel,select]=useState(''),[tool,choose]=useState(''),[moving,move]=useState(false),[error,fail]=useState(''),[saved,save]=useState(true)
 const devices=[{id:'board',k:'board'},...p.devices] as Device[]
 const visible=items.filter(o=>structure[o.k]||equipment[o.k]||devices.some(d=>d.id===o.id&&d.k===o.k))
 const allCards:Device[]=category===4?Object.keys(shapes).map(k=>({k,id:k})):category===0?Object.keys(structure).filter(k=>!shapes[k]&&k!=='customMesh').map(k=>({k,id:k})):
  category===1?Object.keys(catalog).map(k=>({k,id:'+'+k})):
  category===3?[...Object.keys(equipment).map(k=>({id:k,k})),...['dht11','wokwi-photoresistor-sensor','wokwi-ntc-temperature-sensor','ultrasonic','servo'].filter(k=>catalog[k]).map(k=>({id:'+'+k,k})),...(!visible.some(o=>o.k==='board')?[{id:'board',k:'board'}]:[])]:
  devices.filter(d=>!visible.some(o=>o.id===d.id))
 const obj=visible.find(o=>o.id===sel),dev=devices.find(d=>d.id===sel)
 const patch=(v:Partial<Item>)=>set(items.map(o=>o.id===sel?{...o,...v}:o))
 const [mode,changeMode]=useState<Mode>('translate')
 const [plane,heightPlane]=useState(0)
 const [snap,setSnap]=useState(5)
 const [lock,keepRatio]=useState(false)
 const [refId,reference]=useState('')
 const [open,inspect]=useState(false)
 const [panel,showPanel]=useState(false)
 const [scultaOpen,setScultaOpen]=useState(false)
 const wiringMode=p.workspace==='Wiring',monitor=p.workspace==='Simulate',coding=p.workspace==='Code'
 const [layers,setLayers]=useState(false)
 const [hidden,hide]=useState<string[]>([])
 const [xray,setXray]=useState(true)
 const [gallery,setGallery]=useState<Record<string,string>>({})
 const previewScenes=useRef<()=>void>(()=>{})
 const cubeRef=useRef<HTMLDivElement>(null)
 const small=()=>(host.current?.closest('.rl-builder')?.clientWidth??1024)<=740
 const closeDock=()=>{fold(true);inspect(false);setLayers(false)}
 const catalogDock=()=>{inspect(false);setLayers(false);fold(false)}
 const pick=(id:string)=>{select(id);inspect(!!id);fold(true);setLayers(false)}
 useEffect(()=>{
   edit('');startWire('');choose('');move(false);mark([]);multiMode(false);showPanel(false)
   search('');tab(wiringMode?3:4);closeDock()
   if(!monitor&&!coding&&!small())fold(false)
   if(wiringMode)showAll(true)
   select('');reference('')
 },[p.workspace])
 useEffect(()=>{if(panel)previewScenes.current()},[panel,p.light])
 useEffect(()=>{
  const escape=(e:KeyboardEvent)=>{
    if(e.key!=='Escape')return
    if(panel){showPanel(false);return}
    choose('');move(false);edit('');startWire('');multiMode(false);mark([]);closeDock()
  }
  document.addEventListener('keydown',escape)
  return ()=>document.removeEventListener('keydown',escape)
 },[panel])

 const [live,display]=useState<Partial<Item>|null>(null)
 const [bounds,measure]=useState<Record<string,T.Box3>>({})
 const [marked,mark]=useState<string[]>([])
 const [multi,multiMode]=useState(false)
 const [axis,along]=useState<Axis>('x'),[count,times]=useState(3),[pitch,spacing]=useState(100),[pattern,repeat]=useState('Linear')
 const subset=visible.filter(o=>o.id===sel||marked.includes(o.id)||!!obj?.group&&o.group===obj.group)
 const selected=new Set(subset.map(o=>o.id))
 const [past,remember]=useState<string[]>([]),[future,redo]=useState<string[]>([])
 const last=useRef('')
 const editItem=(v:Partial<Item>)=>{
  if(!obj||obj.locked)return
  const dx=(v.x??obj.x)-obj.x,dy=(v.y??obj.y)-obj.y,dz=(v.z??obj.z)-obj.z
  set(items.map(o=>o.id===sel?{...o,...v}:selected.has(o.id)&&!o.locked?{...o,x:o.x+dx,y:o.y+dy,z:o.z+dz}:o))
 }

 const args=useRef({snap,lock,editItem,mode,plane})
 args.current={snap,lock,editItem,mode,plane}
 const current=obj?{...obj,...live}:undefined
 const other=visible.find(o=>o.id===refId&&o.id!==sel)
 const boundKey=(o:Item)=>o.k==='customMesh'?o.id:o.k
 const placedBox=(o:Item)=>bounds[boundKey(o)]?.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(o.x,o.y,o.z),new T.Quaternion().setFromEuler(rotationOf(o)),scaleOf(o)))
 const boxA=current&&placedBox(current),boxB=other&&placedBox(other)
 const dims=current&&bounds[boundKey(current)]?.getSize(new T.Vector3()).multiply(scaleOf(current))
 const gap=(a:Axis)=>boxA&&boxB?intervalGap(boxA.min[a],boxA.max[a],boxB.min[a],boxB.max[a]):0
 const resizeAxis=(a:Axis,value:number)=>{
  if(!obj||!dims||value<=0||dims[a]<=0)return
  const delta=value/(100*dims[a]),scale=scaleOf(obj)
  if(lock)scale.multiplyScalar(delta);else scale[a]*=delta
  editItem({sx:clampScale(scale.x),sy:clampScale(scale.y),sz:clampScale(scale.z)})
 }
 const label=(d:Device)=>d.k==='board'?p.board:structure[d.k]||equipment[d.k]||catalog[d.k]+(d.id.match(/_([0-9]+)$/)?.[0].replace('_',' #')||'')
 const cards=allCards.filter(d=>(label(d)+' '+d.k).toLowerCase().includes(query.trim().toLowerCase()))

 const displayItems=visible.map(o=>o.id===sel&&current?current:o)
 const base=displayItems.find(o=>o.k==='board')
 const [dc,saveDC]=useState<Cable[]>(initial.dc||[])
 const [routes,saveRoutes]=useState<Record<string,Point[]>>(initial.routes||{})

 const [route,edit]=useState(''),[origin,startWire]=useState(''),[mount,setMount]=useState(true)
 const [show,showAll]=useState(true)
 const units=displayItems.filter(o=>equipment[o.k])
 const unitsLabel=(o:Item)=>equipment[o.k]+' '+(units.filter(u=>u.k===o.k).findIndex(u=>u.id===o.id)+1)
 const wiring=solve(units,dc,p.high,p.power,p.ground,p.signals,p.running)
 const [environment,simulateAir]=useState(false)
 const feed=useRef({p,units,wiring})
 feed.current={p,units,wiring}
 useEffect(()=>{
  if(!environment||!p.running)return
  const timer=setInterval(()=>{
    const {p,units,wiring}=feed.current
    const on=(k:string)=>units.some(o=>o.k===k&&wiring.live.has(o.id))
    p.change?.(climate(p.sensors.temp,p.sensors.humidity??60,on('exhaust'),on('pump'),on('grow')))
  },1000)
  return ()=>clearInterval(timer)
 },[environment,p.running])
 const endName=(s:string)=>{
  const [id,pin]=s.split('|'),o=units.find(q=>q.id===id)
  return (o?unitsLabel(o):p.board)+' · '+pin
 }
 const socket=(o:Item,name:string)=>{
  const pin=terminals(o.k).indexOf(name)
  const v=o.k==='relay'?new T.Vector3(pin<3?-.28:.28,.09+(pin%3)*.13,.17):new T.Vector3(pin===0?-.17:.17,.13,.16)
  return anchorOf(o,v)
 }
 const boardPoint=(i:number)=>base?anchorOf(base,new T.Vector3((i%10)*.075-.33,.075,i<10?.24:-.24)):undefined
 const point=(s:string)=>{
  const [id,pin]=s.split('|'),o=units.find(q=>q.id===id)
  return o?socket(o,pin):id==='board'?boardPoint(p.contacts.indexOf(pin)):undefined
 }
 const runs:{id:string,a:T.Vector3,b:T.Vector3,color:string}[]=[]
 dc.forEach(c=>{
  const a=point(c.from),b=point(c.to)
  if(a&&b)runs.push({id:c.from+'>'+c.to,a,b,color:c.color})
 })
 if(base)for(const d of devices){
  const o=displayItems.find(o=>o.id===d.id)
  if(o)d.links?.forEach((l,i)=>{
   if(!l.target)return
   runs.push({id:l.key,a:anchorOf(o,new T.Vector3(i*.045-.08,.12,.1)),b:boardPoint(p.contacts.indexOf(l.target))!,color:l.color})
  })
 }
 const active=runs.find(c=>c.id===route)
 const via=routes[route]||[]
 const reroute=(ps:Point[])=>saveRoutes(prev=>({...prev,[route]:ps}))
 const [message,notice]=useState('')
 const snapshot3D=JSON.stringify({items:items.map(({test,...o})=>o),dc,routes})
 useEffect(()=>{
   if(last.current&&last.current!==snapshot3D){
     const previous=last.current
     remember(a=>[...a.slice(-29),previous]);redo([])
   }
   last.current=snapshot3D
   try{localStorage.setItem(key,snapshot3D);save(true)}catch{save(false)}
 },[key,snapshot3D])
 function applyScene(data:{items:Item[],dc:Cable[],routes:Record<string,Point[]>}){
   hide([]);setLayers(false);inspect(false);set(data.items);saveDC(data.dc);saveRoutes(data.routes)
   edit('');startWire('');select('');mark([]);choose('');move(false);display(null);reference('');multiMode(false)
   showPanel(false);notice('');heightPlane(0);simulateAir(false)
 }
 function restore(list:string[],back:boolean){
   const value=list.at(-1)
   if(!value||live)return
   if(back){remember(list.slice(0,-1));redo(a=>[...a,snapshot3D])}
   else{redo(list.slice(0,-1));remember(a=>[...a,snapshot3D])}
   last.current=value;applyScene(JSON.parse(value))
 }
 function replaceDesign(name:string){
   if(items.length&&!confirm('Ganti tata letak dan kabel 3D? Anda bisa mengurungkan selama editor terbuka.'))return
   if(name==='legacy'){
     try{
       const read=(suffix:string,empty:string)=>JSON.parse(localStorage.getItem('robolab.lab3d.v1.'+p.board+suffix)||empty)
       const old=read('','[]')
       if(!Array.isArray(old)||!old.length){notice('Tidak ada desain lama untuk board ini.');return}
       applyScene({items:old,dc:read('.dc','[]'),routes:read('.routes','{}')})
     }catch{notice('Desain lama tidak dapat dibaca.')}
   }else{
     const objects=scene(name)
     const cables=wireExample(objects,p.signals,p.power,p.ground)
     applyScene({items:objects,dc:cables,routes:{}})
     const relay=objects.find(o=>o.k==='relay')
     if(relay){pick(relay.id)}else if(small())closeDock()
   }
 }
 const download=(data:Blob,name:string)=>{
   const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download='RoboLab-3D.'+name;a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 async function output(format:string){
  try{
   const ctx=sceneRef.current;if(!ctx)return
   if(format==='JSON')download(new Blob([JSON.stringify({version:2,board:p.board,...JSON.parse(snapshot3D)})]),'json')
   else if(format==='PNG'){
     ctx.draw();host.current?.querySelector('canvas')?.toBlob(blob=>blob&&download(blob,'png'))
   }else{
     const group=new T.Group()
     cache.current.forEach(g=>group.add(g.clone()))
     if(format==='STL'){
       const {STLExporter}=await import('three/examples/jsm/exporters/STLExporter.js')
       group.scale.setScalar(1000);group.rotation.x=Math.PI/2;group.updateMatrixWorld(true)
       download(new Blob([new STLExporter().parse(group)]),'stl')
     }else{
       const {GLTFExporter}=await import('three/examples/jsm/exporters/GLTFExporter.js')
       group.updateMatrixWorld(true)
       const binary=await new GLTFExporter().parseAsync(group,{binary:true})
       download(new Blob([binary as ArrayBuffer]),'glb')
     }
   }
   showPanel(false)
  }catch{notice('Ekspor gagal. Coba simpan JSON.')}
 }
 async function insertScultaStl(name:string,stlBytes:Uint8Array,sourcePipe:string){
  try{
    const {STLLoader}=await import('three/examples/jsm/loaders/STLLoader.js')
    const ab=stlBytes.buffer.slice(stlBytes.byteOffset,stlBytes.byteOffset+stlBytes.byteLength) as ArrayBuffer
    const geo=new STLLoader().parse(ab)
    geo.rotateX(-Math.PI/2);geo.scale(.001,.001,.001);geo.computeBoundingBox()
    const center=geo.boundingBox!.getCenter(new T.Vector3())
    geo.translate(-center.x,-geo.boundingBox!.min.y,-center.z)
    const vertices=Array.from(geo.getAttribute('position').array,Number)
    const spanX=Math.max(.08,geo.boundingBox!.max.x-geo.boundingBox!.min.x)
    geo.dispose()
    if(vertices.length<9||vertices.length>90000||vertices.length%9){
      notice('Model Sculta melebihi batas 10.000 segitiga untuk kanvas web. Kurangi detail segmen (segs) lalu coba lagi.')
      return
    }
    const offsetCount=items.filter(o=>o.k==='customMesh').length
    const placeX=offsetCount===0?0:Number(((offsetCount%4)*Math.max(.12,spanX+.04)).toFixed(3))
    const placeZ=offsetCount===0?0:Number((Math.floor(offsetCount/4)*.14).toFixed(3))
    const id='piece-'+crypto.randomUUID()
    set(old=>[...old,{id,k:'customMesh',alias:name.slice(0,60),vertices,scultaPipe:sourcePipe,x:placeX,y:plane,z:placeZ,r:0}])
    mark([]);pick(id);inspect(false)
    setTimeout(()=>sceneRef.current?.view('Fokus'),120)
  }catch{notice('Gagal memuat hasil mesh Sculta ke kanvas 3D.')}
 }
 async function importAny3DFile(file:File){
  const lower=file.name.toLowerCase()
  if(lower.endsWith('.stl')){await importSTL(file);return}
  try{
    if(file.size>10000000)throw Error('Ukuran file maksimal 10 MB.')
    const data=await file.arrayBuffer()
    let rootObj:T.Object3D
    if(lower.endsWith('.3mf')){
      const {ThreeMFLoader}=await import('three/examples/jsm/loaders/3MFLoader.js')
      rootObj=new ThreeMFLoader().parse(data)
      rootObj.rotation.x=-Math.PI/2
    }else if(lower.endsWith('.glb')||lower.endsWith('.gltf')){
      const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js')
      const gltf=await new Promise<any>((res,rej)=>new GLTFLoader().parse(data,'',res,rej))
      rootObj=gltf.scene
    }else{
      throw Error('Format tidak didukung. Gunakan .STL, .3MF, atau .GLB.')
    }
    rootObj.updateMatrixWorld(true)
    const collected:number[]=[]
    const tmpV=new T.Vector3()
    rootObj.traverse((node:any)=>{
      if(!node.isMesh||!node.geometry)return
      const g=node.geometry.index?node.geometry.toNonIndexed():node.geometry
      const pos=g.getAttribute('position')
      if(!pos)return
      for(let i=0;i<pos.count;i++){
        tmpV.fromBufferAttribute(pos,i).applyMatrix4(node.matrixWorld)
        collected.push(tmpV.x,tmpV.y,tmpV.z)
        if(collected.length>90000)break
      }
    })
    if(collected.length<9)throw Error('Model tidak memiliki geometri segitiga.')
    if(collected.length>90000)throw Error('Model terlalu padat (>10.000 segitiga). Sederhanakan dulu di slicer/Blender sebelum impor.')
    // Auto-detect mm vs meter scale from bounding extent
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity,minZ=Infinity,maxZ=-Infinity
    for(let i=0;i<collected.length;i+=3){
      const x=collected[i],y=collected[i+1],z=collected[i+2]
      if(x<minX)minX=x;if(x>maxX)maxX=x
      if(y<minY)minY=y;if(y>maxY)maxY=y
      if(z<minZ)minZ=z;if(z>maxZ)maxZ=z
    }
    const maxDim=Math.max(maxX-minX,maxY-minY,maxZ-minZ)
    const factor=maxDim>5?0.001:1
    const cx=(minX+maxX)/2,cz=(minZ+maxZ)/2
    const vertices=collected.map((v,i)=>Number(((i%3===0?v-cx:i%3===1?v-minY:v-cz)*factor).toFixed(5)))
    const id='piece-'+crypto.randomUUID()
    set(old=>[...old,{id,k:'customMesh',alias:file.name.slice(0,60),vertices,x:0,y:plane,z:0,r:0}])
    mark([]);pick(id);showPanel(false)
    setTimeout(()=>sceneRef.current?.view('Fokus'),120)
  }catch(err:any){notice(err?.message||'Gagal mengimpor file 3D.')}
 }
 async function importSTL(file:File){
  try{
    if(file.size>2000000)throw Error()
    const {STLLoader}=await import('three/examples/jsm/loaders/STLLoader.js')
    const data=await file.arrayBuffer()
    if(data.byteLength>=84&&!new TextDecoder().decode(data.slice(0,12)).trimStart().startsWith('solid')&&new DataView(data).getUint32(80,true)>10000)throw Error()
    const geo=new STLLoader().parse(data)
    geo.rotateX(-Math.PI/2);geo.scale(.001,.001,.001);geo.computeBoundingBox()
    const center=geo.boundingBox!.getCenter(new T.Vector3())
    geo.translate(-center.x,-geo.boundingBox!.min.y,-center.z)
    const vertices=Array.from(geo.getAttribute('position').array,Number)
    geo.dispose()
    if(vertices.length<9||vertices.length>90000||vertices.length%9||vertices.some(n=>!Number.isFinite(n)||Math.abs(n)>10000))throw Error()
    const id='piece-'+crypto.randomUUID()
    set(old=>[...old,{id,k:'customMesh',alias:file.name.slice(0,60),vertices,x:0,y:0,z:0,r:0}])
    mark([]);pick(id);showPanel(false)
  }catch{notice('Gunakan STL dalam mm, maksimal 2 MB dan 10.000 segitiga.')}
 }
 async function loadFile(file:File){
   try{
     if(file.size>3000000)throw Error()
     const data=JSON.parse(await file.text())
     const valid=(p:Point)=>p&&[p.x,p.y,p.z].every(n=>Number.isFinite(n)&&Math.abs(n)<10000)
     const good=(ps:Point[])=>Array.isArray(ps)&&ps.length<1000&&ps.every(valid)
     if(data.version!==2||data.board!==p.board||!Array.isArray(data.items)||data.items.length>500||
       new Set(data.items.map((o:Item)=>o.id)).size!==data.items.length||
       !data.items.every((o:Item)=>valid(o)&&typeof o.id==='string'&&typeof o.k==='string'&&
         (o.k!=='customMesh'||Array.isArray(o.vertices)&&o.vertices.length>=9&&o.vertices.length%9===0&&o.vertices.length<=90000&&o.vertices.every(n=>Number.isFinite(n)&&Math.abs(n)<10000))&&
         Object.hasOwn({...structure,...equipment,...catalog,board:''},o.k)&&Number.isFinite(o.r)&&
         [o.sx,o.sy,o.sz,o.rx,o.rz,o.opacity].every(n=>n===undefined||Number.isFinite(n))&&
         [o.alias,o.group,o.tint].every(n=>n===undefined||typeof n==='string'))||
       !Array.isArray(data.dc)||data.dc.length>1000||!data.dc.every((c:Cable)=>typeof c.from==='string'&&typeof c.to==='string'&&typeof c.color==='string'&&good(c.via))||
       !data.routes||typeof data.routes!=='object'||!Object.values(data.routes as Record<string,Point[]>).every(good))throw Error()
     if(!items.length||confirm('Buka desain ini dan ganti tata letak sekarang?'))applyScene(data)
   }catch{notice('File tidak valid atau board berbeda. Pilih JSON 3D untuk '+p.board+'.')}
 }
 function arrange(distribute:boolean){
   const sorted=subset.filter(o=>!o.locked).sort((a,b)=>a[axis]-b[axis])
   if(!obj||sorted.length<2)return
   const start=sorted[0][axis],delta=(sorted[sorted.length-1][axis]-start)/(sorted.length-1)
   set(items.map(o=>{const i=sorted.indexOf(o);return i<0?o:{...o,[axis]:distribute?start+delta*i:obj[axis]}}))
 }

 const attach=(from:string,to:string,color:string)=>{
  const others=dc.filter(c=>c.from!==from)
  saveDC(to?[...others,{from,to,color,via:[]}]:others)
  edit('');startWire('')
 }
 const dragConnect=(a:string,b:string)=>{
  if(a===b||[a,b].some(x=>['IN','VCC','GND'].includes(x.split('|')[1])))return
  if(dc.some(c=>[c.from,c.to].includes(a)&&[c.from,c.to].includes(b)))return
  saveDC([...dc,{from:a,to:b,color:[a,b].some(x=>x.endsWith('−'))?'#64748b':'#f97316',via:[]}])
  edit(a+'>'+b);startWire('');select(a.split('|')[0])
 }
 const interaction=useRef({dragConnect,mount,route,via,placing:false,kind:tool,origin,placePin:(_s:string)=>{},change:(_ps:Point[])=>{}})
 interaction.current={dragConnect,mount,route:active?route:'',via,placing:!!tool||moving,kind:moving?obj?.k||'':tool,origin,change:reroute,placePin:s=>{
  if(['IN','VCC','GND'].includes(s.split('|')[1])){pick(s.split('|')[0]);startWire('');return}
  if(!origin){startWire(s);edit('');if(small())closeDock();return}
  if(origin===s){startWire('');return}
  if(dc.some(c=>[c.from,c.to].includes(origin)&&[c.from,c.to].includes(s))){startWire('');return}
  saveDC([...dc,{from:origin,to:s,color:s.endsWith('−')||origin.endsWith('−')?'#64748b':'#f97316',via:[]}])
  edit('');startWire('')
 }}
 const click=useRef((id:string,x:number,z:number,source?:string,pt?:Point&{r:number})=>{})
 click.current=(hit,x,z,source,pt)=>{
  const toolId=source??tool
  if(!toolId&&!moving){
   if(multi&&hit&&sel&&hit!==sel){mark(old=>old.includes(hit)?old.filter(id=>id!==hit):[...old,hit]);return}
   mark([])
   if(!hit){select('');inspect(false);return}
   if(!coding&&(!monitor||units.some(o=>o.id===hit)||devices.some(o=>o.id===hit)))pick(hit);return
  }
  if(Math.max(Math.abs(x),Math.abs(z))>7.5)return
  if(moving&&!source){editItem(pt&&mount&&pt.y>0?pt:{x,z,y:pt?.y??0});move(false);return}
  const d=devices.find(v=>v.id===toolId)
  const k=d?.k||toolId.replace('+','')
  const id=d?.id||((structure[k]||equipment[k])?'piece-'+crypto.randomUUID():p.add(k))
  if(!id)return
  edit('');startWire('');set([...items.filter(o=>o.id!==id),{id,k,x,z,r:pt?.r??0,y:pt?.y??0}]);pick(id);mark([]);choose('');move(false)
 }
 const focused=useRef(sel);focused.current=sel
 const sceneRef=useRef<{view:(s:string)=>void,pivot:T.Object3D,transform:TransformControls,root:T.Group,grid:T.GridHelper,texture:T.Texture,draw:()=>void,reset:()=>void}|undefined>(undefined)
 useEffect(()=>{
  const el=host.current!
  let renderer:T.WebGLRenderer
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch{fail('WebGL tidak tersedia. Gunakan tampilan Rangkaian.');return}
  const sc=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,150),canvas=renderer.domElement
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));el.append(canvas)
  sc.background=new T.Color(p.light?'#e6eff3':'#101d2d')
  camera.position.set(6,7,8)
  let controls:OrbitControls
  
  const root=new T.Group(),grid=new T.GridHelper(16,32,0x339a94,p.light?0xabc6ce:0x324960)
  grid.position.y=-.005
  const sun=new T.DirectionalLight(0xfff1dc,2);sun.position.set(4,9,6)
  sc.add(root,grid,sun,new T.HemisphereLight(0xffffff,0xb3c4da,1.85))
  let active=true
  const draw=()=>{
    if(!active)return
    renderer.render(sc,camera)
    if(cubeRef.current){
      const e=new T.Euler().setFromQuaternion(camera.quaternion,'YXZ')
      cubeRef.current.style.transform='rotateX('+e.x+'rad) rotateY('+(-e.y)+'rad)'
    }
  }
  const transform=new TransformControls(camera,canvas)
  const pivot=new T.Object3D()
  const widget=transform.getHelper()
  sc.add(widget,pivot)
  transform.setSize(.78)
  let editing=false,ignoreClick=false
  let initial=new T.Vector3()
  transform.addEventListener('change',draw)
  transform.addEventListener('mouseDown',()=>{
   editing=true;ignoreClick=true;controls.enabled=false
   initial.copy(pivot.scale)
  })
  const snapshot=():Partial<Item>=>({
   x:pivot.position.x,y:pivot.position.y,z:pivot.position.z,
   sx:pivot.scale.x,sy:pivot.scale.y,sz:pivot.scale.z,
   rx:pivot.rotation.x/degrees,r:pivot.rotation.y/(90*degrees),rz:pivot.rotation.z/degrees
  })
  transform.addEventListener('objectChange',()=>{
   if(!editing)return
   if(args.current.mode==='scale'&&args.current.lock){
    const f=pivot.scale.clone().divide(initial)
    const ratio=[f.x,f.y,f.z].sort((a,b)=>Math.abs(b-1)-Math.abs(a-1))[0]
    pivot.scale.copy(initial).multiplyScalar(ratio)
   }
   for(const a of axes)pivot.scale[a]=clampScale(pivot.scale[a])
   if(!pivot.position.toArray().every(Number.isFinite))return
   display(snapshot())
  })
  transform.addEventListener('mouseUp',()=>{
   if(editing&&pivot.position.toArray().every(Number.isFinite))args.current.editItem(snapshot())
   editing=false;controls.enabled=true;display(null)
  })
  const view=(direction:string)=>{
   if(direction==='Perbesar'||direction==='Perkecil'){
     camera.position.sub(controls.target).multiplyScalar(direction==='Perbesar'?.75:1.33).add(controls.target)
     controls.update();draw();return
   }
   if(direction==='Fokus'){
    const bounds=new T.Box3()
    for(const g of root.children)if(g.userData.id&&(!focused.current||g.userData.id===focused.current))bounds.expandByObject(g)
    if(!bounds.isEmpty()){
      const offset=camera.position.clone().sub(controls.target).normalize()
      const extent=bounds.getSize(new T.Vector3()).length()
      bounds.getCenter(controls.target)
      camera.position.copy(controls.target).addScaledVector(offset,extent*1.6/Math.min(1,camera.aspect))
      controls.update();draw()
    }
    return
   }
   const distance=camera.position.distanceTo(controls.target)
   const dir=direction==='Bawah'?new T.Vector3(0,-1,.0001):direction==='Atas'?new T.Vector3(0,1,.0001):direction==='Depan'?new T.Vector3(0,0,1):direction==='Belakang'?new T.Vector3(0,0,-1):direction==='Kiri'?new T.Vector3(-1,0,0):direction==='Isometrik'?new T.Vector3(1,1,1).normalize():new T.Vector3(1,0,0)
   camera.position.copy(controls.target).addScaledVector(dir,distance);controls.update();draw()
  }
  controls=new OrbitControls(camera,canvas)
  controls.maxDistance=48;controls.minDistance=.3;controls.maxPolarAngle=Math.PI
  controls.addEventListener('change',draw)
  const texture=new T.TextureLoader().load(p.asset,t=>{
   t.colorSpace=T.SRGBColorSpace
   const ratio=t.image.width/t.image.height
   t.center.set(.5,.5);t.repeat.set(Math.max(1,1.306/ratio),Math.max(1,ratio/1.306));draw()
  })
  sceneRef.current={pivot,transform,view,root,grid,texture,draw,reset:()=>controls.reset()}
  // Render the same meshes with one shared context, before sizing the workspace.
  const disposeModel=(group:T.Group)=>group.traverse(m=>{
   if(m instanceof T.Mesh){m.geometry.dispose();m.material.dispose()}
  })
  const studio=new T.Scene(),lens=new T.OrthographicCamera(-1,1,.75,-.75,.01,50)
  studio.add(sun.clone(),new T.HemisphereLight(0xffffff,0xcaddec,2))
  renderer.setClearColor(0x000000,0)
  const images:Record<string,string>={}
  renderer.setSize(128,96,false)
  for(const k of Object.keys({...structure,...equipment,...electronics})){
   if(k==='customMesh')continue
   const sample=model(k,texture)
   const bounds=new T.Box3().setFromObject(sample)
   const center=bounds.getCenter(new T.Vector3())
   lens.position.copy(center).add(new T.Vector3(2, k==='floor'?4:2, 4))
   lens.lookAt(center)
   lens.zoom=1.42/bounds.getSize(new T.Vector3()).length()
   lens.updateProjectionMatrix()
   studio.add(sample)
   renderer.render(studio,lens)
   images[k]=canvas.toDataURL()
   studio.remove(sample);disposeModel(sample)
  }
  setPictures(images)
  let galleryDone=false
  previewScenes.current=()=>{
   if(galleryDone)return
   galleryDone=true
   let i=1
   const next=()=>{
    if(!active||i>=scenes.length)return
    const name=scenes[i++],group=new T.Group()
    for(const o of scene(name)){
     const g=model(o.k,texture)
     g.position.set(o.x,o.y,o.z);g.rotation.copy(rotationOf(o));g.scale.copy(scaleOf(o))
     group.add(g)
    }
    const box=new T.Box3().setFromObject(group),center=box.getCenter(new T.Vector3())
    lens.position.copy(center).add(new T.Vector3(6,6,9));lens.lookAt(center)
    lens.zoom=1.46/Math.max(.01,box.getSize(new T.Vector3()).length());lens.updateProjectionMatrix()
    const size=renderer.getSize(new T.Vector2())
    studio.add(group)
    try{
      renderer.setSize(216,162,false);renderer.render(studio,lens)
      const image=canvas.toDataURL()
      setGallery(prev=>({...prev,[name]:image}))
    }finally{
      studio.remove(group);disposeModel(group);renderer.setSize(size.x,size.y,false);draw()
    }
    requestAnimationFrame(next)
   }
   requestAnimationFrame(next)
  }

  let ghost:T.Group|undefined
  const clearGhost=()=>{
   if(ghost){sc.remove(ghost);disposeModel(ghost);ghost=undefined;draw()}
  }
  function locate(ray:T.Raycaster,k:string){
   if(interaction.current.mount||interaction.current.route){
    const face=ray.intersectObjects(root.children,true).find(h=>h.object.parent?.userData.surface)
    if(face&&face.face){
     const normal=face.face.normal.clone().transformDirection(face.object.matrixWorld)
     if(shapes[k]&&normal.y>.99&&!interaction.current.route){
      return {x:face.point.x,y:face.point.y,z:face.point.z,r:0}
     }
     const v=face.point.clone().addScaledVector(normal,interaction.current.route ? .035 : .065)
     const r=Math.abs(normal.y)<.6?Math.round(Math.atan2(normal.x,normal.z)/(Math.PI/2)):0
     const y=Math.max(0,v.y-(interaction.current.route||Math.abs(normal.y)>.6?0:k==='exhaust' ? .39 : .16))
     return {x:v.x,z:v.z,y,r}
    }
   }
   const v=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-args.current.plane),new T.Vector3())
   if(!v)return
   const n=args.current.snap?100/args.current.snap:10000
   return {x:Math.round(v.x*n)/n,z:Math.round(v.z*n)/n,y:args.current.plane,r:0}
  }
  function cast(e:PointerEvent){
   const b=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height),camera)
   return ray
  }
  preview.current=(k,x,y)=>{
   if(!k||x===undefined||y===undefined){clearGhost();return}
   const b=canvas.getBoundingClientRect()
   if(x<b.left||x>=b.right||y<b.top||y>=b.bottom){clearGhost();return}
   const ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2((x-b.left)*2/b.width-1,1-(y-b.top)*2/b.height),camera)
   const pt=locate(ray,k)
   if(!pt)return clearGhost()
   const {x:gx,z:gz}=pt
   if(Math.max(Math.abs(gx),Math.abs(gz))>7.5){clearGhost();return}
   if(!ghost||ghost.name!==k){
    clearGhost()
    ghost=model(k,texture);ghost.name=k
    ghost.traverse(m=>{if(m instanceof T.Mesh){
     m.material.transparent=true;m.material.opacity=.64;m.material.emissive.setHex(0x105951)
    }})
    sc.add(ghost)
   }
   ghost.position.set(gx,pt.y+.015,gz);ghost.rotation.y=pt.r*Math.PI/2;draw()
   return pt
  }
  const resize=new ResizeObserver(()=>{const w=el.clientWidth,h=el.clientHeight;if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);draw()}})
  resize.observe(el)
  let start=[0,0]
  let handle=-1,wireStart=''
  const guide=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:'#ffc43a',depthTest:false}))
  guide.visible=false;guide.renderOrder=25;guide.frustumCulled=false;sc.add(guide)
  const anchor=new T.Vector3()
  const socketHit=(ray:T.Raycaster)=>ray.intersectObjects(root.children,true).find(h=>h.object.userData.pin)
  const stopPull=()=>{transform.enabled=!!transform.object;wireStart='';guide.visible=false;controls.enabled=true;draw()}
  const down=(e:PointerEvent)=>{
   ignoreClick=false
   start=[e.clientX,e.clientY]
   const port=socketHit(cast(e)),s=interaction.current
   if(port&&!s.route&&!s.placing&&e.button===0){
    transform.enabled=false;wireStart=port.object.userData.pin;anchor.copy(port.object.position)
    controls.enabled=false;canvas.setPointerCapture(e.pointerId);return
   }
   const hit=cast(e).intersectObjects(root.children,true).find(h=>h.object.userData.bend!==undefined)
   if(hit&&e.button===0){handle=hit.object.userData.bend;controls.enabled=false;canvas.setPointerCapture(e.pointerId)}
  }
  canvas.addEventListener('pointerdown',down,true)
  canvas.onpointermove=e=>{
   if(wireStart){
    const ray=cast(e)
    const end=socketHit(ray)?.object.position||ray.ray.at(anchor.distanceTo(camera.position),new T.Vector3())
    guide.geometry.setFromPoints([anchor,end]);guide.visible=true;draw();return
   }
   if(handle<0)return
   const pt=locate(cast(e),'')
   const s=interaction.current
   if(pt)s.change(s.via.map((v,i)=>i===handle?pt:v))
  }
  canvas.onpointercancel=()=>{
   handle=-1;editing=false;display(null);transform.reset();transform.dragging=false;display(null);stopPull()
  }
  canvas.onpointerup=e=>{
   if(ignoreClick){ignoreClick=false;return}
   if(wireStart){
    const from=wireStart,to=socketHit(cast(e))?.object.userData.pin
    stopPull()
    if(to&&from!==to){interaction.current.dragConnect(from,to);return}
   }
   if(handle>=0){handle=-1;controls.enabled=true;return}
   if(e.button!==0||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>5)return
   const ray=cast(e),s=interaction.current,hits=ray.intersectObjects(root.children,true)
   const pt=locate(ray,s.kind)
   if(s.route){if(pt)s.change([...s.via,pt]);return}
   const pin=hits.find(h=>h.object.userData.pin)
   if(pin&&!s.placing){s.placePin(pin.object.userData.pin);return}
   const hit=hits.find(h=>h.object.parent?.userData.id&&!h.object.parent.userData.passThrough)
   if(!pt&&hit&&!s.placing)click.current(hit.object.parent!.userData.id,0,0)
   if(pt)click.current(hit?.object.parent?.userData.id||'',pt.x,pt.z,undefined,pt)
  }
  return ()=>{active=false;transform.detach();transform.dispose();guide.geometry.dispose();guide.material.dispose();clearGhost();preview.current=()=>undefined;resize.disconnect();controls.dispose();grid.dispose();texture.dispose();renderer.dispose();canvas.remove();sceneRef.current=undefined}
 },[p.light,p.asset])
 useEffect(()=>{const ctx=sceneRef.current;if(ctx){ctx.grid.position.y=plane-.005;ctx.draw()}},[plane,p.light,p.asset])
 const editable=!monitor&&!coding&&!wiringMode&&!!obj&&!obj.locked&&!active&&!moving&&!tool&&!origin&&mode!=='off'
 useEffect(()=>{
  const ctx=sceneRef.current;if(!ctx)return
  const {transform,pivot}=ctx
  if(!editable||!obj){transform.detach();transform.enabled=false;ctx.draw();return}
  if(transform.dragging)return
  pivot.position.set(obj.x,obj.y,obj.z);pivot.rotation.copy(rotationOf(obj));pivot.scale.copy(scaleOf(obj))
  pivot.updateMatrixWorld()
  transform.enabled=true
  transform.setMode(mode==='off'?'translate':mode)
  transform.setSpace(mode==='scale'?'local':'world')
  transform.setTranslationSnap(snap?snap/100:null)
  transform.setRotationSnap(snap?Math.PI/12:null)
  transform.attach(pivot);ctx.draw()
 },[editable,mode,snap,sel,JSON.stringify(obj),p.asset,p.light])
 const layout=JSON.stringify([monitor,coding,wiringMode,xray,hidden,marked,displayItems,runs,route,routes,origin,show,[...wiring.live],wiring.short,refId])
 const cache=useRef(new Map<string,T.Group>())
 useEffect(()=>()=>{for(const g of cache.current.values())g.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});cache.current.clear()},[p.asset,p.light])
 useEffect(()=>{
  const ctx=sceneRef.current;if(!ctx)return
  const next:Record<string,T.Box3>={}
  const ids=new Set(displayItems.map(o=>o.id))
  for(const [id,g] of cache.current)if(!ids.has(id)){
   g.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});cache.current.delete(id)
  }
  for(const o of displayItems){
   let g=cache.current.get(o.id)
   if(!g){
    g=model(o.k,ctx.texture)
    if(o.k==='customMesh'&&o.vertices){
      const geometry=new T.BufferGeometry()
      geometry.setAttribute('position',new T.Float32BufferAttribute(o.vertices,3))
      geometry.computeVertexNormals()
      g.add(new T.Mesh(geometry,new T.MeshStandardMaterial({color:'#119baf'})))
    }
    next[boundKey(o)]=new T.Box3().setFromObject(g)
    cache.current.set(o.id,g)
   }
   g.position.set(o.x,o.y,o.z);g.rotation.copy(rotationOf(o));g.scale.copy(scaleOf(o));g.userData.id=o.id
   if(structure[o.k])g.traverse(node=>{
    if(!(node instanceof T.Mesh)||!(node.material instanceof T.MeshStandardMaterial))return
    const m=node.material
    if(!node.userData.base)node.userData.base={color:m.color.clone(),alpha:m.opacity}
    m.color.set(o.tint||node.userData.base.color)
    m.opacity=node.userData.base.alpha*(o.opacity??1)*(wiringMode&&xray&&o.k!=="floor"?.18:1)
    m.transparent=m.opacity<1;m.depthWrite=!m.transparent
   })
   g.userData.surface=!!shapes[o.k]||['wall','glass','brick','mesh','door','frame','beam','window','rack','bench','cabinet','flat','slope','duct','roof','bed'].includes(o.k)
   g.userData.passThrough=wiringMode&&xray&&!!structure[o.k]
   if(hidden.includes(o.id))continue
   ctx.root.add(g)
   if(selected.has(o.id))ctx.root.add(new T.BoxHelper(g,o.id===sel?0xff9922:0x18c6bd))
  }
  if(Object.keys(next).length)measure(old=>({...old,...next}))
  if(other&&current&&open){
   const ac=new T.Vector3(current.x,current.y,current.z),bc=new T.Vector3(other.x,other.y,other.z)
   const ruler=new T.Line(new T.BufferGeometry().setFromPoints([ac,bc]),new T.LineDashedMaterial({color:0x14b8a6,dashSize:.085,gapSize:.035,depthTest:false}))
   ruler.computeLineDistances();ruler.renderOrder=18;ctx.root.add(ruler)
   const target=cache.current.get(other.id)
   if(target)ctx.root.add(new T.BoxHelper(target,0x14b8a6))
  }
  for(const o of units){
   const g=ctx.root.children.find(c=>c.userData.id===o.id)!
   if(!g)continue
   const led=g.getObjectByName('state') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
   if(led)led.material.emissive.set(0x000000)
   if(led&&((o.k==='supply'&&!wiring.short)||wiring.live.has(o.id)))led.material.emissive.set(o.k==='grow'?'#ffdb8e':'#14ee88')
   if(monitor||coding)continue
   terminals(o.k).forEach((pin,i)=>{
    const id=contact(o.id,pin)
    const dot=new T.Mesh(new T.SphereGeometry(.036,10,8),new T.MeshBasicMaterial({color:id===origin?'#fff200':pin==='−'||pin==='GND'?'#475569':pin==='+'||pin==='VCC'?'#ef4444':'#20dece'}))
    dot.position.copy(socket(o,pin));dot.userData.pin=id;ctx.root.add(dot)
   })
  }
  for(const c of runs){
   if(!show&&c.id!==route)continue
   const pts=[c.a,...(routes[c.id]||[]).map(v=>new T.Vector3(v.x,v.y,v.z)),c.b]
   pts.forEach((v,i)=>{
    if(i&&i<pts.length-1&&route===c.id){
     const dot=new T.Mesh(new T.SphereGeometry(.066),new T.MeshBasicMaterial({color:'#ffc442',depthTest:false}))
     dot.renderOrder=20;dot.userData.bend=i-1;dot.position.copy(v);ctx.root.add(dot)
    }
    if(!i||pts[i-1].distanceTo(v)<.001)return
    const tube=new T.TubeGeometry(new T.LineCurve3(pts[i-1],v),1,c.id===route?.024:.014,8,false)
    ctx.root.add(new T.Mesh(tube,new T.MeshBasicMaterial({color:c.id===route?'#ffbc39':c.color})))
   })
  }
  const rotors=ctx.root.children.filter(g=>wiring.live.has(g.userData.id)).map(g=>g.getObjectByName('rotor')).filter(Boolean)
  let frame=0
  const spin=(t:number)=>{for(const r of rotors)r!.rotation.z=t*.012;ctx.draw();frame=requestAnimationFrame(spin)}
  if(rotors.length)frame=requestAnimationFrame(spin)
  ctx.draw()
  return ()=>{cancelAnimationFrame(frame);for(const g of cache.current.values())ctx.root.remove(g);ctx.root.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});ctx.root.clear()}
 },[layout,sel,p.light,p.asset,open])
 useEffect(()=>{
  const ctx=sceneRef.current;if(!ctx)return
  for(const d of p.devices){
   const g=ctx.root.children.find(o=>o.userData.id===d.id)
   if(!g)continue
   const n=d.value||0
   const lamp=g.getObjectByName('lamp') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
   if(lamp){lamp.material.color.set(d.color||'red').multiplyScalar(.45+n);lamp.material.emissive.set(d.color||'red');lamp.material.emissiveIntensity=n}
   const arm=g.getObjectByName('horn'),dial=g.getObjectByName('dial'),cap=g.getObjectByName('cap')
   if(arm)arm.rotation.y=(n-90)*Math.PI/180
   if(dial)dial.rotation.y=n*.047
   if(cap)cap.position.y=n ? .14 : .2
  }
  ctx.draw()
 },[layout,sel,p.light,p.asset,JSON.stringify(p.devices)])
 const links=dev?.links||[]
 const range=(name:string,n:number,max:number,fn:(v:number)=>void,min=0,step=1)=><label>{name} {n} <input type="range" min={min} max={max} step={step} value={n} onChange={e=>fn(+e.target.value)}/></label>
 function duplicateSelected(){
  if(!obj||!(structure[obj.k]||equipment[obj.k]))return
  const id='piece-'+crypto.randomUUID()
  const step=(snap||1)/100
  const width=boxA?boxA.max.x-boxA.min.x:1
  set([...items,{...obj,id,locked:false,group:undefined,test:false,x:obj.x+Math.ceil(width/step)*step}])
  mark([]);select(id);reference(obj.id);edit('');startWire('');choose('');move(false);inspect(true)
 }
 useEffect(()=>{
  function keydown(e:KeyboardEvent){
   if(e.defaultPrevented||e.repeat||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='d'||p.workspace!=='Design'||!obj||!(structure[obj.k]||equipment[obj.k]))return
   if((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable]'))return
   e.preventDefault();duplicateSelected()
  }
  document.addEventListener('keydown',keydown)
  return ()=>document.removeEventListener('keydown',keydown)
 })
 return <div className="rl-builder ds" data-dark={!p.light} data-view={p.workspace}>
 <div className="ds-bar">
 {!coding&&!monitor&&<>
  <button aria-expanded={panel} onClick={()=>{notice('');showPanel(!panel)}}><FolderOpen/>Desain ▾</button>
  <button aria-label="Urungkan" title="Urungkan" disabled={!past.length} onClick={()=>restore(past,true)}><Undo2/></button>
  <button aria-label="Ulangi" title="Ulangi" disabled={!future.length} onClick={()=>restore(future,false)}><Redo2/></button>
  <button aria-pressed={multi} onClick={()=>{mark([]);multiMode(!multi)}}><BoxSelect/>{multi?'Selesai · '+subset.length:'Pilih banyak'}</button>
  {wiringMode?<><button aria-pressed={xray} onClick={()=>setXray(!xray)}>X-Ray</button>
   <button aria-pressed={show} onClick={()=>showAll(!show)}>Kabel · {runs.length}</button></>:
   <button aria-pressed={mount} onClick={()=>setMount(!mount)}>{mount?'Tempel permukaan':'Bidang kerja'}</button>}
  {plane!==0&&<button onClick={()=>heightPlane(0)}>Y {tidy(plane*100)} cm · Kembali ke lantai</button>}
  <button aria-pressed={scultaOpen} onClick={()=>setScultaOpen(v=>!v)} title="AI CAD Studio (Sculta WASM + RoboLab AI)"><Sparkles/>AI CAD</button>
 </>}
 {monitor&&<>
  <b>{p.running?'Berjalan':'Tekan Run untuk mulai'}</b>
  <span>{p.sensors.temp} °C</span><span>{p.sensors.humidity??60}% RH</span>
  <button aria-pressed={environment} onClick={()=>simulateAir(!environment)}>Iklim otomatis</button>
  <span>{units.filter(u=>wiring.live.has(u.id)).length} perangkat aktif</span>
 </>}
 {coding&&<b>Pratinjau 3D · {p.board}</b>}
 <small role="status">{saved?'Tersimpan lokal':'Gagal menyimpan'} · {visible.length} objek</small>
 </div>
 <div className="ds-body">
 {!coding&&!monitor&&<div className="ds-rail" role="toolbar" aria-label="Alat desain">
 <button title="Katalog" aria-label="Katalog" aria-pressed={!folded} onClick={()=>folded?catalogDock():closeDock()}><Plus/></button>
 <button title="Daftar objek" aria-label="Daftar objek" aria-pressed={layers} onClick={()=>{closeDock();setLayers(!layers)}}><Layers/></button>
 {!wiringMode&&([['off','Pilih',MousePointer2],['translate','Geser',Move],['rotate','Rotasi',RotateCw],['scale','Ukuran',Scaling]] as const).map(([m,title,Icon])=>
  <button key={m} title={title} aria-label={title} aria-pressed={mode===m} onClick={()=>{changeMode(m);move(false);choose('');edit('');startWire('');if(small())closeDock()}}><Icon/></button>)}
 <button title="Properti" aria-label="Properti" disabled={!obj} aria-pressed={!!obj&&open} onClick={()=>open?closeDock():pick(sel)}><SlidersHorizontal/></button>
 </div>}
 <div className="ds-viewport">
 {error||<div ref={host} style={{position:'absolute',inset:0,overflow:'hidden',cursor:tool||moving?'crosshair':'grab'}}/>}
 <div className="ds-view">
  <div className="ds-cube" ref={cubeRef}>{['Depan','Kanan','Belakang','Kiri','Atas','Bawah'].map(v=>
   <button key={v} aria-label={v} title={v} onClick={()=>sceneRef.current?.view(v)}>{v}</button>)}</div>
 </div>
 <div className="ds-camera">
  {([['Perbesar',Plus],['Perkecil',Minus],['Isometrik',Home],['Fokus',Scan]] as const).map(([v,Icon])=>
   <button key={v} aria-label={v} title={v} onClick={()=>sceneRef.current?.view(v)}><Icon/></button>)}
 </div>
 {(wiring.short||active||origin||moving||tool)&&<div className="ds-hint">
 {wiring.short&&<b>Hubung singkat DC</b>}
 {(tool||moving)&&<><span>Pilih lokasi pada bidang kerja</span><button onClick={()=>{move(false);choose('')}}>Batal</button></>}
 {origin&&<><b>{endName(origin)} → pilih terminal kedua</b><button onClick={()=>startWire('')}>Batal</button></>}
 {active&&<><b>Klik dinding untuk belokan berikutnya. Seret titik kuning untuk menggeser.</b>
 <button disabled={!via.length} onClick={()=>reroute(via.slice(0,-1))}>Urungkan titik</button>
 <button onClick={()=>reroute([{x:active.b.x,y:active.a.y,z:active.a.z},{x:active.b.x,y:active.b.y,z:active.a.z}])}>Siku XYZ</button>
 <span>{tidy(100*[...via,active.b].reduce((total,pt,i)=>{const a=i?via[i-1]:active.a;return total+Math.hypot(pt.x-a.x,pt.y-a.y,pt.z-a.z)},0))} cm</span>
 <button onClick={()=>reroute([])}>Luruskan</button>
 <button onClick={()=>edit('')}>Selesai</button></>}
 </div>}
 <div className="ds-foot">
 <button onClick={()=>sceneRef.current?.reset()}>Reset kamera</button>
 {!monitor&&!coding&&!wiringMode&&<label>Langkah <select value={snap} onChange={e=>setSnap(+e.target.value)}>{[0,1,5,10,25,50,100].map(n=><option key={n} value={n}>{n?n+' cm':'Bebas'}</option>)}</select></label>}
 {dims&&<span>{tidy(dims.x*100)} × {tidy(dims.y*100)} × {tidy(dims.z*100)} cm</span>}
 </div></div>
 <style>{`
 .rl-builder .rl-shelf{
  --ink:#19304b;--base:#edf3fb;--shine:#ffffffd9;--shade:#526c962c;
  --lift:#33496d30;--tint:18%;--ring:#135c84;
  display:flex;flex-shrink:0;gap:12px;overflow-x:auto;padding:11px 12px 15px;
  scrollbar-width:thin;scroll-snap-type:x proximity;scroll-padding:12px;
 }
 .rl-builder .rl-shelf[data-dark=true]{
  --ink:#f5f9ff;--base:#24364c;--shine:#ffffff29;--shade:#06172e59;
  --lift:#0005;--tint:13%;--ring:#a1ebff;
 }
 .rl-builder .rl-shelf button.rl-clay{
  --hue:var(--accent-primary,#35a5ed);
  position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;
  flex:0 0 122px;min-height:100px;gap:4px;padding:8px 6px 12px;
  border:1px solid var(--shine);border-radius:23px;scroll-snap-align:start;
  background:var(--base)!important;
  background:linear-gradient(145deg,color-mix(in srgb,var(--hue) var(--tint),var(--base)),var(--base))!important;
  color:var(--ink)!important;font-size:12px;font-weight:700;line-height:1.2;
  touch-action:pan-x;cursor:grab;transition:transform .16s ease,box-shadow .16s ease;
  box-shadow:0 6px 10px -3px var(--lift),inset 3px 4px 6px var(--shine),inset -4px -6px 9px var(--shade);
 }
 .rl-shelf button.rl-clay:nth-child(4n+2){--hue:#aa8df4}
 .rl-shelf button.rl-clay:nth-child(4n+3){--hue:#30c6a4}
 .rl-shelf button.rl-clay:nth-child(4n+4){--hue:#ffac5e}
 .rl-builder .rl-clay img{width:100%;height:60px;object-fit:contain;pointer-events:none;filter:drop-shadow(0 5px 3px #12254438)}
 .rl-builder .rl-clay .rl-name{color:var(--ink)!important;overflow-wrap:anywhere}
 .rl-builder .rl-clay:before{content:"";position:absolute;left:11px;top:12px;width:8px;height:12px;
 background:radial-gradient(circle,currentColor 1px,transparent 1.4px) 0 0/4px 4px;opacity:.52}
 .rl-builder .rl-clay[aria-pressed=true]{outline:2px solid var(--ring);outline-offset:1px}
 .rl-builder .rl-clay[aria-pressed=true]:after{content:"✓";position:absolute;right:7px;top:7px;display:grid;place-items:center;
 width:18px;height:18px;border-radius:50%;color:var(--base);background:var(--ring)}
 .rl-builder .rl-clay:focus-visible{outline:3px solid var(--ink);outline-offset:3px}
 @media(hover:hover){.rl-builder .rl-clay:hover{transform:translateY(-3px)}}
 .rl-builder .rl-shelf .rl-clay:active{cursor:grabbing;transform:scale(.97);box-shadow:inset 3px 5px 9px var(--shade),inset -2px -3px 5px var(--shine)}
 @media(prefers-reduced-motion:reduce){.rl-builder .rl-shelf button.rl-clay{transition:none;transform:none}}
 `}</style>

 {!folded&&!coding&&!monitor&&<aside className="ds-panel">
 <div className="ds-heading"><strong>Katalog</strong><button aria-label="Tutup katalog" onClick={closeDock}>×</button></div>
 <select aria-label="Kategori katalog" value={category} onChange={e=>{tab(+e.target.value);search('');choose('')}}>
 {['Bangunan','Elektronik','Rangkaian saya','Daya DC','Bentuk & objek'].map((name,i)=><option value={i} key={i}>{name}</option>)}</select>
 {!folded&&<input type="search" aria-label="Cari objek" placeholder={'Cari dari '+allCards.length+' objek'} value={query} onChange={e=>search(e.target.value)} style={{width:155,background:'transparent',color:'inherit',border:'1px solid currentColor',padding:5,borderRadius:8}}/>}
 {!folded&&<div className="rl-shelf" data-dark={!p.light} role="group" aria-label="Katalog objek 3D">
 {cards.length===0&&<small>{query?'Objek tidak ditemukan.':'Semua komponen sudah terpasang. Tambah melalui Elektronik.'}</small>}
 {cards.map(({id,k})=><button type="button" key={id} aria-pressed={tool===id}
  className="rl-clay"
  onPointerDown={e=>{
   if(!e.isPrimary||e.button!==0)return
   e.currentTarget.setPointerCapture(e.pointerId)
   drag.current={pointer:e.pointerId,x:e.clientX,y:e.clientY,started:false}
  }}
  onPointerMove={e=>{
   const d=drag.current
   if(!d||d.pointer!==e.pointerId)return
   if(!d.started&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return
   d.started=true;preview.current(k,e.clientX,e.clientY)
  }}
  onPointerUp={e=>{
   const d=drag.current
   if(!d||d.pointer!==e.pointerId)return
   drag.current=undefined
   if(!d.started){edit('');startWire('');choose(id);move(false);if(small())closeDock();return}
   const pt=preview.current(k,e.clientX,e.clientY)
   preview.current()
   if(pt)click.current('',pt.x,pt.z,id,pt)
  }}
  onLostPointerCapture={e=>{if(drag.current?.pointer===e.pointerId){drag.current=undefined;preview.current()}}}
  onClick={e=>{if(e.detail===0){edit('');startWire('');choose(id);move(false);if(small())closeDock()}}}>
  {k.startsWith('wokwi-')?<svg viewBox="0 0 184 104" width="100%" height="60" style={{pointerEvents:'none',overflow:'hidden'}}><WokwiPart tag={k} id={'thumb-'+id} onPins={ignorePins}/></svg>:<img draggable={false} src={k==='board'?p.asset:pictures[k]} alt=""/>}
  <span className="rl-name">{label({id,k})}</span>
 </button>)}
 </div>}

 <small>Seret ke bidang kerja atau pilih lalu ketuk lokasi.</small>
 </aside>}
 {layers&&<aside className="ds-panel">
 <div className="ds-heading"><strong>Objek · {visible.length}</strong><button onClick={closeDock} aria-label="Tutup">×</button></div>
 <div className="ds-scroll">
 {wiringMode&&<details open><summary>Koneksi · {runs.length}</summary>
 {!runs.length&&<small>Pilih dua terminal untuk membuat sambungan.</small>}
 {runs.map(c=>{const cable=dc.find(w=>w.from+'>'+w.to===c.id)
 const device=devices.find(d=>d.links?.some(l=>l.key===c.id))
 const link=device?.links?.find(l=>l.key===c.id)
 return <button key={c.id} className="ds-wire" style={{borderLeft:'4px solid '+c.color}} onClick={()=>{edit(c.id);startWire('');choose('');move(false);showAll(true);closeDock()}}>
 {cable?endName(cable.from)+' → '+endName(cable.to):device&&link?label(device)+' · '+link.name+' → '+link.target:c.id}</button>})}
 </details>}
 {['Struktur','Perangkat DC','Rangkaian'].map((title,index)=>{
   const group=visible.filter(o=>(structure[o.k]?0:equipment[o.k]?1:2)===index)
   return !!group.length&&<details key={title} open><summary>{title} · {group.length}</summary>
    {group.map((o,i)=><div className="ds-layer" key={o.id}>
     <button aria-pressed={sel===o.id} onClick={()=>{hide(old=>old.filter(id=>id!==o.id));mark([]);pick(o.id)}}>{o.alias||label(o)+' '+(i+1)}</button>
     <button title={o.locked?'Buka kunci':'Kunci'} onClick={()=>set(items.map(a=>a.id===o.id?{...a,locked:!o.locked}:a))}>{o.locked?<Lock/>:<Unlock/>}</button>
     <button title={hidden.includes(o.id)?'Tampilkan':'Sembunyikan'} onClick={()=>{if(sel===o.id)select('');hide(old=>old.includes(o.id)?old.filter(id=>id!==o.id):[...old,o.id])}}>{hidden.includes(o.id)?<EyeOff/>:<Eye/>}</button>
    </div>)}
   </details>
 })}
 {!!hidden.length&&<button onClick={()=>hide([])}>Tampilkan semua</button>}
 </div></aside>}

 {current&&open&&!layers&&folded&&!coding&&<aside key={current.id} className="ds-panel rl-inspector">
 <div style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}><strong>{current.alias||label(current)}</strong><button onClick={()=>inspect(false)} aria-label="Tutup properti">×</button></div>
<div className="ds-scroll">
 {!monitor&&<>
 <input aria-label="Nama objek" style={{width:'100%',padding:6,color:'inherit',background:'transparent',border:'1px solid #8798a9',borderRadius:8}} placeholder={label(current)} value={current.alias||''} onChange={e=>patch({alias:e.target.value.slice(0,60)})}/>

 {!wiringMode&&<> <div className="rl-values"><small>cm / °</small>{axes.map((a,i)=><b key={a} style={{color:(p.light?['#b91c1c','#06714e','#1245ac']:['#ff9292','#6af3bb','#8dc4ff'])[i]}}>{a.toUpperCase()}</b>)}
 <span>Posisi</span>{axes.map(a=><Numeric key={'p'+a} name={'Posisi '+a} n={current[a]*100} step={snap||.1} apply={v=>editItem({[a]:v/100})}/>)}
 {dims&&<><span>Ukuran</span>{axes.map(a=><Numeric key={'s'+a} name={'Ukuran lokal '+a} n={dims[a]*100} step={snap||.1} apply={v=>resizeAxis(a,v)}/>)}</>}
 <span>Rotasi</span>{axes.map(a=><Numeric key={'r'+a} name={'Rotasi '+a} n={a==='y'?current.r*90:current[a==='x'?'rx':'rz']??0} step={snap?15:1} apply={v=>editItem(a==='y'?{r:v/90}:a==='x'?{rx:v}:{rz:v})}/>)}
 </div>
 <label><input type="checkbox" checked={lock} onChange={e=>keepRatio(e.target.checked)}/> Kunci proporsi</label>
 <small>Y vertikal · Ukuran sumbu lokal · Kisi 50 cm</small>
 <small>{mode==='scale'?'Tarik kotak sumbu atau pusat untuk mengubah ukuran.':mode==='translate'?'Tarik panah atau bidang di antara dua sumbu.':mode==='rotate'?(snap?'Putar cincin per 15° atau ketik sudut.':'Tarik cincin untuk memutar bebas.'):'Pilih objek lain atau ubah angka.'}</small>
 {boxA&&<button onClick={()=>{heightPlane(boxA.max.y);setMount(false)}}>Bidang di atas objek</button>}
 <div className="design-flex">
  <button onClick={()=>patch({locked:!current.locked})}>{current.locked?'Buka kunci':'Kunci posisi'}</button>
  {structure[current.k]&&<>
    <label>Warna <input style={{width:34}} type="color" value={current.tint||'#119baf'} onChange={e=>patch({tint:e.target.value})}/></label>
    <label>Opasitas <input type="range" min=".15" max="1" step=".05" value={current.opacity??1} onChange={e=>patch({opacity:Number(e.target.value)})}/></label>
    <button onClick={()=>patch({tint:undefined,opacity:undefined})}>Warna asli</button>
  </>}
 </div>
 <details open={multi||undefined}>
  <summary>Susun objek · {subset.length}</summary>
  <div className="design-flex">
   <label>Sumbu <select value={axis} onChange={e=>along(e.target.value as Axis)}>{axes.map(a=><option key={a} value={a}>{a.toUpperCase()}</option>)}</select></label>
   {subset.length>1&&<>
    {obj&&subset.length===2&&subset.every(o=>o.k==='cube'&&!o.locked&&!o.r&&!o.rx&&!o.rz)&&<>
      <small>Box utama dipotong Box kedua. Urungkan untuk mengedit bentuk asal.</small>
      {['Gabung','Potong','Irisan'].map(op=><button key={op} onClick={()=>{
        const result=booleanBox(obj,subset.find(o=>o.id!==obj.id)!,op)
        if(!result){alert('Hasil kosong. Periksa posisi kedua Box.');return}
        set([...items.filter(o=>!selected.has(o.id)),result]);select(result.id);multiMode(false);mark([])
      }}>{op}</button>)}
    </>}
    <button onClick={()=>{const group=crypto.randomUUID();set(items.map(o=>selected.has(o.id)?{...o,group}:o));mark([]);multiMode(false)}}>Grup geser</button>
    <button onClick={()=>arrange(false)}>Sejajar</button>
    <button disabled={subset.length<3} onClick={()=>arrange(true)}>Ratakan jarak</button>
   </>}
   {current.group&&<button onClick={()=>{set(items.map(o=>o.group===current.group?{...o,group:undefined}:o));mark([])}}>Pisahkan</button>}
   {subset.every(o=>structure[o.k]||equipment[o.k])&&<>
    <select value={pattern} aria-label="Pola" onChange={e=>repeat(e.target.value)}>{['Linear','Kisi','Lingkaran'].map(n=><option key={n}>{n}</option>)}</select>
    <label>Salinan <Numeric name="Salinan" n={count} step={1} apply={n=>times(Math.min(32,Math.max(1,Math.round(n))))}/></label>
    <label>{pattern==='Lingkaran'?'Radius':'Langkah'} cm <Numeric name="Jarak salinan" n={pitch} step={1} apply={n=>spacing(Math.max(-1000,Math.min(1000,n)))}/></label>
    <button disabled={!pitch||items.length+count*subset.length>500} onClick={()=>set([...items,...copies(subset,axis,count,pitch/100,pattern)])}>Buat pola</button>
   </>}
  </div>
 </details>

<details><summary>Penggaris</summary> <select aria-label="Objek acuan" value={other?.id||''} onChange={e=>reference(e.target.value)}>
 <option value="">Pilih objek acuan</option>
 {visible.map((o,i)=>o.id!==sel&&<option key={o.id} value={o.id}>{i+1} · {label(o)} ({tidy(o.x*100)}, {tidy(o.y*100)}, {tidy(o.z*100)})</option>)}
 </select>
 {boxA&&boxB&&other&&<>
 <div className="rl-values"><span>cm</span>{axes.map(a=><b key={a}>{a.toUpperCase()}</b>)}
 <span>Selisih</span>{axes.map(a=><Numeric name={'Selisih '+a} key={'d'+a} n={(current[a]-other[a])*100} step={snap||.1} apply={v=>editItem({[a]:other[a]+v/100})}/>)}
 <span>Celah</span>{axes.map(a=><Numeric name={'Celah '+a} key={'g'+a} n={gap(a)*100} step={snap||.1} apply={v=>editItem({[a]:current[a]+shiftGap(boxA.min[a],boxA.max[a],boxB.min[a],boxB.max[a],Math.max(0,v/100))})}/>)}</div>
 <small>Jarak kotak pembatas · {tidy(100*Math.hypot(...axes.map(gap)))} cm</small>
 <div style={{display:'flex',gap:3}}>Sejajar {axes.map(a=><button key={a} onClick={()=>editItem({[a]:current[a]+(boxB.min[a]+boxB.max[a]-boxA.min[a]-boxA.max[a])/2})}>{a.toUpperCase()}</button>)}</div>
 </>}
 {boxA&&<button onClick={()=>editItem({y:current.y-boxA.min.y})}>Letakkan di lantai</button>}
</details></>}
 <div className="design-flex"> {obj&&<>
 {(structure[obj.k]||equipment[obj.k])&&<button onClick={()=>{
  duplicateSelected()
 }} title="Duplikat (Ctrl+D)">Duplikat</button>}
 <button disabled={obj.locked} onClick={()=>{edit('');startWire('');move(true);choose('');if(small())closeDock()}}>Pindah</button>
 <button onClick={()=>editItem({r:(obj.r+1)%4})}>Putar 90°</button>
 <button onClick={()=>editItem({sx:1,sy:1,sz:1,rx:0,rz:0,r:0})}>Pulihkan bentuk</button>
 <button disabled={obj.locked} onClick={()=>{saveDC(dc.filter(w=>![w.from,w.to].some(v=>v.startsWith(sel+'|'))));edit('');startWire('');set(items.filter(o=>o.id!==sel));select('');move(false)}}>{dev?'Lepas dari 3D':'Hapus'}</button>
 </>}</div>
</>}
 {obj&&equipment[obj.k]&&<div className="rl-row">
 <b>{unitsLabel(obj)} · {obj.k==='supply'?wiring.short?'Proteksi':'Aktif':wiring.live.has(obj.id)?'ON':'OFF'}</b>
 {obj.k==='relay'&&<>
 <button onClick={()=>patch({test:!obj.test})}>{obj.test?'Akhiri tes':'Tes relay'}</button>
 <button onClick={()=>patch({low:!obj.low})}>{obj.low?'Aktif LOW':'Aktif HIGH'}</button>
 {!monitor&&(!base?<button onClick={()=>{choose('board');move(false);if(small())closeDock()}}>Tempatkan board</button>:['IN','VCC','GND'].map((name,i)=>{
  const from=contact(sel,name)
  return <label key={name}>{name} <select value={dc.find(c=>c.from===from)?.to||''} onChange={e=>attach(from,e.target.value,['#18c1a7','#ef4444','#64748b'][i])}>
  <option value="">Pilih pin</option>{[p.signals,p.power,p.ground][i].map(id=><option key={id} value={contact('board',id)}>{id}</option>)}</select></label>
 }))}
 <span>{wiring.ready.has(sel)?'Kontrol tersambung':'Pilih IN, VCC dan GND'} · Gunakan pin IN yang sama di Blockly</span>
 </>}
 {!monitor&&<>
 <span>Tarik antar titik terminal atau pilih dua tombol terminal. Klik Atur jalur untuk melewati dinding.</span>
 {terminals(obj.k).filter(n=>!['IN','VCC','GND'].includes(n)).map(pin=><button key={pin} onClick={()=>interaction.current.placePin(contact(sel,pin))}>{pin}</button>)}
 <small>Contoh DC virtual · Catu + → COM, NO → kipas +, kipas − → catu −. Relay dan beban tersimpan di lab 3D.</small></>}
 </div>}
 {!monitor&&dc.filter(c=>c.from.startsWith(sel+'|')||c.to.startsWith(sel+'|')).map(c=><div className="rl-row" key={c.from+'>'+c.to}>
 {endName(c.from)} → {endName(c.to)}
 <button onClick={()=>{edit(c.from+'>'+c.to);startWire('');choose('');move(false)}}>Atur jalur</button>
 <button onClick={()=>{saveDC(dc.filter(w=>w!==c));edit('')}}>Cabut</button></div>)}
 {!monitor&&dev&&dev.k!=='board'&&<div className="rl-row">
 <strong>Wiring · {label(dev)}</strong>
 {!base?<button onClick={()=>{choose('board');move(false);if(small())closeDock()}}>Tempatkan {p.board} di grid</button>:<small>Garis skematis · ikuti nama pin di bawah</small>}
 <span>Pilih pin {p.board} untuk setiap terminal. Samakan pin sinyal dengan blok.</span>
 <button type="button" onClick={p.openCircuit}>Lihat kabel 2D</button>
 {p.auto&&<button type="button" onClick={()=>{if(window.confirm('Susun ulang kabel otomatis untuk semua komponen? Sambungan manual dapat berubah.'))p.auto?.()}}>Wiring otomatis</button>}
 {!links.length&&<span>Pin belum tersedia. Buka Rangkaian untuk mengecek modul.</span>}
 {links.map(l=><label key={l.key} style={{borderLeft:'4px solid '+l.color,paddingLeft:6}}>
 {l.name} → <select aria-label={'Pin '+l.name} value={l.target} onChange={e=>p.connect(l.key,e.target.value,l.color)}>
 <option value="">Lepas</option>{p.contacts.map(c=><option key={c} value={c}>{c}</option>)}</select>
 {l.target&&base&&<button onClick={()=>{edit(l.key);choose('');move(false);startWire('')}}>Atur jalur</button>}
 {l.bad&&<b> ⚠ Periksa daya</b>}</label>)}
 </div>}
 {dev&&<div className="rl-row">
 {dev.input&&range(dev.input+' %',dev.value??0,100,n=>p.adjust(dev.id,n))}<b>{label(dev)}</b>{dev.status}
 {dev.k==='dht11'&&<>{range('Suhu °C',p.sensors.temp,50,temp=>p.change?.({temp}))}{range('Kelembapan %',p.sensors.humidity??50,100,humidity=>p.change?.({humidity}))}</>}
 {dev.k==='ultrasonic'&&range('Jarak cm',p.sensors.distance,400,distance=>p.change?.({distance}),2)}
 {dev.k==='pot'&&range('Posisi %',dev.value??0,100,v=>p.pot(sel,v))}
 {dev.k==='button'&&<button onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);p.press(sel,true)}} onLostPointerCapture={()=>p.press(sel,false)}>Tahan untuk menekan</button>}
 </div>}

 </div></aside>}
 </div>
 {panel&&<div className="ds-back" onClick={e=>{if(e.target===e.currentTarget)showPanel(false)}}>
 <section className="design-project" role="dialog" aria-label="Desain dan file">
 <div className="ds-heading"><strong>Desain dan file</strong><button autoFocus onClick={()=>showPanel(false)} aria-label="Tutup">×</button></div>
 <small>Pilih template untuk mengganti tata letak. Gunakan ekspor JSON untuk menyimpan salinan.</small>
 <div className="ds-gallery">{scenes.map(name=><button key={name} onClick={()=>replaceDesign(name)}>
 {gallery[name]?<img alt="" src={gallery[name]}/>:<span>{name==='Kosong'?<Plus/>:name.slice(0,1)}</span>}
 {name}</button>)}</div>
   <strong>File desain</strong>
   <div><button onClick={()=>replaceDesign('legacy')}>Salin desain lama</button>
    <label>Buka JSON <input type="file" accept=".json" onChange={e=>{const f=e.target.files?.[0];if(f)void loadFile(f);e.target.value=''}}/></label>
    <label>Impor 3D (STL / 3MF / GLB) <input type="file" accept=".stl,.3mf,.glb,.gltf" onChange={e=>{const f=e.target.files?.[0];if(f)void importAny3DFile(f);e.target.value=''}}/></label>
    {['JSON','STL','GLB','PNG'].map(f=><button key={f} onClick={()=>void output(f)}>Ekspor {f}</button>)}
   </div>
   <small>JSON menyimpan tata letak dan kabel 3D. Kode dan komponen rangkaian tetap di Circuit. STL (mm) dan GLB memuat model tanpa kabel.</small>
   <strong role="status">{message}</strong>
   <button onClick={()=>showPanel(false)}>Tutup</button>

 </section></div>}
 <ScultaCadPanel
  isOpen={scultaOpen}
  onClose={()=>setScultaOpen(false)}
  isLight={p.light}
  sceneComponents={Array.from(new Set([
   ...(p.board.toLowerCase().includes('esp32')?['esp32']:p.board.toLowerCase().includes('esp8266')||p.board.toLowerCase().includes('nodemcu')?['nodemcu']:p.board.toLowerCase().includes('uno')?['uno']:[]),
   ...visible.map(o=>o.k)
  ]))}
  onInsertStl={(name,bytes,pipe)=>void insertScultaStl(name,bytes,pipe)}
  onImportFile={(file)=>void importAny3DFile(file)}
 />
 </div>
}

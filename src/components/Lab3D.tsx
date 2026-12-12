import {solve,equipment,terminals,contact,type Point,type Cable,type Unit} from './labPower'
import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

import {WokwiPart} from './simulator/WokwiPart'
const ignorePins=()=>{}
const structure:Record<string,string>={floor:'Lantai',wall:'Dinding',glass:'Panel kaca',door:'Pintu',roof:'Atap pelana',plant:'Tanaman',tank:'Tandon',frame:'Tiang',beam:'Balok',bed:'Bak tanam',pipe:'Pipa irigasi',bench:'Meja kerja',window:'Jendela',fan:'Ventilasi pasif',path:'Jalur batu',panel:'Panel surya',spray:'Nosel air',brick:'Dinding bata',mesh:'Jaring serangga',shade:'Paranet',flat:'Atap datar',slope:'Atap miring',gutter:'Talang air',brace:'Pengaku silang',rack:'Rak tanam',stairs:'Tangga',tray:'Baki semai',elbow:'Siku pipa',tee:'Pipa T',cabinet:'Boks kontrol',duct:'Kanal kabel',rail:'Pagar',potplant:'Pot tanah'}
const electronics:Record<string,string>={led:'LED',servo:'Servo SG90',dht11:'DHT11',ultrasonic:'HC-SR04',pot:'Potensiometer',button:'Tombol',motor:'Motor DC',lcd:'LCD 16×2 I²C',rfid:'RFID RC522'}
type Item=Unit
type Device={id:string,k:string,value?:number,color?:string,status?:string,input?:string,links?:{key:string,name:string,target:string,bad:boolean,color:string}[]}
type Props={running:boolean,power:string[],ground:string[],signals:string[],high:string[],contacts:string[],catalog:Record<string,string>,connect:(key:string,target:string,color:string)=>void,adjust:(id:string,value:number)=>void,openCircuit:()=>void,auto?:()=>void,devices:Device[],board:string,asset:string,light:boolean,add:(k:string)=>string|undefined,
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
 const [category,tab]=useState(3)
 const [folded,fold]=useState(false)
 const drag=useRef<{pointer:number,x:number,y:number,started:boolean}|undefined>(undefined)
 const preview=useRef<(k?:string,x?:number,y?:number)=>Point&{r:number}|undefined>(()=>undefined)
 const [query,search]=useState('')
 const catalog={...electronics,...p.catalog}
 const key='robolab.lab3d.v1.'+p.board
 const [items,set]=useState<Item[]>(()=>{try{
  const data=JSON.parse(localStorage.getItem(key)||'[]')
  return Array.isArray(data)?data.filter(o=>o&&typeof o.id==='string'&&[o.x,o.y,o.z,o.r].every(Number.isFinite)&&Object.hasOwn({...structure,...equipment,...catalog,board:''},o.k)):[]
 }catch{return []}})
 const [sel,select]=useState(''),[tool,choose]=useState(''),[moving,move]=useState(false),[error,fail]=useState(''),[saved,save]=useState(true)
 const devices=[{id:'board',k:'board'},...p.devices] as Device[]
 const visible=items.filter(o=>structure[o.k]||equipment[o.k]||devices.some(d=>d.id===o.id&&d.k===o.k))
 const allCards:Device[]=category===0?Object.keys(structure).map(k=>({k,id:k})):
  category===1?Object.keys(catalog).map(k=>({k,id:'+'+k})):
  category===3?[...Object.keys(equipment).map(k=>({id:k,k})),...['dht11','wokwi-photoresistor-sensor','wokwi-ntc-temperature-sensor','ultrasonic','servo'].filter(k=>catalog[k]).map(k=>({id:'+'+k,k})),...(!visible.some(o=>o.k==='board')?[{id:'board',k:'board'}]:[])]:
  devices.filter(d=>!visible.some(o=>o.id===d.id))
 const obj=visible.find(o=>o.id===sel),dev=devices.find(d=>d.id===sel)
 const patch=(v:Partial<Item>)=>set(visible.map(o=>o.id===sel?{...o,...v}:o))
 const label=(d:Device)=>d.k==='board'?p.board:structure[d.k]||equipment[d.k]||catalog[d.k]+(d.id.match(/_([0-9]+)$/)?.[0].replace('_',' #')||'')
 const cards=allCards.filter(d=>(label(d)+' '+d.k).toLowerCase().includes(query.trim().toLowerCase()))
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(items.map(({test,...item})=>item)));save(true)}catch{save(false)}},[items,key])
 const base=visible.find(o=>o.k==='board')
 const [dc,saveDC]=useState<Cable[]>(()=>{try{
  const a=JSON.parse(localStorage.getItem(key+'.dc')||'[]')
  return Array.isArray(a)?a.filter(c=>typeof c?.from==='string'&&typeof c.to==='string'&&Array.isArray(c.via)):[]
 }catch{return []}})
 const [routes,saveRoutes]=useState<Record<string,Point[]>>(()=>{try{return JSON.parse(localStorage.getItem(key+'.routes')||'{}')||{}}catch{return {}}})
 const [route,edit]=useState(''),[origin,startWire]=useState(''),[mount,setMount]=useState(true)
 const [show,showAll]=useState(true)
 const units=visible.filter(o=>equipment[o.k])
 const unitsLabel=(o:Item)=>equipment[o.k]+' '+(units.filter(u=>u.k===o.k).findIndex(u=>u.id===o.id)+1)
 const wiring=solve(units,dc,p.high,p.power,p.ground,p.signals,p.running)
 const endName=(s:string)=>{
  const [id,pin]=s.split('|'),o=units.find(q=>q.id===id)
  return (o?unitsLabel(o):p.board)+' · '+pin
 }
 const socket=(o:Item,name:string)=>{
  const pin=terminals(o.k).indexOf(name)
  const v=o.k==='relay'?new T.Vector3(pin<3?-.28:.28,.09+(pin%3)*.13,.17):new T.Vector3(pin===0?-.17:.17,.13,.16)
  return v.applyAxisAngle(new T.Vector3(0,1,0),o.r*Math.PI/2).add(new T.Vector3(o.x,o.y,o.z))
 }
 const boardPoint=(i:number)=>base?new T.Vector3((i%10)*.075-.33,.075,i<10?.24:-.24).applyAxisAngle(new T.Vector3(0,1,0),base.r*Math.PI/2).add(new T.Vector3(base.x,base.y,base.z)):undefined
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
  const o=visible.find(o=>o.id===d.id)
  if(o)d.links?.forEach((l,i)=>{
   if(!l.target)return
   runs.push({id:l.key,a:new T.Vector3(o.x+i*.045-.08,o.y+.12,o.z+.1),b:boardPoint(p.contacts.indexOf(l.target))!,color:l.color})
  })
 }
 const active=runs.find(c=>c.id===route)
 const via=routes[route]||[]
 const reroute=(ps:Point[])=>saveRoutes(prev=>({...prev,[route]:ps}))
 useEffect(()=>{try{localStorage.setItem(key+'.dc',JSON.stringify(dc));localStorage.setItem(key+'.routes',JSON.stringify(routes))}catch{save(false)}},[dc,routes,key])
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
  if(['IN','VCC','GND'].includes(s.split('|')[1])){select(s.split('|')[0]);startWire('');return}
  if(!origin){startWire(s);edit('');return}
  if(origin===s){startWire('');return}
  if(dc.some(c=>[c.from,c.to].includes(origin)&&[c.from,c.to].includes(s))){startWire('');return}
  saveDC([...dc,{from:origin,to:s,color:s.endsWith('−')||origin.endsWith('−')?'#64748b':'#f97316',via:[]}])
  edit('');startWire('')
 }}
 const click=useRef((id:string,x:number,z:number,source?:string,pt?:Point&{r:number})=>{})
 click.current=(hit,x,z,source,pt)=>{
  const toolId=source??tool
  if(!toolId&&!moving){select(hit);return}
  if(Math.max(Math.abs(x),Math.abs(z))>7.5)return
  if(moving&&!source){patch(pt&&pt.y>0?pt:{x,z,y:0});move(false);return}
  const d=devices.find(v=>v.id===toolId)
  const k=d?.k||toolId.replace('+','')
  const id=d?.id||((structure[k]||equipment[k])?'piece-'+crypto.randomUUID():p.add(k))
  if(!id)return
  edit('');startWire('');set([...visible.filter(o=>o.id!==id),{id,k,x,z,r:pt?.r??0,y:pt?.y??0}]);select(id);choose('');move(false)
 }
 const sceneRef=useRef<{root:T.Group,texture:T.Texture,draw:()=>void,reset:()=>void}|undefined>(undefined)
 useEffect(()=>{
  const el=host.current!
  let renderer:T.WebGLRenderer
  try{renderer=new T.WebGLRenderer({antialias:true,alpha:true})}catch{fail('WebGL tidak tersedia. Gunakan tampilan Rangkaian.');return}
  const sc=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,150),canvas=renderer.domElement
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));el.append(canvas)
  sc.background=new T.Color(p.light?'#e6eff3':'#101d2d')
  camera.position.set(6,7,8)
  const controls=new OrbitControls(camera,canvas)
  controls.maxDistance=32;controls.minDistance=1;controls.maxPolarAngle=1.54
  const root=new T.Group(),grid=new T.GridHelper(16,32,0x339a94,p.light?0xabc6ce:0x324960)
  grid.position.y=-.005
  const sun=new T.DirectionalLight(0xfff1dc,2);sun.position.set(4,9,6)
  sc.add(root,grid,sun,new T.HemisphereLight(0xffffff,0xb3c4da,1.85))
  let active=true
  const draw=()=>{if(active)renderer.render(sc,camera)}
  controls.addEventListener('change',draw)
  const texture=new T.TextureLoader().load(p.asset,t=>{
   t.colorSpace=T.SRGBColorSpace
   const ratio=t.image.width/t.image.height
   t.center.set(.5,.5);t.repeat.set(Math.max(1,1.306/ratio),Math.max(1,ratio/1.306));draw()
  })
  sceneRef.current={root,texture,draw,reset:()=>controls.reset()}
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
  let ghost:T.Group|undefined
  const clearGhost=()=>{
   if(ghost){sc.remove(ghost);disposeModel(ghost);ghost=undefined;draw()}
  }
  function locate(ray:T.Raycaster,k:string){
   if(interaction.current.mount||interaction.current.route){
    const face=ray.intersectObjects(root.children,true).find(h=>h.object.parent?.userData.surface)
    if(face&&face.face){
     const normal=face.face.normal.clone().transformDirection(face.object.matrixWorld)
     const v=face.point.clone().addScaledVector(normal,interaction.current.route ? .035 : .065)
     const r=Math.abs(normal.y)<.6?Math.round(Math.atan2(normal.x,normal.z)/(Math.PI/2)):0
     const y=Math.max(0,v.y-(interaction.current.route||Math.abs(normal.y)>.6?0:k==='exhaust' ? .39 : .16))
     return {x:v.x,z:v.z,y,r}
    }
   }
   const v=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
   if(!v)return
   const n=interaction.current.route||equipment[k]?10:2
   return {x:Math.round(v.x*n)/n,z:Math.round(v.z*n)/n,y:0,r:0}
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
  const stopPull=()=>{wireStart='';guide.visible=false;controls.enabled=true;draw()}
  const down=(e:PointerEvent)=>{
   start=[e.clientX,e.clientY]
   const port=socketHit(cast(e)),s=interaction.current
   if(port&&!s.route&&!s.placing&&e.button===0){
    wireStart=port.object.userData.pin;anchor.copy(port.object.position)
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
  canvas.onpointercancel=()=>{handle=-1;stopPull()}
  canvas.onpointerup=e=>{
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
   const hit=hits.find(h=>h.object.parent?.userData.id)
   if(pt)click.current(hit?.object.parent?.userData.id||'',pt.x,pt.z,undefined,pt)
  }
  return ()=>{active=false;guide.geometry.dispose();guide.material.dispose();clearGhost();preview.current=()=>undefined;resize.disconnect();controls.dispose();grid.dispose();texture.dispose();renderer.dispose();canvas.remove();sceneRef.current=undefined}
 },[p.light,p.asset])
 const layout=JSON.stringify([visible,runs,route,routes,origin,show,[...wiring.live],wiring.short])
 useEffect(()=>{
  const ctx=sceneRef.current;if(!ctx)return
  for(const o of visible){
   const g=model(o.k,ctx.texture);g.position.set(o.x,o.y,o.z);g.rotation.y=o.r*Math.PI/2;g.userData.id=o.id
   g.userData.surface=['wall','glass','brick','mesh','door','frame','beam','window','rack','bench','cabinet','flat','slope','duct','roof','bed'].includes(o.k)
   ctx.root.add(g)
   if(o.id===sel)ctx.root.add(new T.BoxHelper(g,0xff9922))
  }
  for(const o of units){
   const g=ctx.root.children.find(c=>c.userData.id===o.id)!
   const led=g.getObjectByName('state') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
   if(led&&((o.k==='supply'&&!wiring.short)||wiring.live.has(o.id)))led.material.emissive.set(o.k==='grow'?'#ffdb8e':'#14ee88')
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
  return ()=>{cancelAnimationFrame(frame);ctx.root.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});ctx.root.clear()}
 },[layout,sel,p.light,p.asset])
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
 return <div className="rl-builder" style={{display:'flex',flexDirection:'column',flex:1,minHeight:0,overflowY:'auto',color:p.light?'#142d42':'#edf6ff'}}>
 <style>{'.rl-builder .rl-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;padding:6px;font-size:12px}.rl-builder :is(button,select){background:'+(p.light?'#e0ebf5':'#253c55')+'!important;color:inherit!important;padding:6px 9px;border-radius:7px;cursor:pointer;max-width:100%}.rl-builder input{vertical-align:middle;width:90px}'}</style>
 <div className="rl-row">
 <button type="button" aria-expanded={!folded} onClick={()=>fold(!folded)}>{folded?'＋ Katalog':'− Katalog'}</button>
 {!folded&&['Bangunan','Elektronik','Rangkaian saya','Greenhouse DC'].map((name,i)=><button key={name} type="button" aria-pressed={category===i} style={{outline:category===i?'2px solid #14b8a6':'none'}} onClick={()=>{tab(i);search('');choose('');move(false)}}>{name}</button>)}
 {!folded&&<input type="search" aria-label="Cari objek" placeholder={'Cari dari '+allCards.length+' objek'} value={query} onChange={e=>search(e.target.value)} style={{width:155,background:'transparent',color:'inherit',border:'1px solid currentColor',padding:5,borderRadius:8}}/>}
 <button onClick={()=>sceneRef.current?.reset()}>Reset kamera</button>
 {(tool||moving)?<><b>Klik titik pada grid</b><button onClick={()=>{choose('');move(false)}}>Batal</button></>:<span>Seret kartu ke grid atau klik lalu tempatkan</span>}
 </div>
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
   if(!d.started){edit('');startWire('');choose(id);move(false);return}
   const pt=preview.current(k,e.clientX,e.clientY)
   preview.current()
   if(pt)click.current('',pt.x,pt.z,id,pt)
  }}
  onLostPointerCapture={e=>{if(drag.current?.pointer===e.pointerId){drag.current=undefined;preview.current()}}}
  onClick={e=>{if(e.detail===0){edit('');startWire('');choose(id);move(false)}}}>
  {k.startsWith('wokwi-')?<svg viewBox="0 0 184 104" width="100%" height="60" style={{pointerEvents:'none',overflow:'hidden'}}><WokwiPart tag={k} id={'thumb-'+id} onPins={ignorePins}/></svg>:<img draggable={false} src={k==='board'?p.asset:pictures[k]} alt=""/>}
  <span className="rl-name">{label({id,k})}</span>
 </button>)}
 </div>}
 <div className="rl-row">
 <button onClick={()=>setMount(!mount)}>{mount?'Tempel permukaan ✓':'Grid lantai'}</button>
 <button onClick={()=>showAll(!show)}>{show?'Sembunyikan kabel':'Tampilkan kabel'}</button>
 {category===3&&!origin&&!active&&<span>Mulai dengan board, relay, catu daya, lalu kipas. Pilih perangkat untuk menyambung kabel.</span>}
 {wiring.short&&<b>Hubung singkat DC · beban dimatikan</b>}
 {origin&&<><b>{endName(origin)} → pilih terminal kedua</b><button onClick={()=>startWire('')}>Batal</button></>}
 {active&&<><b>Klik dinding untuk belokan berikutnya. Seret titik kuning untuk menggeser.</b>
 <button disabled={!via.length} onClick={()=>reroute(via.slice(0,-1))}>Urungkan titik</button>
 <button onClick={()=>reroute([])}>Luruskan</button>
 <button onClick={()=>edit('')}>Selesai</button></>}
 </div>
 {error||<div ref={host} style={{flex:1,minHeight:150,overflow:'hidden',cursor:tool||moving?'crosshair':'grab'}}/>}
 <div style={{maxHeight:'34%',overflow:'auto'}}>
 <div className="rl-row"><select aria-label="Objek terpasang" value={obj?.id||''} onChange={e=>{select(e.target.value);move(false);choose('')}}>
 <option value="">Objek ({visible.length})</option>{visible.map(o=><option key={o.id} value={o.id}>{label(o)} ({o.x}, {o.z})</option>)}</select>
 {obj&&<>
 <button onClick={()=>{edit('');startWire('');move(true);choose('')}}>Pindah</button>
 <button onClick={()=>patch({r:(obj.r+1)%4})}>Putar 90°</button>
 {range('X',Number(obj.x.toFixed(2)),7.5,x=>patch({x}),-7.5,.05)}
 {range('Z',Number(obj.z.toFixed(2)),7.5,z=>patch({z}),-7.5,.05)}
 {range('Tinggi',Number(obj.y.toFixed(2)),6,y=>patch({y}),0,.05)}
 <button onClick={()=>{saveDC(dc.filter(w=>![w.from,w.to].some(v=>v.startsWith(sel+'|'))));edit('');startWire('');set(visible.filter(o=>o.id!==sel));select('');move(false)}}>{dev?'Lepas dari 3D':'Hapus'}</button>
 </>}</div>
 {obj&&equipment[obj.k]&&<div className="rl-row">
 <b>{unitsLabel(obj)} · {obj.k==='supply'?wiring.short?'Proteksi':'Aktif':wiring.live.has(obj.id)?'ON':'OFF'}</b>
 {obj.k==='relay'&&<>
 <button onClick={()=>patch({test:!obj.test})}>{obj.test?'Akhiri tes':'Tes relay'}</button>
 <button onClick={()=>patch({low:!obj.low})}>{obj.low?'Aktif LOW':'Aktif HIGH'}</button>
 {!base?<button onClick={()=>{choose('board');move(false)}}>Tempatkan board</button>:['IN','VCC','GND'].map((name,i)=>{
  const from=contact(sel,name)
  return <label key={name}>{name} <select value={dc.find(c=>c.from===from)?.to||''} onChange={e=>attach(from,e.target.value,['#18c1a7','#ef4444','#64748b'][i])}>
  <option value="">Pilih pin</option>{[p.signals,p.power,p.ground][i].map(id=><option key={id} value={contact('board',id)}>{id}</option>)}</select></label>
 })}
 <span>{wiring.ready.has(sel)?'Kontrol tersambung':'Pilih IN, VCC dan GND'} · Gunakan pin IN yang sama di Blockly</span>
 </>}
 <span>Tarik antar titik terminal atau pilih dua tombol terminal. Klik Atur jalur untuk melewati dinding.</span>
 {terminals(obj.k).filter(n=>!['IN','VCC','GND'].includes(n)).map(pin=><button key={pin} onClick={()=>interaction.current.placePin(contact(sel,pin))}>{pin}</button>)}
 <small>Contoh DC virtual · Catu + → COM, NO → kipas +, kipas − → catu −. Relay dan beban tersimpan di lab 3D.</small>
 </div>}
 {dc.filter(c=>c.from.startsWith(sel+'|')||c.to.startsWith(sel+'|')).map(c=><div className="rl-row" key={c.from+'>'+c.to}>
 {endName(c.from)} → {endName(c.to)}
 <button onClick={()=>{edit(c.from+'>'+c.to);startWire('');choose('');move(false)}}>Atur jalur</button>
 <button onClick={()=>{saveDC(dc.filter(w=>w!==c));edit('')}}>Cabut</button></div>)}
 {dev&&dev.k!=='board'&&<div className="rl-row">
 <strong>Wiring · {label(dev)}</strong>
 {!base?<button onClick={()=>{choose('board');move(false)}}>Tempatkan {p.board} di grid</button>:<small>Garis skematis · ikuti nama pin di bawah</small>}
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
 <div className="rl-row">{saved?'Tata letak lokal per board · Pilih komponen untuk wiring · Bangunan hanya visual':'Tata letak tidak dapat disimpan'}</div>
 </div></div>
}

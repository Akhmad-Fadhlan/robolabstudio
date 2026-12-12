import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js'

const structure:Record<string,string>={floor:'Lantai',wall:'Dinding',glass:'Panel kaca',door:'Pintu',roof:'Atap pelana',plant:'Tanaman',tank:'Tandon'}
const electronics:Record<string,string>={led:'LED',servo:'Servo SG90',dht11:'DHT11',ultrasonic:'HC-SR04',pot:'Potensiometer',button:'Tombol'}
type Item={id:string,k:string,x:number,z:number,y:number,r:number}
type Device={id:string,k:string,value?:number,color?:string,status?:string}
type Props={devices:Device[],board:string,asset:string,light:boolean,add:(k:string)=>string|undefined,
 sensors:{temp:number,humidity?:number,distance:number},change?:(v:any)=>void,pot:(id:string,n:number)=>void,press:(id:string,b:boolean)=>void}
function model(k:string,texture:T.Texture){
 const g=new T.Group()
 function part(geometry:T.BufferGeometry,c:string,x:number,y:number,z:number,a=1){
  const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color:c,transparent:a<1,opacity:a,depthWrite:a===1}))
  m.position.set(x,y,z);g.add(m);return m
 }
 const box=(w:number,h:number,d:number,c:string,x=0,y=h/2,z=0,a=1)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,a)
 const round=(r:number,h:number,c:string,x=0,y=h/2,z=0)=>part(new T.CylinderGeometry(r,r,h,32),c,x,y,z)
 const steel='#b5c9d6',dark='#23364a',blue='#1464bb'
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
 const key='robolab.lab3d.v1.'+p.board
 const [items,set]=useState<Item[]>(()=>{try{
  const data=JSON.parse(localStorage.getItem(key)||'[]')
  return Array.isArray(data)?data.filter(o=>o&&typeof o.id==='string'&&[o.x,o.y,o.z,o.r].every(Number.isFinite)&&Object.hasOwn({...structure,...electronics,board:''},o.k)):[]
 }catch{return []}})
 const [sel,select]=useState(''),[tool,choose]=useState(''),[moving,move]=useState(false),[error,fail]=useState(''),[saved,save]=useState(true)
 const devices=[{id:'board',k:'board'},...p.devices] as Device[]
 const visible=items.filter(o=>structure[o.k]||devices.some(d=>d.id===o.id&&d.k===o.k))
 const obj=visible.find(o=>o.id===sel),dev=devices.find(d=>d.id===sel)
 const patch=(v:Partial<Item>)=>set(visible.map(o=>o.id===sel?{...o,...v}:o))
 const label=(d:Device)=>d.k==='board'?p.board:structure[d.k]||electronics[d.k]+(d.id.match(/_([0-9]+)$/)?.[0].replace('_',' #')||'')
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(items));save(true)}catch{save(false)}},[items,key])
 const click=useRef((id:string,x:number,z:number)=>{})
 click.current=(hit,x,z)=>{
  if(!tool&&!moving){select(hit);return}
  if(Math.max(Math.abs(x),Math.abs(z))>7.5)return
  if(moving){patch({x,z});move(false);return}
  const d=devices.find(v=>v.id===tool)
  const k=d?.k||tool.replace('+','')
  const id=d?.id||(structure[k]?'piece-'+crypto.randomUUID():p.add(k))
  if(!id)return
  set([...visible.filter(o=>o.id!==id),{id,k,x,z,r:0,y:0}]);select(id);choose('')
 }
 const sceneRef=useRef<{root:T.Group,texture:T.Texture,draw:()=>void,reset:()=>void}|undefined>(undefined)
 useEffect(()=>{
  const el=host.current!
  let renderer:T.WebGLRenderer
  try{renderer=new T.WebGLRenderer({antialias:true})}catch{fail('WebGL tidak tersedia. Gunakan tampilan Rangkaian.');return}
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
  const resize=new ResizeObserver(()=>{const w=el.clientWidth,h=el.clientHeight;if(w&&h){camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h);draw()}})
  resize.observe(el)
  let start=[0,0]
  canvas.onpointerdown=e=>{start=[e.clientX,e.clientY]}
  canvas.onpointerup=e=>{
   if(e.button!==0||Math.hypot(start[0]-e.clientX,start[1]-e.clientY)>5)return
   const b=canvas.getBoundingClientRect(),ray=new T.Raycaster()
   ray.setFromCamera(new T.Vector2((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height),camera)
   const v=ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),new T.Vector3())
   const hit=ray.intersectObjects(root.children,true).find(h=>h.object.parent?.userData.id)
   if(v)click.current(hit?.object.parent?.userData.id||'',Math.round(v.x*2)/2,Math.round(v.z*2)/2)
  }
  return ()=>{active=false;resize.disconnect();controls.dispose();grid.dispose();texture.dispose();renderer.dispose();canvas.remove();sceneRef.current=undefined}
 },[p.light,p.asset])
 const layout=JSON.stringify(visible)
 useEffect(()=>{
  const ctx=sceneRef.current;if(!ctx)return
  for(const o of visible){
   const g=model(o.k,ctx.texture);g.position.set(o.x,o.y,o.z);g.rotation.y=o.r*Math.PI/2;g.userData.id=o.id
   ctx.root.add(g)
   if(o.id===sel)ctx.root.add(new T.BoxHelper(g,0xff9922))
  }
  ctx.draw()
  return ()=>{ctx.root.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});ctx.root.clear()}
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
 const range=(name:string,n:number,max:number,fn:(v:number)=>void,min=0,step=1)=><label>{name} {n} <input type="range" min={min} max={max} step={step} value={n} onChange={e=>fn(+e.target.value)}/></label>
 return <div className="rl-builder" style={{display:'flex',flexDirection:'column',flex:1,minHeight:0,color:p.light?'#142d42':'#edf6ff'}}>
 <style>{'.rl-builder .rl-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap;padding:6px;font-size:12px}.rl-builder :is(button,select){background:'+(p.light?'#e0ebf5':'#253c55')+'!important;color:inherit!important;padding:6px 9px;border-radius:7px;cursor:pointer;max-width:100%}.rl-builder input{vertical-align:middle;width:90px}'}</style>
 <div className="rl-row">
 <select aria-label="Alat bangun" value={tool} onChange={e=>{choose(e.target.value);move(false)}}>
 <option value="">Pilih objek</option>
 <optgroup label="Bangun">{Object.entries(structure).map(([k,v])=><option key={k} value={k}>{v}</option>)}</optgroup>
 <optgroup label="Pasang dari rangkaian">{devices.filter(d=>!visible.some(o=>o.id===d.id)).map(d=><option key={d.id} value={d.id}>{label(d)}</option>)}</optgroup>
 <optgroup label="Tambah ke rangkaian">{Object.entries(electronics).map(([k,v])=><option key={k} value={'+'+k}>+ {v}</option>)}</optgroup></select>
 <button onClick={()=>sceneRef.current?.reset()}>Reset kamera</button>
 {(tool||moving)?<><b>Klik titik pada grid</b><button onClick={()=>{choose('');move(false)}}>Batal</button></>:<span>Seret untuk memutar · Gulir untuk zoom</span>}
 </div>
 {error||<div ref={host} style={{flex:1,minHeight:150,overflow:'hidden',cursor:tool||moving?'crosshair':'grab'}}/>}
 <div style={{maxHeight:'34%',overflow:'auto'}}>
 <div className="rl-row"><select aria-label="Objek terpasang" value={obj?.id||''} onChange={e=>{select(e.target.value);move(false);choose('')}}>
 <option value="">Objek ({visible.length})</option>{visible.map(o=><option key={o.id} value={o.id}>{label(o)} ({o.x}, {o.z})</option>)}</select>
 {obj&&<>
 <button onClick={()=>{move(true);choose('')}}>Pindah</button>
 <button onClick={()=>patch({r:(obj.r+1)%4})}>Putar 90°</button>
 {range('Tinggi',obj.y,4,y=>patch({y}),0,.1)}
 <button onClick={()=>{set(visible.filter(o=>o.id!==sel));select('');move(false)}}>{dev?'Lepas dari 3D':'Hapus'}</button>
 </>}</div>
 {dev&&<div className="rl-row"><b>{label(dev)}</b>{dev.status}
 {dev.k==='dht11'&&<>{range('Suhu °C',p.sensors.temp,50,temp=>p.change?.({temp}))}{range('Kelembapan %',p.sensors.humidity??50,100,humidity=>p.change?.({humidity}))}</>}
 {dev.k==='ultrasonic'&&range('Jarak cm',p.sensors.distance,400,distance=>p.change?.({distance}),2)}
 {dev.k==='pot'&&range('Posisi %',dev.value??0,100,v=>p.pot(sel,v))}
 {dev.k==='button'&&<button onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);p.press(sel,true)}} onLostPointerCapture={()=>p.press(sel,false)}>Tahan untuk menekan</button>}
 </div>}
 <div className="rl-row">{saved?'Tata letak lokal per board · Kabel dan program di editor utama':'Tata letak tidak dapat disimpan'}</div>
 </div></div>
}

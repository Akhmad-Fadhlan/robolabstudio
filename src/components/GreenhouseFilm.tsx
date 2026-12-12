import React,{useEffect,useRef,useState} from 'react'
import * as T from 'three'
import {solve} from './labPower'
import {model} from './Lab3D'

const duration=32
const chapters=[
 [0,'Greenhouse DC','Sistem ventilasi otomatis'],
 [4,'Mulai dari lantai','Susun lantai dan jalur perawatan'],
 [8,'Bangun rumah kaca','Pasang tiang, panel kaca, dan pintu'],
 [12,'Siapkan ruang tanam','Bak tanam, pipa irigasi, dan tandon'],
 [16,'Pasang kontrol','Arduino Uno  /  Relay satu kanal  /  Catu daya DC'],
 [20,'Ikuti sudut dinding','Catu (+) → COM    •    NO → Kipas (+)    •    Kipas (−) → Catu (−)'],
 [24,'Uji ventilasi','D4 aktif   /   Kontak NO menutup   /   Kipas berputar'],
 [28,'Greenhouse DC','RoboLab Studio    /    Laboratorium virtual']
] as const
const ease=(x:number)=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
// CPU rasterizer for browsers without WebGL. Reuse the scene, UVs and camera.
function software(){
 const domElement=document.createElement('canvas'),w=1280,h=720
 domElement.width=w;domElement.height=h
 const ctx=domElement.getContext('2d')!,img=ctx.createImageData(w,h),pixels=img.data
 const depth=new Float32Array(w*h),sun=new T.Vector3(4,8,3).normalize()
 let map:Uint8ClampedArray|undefined
 function render(scene:T.Scene,camera:T.Camera){
  pixels.fill(0);depth.fill(Infinity)
  scene.updateMatrixWorld();camera.updateMatrixWorld()
  const view=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  const meshes:T.Mesh[]=[]
  scene.traverseVisible(o=>{if(o instanceof T.Mesh)meshes.push(o)})
  meshes.sort((a,b)=>Number(a.material.transparent)-Number(b.material.transparent))
  for(const mesh of meshes){
   const m=mesh.material as T.MeshStandardMaterial,g=mesh.geometry
   const matrix=new T.Matrix4().multiplyMatrices(view,mesh.matrixWorld)
   const pos=g.attributes.position,uv=g.attributes.uv,idx=g.index
   const end=Math.min(g.drawRange.count,idx?.count??pos.count)
   if(!end)continue
   if(!g.boundingSphere)g.computeBoundingSphere()
   if(g.boundingSphere&&!new T.Frustum().setFromProjectionMatrix(view).intersectsSphere(g.boundingSphere.clone().applyMatrix4(mesh.matrixWorld)))continue
   const normal=new T.Matrix3().getNormalMatrix(mesh.matrixWorld)
   const v=new T.Vector4(),n=new T.Vector3()
   const vertices=new Float64Array(pos.count*4)
   for(let i=0;i<pos.count;i++){
    v.set(pos.getX(i),pos.getY(i),pos.getZ(i),1).applyMatrix4(matrix)
    vertices[i*4]=640+640*v.x/v.w;vertices[i*4+1]=360-360*v.y/v.w
    vertices[i*4+2]=1/v.w
    n.fromBufferAttribute(g.attributes.normal,i).applyNormalMatrix(normal)
    vertices[i*4+3]=.71+.44*Math.max(0,n.dot(sun))+.07*n.y
   }
   if(!map&&m.map?.image?.width){
    const c=document.createElement('canvas');c.width=c.height=512
    const q=c.getContext('2d')!;q.drawImage(m.map.image,0,0,512,512);map=q.getImageData(0,0,512,512).data
   }
   const col=m.color.clone().convertLinearToSRGB()
   const a=vertices
   for(let f=0;f<end;f+=3){
    const i=(idx?idx.getX(f):f)*4,j=(idx?idx.getX(f+1):f+1)*4,k=(idx?idx.getX(f+2):f+2)*4
    if(a[i+2]<=0||a[j+2]<=0||a[k+2]<=0)continue
    const x=a[i],y=a[i+1],dx=a[j]-x,dy=a[j+1]-y,ex=a[k]-x,ey=a[k+1]-y,det=dx*ey-dy*ex
    if(det>=-.0001)continue
    const x0=Math.max(0,Math.ceil(Math.min(x,a[j],a[k]))),x1=Math.min(w-1,Math.floor(Math.max(x,a[j],a[k])))
    const y0=Math.max(0,Math.ceil(Math.min(y,a[j+1],a[k+1]))),y1=Math.min(h-1,Math.floor(Math.max(y,a[j+1],a[k+1])))
    for(let py=y0;py<=y1;py++)for(let px=x0;px<=x1;px++){
     const b=((px-x)*ey-(py-y)*ex)/det,c=((py-y)*dx-(px-x)*dy)/det,d=1-b-c
     if(b<0||c<0||d<0)continue
     const z=1/(a[i+2]*d+a[j+2]*b+a[k+2]*c),p=py*w+px,o=p*4
     if(z>=depth[p])continue
     const lum=d*a[i+3]+b*a[j+3]+c*a[k+3]
     let r=col.r*255,green=col.g*255,blue=col.b*255
     if(m.map&&map){
      const u=uv.getX(i/4)*d+uv.getX(j/4)*b+uv.getX(k/4)*c
      const t=uv.getY(i/4)*d+uv.getY(j/4)*b+uv.getY(k/4)*c
      const offset=(Math.min(511,Math.floor(u*512))+512*Math.min(511,Math.floor((1-t)*512)))*4
      if(!map[offset+3])continue
      r=map[offset];green=map[offset+1];blue=map[offset+2]
     }
     const alpha=m.opacity,old=pixels[o+3]/255*(1-alpha),total=alpha+old
     pixels[o]=(r*lum*alpha+pixels[o]*old)/total
     pixels[o+1]=(green*lum*alpha+pixels[o+1]*old)/total
     pixels[o+2]=(blue*lum*alpha+pixels[o+2]*old)/total
     pixels[o+3]=255*total;depth[p]=z
    }
   }
  }
  ctx.putImageData(img,0,0)
 }
 return {domElement,render,dispose:()=>{},setSize:(_w:number,_h:number)=>{}}
}

function studio(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d')!
 const gl=(()=>{try{return new T.WebGLRenderer({antialias:true,alpha:true})}catch{return software()}})()
 gl.setSize(1280,720)
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,16/9,.01,100)
 const light=new T.DirectionalLight(0xffe8c5,2.35)
 light.position.set(4,8,3)
 scene.add(light,new T.HemisphereLight(0xf4fdff,0x9dc8c0,1.95))
 const tex=new T.TextureLoader().load('./Arduino-Fixed.svg');tex.colorSpace=T.SRGBColorSpace
 const grid=new T.GridHelper(18,36,0x43716f,0x386061)
 grid.position.y=-.07
 scene.add(grid)
 const steps:{o:T.Object3D,t:number,y:number}[]=[]
 function place(k:string,x:number,z:number,t:number,y=0,r=0,size=1){
  const o=model(k,tex);o.position.set(x,y,z);o.rotation.y=r*Math.PI/2;o.scale.setScalar(size)
  if(k==='plant')o.traverse(m=>{if(m instanceof T.Mesh&&m.geometry.type==='SphereGeometry'){m.geometry.dispose();m.geometry=new T.SphereGeometry(.1,10,7)}})
  scene.add(o);steps.push({o,t,y});return o
 }
 for(let x=-2;x<=2;x++)for(let z=-1;z<=1;z++){
  place('floor',x,z,4.1+(x+2)*.48+(z+1)*.14)
  if(!x)place('path',x,z,6.7+.18*z)
  place('roof',x,z,27.7+.23*(x+2)+.12*z)
 }
 for(const s of [-1,1]){
  for(let i=0;i<=5;i++)place('frame',i-2.5,s*1.5,7.8+i*.19)
  for(let z=-1;z<=1;z++)place('glass',s*2.5,z,9+z*.25,0,1)
  for(let x=-2;x<=2;x++)place(s===1&&!x?'door':'glass',x,s*1.5,9.8+(x+2)*.27)
  for(let z=-1;z<=1;z++){
   place('bed',s*1.65,z,12.1+.28*z,0,1)
   place('pipe',s*1.16,z,13.35+.18*z,0,1)
   place('plant',s*1.65,z,14.4+.33*z+.24*s,.25)
  }
 }
 place('tank',-3,0,13.8)
 const board=place('board',1.03,.85+0.75,16.1,1.04,0,.89)
 board.rotation.x=Math.PI/2
 const relay=place('relay',1.98,1.58,16.95,.86)
 place('supply',1.98,1.58,17.6,.23)
 const fan=place('exhaust',2.59,.31,18.15,.68,1)
 const rotor=fan.getObjectByName('rotor')!
 const led=(relay.getObjectByName('state') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material
 const units=['relay','exhaust','supply'].map(k=>({id:k,k,x:0,y:0,z:0,r:0}))
 const cables:{from:string,to:string,via:never[],color:string}[]=[]
 const strands:{m:T.Mesh,t:number,d:number}[]=[]
 function cable(t:number,d:number,from:string,to:string,color:string,points:number[][]){
  cables.push({from,to,via:[],color})
  const pts=points.map(([x,y,z])=>new T.Vector3(x,y,z))
  const path=new T.CurvePath<T.Vector3>()
  for(let i=1;i<pts.length;i++)path.add(new T.LineCurve3(pts[i-1],pts[i]))
  const m=new T.Mesh(new T.TubeGeometry(path,80,.017,6,false),new T.MeshBasicMaterial({color}))
  scene.add(m);strands.push({m,t,d})
 }
 cable(18.65,.5,'board|D4','relay|IN','#2fe6bd',[[1.14,1.28,1.66],[1.14,1.43,1.74],[1.51,1.43,1.74],[1.51,.95,1.74],[1.7,.95,1.74]])
 cable(19,.5,'board|5V','relay|VCC','#ff5044',[[.94,.81,1.66],[.94,.68,1.73],[1.56,.68,1.73],[1.56,1.08,1.73],[1.7,1.08,1.73]])
 cable(19.35,.5,'board|GND','relay|GND','#263345',[[1,.81,1.66],[1,.74,1.75],[1.62,.74,1.75],[1.62,1.21,1.75],[1.7,1.21,1.75]])
 cable(20,.85,'supply|+','relay|COM','#fc513a',[[1.81,.36,1.72],[1.81,.62,1.75],[2.38,.62,1.75],[2.38,1.08,1.75],[2.26,1.08,1.75]])
 cable(20.85,1.45,'relay|NO','exhaust|+','#ffb72b',[[2.26,.95,1.77],[2.46,.95,1.77],[2.46,1.43,1.77],[2.76,1.43,1.77],[2.76,1.43,.85],[2.76,.81,.85],[2.76,.81,.48]])
 cable(22.3,1.45,'exhaust|−','supply|−','#71cfff',[[2.76,.81,.14],[2.76,.53,.14],[2.76,.53,1.72],[2.49,.53,1.72],[2.49,.36,1.72],[2.15,.36,1.72]])
 function frame(t:number){
  const intro=t<4,time=intro?32:t
  for(const {o,t:start,y} of steps){
   const a=ease((time-start)/.66);o.visible=a>0;o.position.y=y+(1-a)*1.7
  }
  strands.forEach(({m,t:start,d})=>m.geometry.setDrawRange(0,36*Math.floor(80*ease((time-start)/d))))
  const powered=solve(units,cables,time>=24?['D4']:[],['5V'],['GND'],['D4']).live.has('exhaust')
  led.color.set(powered?'#2dff81':'#822636')
  const elapsed=intro?t+2:Math.max(0,t-24)
  rotor.rotation.z=powered?-(elapsed-.32*(1-Math.exp(-elapsed/.32)))*6.4:0
  const close=ease((t-15.25)/1.45)*(1-ease((t-26.8)/2.45))
  const corner=ease((t-19.7)/2.9),fanView=ease((t-23.55)/1.6)
  const target=new T.Vector3(0,.55,0).lerp(new T.Vector3(1.52+.59*corner+.47*fanView,1.02,1.62-.56*corner-.74*fanView),close)
  const angle=(intro?1.17-t*.13:.78*Math.cos(t*.18)+.25)*(1-close)+close*(.12+.64*corner+.71*fanView)
  const radius=(intro?9.8-t*.26:9.6+Math.cos(t*.4)*.45)*(1-close)+close*(2.64+1.03*corner-1.65*fanView)
  camera.position.set(Math.sin(angle)*radius,(intro?3.65:4.85+1.2*Math.cos(t*.45))*(1-close)+close*(.46+.39*corner-.57*fanView),Math.cos(angle)*radius).add(target)
  camera.lookAt(target);camera.setViewOffset(1280,720,-45,35,1280,720)
  gl.render(scene,camera)
  const wash=ctx.createRadialGradient(800,240,0,740,320,800)
  wash.addColorStop(0,'#265756');wash.addColorStop(1,'#07191f');ctx.fillStyle=wash;ctx.fillRect(0,0,1280,720)
  if(!(gl instanceof T.WebGLRenderer)){
   ctx.strokeStyle='#40737277';ctx.lineWidth=.8;ctx.beginPath()
   for(let i=-8;i<=8;i+=.5)for(const s of [true,false]){
    const a=new T.Vector3(s?i:-8,-.07,s?-8:i).project(camera)
    const b=new T.Vector3(s?i:8,-.07,s?8:i).project(camera)
    if(a.z<1&&b.z<1){ctx.moveTo(640+640*a.x,360-360*a.y);ctx.lineTo(640+640*b.x,360-360*b.y)}
   }
   ctx.stroke()
  }
  ctx.drawImage(gl.domElement,0,0)
  const shade=ctx.createLinearGradient(0,420,0,720)
  shade.addColorStop(0,'#00151e00');shade.addColorStop(1,'#03151efc');ctx.fillStyle=shade;ctx.fillRect(0,420,1280,300)
  const i=chapters.reduce<number>((n,c,j)=>t>=c[0]?j:n,0)
  const [start,title,sub]=chapters[i]
  ctx.fillStyle='#7bfad2';ctx.font='bold 18px Arial';ctx.fillText('ROBOLAB    /    STUDIO',56,57)
  ctx.fillStyle='#deeeeb';ctx.font='16px monospace';ctx.fillText('LAB   02    /    0'+(i+1)+' — 08',976,57)
  ctx.save();ctx.globalAlpha=ease((t-start+.2)/.55)
  ctx.translate(0,12*(1-ctx.globalAlpha))
  ctx.fillStyle='#7bfad2';ctx.fillRect(58,557,42,4)
  ctx.fillStyle='white';ctx.font='bold 52px Arial';ctx.fillText(title,55,620)
  ctx.font='23px Arial';ctx.fillStyle='#d2e6e4';ctx.fillText(sub,58,662)
  ctx.restore()
  ctx.fillStyle='#63e9bf';ctx.fillRect(0,716,1280*t/duration,4)
  if(t>31||t<.35||Math.abs(t-4)<.32){
   ctx.fillStyle='rgba(4,17,22,'+(t>31?ease(t-31):t<.35?1-ease(t/.35):1-ease(Math.abs(t-4)/.32))+')'
   ctx.fillRect(0,0,1280,720)
  }
 }
 return {frame,dispose:()=>{scene.traverse((m:any)=>{m.geometry?.dispose();m.material?.dispose()});tex.dispose();gl.dispose()}}
}
export default function Film(){
 const ref=useRef<HTMLCanvasElement>(null)
 const [status,set]=useState(''),[playing,play]=useState(false)
 const video=useRef<ReturnType<typeof studio>|null>(null)
 useEffect(()=>{
  try{video.current=studio(ref.current!);video.current.frame(2)}
  catch{set('Aktifkan WebGL untuk menonton.')}
  return ()=>{video.current?.dispose();video.current=null}
 },[])
 useEffect(()=>{
  if(!playing)return
  let id=0,start=performance.now()
  function loop(){let t=(performance.now()-start)/1000
   if(t>=duration){play(false);video.current?.frame(30);return}
   video.current?.frame(t);id=requestAnimationFrame(loop)
  }
  loop();return ()=>cancelAnimationFrame(id)
 },[playing])
 async function exportFrames(){
  play(false);set('Menyiapkan…')
  await new Promise(r=>setTimeout(r,100))
  const frames:Blob[]=[]
  for(let i=0;i<768;i++){
   if(!video.current)return
   video.current.frame(i/24)
   frames.push(await new Promise<Blob>((ok,no)=>ref.current!.toBlob(b=>b?ok(b):no(), 'image/jpeg',.92)))
   if(i%12===0)set('Ekspor '+Math.floor(i/7.68)+'%')
  }
  const url=URL.createObjectURL(new Blob(frames,{type:'application/octet-stream'}))
  const a=document.createElement('a');a.href=url;a.download='Greenhouse-DC-24fps.mjpeg';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000);set('');video.current?.frame(30)
 }
 return <div style={{position:'fixed',inset:0,background:'#041319',display:'grid',alignContent:'center',justifyItems:'center',gap:16}}>
 <canvas ref={ref} width="1280" height="720" style={{width:'min(100vw,150vh)',maxHeight:'85vh',objectFit:'contain'}}/>
 <div style={{color:'white',display:'flex',gap:18,alignItems:'center'}}>
 <button disabled={!!status} style={{background:'#83efce',color:'#082326',padding:'10px 22px',borderRadius:25}} onClick={()=>play(!playing)}>{playing?'Berhenti':'Putar film'}</button>
 <button disabled={!!status} style={{color:'white'}} onClick={()=>exportFrames().catch(()=>set('Ekspor gagal'))}>{status||'Ekspor MJPEG'}</button>
 </div></div>
}

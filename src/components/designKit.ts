import type {Unit} from './labPower'
export type Piece=Unit & {sx?:number,sy?:number,sz?:number,rx?:number,rz?:number,tint?:string,group?:string,locked?:boolean,alias?:string,opacity?:number,vertices?:number[],scultaPipe?:string}
export const shapes:Record<string,string>={
 cube:'Box',cylinder:'Cylinder',ball:'Sphere',cone:'Cone',ring:'Torus',tube:'Tube',hexagon:'Hexagon',wedge:'Wedge',plate:'Pelat berlubang',gear:'Gear',wheel:'Roda',chair:'Kursi',sofa:'Sofa',shelf:'Rak buku',street:'Jalan',tree:'Pohon',pole:'Lampu jalan',belt:'Konveyor',barrier:'Palang parkir'
}
export const scenes=['Kosong','Greenhouse','Smart Home','Smart Classroom','Smart Parking','Smart Garden','Smart Factory','Robot Chassis','Smart Street Light','Hydroponic System','Smart City','Electronic Enclosure','Smart Security','Smart Trash Bin']
export function scene(name:string){
 const parts:Piece[]=[]
 function add(k:string,x:number,z:number,y=0,sx=1,sy=1,sz=1,r=0,tint?:string){
   parts.push({k,x,y,z,sx,sy,sz,r,tint,id:'piece-'+crypto.randomUUID()})
 }
 if(name==='Kosong')return parts
 const garden=name==='Smart Garden',house=name==='Greenhouse',parking=name==='Smart Parking'
 const road=['Smart City','Smart Street Light', 'Smart Security'].includes(name)
 if(name==='Robot Chassis'){
   add('plate',0,0,.13,.8,.4,1.2)
   for(const x of [-.46,.46])for(const z of [-.38,.38])add('wheel',x,z,0,.42,.42,.42)
   add('board',0,0,.21);parts.at(-1)!.id='board'
   return parts
 }
 if(name==='Electronic Enclosure'){
   add('cube',0,0,0,1.2,.04,.9)
   for(const i of [-1,1]){add('cube',i*.58,0,.04,.04,.35,.9);add('cube',0,i*.43,.04,1.12,.35,.04)}
   add('plate',1.45,0,0,1.2,.2,.9)
   return parts
 }
 if(name==='Smart Trash Bin'){
   add('tube',0,0,0,.78,1,.78);add('cylinder',0,0,1,.82,.05,.82)
   add('cabinet',0,-.44,.53,.6,.5,.5);return parts
 }
 add('floor',0,0,0,6.06,1,4.04,0,garden?'#7ca26a':'#c5b69f')
 if(road||parking){
   add('street',0,0,0,6,.5,parking?3:1.7)
   for(const x of [-2.5,0,2.5])add('pole',x,-1.65)
   if(parking||name==='Smart Security'){add('barrier',-2,-1,.04,1,1,1,-1);add('cabinet',-2.5,-1.3)}
   if(parking)for(let i=0;i<5;i++)add('cube',-.9+i*.87,.75,.036,.04,.012,1.4,0,'#ffffff')
   else for(let i=0;i<5;i++)add('tree',-2.4+i*1.2,1.55,0,.8,.8,.8)
   if(name==='Smart City')for(let i=0;i<4;i++)add('cube',-2+i*1.3,-1.35,0,.87,1+i%3,.72,0,'#6588b2')
   return parts
 }
 if(!garden){
   for(let i=0;i<6;i++)add(house?'glass':'wall',i-2.5,-2)
   for(let i=0;i<4;i++)add(house?'glass':'wall',-3,i-1.5,0,1,1,1,1)
   if(house){
     for(let i=0;i<4;i++)add('glass',3,i-1.5,0,1,1,1,1)
     for(let i=0;i<6;i++)add(i===2?'door':'glass',i-2.5,2)
     for(let i=0;i<4;i++)add('roof',0,i-1.5,0,6,1,1)
   }
 }
 if(house||garden||name==='Hydroponic System'){
   for(const x of [-2,-.85,.85])for(const z of [-1,0,1]){
     if(name==='Hydroponic System'){add('rack',x,z);for(const h of [.16,.56,.96,1.36])add('pipe',x,z,h)}
     else {add('bed',x,z);add('plant',x,z,.25,.72,.72,.72)}
   }
   add('tank',2.15,1);add('pump',2,.14);add('exhaust',1.2,-1.88,.65)
   add('relay',2.3,-1.8,.48);add('supply',2.3,-1.8,0)
   parts[parts.length-2].alias='Relay kipas'
   add('board',2.3,-1.1,.02);parts[parts.length-1].id='board'
 }else if(name==='Smart Classroom'){
   for(const x of [-2,0,2])for(const z of [-.9,.25,1.4]){add('bench',x,z);add('chair',x,z+.45,0,.7,.7,.7)}
   add('cube',0,-1.9,.6,2.6,.88,.04,0,'#214e45')
 }else if(name==='Smart Factory'){
   add('belt',0,0,0,2,1,1);add('cabinet',2,0)
   for(const x of [-1.2,0,1.2])add('cube',x,0,.8,.44,.44,.44,0,'#ca915a')
 }else{
   add('sofa',0,-1.25);add('bench',0,0,0,1.3,.62,1)
   add('shelf',-2,-1.7);add('plant',2,-1.5);add('grow',0,-1.87,1.22)
   add('door',2.5,2);add('exhaust',1.5,-1.87,.6)
 }
 return parts
}
export function copies(source:Piece[],axis:'x'|'y'|'z',count:number,step:number,pattern:string){
 const out:Piece[]=[]
 for(let i=1;i<=count;i++){
   const group=source.length>1?crypto.randomUUID():undefined
   const angle=i*Math.PI*2/(count+1)
   for(const part of source){
     const clone={...part,id:'piece-'+crypto.randomUUID(),group,test:false}
     if(pattern==='Lingkaran'){
       clone.x+=step*(Math.cos(angle)-1);clone.z+=step*Math.sin(angle)
     }else if(pattern==='Kisi'){
       const cols=Math.ceil(Math.sqrt(count+1))
       clone.x+=i%cols*step;clone.z+=Math.floor(i/cols)*step
     }else clone[axis]+=step*i
     out.push(clone)
   }
 }
 return out
}

// Boundary faces of the occupied cells in the two boxes' shared coordinate grid.
export function booleanBox(a:Piece,b:Piece,op:string):Piece|undefined{
 const limits=(o:Piece)=>[
  [o.x-(o.sx??1)/2,o.x+(o.sx??1)/2],
  [o.y,o.y+(o.sy??1)],
  [o.z-(o.sz??1)/2,o.z+(o.sz??1)/2]
 ]
 const A=limits(a),B=limits(b)
 const grid=A.map((pair,i)=>Array.from(new Set([...pair,...B[i]])).sort((x,y)=>x-y))
 const inside=(idx:number[])=>{
   if(idx.some((v,i)=>v<0||v>=grid[i].length-1))return false
   const hit=(bounds:number[][])=>idx.every((v,i)=>grid[i][v]>=bounds[i][0]&&grid[i][v+1]<=bounds[i][1])
   return op==='Potong'?hit(A)&&!hit(B):op==='Irisan'?hit(A)&&hit(B):hit(A)||hit(B)
 }
 const vertices:number[]=[]
 for(let x=0;x<grid[0].length-1;x++)for(let y=0;y<grid[1].length-1;y++)for(let z=0;z<grid[2].length-1;z++){
   const idx=[x,y,z]
   if(!inside(idx))continue
   for(let d=0;d<3;d++)for(const sign of [-1,1]){
     const adjacent=[...idx];adjacent[d]+=sign
     if(inside(adjacent))continue
     for(const n of sign===1?[0,1,3,0,3,2]:[0,3,1,0,2,3]){
       const v=[...idx]
       v[d]+=sign===1?1:0;v[(d+1)%3]+=n&1;v[(d+2)%3]+=(n>>1)&1
       vertices.push(...v.map((i,k)=>grid[k][i]))
     }
   }
 }
 if(!vertices.length)return
 const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity]
 vertices.forEach((v,i)=>{const d=i%3;low[d]=Math.min(low[d],v);high[d]=Math.max(high[d],v)})
 const center=[(high[0]+low[0])/2,low[1],(high[2]+low[2])/2]
 return {id:'piece-'+crypto.randomUUID(),k:'customMesh',alias:op,x:center[0],y:center[1],z:center[2],r:0,
   tint:a.tint,vertices:vertices.map((v,i)=>v-center[i%3])}
}

export function climate(temp:number,humidity:number,fan:boolean,pump:boolean,light:boolean){
 const bound=(n:number,min:number,max:number)=>Math.round(10*Math.min(max,Math.max(min,n)))/10
 return {temp:bound(temp+(light?.2:0)-(fan?.35:0)+(28-temp)*.02,0,50),
 humidity:bound(humidity+(pump?.7:0)-(fan?.2:0)+(60-humidity)*.01,0,100)}
}

export function wireExample(items:Piece[],signals:string[],power:string[],ground:string[]){
 const relay=items.find(o=>o.k==='relay'),supply=items.find(o=>o.k==='supply'),fan=items.find(o=>o.k==='exhaust')
 if(!relay||!supply||!fan)return []
 const lead=(a:Piece,pin:string,b:Piece,other:string,color:string)=>({from:a.id+'|'+pin,to:b.id+'|'+other,color,via:[]})
 const cables=[lead(supply,'+',relay,'COM','#ef4444'),lead(relay,'NO',fan,'+','#f97316'),lead(fan,'−',supply,'−','#64748b')]
 const board=items.find(o=>o.k==='board')
 const pin=signals.find(v=>/^(D?5|P1|GPIO5)$/i.test(v))||signals[0]
 if(board&&pin&&power.length&&ground.length)cables.push(lead(relay,'IN',board,pin,'#14b8a6'),lead(relay,'VCC',board,power[0],'#ef4444'),lead(relay,'GND',board,ground[0],'#64748b'))
 return cables
}

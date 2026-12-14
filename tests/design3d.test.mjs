import assert from 'node:assert/strict'
import {shapes,scene,scenes,copies,booleanBox,climate} from '../src/components/designKit.ts'
for(const name of scenes){
 const list=scene(name)
 assert.equal(new Set(list.map(o=>o.id)).size,list.length)
 assert(list.every(o=>[o.x,o.y,o.z,o.r,o.sx,o.sy,o.sz].every(Number.isFinite)))
 assert.equal(name==='Kosong',list.length===0)
 assert.deepEqual(JSON.parse(JSON.stringify(list)).map(o=>o.id),list.map(o=>o.id))
}
const cube={id:'a',k:'cube',x:0,y:0,z:0,r:0}
for(let pattern of ['Linear','Lingkaran','Kisi']){
 const c=copies([cube],'z',8,1,pattern)
 assert.equal(new Set(c.map(o=>[o.x,o.z].join())).size,8)
}
function volume(obj){
 if(!obj)return 0
 const v=obj.vertices
 let s=0
 for(let i=0;i<v.length;i+=9){
 const [a,b,c,d,e,f,g,h,k]=v.slice(i,i+9)
 s+=(a*(e*k-f*h)+b*(f*g-d*k)+c*(d*h-e*g))/6
 }
 return s
}
for(const x of [-1.4,-.5,0,.2,1,1.1]){
 const other={...cube,x}
 const overlap=Math.max(0,1-Math.abs(x))
 for(const [op,expected] of [['Irisan',overlap],['Gabung',2-overlap],['Potong',1-overlap]]){
  assert(Math.abs(volume(booleanBox(cube,other,op))-expected)<1e-6)
 }
}
assert(Math.abs(volume(booleanBox(cube,{...cube,sx:.5,sz:.5},'Potong'))-.75)<1e-6)
assert(climate(30,50,true,true,false).temp<30)
assert(climate(30,50,true,true,false).humidity>50)
console.log(scenes.length,'templates',Object.keys(shapes).length,'shapes; arrays, volumes and climate passed')
import {wireExample} from '../src/components/designKit.ts'
import {solve} from '../src/components/labPower.ts'
const parts=scene('Greenhouse')
const wires=wireExample(parts,['D5'],['3V'],['GND'])
assert.equal(wires.length,6)
for(const status of [true,false]){
 const res=solve(parts,wires,status?['D5']:[],['3V'],['GND'],['D5'],true)
 assert.equal(res.short,false)
 assert.equal(res.live.has(parts.find(p=>p.k==='exhaust').id),status)
}
console.log('relay/fan on and off passed')

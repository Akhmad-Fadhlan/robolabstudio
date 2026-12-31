// Run from repo root after compiling Billing.tsx with esbuild --jsx=transform --format=cjs --outfile=Billing.cjs
const assert=require('node:assert/strict'),fs=require('node:fs')
let cursor=0,state=[],api=[]
const mod={}
const react={useState(v){const i=cursor++;return [state[i]??v,next=>state[i]=typeof next==='function'?next(state[i]):next]},useEffect(){},useRef(){return {current:{showModal(){}}}},createElement(tag,props,...children){return {tag,props,children:children.flat()}}}
const supabase={rpc:async(name,{op})=>{
 assert.equal(name,'rl_billing_v1');api.push(op)
 return {data:({status:{plan:'School',root:true,owner:true,seats:2},stats:{events:[],classes:2,users:3},members:[],invoices:[{id:'a',issued:'2026-12-31',plan:'Workshop',amount:1500000,school:'',email:'example@example.com'}]})[op]}
}}
new Function('require','module','React',fs.readFileSync('Billing.cjs','utf8'))(n=>n==='react'?react:{supabase},mod,react)
function render(){cursor=0;let el=[];function walk(x){if(x&&x.children){el.push(x);x.children.forEach(walk)}}walk(mod.exports.default());return el}
const ui=render()
assert(!ui.some(x=>x.children.includes('Buat invoice')))
ui.find(x=>x.tag==='button').props.onClick()
setImmediate(()=>{
 const result=render()
 for(let label of ['Buat invoice','Tambahkan','Konfirmasi lunas','Unduh invoice'])assert(result.some(x=>x.children.includes(label)))
 assert.deepEqual(api,['status','invoices','members','stats'])
 console.log('Billing menu and read actions OK')
})

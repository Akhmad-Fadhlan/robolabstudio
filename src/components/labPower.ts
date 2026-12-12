export type Point={x:number,y:number,z:number}
export type Unit=Point & {id:string,k:string,r:number,low?:boolean,test?:boolean}
export type Cable={from:string,to:string,via:Point[],color:string}
export const equipment:Record<string,string>={relay:'Relay 1 kanal',exhaust:'Kipas exhaust DC',pump:'Pompa air DC',grow:'Lampu tanam',valve:'Katup solenoid',supply:'Catu daya DC'}
export const terminals=(k:string)=>k==='relay'?['IN','VCC','GND','COM','NO','NC']:equipment[k]?['+','−']:[]
export const contact=(id:string,pin:string)=>id+'|'+pin
export function solve(units:Unit[],wires:Cable[],high:string[],power:string[],ground:string[],signals:string[],running=true){
 const adj=new Map<string,Set<string>>()
 function join(a:string,b:string){
  for(const [s,t] of [[a,b],[b,a]]){
   if(!adj.has(s))adj.set(s,new Set())
   adj.get(s)!.add(t)
  }
 }
 for(const w of wires)join(w.from,w.to)
 const reaches=(start:string,end:string)=>{
  const seen=new Set([start])
  for(const pin of seen){
   if(pin===end)return true
   adj.get(pin)?.forEach(next=>seen.add(next))
  }
  return false
 }
 const live=new Set<string>(),ready=new Set<string>()
 for(const u of units.filter(o=>o.k==='relay')){
  const at=(p:string)=>contact(u.id,p)
  const input=(p:string,list:string[])=>list.find(b=>reaches(at(p),contact('board',b)))
  const sig=input('IN',signals)
  const valid=!!sig&&!!input('VCC',power)&&!!input('GND',ground)
  if(valid)ready.add(u.id)
  const on=u.test||(running&&valid&&high.includes(sig!)!==!!u.low)
  if(on)live.add(u.id)
  join(at('COM'),at(on?'NO':'NC'))
 }
 const supplies=units.filter(o=>o.k==='supply')
 const short=supplies.some(s=>reaches(contact(s.id,'+'),contact(s.id,'−')))
 if(!short)for(const u of units.filter(o=>equipment[o.k]&&!['relay','supply'].includes(o.k))){
  if(supplies.some(s=>['+','−'].every(pin=>reaches(contact(u.id,pin),contact(s.id,pin)))))live.add(u.id)
 }
 return {live,ready,short}
}

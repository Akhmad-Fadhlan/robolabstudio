import {useRef,useState,useEffect} from 'react'
import {CreditCard} from 'lucide-react'
import {supabase} from '../services/supabaseClient'
import './Billing.css'

type Access={root:boolean,owner:boolean,plan:string,expires:string|null,school:string,seats:number}
type Bill={id:string,email:string,school:string,amount:number,plan:string,seats:number,issued:string,paid:string|null,cancelled:string|null,expires:string|null}
type Seat={id:string,email:string,kind:string,classes:number}
type Stats={users:number,classes:number,events:{action:string,stamp:string,subject:string,actor:string}[]}
const plans=['Student Pro','Teacher Pro','School','School Premium','Workshop']
const money=(n:number)=>'Rp'+n.toLocaleString('id-ID')
const date=(t:string)=>new Date(t).toLocaleDateString('id-ID',{dateStyle:'medium'})
export async function billing(op:string,args:Record<string,unknown>={}){
 const {data,error}=await supabase.rpc('rl_billing_v1',{op,args})
 if(error)throw Error(error.code==='P0001'?error.message:error.code==='23505'?'Referensi atau anggota sudah terdaftar.':'Tidak dapat mengakses layanan lisensi. Cek login dan jaringan.')
 return data
}
export default function Billing(){
 const ref=useRef<HTMLDialogElement>(null)
 const [access,setAccess]=useState<Access>()
 const [bills,setBills]=useState<Bill[]>([])
 const [stats,setStats]=useState<Stats>()
 const [members,setMembers]=useState<Seat[]>([])
 const [plan,setPlan]=useState(plans[0])
 const [query,setQuery]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [detail,setDetail]=useState('')
 const school=plan.startsWith('School')
 const paid=bills.filter(x=>x.paid)
 const due=access?.expires?Math.ceil((Date.parse(access.expires)-Date.now())/86400000):null
 useEffect(()=>{billing('status').then(setAccess).catch(()=>{})},[])
 async function refresh(){
   const a:Access=await billing('status')
   setAccess(a)
   const [list,team,summary]=await Promise.all([billing('invoices'),a.owner?billing('members'):[],a.root?billing('stats'):null])
   setBills(list);setMembers(team);setStats(summary)
 }
 async function doAction(op='',args:Record<string,unknown>={},form?:HTMLFormElement){
   if(busy)return
   setBusy(true);setMessage('')
   let saved=false
   try{
     if(op){
       const id=await billing(op,args)
       saved=true
       if(op==='issue'){setDetail(id);setQuery('')}
       form?.reset()
       window.dispatchEvent(new Event('rl-license'))
     }
     await refresh()
     if(saved)setMessage('Perubahan tersimpan.')
   }catch(e){setMessage(saved?'Tersimpan. Muat ulang untuk melihat hasil.':String(e))}
   finally{setBusy(false)}
 }
 return <>
 <button onClick={()=>{ref.current?.showModal();void doAction()}}><CreditCard/>{access?.root?'Superadmin':access?.owner?'Admin sekolah':'Lisensi'}{due!==null&&due<=7?' · '+due+' hari':''}</button>
 <dialog ref={ref} className="rb-panel" aria-label="Lisensi RoboLab">
  <div className="hw-row"><h2>{access?.root?'Superadmin':access?.owner?'Admin sekolah':'Lisensi saya'}</h2>
  <div><button disabled={busy} onClick={()=>doAction()}>Muat ulang</button> <button onClick={()=>ref.current?.close()} aria-label="Tutup">✕</button></div></div>
  <div role="status">{busy?'Memuat…':message}</div>
  <fieldset disabled={busy}>
  {access&&<p><strong>{access.plan}</strong> {access.school} {access.expires&&' · Aktif sampai '+date(access.expires)} {due!==null&&due<=7&&' · Ajukan perpanjangan melalui Paket & pelatihan.'}</p>}
  {access?.root&&stats&&<>
   <div className="rb-stats">{[['Akun',stats.users],['Kelas aktif',stats.classes],['Pembayaran',paid.length],['Total diterima',money(paid.reduce((sum,x)=>sum+x.amount,0))]].map(([name,n])=><div key={name}>{name}<strong>{n}</strong></div>)}</div>
   <details><summary>Buat invoice</summary>
   <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;const values=Object.fromEntries(new FormData(f));if(confirm('Terbitkan invoice '+plan+' untuk '+values.email+'?'))void doAction('issue',{...values,plan},f)}}>
    <label>Email akun penerima<input type="email" name="email" required/></label>
    <label>Paket<select value={plan} onChange={e=>setPlan(e.target.value)}>{plans.map(p=><option key={p}>{p}</option>)}</select></label>
    {school&&<><label>Nama sekolah<input name="school" maxLength={100} required/></label><label>Kuota anggota di luar admin<input name="seats" type="number" min={1} max={5000} required/></label></>}
    <button>Terbitkan invoice</button>
   </form></details>
   <details><summary>Aktivitas terakhir</summary>{stats.events.map((v,i)=><p key={i}>{new Date(v.stamp).toLocaleString('id-ID')} · {v.action} · {v.actor.slice(0,8)} → {v.subject.slice(0,8)}</p>)}</details>
  </>}
  {access?.owner&&<details open><summary>Tim sekolah · {members.length}/{access.seats}</summary>
   <form onSubmit={e=>{e.preventDefault();const f=e.currentTarget;void doAction('add',Object.fromEntries(new FormData(f)),f)}}>
    <label>Email akun RoboLab<input name="email" type="email" required/></label>
    <label>Peran<select name="kind"><option>Guru</option><option>Siswa</option></select></label>
    <button disabled={members.length>=access.seats}>Tambahkan</button>
   </form>
   {members.map(m=><div key={m.id} className="hw-row"><span>{m.email} · {m.kind}{m.kind==='Guru'?' · '+m.classes+' kelas aktif':''}</span><button onClick={()=>confirm('Lepas lisensi '+m.email+'? Proyek tetap tersimpan.')&&doAction('remove',{id:m.id})}>Lepas</button></div>)}
  </details>}
  <h3>Invoice</h3>
  {access?.root&&<label>Cari<input type="search" placeholder="Email, sekolah, paket, nomor" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
  {!bills.length&&!busy&&<p>Belum ada invoice. Untuk meminta penawaran, pilih Paket & pelatihan di Beranda.</p>}
  {bills.filter(b=>[b.id,b.school,b.email,b.plan].join(' ').toLowerCase().includes(query.toLowerCase())).map(b=>{
   const state=b.paid?'Lunas':b.cancelled?'Dibatalkan':'Menunggu pembayaran'
   const text=['RoboLab Studio · Invoice '+b.id,date(b.issued),b.email,b.school,b.plan+(b.school?' · '+b.seats+' anggota':''),money(b.amount),state,b.paid?'Diterima '+date(b.paid):'',b.expires?'Masa aktif hingga '+date(b.expires):''].filter(Boolean).join('\n')
   return <details key={b.id} open={detail===b.id} onToggle={e=>{if(e.currentTarget.open)setDetail(b.id);else setDetail(x=>x===b.id?'':x)}}>
    <summary>{b.plan} · {money(b.amount)} · {state} · {b.school||b.email} · {date(b.issued)}</summary>
    <pre>{text}</pre>
    <button onClick={()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));a.download='Invoice-'+b.id+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)}}>Unduh invoice</button>
    {access?.root&&!b.paid&&!b.cancelled&&<form onSubmit={e=>{
     e.preventDefault();const f=e.currentTarget
     if(confirm('Konfirmasi dana '+money(b.amount)+' dari '+b.email+' sudah masuk? Status lunas tidak dapat dibatalkan melalui panel.'))void doAction('pay',{id:b.id,receipt:new FormData(f).get('receipt')},f)
    }}><label>Referensi transfer yang sudah dicek<input name="receipt" required minLength={4} maxLength={100}/></label>
    <button>Konfirmasi lunas</button><button type="button" onClick={()=>confirm('Batalkan invoice ini?')&&doAction('cancel',{id:b.id})}>Batalkan invoice</button></form>}
   </details>
  })}
  </fieldset>
 </dialog></>
}

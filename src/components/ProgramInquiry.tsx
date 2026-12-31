import { useRef, useState } from 'react'
import { GraduationCap, X, Mail, Copy } from 'lucide-react'
import './ProgramInquiry.css'

const contact = 'hamilulquranizayn@gmail.com'
const offers = [
  ['Workshop', 'Rp1.500.000', 'per sekolah', 'per school', 'Daring 2 jam untuk maksimal 10 guru, modul lampu otomatis, rubrik, dan 7 hari tanya jawab. Tanpa kit fisik.', 'Two hours online for up to 10 teachers, automatic lighting lesson, rubric and seven days of Q&A. Hardware excluded.'],
  ['School', 'Rp3.500.000', 'per tahun', 'per year', 'Diskusikan kebutuhan kelas, jumlah akun, dan materi untuk satu sekolah.', 'Discuss classroom needs, account counts and materials for one school.'],
  ['School Premium', 'Rp7.500.000', 'per tahun', 'per year', 'Rencanakan program sekolah dan pendampingan pengajar.', 'Plan a school program with teacher mentoring.'],
  ['Student Pro', 'Rp19.000', 'per bulan', 'per month', 'Sampaikan minat untuk proyek dan latihan lanjutan.', 'Register interest in advanced projects and exercises.'],
  ['Teacher Pro', 'Rp49.000', 'per bulan', 'per month', 'Sampaikan minat untuk modul dan bahan ajar tambahan.', 'Register interest in extra lessons and teaching resources.']
] as const

export function draftOffer(index:number, id:boolean, school:string, count:string, note:string) {
  const [name, price, period, enPeriod] = offers[index]
  const subject = 'RoboLab Studio — '+(id?'Permintaan penawaran':'Quote request')+' / '+name
  const body = [
    id?'Halo tim RoboLab Studio,':'Hello RoboLab Studio,',
    id?'Saya ingin meminta penawaran dan konfirmasi ketersediaan.':'Please confirm availability and send a quote.',
    name+' · '+price+' '+(id?period:enPeriod),
    school.trim() && (id?'Institusi: ':'Institution: ')+school.trim(),
    count && (id?'Jumlah peserta: ':'Participants: ')+count,
    note.trim(),
    id?'Terima kasih.':'Thank you.'
  ].filter(Boolean).join('\n')
  return { subject, body, url:'mailto:'+contact+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body) }
}

export default function ProgramInquiry({id}:{id:boolean}) {
  const t=(a:string,b:string)=>id?a:b
  const ref=useRef<HTMLDialogElement>(null)
  const [index,select]=useState(0)
  const [school,setSchool]=useState('')
  const [count,setCount]=useState('')
  const [note,setNote]=useState('')
  const [status,setStatus]=useState('')
  const offer=offers[index]
  const draft=draftOffer(index,id,index<3?school:"",index<3?count:"",note)
  const group=index<3
  const valid=(!count || (/^[1-9]\d{0,3}$/.test(count) && (index!==0 || Number(count)<=10)))
  const preview=contact+'\n'+draft.subject+'\n\n'+draft.body
  async function copy(){
    try { await navigator.clipboard.writeText(preview); setStatus(t('Draf disalin.','Draft copied.')) }
    catch { ref.current?.querySelector('textarea[readonly]')?.scrollIntoView(); setStatus(t('Salin teks pratinjau secara manual.','Copy the preview manually.')) }
  }
  return <>
    <button type="button" onClick={()=>ref.current?.showModal()}><GraduationCap/>{t('Paket & pelatihan','Plans & training')}</button>
    <dialog className="rl-offer" ref={ref} aria-labelledby="offer-title" onClose={()=>{setSchool('');setCount('');setNote('');setStatus('');select(0)}}>
      <div className="hw-row"><h2 id="offer-title">{t('Paket & pelatihan','Plans & training')}</h2><button type="button" aria-label={t('Tutup','Close')} onClick={()=>ref.current?.close()}><X/></button></div>
      <p>{t('Editor dasar gratis. Harga berikut adalah indikasi. Ketersediaan dan cakupan dikonfirmasi melalui email.','Basic editing is free. Prices are indicative. Availability and scope are confirmed by email.')}</p>
      <div className="rl-rates">{offers.map(([name,price,period,enPeriod],i)=>
        <button type="button" key={name} aria-pressed={index===i} onClick={()=>{select(i);setCount('');setStatus('')}}>
          <strong>{name}</strong><span>{price} {id?period:enPeriod}</span>
        </button>)}</div>
      <p>{offer[id?4:5]}</p>
      <div className="rl-fields" onChange={()=>setStatus('')}>
        {group&&<><label>{t('Sekolah (opsional)','School (optional)')}<input maxLength={80} value={school} onChange={e=>setSchool(e.target.value)}/></label>
        <label>{t('Peserta (opsional)','Participants (optional)')}<input inputMode="numeric" maxLength={4} value={count} aria-invalid={!valid} onChange={e=>setCount(e.target.value)}/></label></>}
        <label>{t('Kebutuhan atau jadwal demo (opsional)','Requirements or demo dates (optional)')}<textarea maxLength={250} rows={2} value={note} onChange={e=>setNote(e.target.value)} placeholder={t('Hindari data pribadi siswa.','Do not include student details.')}/></label>
      </div>
      {!valid&&<p role="alert">{t('Masukkan jumlah peserta 1–','Enter a participant count of 1–')}{index===0?10:9999}.</p>}
      <details><summary>{t('Pratinjau email','Preview email')}</summary><textarea readOnly rows={7} aria-label="Email" onFocus={e=>e.target.select()} value={preview}/></details>
      <p>{contact} · {t('Kirim sendiri dari aplikasi email. Tidak ada tagihan atau aktivasi otomatis.','Send from your email app. No automatic charges or activation.')}</p>
      <div className="hw-tools">
        <button type="button" className="rl-contact" disabled={!valid} onClick={()=>{window.location.href=draft.url}}><Mail/>{t('Buka email','Open email')}</button>
        <button type="button" disabled={!valid} onClick={()=>{ref.current?.querySelector('details')?.setAttribute('open','');void copy()}}><Copy/>{t('Salin draf','Copy draft')}</button>
      </div>
      <small role="status">{status}</small>
    </dialog>
  </>
}

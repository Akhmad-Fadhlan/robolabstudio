import {useState,useEffect,useRef} from 'react'
import {supabase} from '../services/supabaseClient'
import {download,grades,project,rubric,type Project,type Data,type Task,type Work} from './classroomCore'
import './Classroom.css'

type Room={id:string,title:string,teacher:boolean,archived:boolean}
type Props={user:string,close:()=>void,restore:(p:Project,title:string)=>void,current:Project,dark:boolean}
async function api(op:string,args:Record<string,unknown>={}){
  const {data,error}=await supabase.rpc('rl_classroom_v1',{op,args})
  if(error)throw Error(error.code==='P0001'?error.message:'Classroom belum tersambung. Periksa sesi, jaringan atau migrasi Supabase RoboLab.')
  return data
}
function share(p:Project){
  const v=project(p)
  if(!confirm('Seluruh berkas dan blok proyek akan dibagikan. Periksa dan hapus token Blynk, kata sandi Wi-Fi, serta data pribadi sebelum melanjutkan.\n\n'+Object.keys(v.files).join('\n')))throw Error('Pengiriman dibatalkan.')
  return v
}
export default function Classroom({user,close,current,restore,dark}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const [rooms,setRooms]=useState<Room[]>([])
  const [room,setRoom]=useState(()=>sessionStorage.getItem('rl-room-'+user)||'')
  const [data,setData]=useState<Data>()
  const [busy,setBusy]=useState(false)
  const [msg,setMsg]=useState('')
  const [tab,setTab]=useState('Tugas')
  const [task,setTask]=useState(()=>sessionStorage.getItem('rl-task-'+user)||'')
  const [review,setReview]=useState('')
  const [preview,setPreview]=useState<Project>()
  const [ready,setReady]=useState(false)
  useEffect(()=>{sessionStorage.setItem('rl-room-'+user,room);sessionStorage.setItem('rl-task-'+user,task)},[room,task,user])
  const selected=rooms.find(x=>x.id===room)
  const assignment=data?.tasks.find(x=>x.id===task)
  const entries=data?.work.filter(x=>x.task===task)||[]
  const work=entries.find(x=>x.id===review)
  const teacher=data?.teacher
  const active=data&&!data.archived
  const rows=data?[['Nama',...data.tasks.map(t=>t.title),'Rata-rata'],...grades(data)]:[]
  async function run(fn:()=>Promise<void>){
    if(busy)return
    setBusy(true);setMsg('')
    try{await fn()}catch(e){setMsg(e instanceof Error?e.message:'Gagal memuat kelas.')}finally{setBusy(false)}
  }
  async function refresh(id=room){
    const list:Room[]=await api('list')
    setRooms(list);setReady(true)
    const next=list.find(x=>x.id===id)?.id||list[0]?.id||''
    if(next!==room){setData(undefined);setTask('');setTab('Tugas');setReview('')}
    setPreview(undefined);setRoom(next)
    if(next)setData(await api('read',{room:next}))
  }
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    void run(async()=>{
      const {data:session}=await supabase.auth.getSession()
      if(!user||session.session?.user.id!==user)throw Error('Masuk dengan akun RoboLab untuk menggunakan Classroom.')
      await refresh()
    })
    return ()=>el.close()
  },[])
  function mutate(op:string,args:Record<string,unknown>={}){
    return run(async()=>{
      const result=await api(op,{room,...args})
      await refresh(typeof result==='string'?result:room)
      setReview('');setPreview(undefined);setMsg('Perubahan tersimpan.')
      if(op==='assign'){setTab('Tugas');setTask('')}
    })
  }
  function choose(t:Task){setTask(t.id);setReview('');setPreview(undefined);setTab('Tugas')}
  function open(p:Project,name:string){
    try{
      if(confirm('Buka salinan di editor? Proyek saat ini akan dicadangkan. Periksa kode sebelum menjalankan atau mengunggah ke perangkat.')){
        restore(project(p),name);close()
      }
    }catch(e){setMsg(String(e))}
  }
  function inspect(w:Work){void run(async()=>{setReview(w.id);setPreview(undefined);setPreview(project(await api('open',{room,submission:w.id})))})}
  const names=(id:string)=>data?.students.find(s=>s.student===id)?.display_name||'Siswa'
  return <dialog ref={dialog} className="rl-class" data-dark={dark} onCancel={e=>{e.preventDefault();if(!busy)close()}} aria-label="RoboLab Classroom">
    <header><strong>RoboLab Classroom</strong><button disabled={busy} onClick={()=>run(()=>refresh())}>Muat ulang</button><button aria-label="Tutup" disabled={busy} onClick={close}>✕</button></header>
    <div role="status">{busy?'Memuat…':msg}</div>
    <fieldset disabled={busy}>
    <aside><h3>Kelas saya</h3>{rooms.map(r=><button key={r.id} aria-pressed={room===r.id} onClick={()=>run(()=>refresh(r.id))}>{r.title}<small>{r.teacher?'Guru':'Siswa'}{r.archived?' · Arsip':''}</small></button>)}
    {ready&&<>
    <details><summary>＋ Buat kelas</summary><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void mutate('create',{title:f.get('title')})}}>
      <label>Nama kelas<input name="title" required maxLength={80} placeholder="8A · Robotika"/></label><button>Buat sebagai guru</button></form></details>
    <details><summary>Gabung kelas</summary><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void mutate('join',{invite:f.get('invite'),name:f.get('name')})}}>
      <label>Kode undangan<input name="invite" required autoComplete="off"/></label><label>Nama untuk guru<input name="name" required maxLength={60}/></label><button>Gabung sebagai siswa</button></form></details></>}
    </aside>
    <section key={room}>{!data?<p>{ready?'Buat kelas pertama atau masukkan kode dari guru.':'Menunggu koneksi ke Classroom.'}</p>:<>
    <h2>{selected?.title}</h2><div className="rc-line">{[data.teacher?'Guru':'Siswa',data.tasks.length+' tugas',data.teacher?data.students.length+' siswa':'',data.archived?'Diarsipkan':''].filter(Boolean).join(' · ')}</div>
    <div className="rc-line">{['Tugas','Nilai',...(teacher?['Anggota',...(active?['＋ Tugas']:[])]:[])].map(x=><button key={x} aria-pressed={tab===x} onClick={()=>{setTab(x);setTask('');setPreview(undefined);setReview('')}}>{x}</button>)}</div>
    {tab==='Anggota'&&teacher&&<>
      {active&&<><label>Kode khusus siswa<input value={data.invite} readOnly onFocus={e=>e.target.select()}/></label>
      <button onClick={()=>run(async()=>{await navigator.clipboard.writeText(data.invite);setMsg('Kode disalin.')})}>Salin kode</button>
      <button onClick={()=>confirm('Nonaktifkan kode lama?')&&mutate('rotate')}>Ganti kode</button></>}
      <button onClick={()=>confirm('Ubah status arsip kelas?')&&mutate('archive')}>{active?'Arsipkan':'Aktifkan kembali'}</button>
      {data.students.map(s=><p key={s.student}>{s.display_name} · {s.student.slice(0,6)}</p>)}</>}
    {tab==='＋ Tugas'&&teacher&&active&&<form onSubmit={e=>{
      e.preventDefault();const f=new FormData(e.currentTarget)
      try{void mutate('assign',{title:f.get('title'),instructions:f.get('instructions'),due:new Date(String(f.get('due'))).toISOString(),versions:Number(f.get('versions')),rubric:rubric(String(f.get('rubric'))),project:f.has('starter')?share(current):null})}catch(err){setMsg(String(err))}
    }}>
      <label>Judul tugas<input name="title" required maxLength={120}/></label>
      <label>Instruksi<textarea name="instructions" required rows={4} maxLength={5000}/></label>
      <label>Tenggat · waktu lokal<input type="datetime-local" name="due" required/></label>
      <label>Maksimal pengumpulan termasuk revisi<input type="number" min={1} max={10} name="versions" defaultValue={3} required/></label>
      <label>Rubrik · satu kriteria per baris, total 100<textarea rows={4} name="rubric" required defaultValue={'Fungsi: 50\nLogika: 30\nPenjelasan: 20'}/></label>
      <small>Untuk penilaian manual, gunakan satu baris Nilai: 100.</small>
      <label><input type="checkbox" name="starter"/> Sertakan salinan editor · {current.activeFile} · {current.board}</label>
      <button>Terbitkan tugas</button></form>}
    {tab==='Nilai'&&<><p>Nilai terbit dari versi terbaru. Tanda — tidak dihitung dalam rata-rata.</p>
      <button onClick={()=>run(()=>download(rows))}>Unduh Excel</button>
      <div className="rc-table"><table><tbody>{rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table></div></>}
    {tab==='Tugas'&&!assignment&&<>{!data.tasks.length&&<p>Belum ada tugas.</p>}{data.tasks.map(t=>{
      const sent=data.work.filter(w=>w.task===t.id)
      return <button className="rc-card" key={t.id} onClick={()=>choose(t)}><strong>{t.title}</strong><small>{new Date(t.due).toLocaleString('id-ID')} · {teacher?new Set(sent.map(x=>x.student)).size+'/'+data.students.length+' mengumpulkan':sent.length?'Sudah dikumpulkan':'Belum dikumpulkan'}</small></button>
    })}</>}
    {tab==='Tugas'&&assignment&&<>
      <button onClick={()=>{setTask('');setPreview(undefined)}}>← Semua tugas</button>
      <h3>{assignment.title}</h3><small>Tenggat {new Date(assignment.due).toLocaleString('id-ID')} · Maks. {assignment.max_versions} versi</small>
      <p style={{whiteSpace:'pre-wrap'}}>{assignment.instructions}</p>
      <p>{assignment.rubric.map(r=>r.label+' ('+r.max+')').join(' · ')}</p>
      {assignment.hasStarter&&<button onClick={()=>run(async()=>open(await api('starter',{room,task}),assignment.title))}>Buka proyek awal</button>}
      {!teacher&&active&&<><p>Kerjakan di editor, lalu kembali ke Classroom untuk mengirim salinan. Berkas aktif: {current.activeFile} · {current.board}</p>
        <button disabled={entries.length>=assignment.max_versions||Date.now()>Date.parse(assignment.due)} onClick={()=>{
          try{void mutate('submit',{task,version:entries.length+1,project:share(current)})}catch(e){setMsg(String(e))}
        }}>Kumpulkan proyek editor</button></>}
      <h3>Riwayat pengumpulan</h3>
      {entries.map(w=><button key={w.id} className="rc-card" aria-pressed={review===w.id} onClick={()=>inspect(w)}>{names(w.student)} · v{w.version} · {new Date(w.sent).toLocaleString('id-ID')}<small>{w.grade?w.grade.total+'/100 · '+(w.grade.published?'Terbit':'Draf'):'Belum dinilai'}</small></button>)}
      {work&&preview&&<article key={work.id}>
        <h3>{names(work.student)} · v{work.version}</h3>
        <button onClick={()=>open(preview,assignment.title)}>Buka salinan di editor</button>
        {Object.entries(preview.files).map(([name,code])=><details key={name}><summary>{name}</summary><pre>{code}</pre></details>)}
        {teacher&&active?<form onSubmit={e=>{
          e.preventDefault();const f=new FormData(e.currentTarget)
          void mutate('grade',{submission:work.id,scores:assignment.rubric.map((_,i)=>Number(f.get('score'+i))),feedback:f.get('feedback'),published:f.has('publish')})
        }}>
          {assignment.rubric.map((r,i)=><label key={i}>{r.label} / {r.max}<input type="number" required name={'score'+i} min={0} max={r.max} defaultValue={work.grade?.scores[i]}/></label>)}
          <label>Umpan balik<textarea name="feedback" maxLength={3000} defaultValue={work.grade?.feedback}/></label>
          <label><input type="checkbox" name="publish" defaultChecked={work.grade?.published}/> Terbitkan kepada siswa</label><button>Simpan nilai</button>
        </form>:work.grade&&<><p>{assignment.rubric.map((r,i)=>r.label+' '+work.grade!.scores[i]+'/'+r.max).join(' · ')}</p><p>{work.grade.feedback}</p></>}
      </article>}
    </>}
    </>}</section></fieldset>
  </dialog>
}

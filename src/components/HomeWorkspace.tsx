import Billing from './Billing'
import ProgramInquiry from './ProgramInquiry'
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Box, Code2, Cpu, FolderOpen, Play, Search, Star, X, Command } from 'lucide-react'
import './HomeWorkspace.css'
import './LandingPoster.css'

type Template = {name?:string; board?:string; description?:string; components?:string[]; libraryName?:string; isCustom?:boolean; isGitHubLib?:boolean; isLibraryExample?:boolean; category?:string}
type Props = {
  children?:import('react').ReactNode
  projects: Template[]
  language:string
  dark:boolean
  color:string
  user?:string
  account?:string
  current?:string|null
  launch:(mode:'robot'|'circuit'|'greenhouse')=>void
  open:(name:string,target:'ide'|'simulator')=>void
  resume:()=>void
  folder:()=>void
  commands:()=>void
}
const colors:Record<string,string>={sky:'#1854ce',cyan:'#006d80',purple:'#7136cb',red:'#bd2434',emerald:'#00734f',amber:'#9e4900',pink:'#b32060'}
function source(p:Template){
  if(p.isCustom||p.isGitHubLib)return 'github'
  return p.isLibraryExample||p.category==='Library Example'?'library':'studio'
}

function Preview({index,color,label,close}:{index:number;color:string;label:string;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null)
  const host=useRef<HTMLDivElement>(null)
  const [ready,setReady]=useState(false)
  const [active,setActive]=useState(index!==0)
  const scene=useRef<ReturnType<typeof import('./LandingModels').mountLanding>|null>(null)
  useEffect(()=>{
    let live=true
    const el=dialog.current!
    el.showModal()
    void import('./LandingModels').then(({mountLanding})=>{
      if(!live||!host.current)return
      scene.current=mountLanding(host.current,index,color,()=>setActive(v=>!v),()=>{if(live)setReady(false)})
      setReady(true)
    }).catch(()=>{if(live)setReady(false)})
    return ()=>{live=false;scene.current?.dispose();el.close()}
  },[index,color])
  useEffect(()=>scene.current?.setActive(active),[active,ready])
  return <dialog ref={dialog} aria-label={label} onCancel={close}>
    <div className="hw-row"><strong>{label}</strong><button aria-label="Close" onClick={close}><X/></button></div>
    <div className="hw-stage"><div ref={host}/>{!ready&&<i className="rl-photo" style={{backgroundPosition:index*50+'% center'}}/>}</div>
  </dialog>
}

export default function HomeWorkspace({projects,language,dark,color,user,account,current,launch,open,resume,folder,commands,children}:Props){
  const tr=(id:string,en:string)=>language==='id'?id:en
  const [query,setQuery]=useState('')
  const [board,setBoard]=useState('')
  const [origin,setOrigin]=useState('')
  const [onlyStars,setOnlyStars]=useState(false)
  const [preview,setPreview]=useState<number|null>(null)
  const [limit,setLimit]=useState(12)
  const key='rl-home-v1:'+ (account||'local')
  const [stars,setStars]=useState<string[]>(()=>{
    try{const v=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(v)?v:[]}catch{return []}
  })
  function favorite(name:string){
    const next=stars.includes(name)?stars.filter(n=>n!==name):[...stars,name]
    setStars(next)
    try{localStorage.setItem(key,JSON.stringify(next))}catch{/* Session-only on restricted browsers */}
  }
  const accent=colors[color]||colors.sky
  const modes=['circuit','robot','greenhouse'] as const
  const labels=[tr('Rangkaian','Circuit'),'Robot','3D Design']
  const tips=[tr('Rakit dan uji kode','Build and test code'),tr('Uji robot di lintasan','Test on the track'),tr('Rancang objek dan otomasi','Design objects and automation')]
  const boards=[...new Set(projects.map(p=>p.board).filter((v):v is string=>!!v))]
  const q=query.trim().toLowerCase()
  const filtered=projects.filter(p=>(!board||p.board===board)&&(!origin||source(p)===origin)&&
    (!onlyStars||stars.includes(p.name||''))&&[p.name,p.description,p.board,p.libraryName,...(p.components||[])].join(' ').toLowerCase().includes(q))
  function reset(){setQuery('');setBoard('');setOrigin('');setOnlyStars(false);setLimit(12)}
  const search=tr('Cari template, board, atau komponen','Search templates, boards or components')
  const fav=tr('Favorit','Favorites')
  return <section className="hw" data-dark={dark} style={{'--hw-brand':accent} as React.CSSProperties}>
    <div className="hw-inner">
      <div className="hw-row">
        <h1>{tr('Halo','Hello')}{user?.trim()?', '+user.trim().split(/\s+/)[0]:''}!</h1>
        <div className="hw-tools">
          <Billing/>
          <ProgramInquiry id={language==='id'}/>
          <button onClick={commands} aria-label={tr('Palet perintah','Command palette')}><Command/></button>
          <button onClick={folder}><FolderOpen/>{tr('Buka folder','Open folder')}</button>
          <button className="hw-primary" onClick={resume}><Code2/>{tr('Buka editor','Open editor')}</button>
        </div>
      </div>
      {children}
      {!children&&current&&<button className="hw-resume" onClick={resume}>{tr('Lanjutkan','Resume')} · {current}<ArrowUpRight/></button>}
      <div className="hw-tools hw-search">
        <label><Search/><input type="search" aria-label={search} placeholder={search} value={query} onChange={e=>{setQuery(e.target.value);setLimit(12)}}/></label>
        <select aria-label="Board" value={board} onChange={e=>{setBoard(e.target.value);setLimit(12)}}><option value="">{tr('Semua board','All boards')}</option>{boards.map(b=><option key={b}>{b}</option>)}</select>
        <select aria-label={tr('Sumber','Source')} value={origin} onChange={e=>{setOrigin(e.target.value);setLimit(12)}}>
          <option value="">{tr('Semua sumber','All sources')}</option><option value="studio">RoboLab</option><option value="library">Library</option><option value="github">GitHub</option>
        </select>
        <button aria-label={fav} title={fav} aria-pressed={onlyStars} onClick={()=>setOnlyStars(!onlyStars)}><Star fill={onlyStars?'currentColor':'none'}/></button>
      </div>
      {!q&&!origin&&!board&&!onlyStars&&<div className="hw-grid">
        {modes.map((mode,i)=>{
          const index=[1,0,2][i]
          return <div className="hw-studio" key={mode}>
            <button className="hw-launch" onClick={()=>launch(mode)}>
              <i className="rl-photo" aria-hidden="true" style={{backgroundPosition:index*50+'% center'}}/>
              <strong>{labels[i]}</strong><span>{tips[i]} <ArrowUpRight/></span>
            </button>
            <button className="hw-preview" aria-label={tr('Pratinjau 3D ','3D preview ')+labels[i]} onClick={()=>setPreview(index)}><Box/>3D</button>
          </div>
        })}
      </div>}
      <div className="hw-row"><h2 aria-live="polite">{tr('Jelajahi template','Explore templates')} · {filtered.length}</h2>
        {(query||origin||board||onlyStars)&&<button onClick={reset}>Reset</button>}
      </div>
      {!filtered.length&&<p>{tr('Tidak ada template yang cocok. Coba hapus filter.','No matching templates. Try clearing filters.')}</p>}
      <div className="hw-grid">
        {filtered.slice(0,limit).map((p,i)=>{
          const name=p.name||''
          return <article key={name+i}>
            <div className="hw-row"><small><Cpu/>{p.board||'RoboLab'}</small>
              <button aria-label={fav+' · '+name} aria-pressed={stars.includes(name)} onClick={()=>favorite(name)}><Star fill={stars.includes(name)?'currentColor':'none'}/></button>
            </div>
            <h3>{name}</h3><p>{p.description}</p>
            <div className="hw-tags">{p.components?.slice(0,3).map((c,j)=><span key={j}>{c}</span>)}</div>
            <div className="hw-tools">
              <button onClick={()=>open(name,'ide')}><Code2/>Editor</button>
              <button className="hw-primary" onClick={()=>open(name,'simulator')}><Play/>Simulator</button>
            </div>
          </article>
        })}
      </div>
      {filtered.length>limit&&<button onClick={()=>setLimit(limit+12)}>{tr('Muat lebih banyak','Load more')}</button>}
    </div>
    {preview!==null&&<Preview index={preview} color={accent} label={labels[[1,0,2][preview]]+' · '+tr('Seret untuk memutar','Drag to rotate')} close={()=>setPreview(null)}/>}
  </section>
}

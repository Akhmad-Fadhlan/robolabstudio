import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bot, CircuitBoard, House, Moon, Sun, LoaderCircle, ChevronLeft, ChevronRight, Droplets, Layers, Power } from 'lucide-react';
import { RoboLabMark } from './icons/RoboLabLogo';
import './LoginPage.css';

interface LoginPageProps {
  onSignIn: () => Promise<void>;
  error?: string | null;
  loading?: boolean;
}

const GoogleIcon: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg
    aria-hidden="true"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
    style={{ flexShrink: 0 }}
  >
    <path
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      fill="#4285F4"
    />
    <path
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      fill="#34A853"
    />
    <path
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
      fill="#FBBC05"
    />
    <path
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      fill="#EA4335"
    />
  </svg>
);

export function LoginPage({ onSignIn, error, loading }: LoginPageProps) {
  const [tab,setTab]=useState(1);
  const [en,setEn]=useState(()=>localStorage.getItem('robolab_language')==='en');
  const [dark,setDark]=useState(()=>localStorage.getItem('robolab_theme_mode')==='dark');
  const [active,setActive]=useState(true);
  const [state,setState]=useState<'loading'|'ready'|'simple'>('loading');
  const host=useRef<HTMLDivElement>(null);
  const scene=useRef<ReturnType<typeof import('./LandingModels').mountLanding>|null>(null);
  const colors:Record<string,string>={sky:'#163ff0',red:'#c42135',cyan:'#006f89',emerald:'#007855',pink:'#c01b67',purple:'#7235d6',amber:'#aa5104'};
  const accent=colors[localStorage.getItem('robolab_theme_color')||'sky']||colors.sky;
  const t=(id:string,english:string)=>en?english:id;
  const items=[
    [t('Robot','Robot'),t('Program robot.','Code a robot.'),t('Taklukkan lintasan.','Master the track.'),t('Susun logika pemrograman, atur sensor dan motor, lalu uji strategi melalui simulator robot 3D.','Program the sensors and motors, then test your strategy in the 3D robot simulator.'),t('Urai robot','Explode view'),t('Rakit kembali','Reassemble')],
    [t('Rangkaian','Circuit'),t('Rakit sirkuit.','Build a circuit.'),t('Tulis kode.','Write code.'),t('Unggah kode langsung ke perangkat fisik atau simulasikan rangkaian.','Upload code directly to your device or simulate your circuit.'),t('Nyalakan LED','Turn LED on'),t('Matikan LED','Turn LED off')],
    ['Greenhouse',t('Bangun sistem.','Build a system.'),t('Wujudkan otomasi.','Automate it.'),t('Pantau suhu, atur kipas, dan jalankan penyiraman otomatis di rumah kaca virtual.','Monitor temperature, control the fan and automate watering in a virtual greenhouse.'),t('Mulai penyiraman','Start watering'),t('Matikan penyiraman','Stop watering')]
  ];
  const item=items[tab];
  const Action=[Layers,Power,Droplets][tab];
  const toggle=()=>setActive(v=>!v);
  useEffect(()=>{
    let mounted=true;
    setState('loading');
    void import('./LandingModels').then(({mountLanding})=>{
      if(!mounted||!host.current)return;
      scene.current=mountLanding(host.current,tab,accent,toggle,()=>{if(mounted)setState('simple')});
      setState('ready');
    }).catch(()=>{if(mounted)setState('simple')});
    return ()=>{mounted=false;scene.current?.dispose();scene.current=null};
  },[tab,accent]);
  useEffect(()=>{scene.current?.setActive(active)},[active,state]);
  return (
    <main className="rl-front" data-theme={dark?'dark':'light'} data-tab={tab} lang={en?'en':'id'} dir="ltr"
      style={{'--brand':accent} as React.CSSProperties}>
      <header>
        <div className="rl-word"><RoboLabMark badge theme={dark?'dark':'light'} className="rl-mark"/>RoboLab Studio</div>
        <button className="rl-mode" aria-label={t('Ganti tema','Toggle theme')} aria-pressed={dark}
          onClick={()=>{setDark(!dark);localStorage.setItem('robolab_theme_mode',dark?'light':'dark')}}>
          {dark?<Moon/>:<Sun/>}
        </button>
        <div className="rl-lang">{['ID','EN'].map((label,i)=>
          <button key={label} aria-pressed={en===!!i} onClick={()=>{setEn(!!i);localStorage.setItem('robolab_language',label.toLowerCase())}}>{label}</button>
        )}</div>
      </header>
      <section className="rl-copy" aria-labelledby="rl-title">
        <div className="rl-overline">Robotics &amp; IoT Development Platform</div>
        <div className="rl-message" aria-live="polite">
          <div key={tab} className="rl-reveal">
            <h1 id="rl-title">{item[1]}<span>{item[2]}</span></h1>
            <p>{item[3]}</p>
          </div>
        </div>
        <button id="btn-google-signin" className="rl-google" disabled={loading} aria-busy={!!loading} onClick={()=>void onSignIn()}>
          <span>{loading?<LoaderCircle className="rl-busy"/>:<GoogleIcon/>}</span>
          {loading?t('Menghubungkan…','Connecting…'):t('Masuk dengan Google','Sign in with Google')}<ArrowRight/>
        </button>
        {error&&<div className="rl-alert" role="alert">{error}</div>}
      </section>
      <section className="rl-object" aria-label={item[0]}>
        <div className="rl-ground"/>
        <div ref={host} key={tab} className="rl-model rl-reveal" title={t('Seret untuk memutar','Drag to rotate')}/>
        {state!=='ready'&&<svg viewBox="0 0 400 240" className="rl-static" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round">
          {tab===1?<g><rect x="30" y="54" width="220" height="137" rx="12"/><rect x="65" y="105" width="135" height="38" rx="5"/>
          <path d="M48 76H230 M48 168H230" strokeDasharray="9 5"/><path d="M168 76V25H310V125M202 76V43H338V125"/>
          <path d="M298 158V124a26 26 0 0 1 52 0V158Z" fill={active?'#ff5348':'none'}/><path d="M310 159V200M338 159V200"/></g>
          :tab===0?<g><rect x="95" y={active?15:62} width="210" height="103" rx="28"/><circle cx="155" cy={active?65:112} r="21"/><circle cx="245" cy={active?65:112} r="21"/>
          <path d="M70 181H330M130 205H270"/><rect x="42" y="122" width="43" height="85" rx="12"/><rect x="315" y="122" width="43" height="85" rx="12"/></g>
          :<g><path d="M58 215V90L200 19L342 90V215ZM58 90H342M90 180H310M115 180q-45 -38 0 -19q44 -28 0 19M200 180q-45 -38 0 -19q44 -28 0 19M285 180q-45 -38 0 -19q44 -28 0 19"/>
          {active&&<path d="M115 95V143M200 95V143M285 95V143" strokeDasharray="6 7"/>}</g>}
        </svg>}
        <div className="rl-actions">
          {state==='ready'&&<button aria-label={t('Putar kiri','Rotate left')} onClick={()=>scene.current?.rotate(-1)}><ChevronLeft/></button>}
          <button aria-pressed={active} onClick={toggle}><Action/>{item[active?5:4]}</button>
          {state==='ready'&&<button aria-label={t('Putar kanan','Rotate right')} onClick={()=>scene.current?.rotate(1)}><ChevronRight/></button>}
        </div>
      </section>
      <footer>
        <nav aria-label={t('Pratinjau simulator','Simulator preview')}>{[Bot,CircuitBoard,House].map((Icon,i)=>
          <button key={i} aria-pressed={tab===i} onClick={()=>{if(tab!==i){setState('loading');setActive(i!==0);setTab(i)}}}><Icon/>{items[i][0]}</button>
        )}</nav>
        <span>0{tab+1} <b>/ 03</b></span>
      </footer>
    </main>
  );
}
export default LoginPage;

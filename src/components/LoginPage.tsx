import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Power } from 'lucide-react';
import { RoboLabMark } from './icons/RoboLabLogo';
import mascot from '../assets/login/mascot.webp';
import lowBlock from '../assets/login/write-LOW.png';
import highBlock from '../assets/login/write-HIGH.png';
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
  const host = useRef<HTMLDivElement>(null);
  const model = useRef<ReturnType<typeof import('./loginShowcaseScene').mountLoginShowcase> | null>(null);
  const [lit, setLit] = useState(false);
  const [view, setView] = useState<'Blok' | 'Kode' | 'Simulasi'>('Blok');
  const toggleLed = () => {
    setLit(value => !value);
    setView('Kode');
  };
  const [ready, setReady] = useState(false);
  const latest = useRef(false);
  useEffect(() => {
    latest.current = lit;
    model.current?.setLed(lit);
  }, [lit]);
  useEffect(() => {
    let active = true;
    void import('./loginShowcaseScene').then(({ mountLoginShowcase }) => {
      if (!active || !host.current) return;
      model.current = mountLoginShowcase(host.current, setReady, toggleLed);
      model.current.setLed(latest.current);
    }).catch(() => { if (active) setReady(false); });
    return () => { active = false; model.current?.dispose(); model.current = null; };
  }, []);
  return (
    <main className="rl-login">
      <div className="rl-login__layout">
        <header className="rl-login__brand">
          <RoboLabMark badge theme="light" className="rl-login__mark" />
          <strong>RoboLab <span>Studio</span></strong>
        </header>
        <section className="rl-login__demo" aria-label="Coba LED pada papan ESP32">
          <div className="rl-login__tableau">
          <div className="rl-login__mascot" aria-hidden="true">
            <img src={mascot} alt="" fetchPriority="high" />
            <RoboLabMark theme="light" className="rl-login__crest" />
          </div>
          <svg className="rl-login__jumpers" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <path d="M 79.3 48 C 79 59 72 66 78.5 79" stroke="#a62c28" />
            <path d="M 79.0 49.7 C 78 62 75 65 81 79" stroke="#222e39" />
          </svg>
          <div className="rl-login__stage" role="img" aria-label={`Robot melambaikan tangan sambil memegang ESP32 yang terhubung ke tombol dan LED. LED ${lit ? 'menyala' : 'padam'}.`}>
            {!ready && <img src={`${import.meta.env.BASE_URL}login/robot-${lit ? 'on' : 'off'}.webp`} alt="" />}
            <div className="rl-login__scene" ref={host} />
          </div>

            <div className="rl-login__monitor">
              <div className="rl-login__modes" role="group" aria-label="Tampilan meja praktik">
                {(['Blok', 'Kode', 'Simulasi'] as const).map(mode =>
                  <button key={mode} aria-pressed={view === mode} onClick={() => setView(mode)}>{mode}</button>)}
              </div>
              <div className="rl-login__readout" aria-live="polite">
                {view === 'Blok' && <img src={lit ? highBlock : lowBlock} alt={`digitalWrite pin 23 ke ${lit ? 'HIGH' : 'LOW'}`} />}
                {view === 'Kode' && <code>digitalWrite(23, {lit ? 'HIGH' : 'LOW'});</code>}
                {view === 'Simulasi' && <span>GPIO 23 · LED {lit ? 'menyala' : 'padam'}</span>}
              </div>
            </div>
          <button className="rl-login__power" type="button" aria-label="Daya LED" aria-pressed={lit}
            onClick={toggleLed}><Power size={17} />{lit ? 'Matikan LED' : 'Coba nyalakan'}</button>
          </div>
        </section>
        <section className="rl-login__card" aria-labelledby="rl-login-title">
          <h1 id="rl-login-title">Selamat datang!</h1>
          <p>Susun blok, lihat kode, coba rangkaian.</p>
          <button id="btn-google-signin" className="rl-login__signin" type="button"
            disabled={loading} aria-busy={!!loading} onClick={() => void onSignIn()}>
            {loading ? <LoaderCircle className="rl-login__spinner" size={22} /> : <GoogleIcon size={22} />}
            {loading ? 'Menghubungkan ke Google…' : 'Masuk dengan Google'}
          </button>
          {error && <p className="rl-login__error" role="alert">{error}</p>}
        </section>
      </div>
    </main>
  );
}
export default LoginPage;

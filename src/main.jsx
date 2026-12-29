import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import { Shield, ShieldCheck, GraduationCap, CalendarDays, BookOpen, ClipboardList, Users, LogOut, LockKeyhole, ArrowUpRight, Menu, X, Radio, FileText } from 'lucide-react';
import './style.css';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }

    let active = true;
    // Subscribe before reading the initial session so auth events are not missed.
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (active) setSession(nextSession);
    });

    const restoreSession = async () => {
      try {
        // Supabase normally processes OAuth fragments automatically. This fallback
        // also handles deployments where the browser returns with tokens in the URL.
        const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const accessToken = hash.get('access_token');
        const refreshToken = hash.get('refresh_token');

        if (accessToken && refreshToken) {
          const { data, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
          if (active) setSession(data.session);
          // Remove sensitive OAuth tokens from the visible address bar.
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
          return;
        }

        const { data, error: getSessionError } = await supabase.auth.getSession();
        if (getSessionError) throw getSessionError;
        if (active) setSession(data.session);
      } catch (authError) {
        console.error('Nu s-a putut restaura sesiunea Supabase:', authError);
        if (active) setError('Autentificarea nu a putut fi finalizată. Încearcă din nou.');
        // Do not leave OAuth tokens in the address bar after a failed attempt.
        if (window.location.hash.includes('access_token')) {
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    restoreSession();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session || !supabase) { setProfile(null); return; }
    supabase.from('profiles').select('display_name, department, role').eq('id', session.user.id).maybeSingle()
      .then(({ data }) => setProfile(data));
  }, [session]);

  const login = async () => {
    setError('');
    if (!supabase) { setError('Configurează mai întâi variabilele Supabase din Cloudflare.'); return; }
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider: 'discord',
      options: { redirectTo: window.location.origin }
    });
    if (authError) setError(authError.message);
  };
  const logout = async () => { if (supabase) await supabase.auth.signOut(); };

  if (loading) return <div className="loading"><div className="loader"/>Se pregătește platforma…</div>;

  return <div className="app-shell">
    <div className="ambient ambient-one"/><div className="ambient ambient-two"/>
    <header className="topbar">
      <a className="brand" href="#top"><span className="brand-mark"><Shield size={23}/></span><span><b>RUSH ROMANIA</b><small>ACADEMIA DE INSTRUIRE</small></span></a>
      <div className="top-right"><span className="secure"><i/> PLATFORMĂ OFICIALĂ</span>{session && <button className="mobile-menu" onClick={()=>setMenuOpen(!menuOpen)}>{menuOpen?<X/>:<Menu/>}</button>}</div>
    </header>

    {!session ? <main id="top" className="hero">
      <div className="eyebrow"><span className="eyebrow-line"/> CENTRUL DE INSTRUIRE ȘI COORDONARE <span className="eyebrow-line"/></div>
      <div className="hero-emblem"><div className="emblem-ring"><ShieldCheck size={66} strokeWidth={1.15}/><span>RR</span></div></div>
      <div className="hero-title">RUSH <span>ROMANIA</span></div>
      <h1>ȘEDINȚE <strong>POLIȚIE / DIICOT</strong></h1>
      <p className="hero-copy">Platformă dedicată instruirii, ședințelor și pregătirii personalului.<br/>Conectează-te cu Discord pentru a continua.</p>
      <div className="login-panel">
        <div className="panel-heading"><LockKeyhole size={15}/> ACCES ÎN PLATFORMĂ</div>
        <button className="discord-button" onClick={login}><span className="discord-symbol">◉</span> CONECTARE CU DISCORD <ArrowUpRight size={17}/></button>
        <div className="panel-note"><span/> Autentificare securizată prin Discord OAuth2</div>
        {error && <p className="error">{error}</p>}
      </div>
      <div className="hero-foot"><span>POLIȚIE</span><i/> <span>DIICOT</span><i/> <span>RUSH ROMANIA</span></div>
    </main> : <main className="dashboard">
      <section className={`sidebar ${menuOpen?'open':''}`}>
        <div className="side-label">MENIU PRINCIPAL</div>
        <a className="side-link active"><Shield size={17}/> Prezentare generală</a>
        <a className="side-link"><CalendarDays size={17}/> Ședințe</a>
        <a className="side-link"><BookOpen size={17}/> Materiale de studiu</a>
        <a className="side-link"><ClipboardList size={17}/> Teste și examene</a>
        <a className="side-link"><Users size={17}/> Participanți</a>
        <div className="side-bottom"><div className="profile-mini"><div className="avatar">{(session.user.user_metadata?.full_name||'R').slice(0,1).toUpperCase()}</div><div><b>{session.user.user_metadata?.full_name || session.user.email || 'Membru'}</b><small>{profile?.department || 'Departament nealocat'}</small></div></div><button className="logout" onClick={logout}><LogOut size={16}/> Deconectare</button></div>
      </section>
      <section className="dash-content">
        <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / PORTAL</div><h2>Bine ai venit.</h2><p>Acesta este centrul tău de instruire și activitate.</p></div><div className="status-chip"><i/> CONECTAT PRIN DISCORD</div></div>
        <div className="welcome-card"><div><span className="card-kicker">CENTRUL DE PREGĂTIRE</span><h3>Disciplina. Pregătirea. Profesionalismul.</h3><p>Urmărește anunțurile, materialele și activitățile departamentului tău.</p></div><ShieldCheck size={78} strokeWidth={1}/></div>
        <div className="section-title">SPAȚIUL TĂU DE LUCRU</div>
        <div className="feature-grid"><Feature icon={<CalendarDays/>} title="Ședințe" desc="Programări și informații despre ședințele viitoare."/><Feature icon={<BookOpen/>} title="Materiale" desc="Regulamente, documente și materiale de instruire."/><Feature icon={<ClipboardList/>} title="Teste și examene" desc="Evaluări și verificarea cunoștințelor."/><Feature icon={<Radio/>} title="Anunțuri" desc="Comunicate și informații din partea conducerii."/></div>
        <div className="notice"><FileText size={18}/><span><b>Cont conectat.</b> Accesul la clase și departamente va fi afișat după configurarea rolurilor Discord.</span></div>
      </section>
    </main>}
    <footer className="footer"><span>© {new Date().getFullYear()} RUSH ROMANIA</span><span>PLATFORMĂ DE INSTRUIRE ȘI COORDONARE</span></footer>
  </div>;
}
function Feature({icon,title,desc}) { return <article className="feature"><div className="feature-icon">{icon}</div><h3>{title}</h3><p>{desc}</p><span className="feature-arrow">↗</span></article> }

createRoot(document.getElementById('root')).render(<App/>);

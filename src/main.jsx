import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import { Shield, ShieldCheck, GraduationCap, CalendarDays, BookOpen, ClipboardList, Users, LogOut, LockKeyhole, ArrowUpRight, Menu, X, Radio, FileText } from 'lucide-react';
import './style.css';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [discordRoles, setDiscordRoles] = useState(null);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesError, setRolesError] = useState('');
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }

    let active = true;
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setLoading(false);
    });

    // Explicitly finish the implicit-flow callback when Supabase returns
    // access_token + refresh_token in the URL fragment.
    const finishOAuth = async () => {
      try {
        const hash = window.location.hash;
        const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');
        const oauthError = params.get('error_description') || params.get('error');

        if (oauthError) {
          throw new Error(decodeURIComponent(oauthError.replace(/\+/g, ' ')));
        }

        if (accessToken && refreshToken) {
          const { data, error: setSessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (setSessionError) throw setSessionError;
          if (active) setSession(data.session);

          // Remove sensitive OAuth tokens from the address bar after storing the session.
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
          return;
        }

        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (active) setSession(data.session);
      } catch (authError) {
        console.error('Discord/Supabase OAuth callback error:', authError);
        if (active) {
          setError(`Autentificarea nu a putut fi finalizată: ${authError?.message || 'Eroare necunoscută'}`);
          setSession(null);
          // Clear OAuth error/token parameters from the visible URL.
          window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    finishOAuth();
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadDiscordRoles = async () => {
      if (!session || !supabase) {
        setProfile(null);
        setDiscordRoles(null);
        setRolesError('');
        setRolesLoading(false);
        return;
      }

      setRolesLoading(true);
      setRolesError('');
      try {
        // Use the current Supabase access token; the Worker validates it server-side.
        const { data, error: tokenError } = await supabase.auth.getSession();
        if (tokenError) throw tokenError;
        const accessToken = data.session?.access_token;
        if (!accessToken) throw new Error('Sesiunea nu mai este validă. Conectează-te din nou.');

        const response = await fetch('/api/discord/roles', {
          method: 'GET',
          headers: { authorization: `Bearer ${accessToken}`, accept: 'application/json' },
          cache: 'no-store',
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Verificarea rolurilor a eșuat (${response.status}).`);
        if (!cancelled) {
          setDiscordRoles(result);
          setProfile({
            display_name: result.username || session.user.user_metadata?.full_name || 'Membru Discord',
            department: result.department,
            role: result.rank,
          });
          if (result.member === false) setRolesError(result.message || 'Nu ești membru în serverul DISCORD MAI.');
        }
      } catch (err) {
        console.error('Discord roles lookup failed:', err);
        if (!cancelled) {
          setDiscordRoles(null);
          setRolesError(err?.message || 'Nu am putut verifica rolurile Discord.');
        }
      } finally {
        if (!cancelled) setRolesLoading(false);
      }
    };

    loadDiscordRoles();
    return () => { cancelled = true; };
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
      <div className="hero-copy-column">
        <div className="eyebrow"><span className="live-dot"/> CENTRUL DE INSTRUIRE ȘI COORDONARE</div>
        <div className="hero-title">RUSH <span>ROMANIA</span></div>
        <h1>ȘEDINȚE <strong>POLIȚIE / DIICOT</strong></h1>
        <p className="hero-copy">Platforma oficială pentru <b>ședințele Poliției și DIICOT</b>. Consultă programările, participă la instruiri și urmărește anunțurile conducerii — toate într-un singur spațiu securizat.</p>
        <div className="login-panel">
          <div className="panel-heading"><LockKeyhole size={15}/> ACCES SECURIZAT ÎN PLATFORMĂ</div>
          <button className="discord-button" onClick={login}><span className="discord-symbol">◉</span> CONTINUĂ CU DISCORD <ArrowUpRight size={17}/></button>
          <div className="panel-note"><span/> Autentificare securizată prin Discord OAuth2</div>
          {error && <p className="error">{error}</p>}
        </div>
        <div className="hero-foot"><span>POLIȚIE</span><i/> <span>DIICOT</span><i/> <span>RUSH ROMANIA</span></div>
      </div>
      <div className="hero-visual" aria-hidden="true">
        <div className="visual-glow"/>
        <div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/>
        <div className="crest-platform">
          <div className="crest-topline"><span/> RUSH ROMANIA <small>• ȘEDINȚE OFICIALE</small></div>
          <div className="crest-core"><div className="crest-inner"><ShieldCheck size={104} strokeWidth={1.05}/><span>RR</span></div></div>
          <div className="crest-bottomline"><span className="crest-signal"/> SISTEM OPERAȚIONAL <b>ONLINE</b></div>
        </div>
        <div className="hud-card hud-left"><CalendarDays size={15}/><span><b>ȘEDINȚE</b><small>PROGRAM ȘI PREZENȚĂ</small></span><i/></div>
        <div className="hud-card hud-right"><Shield size={15}/><span><b>POLIȚIE / DIICOT</b><small>ACCES VERIFICAT</small></span></div>
        <div className="visual-caption">CENTRU <b>OPERAȚIONAL</b><span>RUSH ROMANIA</span></div>
      </div>
      <div className="hero-bottom"><span><i/> PLATFORMĂ ACTIVĂ</span><span>ȘEDINȚE <b>•</b> POLIȚIE <b>•</b> DIICOT</span><span>RUSH ROMANIA</span></div>
    </main> : <main className="dashboard">
      <section className={`sidebar ${menuOpen?'open':''}`}>
        <div className="side-label">MENIU PRINCIPAL</div>
        <a className="side-link active"><Shield size={17}/> Prezentare generală</a>
        <a className="side-link"><CalendarDays size={17}/> Ședințe</a>
        <a className="side-link"><BookOpen size={17}/> Materiale de studiu</a>
        <a className="side-link"><ClipboardList size={17}/> Teste și examene</a>
        <a className="side-link"><Users size={17}/> Participanți</a>
        <div className="side-bottom"><div className="profile-mini"><div className="avatar">{(session.user.user_metadata?.full_name||'R').slice(0,1).toUpperCase()}</div><div><b>{profile?.display_name || session.user.user_metadata?.full_name || session.user.email || 'Membru'}</b><small>{discordRoles?.departments?.length ? discordRoles.departments.map(item => `${item.department} · ${item.rank}`).join(' / ') : rolesLoading ? 'Se verifică rolurile Discord…' : (rolesError || 'Departament nealocat')}</small></div></div><button className="logout" onClick={logout}><LogOut size={16}/> Deconectare</button></div>
      </section>
      <section className="dash-content">
        <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / PORTAL</div><h2>Bine ai venit.</h2><p>Acesta este centrul tău de instruire și activitate.</p></div><div className="status-chip"><i/> CONECTAT PRIN DISCORD</div></div>
        <div className="welcome-card"><div><span className="card-kicker">CENTRUL DE PREGĂTIRE</span><h3>Disciplina. Pregătirea. Profesionalismul.</h3><p>Urmărește anunțurile, materialele și activitățile departamentului tău.</p></div><ShieldCheck size={78} strokeWidth={1}/></div>
        <div className="section-title">SPAȚIUL TĂU DE LUCRU</div>
        <div className="feature-grid"><Feature icon={<CalendarDays/>} title="Ședințe" desc="Programări și informații despre ședințele viitoare."/><Feature icon={<BookOpen/>} title="Materiale" desc="Regulamente, documente și materiale de instruire."/><Feature icon={<ClipboardList/>} title="Teste și examene" desc="Evaluări și verificarea cunoștințelor."/><Feature icon={<Radio/>} title="Anunțuri" desc="Comunicate și informații din partea conducerii."/></div>
        <div className="notice"><FileText size={18}/><span><b>{rolesLoading ? 'Se verifică apartenența Discord…' : discordRoles?.departments?.length ? 'Roluri Discord confirmate.' : 'Cont conectat.'}</b> {rolesLoading ? 'Așteaptă verificarea rolurilor din serverul DISCORD MAI.' : discordRoles?.departments?.length ? discordRoles.departments.map(item => `${item.department}: ${item.rank}`).join(' • ') : rolesError || 'Nu a fost identificat încă un rol de Poliție sau DIICOT pentru acest cont.'}</span></div>
      </section>
    </main>}
    <footer className="footer"><span>© {new Date().getFullYear()} RUSH ROMANIA</span><span>PLATFORMĂ DE INSTRUIRE ȘI COORDONARE</span></footer>
  </div>;
}
function Feature({icon,title,desc}) { return <article className="feature"><div className="feature-icon">{icon}</div><h3>{title}</h3><p>{desc}</p><span className="feature-arrow">↗</span></article> }

createRoot(document.getElementById('root')).render(<App/>);

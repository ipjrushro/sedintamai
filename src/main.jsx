import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import { Shield, ShieldCheck, CalendarDays, Users, LogOut, LockKeyhole, ArrowUpRight, Menu, X, Radio, FileText, ChevronRight, RefreshCw } from 'lucide-react';
import './style.css';

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [discordRoles, setDiscordRoles] = useState(null);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [rolesError, setRolesError] = useState('');
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [page, setPage] = useState('home');
  const [participants, setParticipants] = useState([]);
  const [participantsLoading, setParticipantsLoading] = useState(false);
  const [participantsError, setParticipantsError] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('TOATE');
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

  useEffect(() => {
    if (!session || page !== 'participants' || !supabase) return;
    let cancelled = false;
    const load = async () => {
      setParticipantsLoading(true); setParticipantsError('');
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        const response = await fetch('/api/discord/participants', { headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || `Eroare ${response.status}`);
        if (!cancelled) setParticipants(result.members || []);
      } catch (e) { if (!cancelled) setParticipantsError(e.message || 'Nu am putut încărca membrii.'); }
      finally { if (!cancelled) setParticipantsLoading(false); }
    };
    load();
    return () => { cancelled = true; };
  }, [session, page]);

  const navigate = (next) => { setPage(next); setMenuOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };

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
        <button className={`side-link ${page==='home'?'active':''}`} onClick={()=>navigate('home')}><Shield size={17}/> Prezentare generală</button>
        <button className={`side-link ${page==='meetings'?'active':''}`} onClick={()=>navigate('meetings')}><CalendarDays size={17}/> Ședințe</button>
        <button className={`side-link ${page==='participants'?'active':''}`} onClick={()=>navigate('participants')}><Users size={17}/> Participanți</button>
        <div className="side-bottom"><div className="profile-mini"><div className="avatar">{(session.user.user_metadata?.full_name||'R').slice(0,1).toUpperCase()}</div><div><b>{profile?.display_name || session.user.user_metadata?.full_name || session.user.email || 'Membru'}</b><small>{discordRoles?.departments?.length ? discordRoles.departments.map(item => `${item.department} · ${item.rank}`).join(' / ') : rolesLoading ? 'Se verifică rolurile Discord…' : (rolesError || 'Departament nealocat')}</small></div></div><button className="logout" onClick={logout}><LogOut size={16}/> Deconectare</button></div>
      </section>
      <section className="dash-content">
        {page==='home' && <>
          <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / PORTAL</div><h2>Bine ai venit.</h2><p>Portalul oficial pentru ședințele Poliției și DIICOT.</p></div><div className="status-chip"><i/> CONECTAT PRIN DISCORD</div></div>
          <div className="welcome-card"><div><span className="card-kicker">CENTRUL OPERAȚIONAL</span><h3>Coordonare. Comunicare. Prezență.</h3><p>Toate ședințele și informațiile departamentelor, într-un singur loc.</p></div><ShieldCheck size={78} strokeWidth={1}/></div>
          <div className="section-title">ACCES RAPID</div>
          <div className="feature-grid">
            <button className="feature feature-button" onClick={()=>navigate('meetings')}><div className="feature-icon"><CalendarDays/></div><h3>Ședințe</h3><p>Programări, detalii și evidența ședințelor.</p><span className="feature-arrow"><ChevronRight/></span></button>
            <button className="feature feature-button" onClick={()=>navigate('participants')}><div className="feature-icon"><Users/></div><h3>Participanți</h3><p>Registrul membrilor Poliției și DIICOT.</p><span className="feature-arrow"><ChevronRight/></span></button>
          </div>
          <div className="notice"><FileText size={18}/><span><b>{rolesLoading ? 'Se verifică apartenența Discord…' : discordRoles?.departments?.length ? 'Roluri Discord confirmate.' : 'Cont conectat.'}</b> {rolesLoading ? 'Așteaptă verificarea rolurilor din serverul DISCORD MAI.' : discordRoles?.departments?.length ? discordRoles.departments.map(item => `${item.department}: ${item.rank}`).join(' • ') : rolesError || 'Nu a fost identificat încă un rol de Poliție sau DIICOT pentru acest cont.'}</span></div>
        </>}
        {page==='meetings' && <div className="page-wrap">
          <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / ACTIVITATE</div><h2>Ședințe</h2><p>Calendarul ședințelor oficiale ale departamentelor.</p></div><div className="status-chip"><i/> PROGRAMĂRI OFICIALE</div></div>
          <div className="empty-panel"><div className="empty-icon"><CalendarDays size={30}/></div><h3>Ședințele vor apărea aici</h3><p>Momentan nu există ședințe publicate. Zona este pregătită pentru programări, detalii și evidența prezenței.</p></div>
        </div>}
        {page==='participants' && <div className="page-wrap">
          <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / EVIDENȚĂ</div><h2>Participanți</h2><p>Registrul membrilor identificați în serverul DISCORD MAI.</p></div><div className="status-chip"><i/> {participants.length} MEMBRI</div></div>
          <div className="directory-intro"><div><span className="card-kicker">REGISTRU OFICIAL</span><h3>Personalul departamentelor</h3><p>Structura și gradele sunt sincronizate cu serverul Discord.</p></div><div className="directory-total"><Users size={18}/><b>{participants.length}</b><span>MEMBRI IDENTIFICAȚI</span></div></div>
          {participantsLoading ? <div className="empty-panel"><RefreshCw className="spin" size={25}/><h3>Se încarcă membrii Discord…</h3><p>Preluăm gradele și fotografiile din server.</p></div> : participantsError ? <div className="empty-panel"><h3>Nu am putut încărca lista</h3><p>{participantsError}</p><button className="retry-button" onClick={()=>{setPage('home');setTimeout(()=>setPage('participants'),20)}}>Reîncearcă</button></div> : <div className="department-columns">
            {['POLITIE','DIICOT'].map(dept => {
              const departmentMembers = participants.filter(m => (m.departments || []).some(d => d.department === dept));
              return <section className={`department-panel ${dept==='DIICOT'?'department-diicot':''}`} key={dept}>
                <header className="department-heading"><div className="department-emblem">{dept==='POLITIE'?<Shield size={23}/>:<ShieldCheck size={23}/>}</div><div><span>{dept==='POLITIE'?'STRUCTURĂ DE ORDINE PUBLICĂ':'DIRECȚIA DE INVESTIGARE'}</span><h3>{dept==='POLITIE'?'Poliție':'DIICOT'}</h3></div><b className="department-count">{departmentMembers.length}</b></header>
                <div className="department-list">
                  {departmentMembers.map(m => {
                    const d = m.departments.find(item => item.department === dept);
                    return <article className="member-card" key={`${dept}-${m.id}`}><img className="member-avatar" src={m.avatar} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/><div className="member-info"><b>{m.username}</b><span className="member-call">{`CALL SIGN · ${m.callSign || 'NEATRIBUIT'}`}</span><span className={`member-rank ${dept==='DIICOT'?'rank-diicot':''}`}>{d.rank}</span></div></article>;
                  })}
                  {!departmentMembers.length && <div className="department-empty">Nu există membri cu roluri configurate în acest departament.</div>}
                </div>
              </section>;
            })}
          </div>}
        </div>}
      </section>
    </main>}
    <footer className="footer"><span>© {new Date().getFullYear()} RUSH ROMANIA</span><span>PLATFORMĂ DE INSTRUIRE ȘI COORDONARE</span></footer>
  </div>;
}


createRoot(document.getElementById('root')).render(<App/>);

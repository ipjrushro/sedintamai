import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from './supabase';
import { Room, RoomEvent, Track } from 'livekit-client';
import { Shield, ShieldCheck, CalendarDays, Users, LogOut, LockKeyhole, ArrowUpRight, Menu, X, Radio, FileText, ChevronRight, RefreshCw, Plus, Mic, MicOff, PhoneOff, Video, Clock3, Headphones, CircleDot } from 'lucide-react';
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
  const [meetings, setMeetings] = useState([]);
  const [meetingsLoading, setMeetingsLoading] = useState(false);
  const [meetingError, setMeetingError] = useState('');
  const [showCreateMeeting, setShowCreateMeeting] = useState(false);
  const [meetingTitle, setMeetingTitle] = useState('');
  const [meetingDepartment, setMeetingDepartment] = useState('POLITIE');
  const [meetingDescription, setMeetingDescription] = useState('');
  const [activeMeeting, setActiveMeeting] = useState(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [liveRoom, setLiveRoom] = useState(null);
  const [roomMembers, setRoomMembers] = useState([]);
  const [shareEnabled, setShareEnabled] = useState(false);
  const [moderationBusy, setModerationBusy] = useState('');
  const [endingMeeting, setEndingMeeting] = useState(false);
  const [isLeader, setIsLeader] = useState(false);
  const [voiceError, setVoiceError] = useState('');
  const audioContainerRef = React.useRef(null);
  const screenShareContainerRef = React.useRef(null);
  const screenShareNodesRef = React.useRef(new Map());
  const pendingScreenSharesRef = React.useRef([]);
  const [screenShareCount, setScreenShareCount] = useState(0);
  const liveRoomRef = React.useRef(null);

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
            avatar: result.avatar || '',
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

  useEffect(() => {
    if (!session || page !== 'meetings' || !supabase) return;
    let cancelled = false;
    const loadMeetings = async () => {
      setMeetingsLoading(true); setMeetingError('');
      const { data, error: queryError } = await supabase.from('meetings').select('*').eq('status', 'live').order('created_at', { ascending: false });
      if (!cancelled) {
        if (queryError) setMeetingError(queryError.message);
        else setMeetings(data || []);
        setMeetingsLoading(false);
      }
    };
    loadMeetings();
    const channel = supabase.channel('rush-meetings-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meetings' }, loadMeetings)
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [session, page]);

  const createMeeting = async (e) => {
    e.preventDefault();
    if (!meetingTitle.trim()) return;
    setMeetingError('');
    const { data: result, error: insertError } = await supabase.from('meetings').insert({
      title: meetingTitle.trim(), department: meetingDepartment,
      description: meetingDescription.trim(), created_by: session.user.id,
      host_name: profile?.display_name || session.user.user_metadata?.full_name || 'Conducător',
      status: 'live'
    }).select().single();
    if (insertError) { setMeetingError(insertError.message); return; }
    setMeetings(current => [result, ...current]);
    setShowCreateMeeting(false); setMeetingTitle(''); setMeetingDescription('');
    await joinMeeting(result);
  };

  const syncRoomMembers = (room) => {
    const members = [room.localParticipant, ...Array.from(room.remoteParticipants.values())].map((participant) => {
      let metadata = {};
      try { metadata = participant.metadata ? JSON.parse(participant.metadata) : {}; } catch {}
      return {
        id: participant.identity,
        name: participant.name || 'Membru Discord',
        avatar: metadata.avatar || '',
        discordId: metadata.discordId || '',
        isLocal: participant.isLocal,
        canPublish: !!participant.permissions?.canPublish,
        microphoneEnabled: !!participant.isMicrophoneEnabled,
        hasMicrophoneTrack: !!participant.getTrackPublication?.(Track.Source.Microphone),
        leader: !!metadata.leader,
        speaking: !!participant.isSpeaking,
      };
    });
    setRoomMembers(members);
    const localMember = members.find(member => member.isLocal);
    if (localMember) setMicEnabled(localMember.microphoneEnabled);
  };

  const mountScreenShare = (track, participant) => {
    if (!track || track.kind !== Track.Kind.Video) return;
    if (!screenShareContainerRef.current) {
      if (!pendingScreenSharesRef.current.some(item => item.track === track)) pendingScreenSharesRef.current.push({ track, participant });
      return;
    }
    const key = `${participant.identity}:${track.sid || track.mediaStreamTrack?.id || 'screen'}`;
    if (screenShareNodesRef.current.has(key)) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'screen-share-feed';
    const video = document.createElement('video');
    video.autoplay = true; video.playsInline = true; video.muted = !!participant.isLocal;
    const label = document.createElement('div');
    label.className = 'screen-share-label';
    label.textContent = `${participant.name || 'Participant'} · ${participant.isLocal ? 'Ecranul tău' : 'Partajare ecran'}`;
    wrapper.append(video, label);
    screenShareContainerRef.current.appendChild(wrapper);
    track.attach(video);
    screenShareNodesRef.current.set(key, { track, wrapper });
    setScreenShareCount(screenShareNodesRef.current.size);
  };

  const unmountScreenShare = (track) => {
    pendingScreenSharesRef.current = pendingScreenSharesRef.current.filter(item => item.track !== track);
    for (const [key, item] of screenShareNodesRef.current.entries()) {
      if (item.track === track) {
        item.track.detach().forEach(element => element.remove());
        item.wrapper.remove();
        screenShareNodesRef.current.delete(key);
      }
    }
    setScreenShareCount(screenShareNodesRef.current.size);
  };

  const clearScreenShares = () => {
    pendingScreenSharesRef.current = [];
    for (const item of screenShareNodesRef.current.values()) {
      item.track.detach().forEach(element => element.remove());
      item.wrapper.remove();
    }
    screenShareNodesRef.current.clear();
    setScreenShareCount(0);
  };

  useEffect(() => {
    if (!activeMeeting || !screenShareContainerRef.current || !pendingScreenSharesRef.current.length) return;
    const pending = [...pendingScreenSharesRef.current];
    pendingScreenSharesRef.current = [];
    pending.forEach(item => mountScreenShare(item.track, item.participant));
  }, [activeMeeting]);

  const joinMeeting = async (meeting) => {
    setVoiceError('');
    clearScreenShares();
    try {
      const { data } = await supabase.auth.getSession();
      const accessToken = data.session?.access_token;
      if (!accessToken) throw new Error('Sesiunea a expirat. Reconectează-te.');
      const response = await fetch('/api/livekit/token', {
        method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ room: `rush-${meeting.id}` }), cache: 'no-store'
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Nu am putut obține accesul la sala vocală.');
      const room = new Room({ adaptiveStream: true, dynacast: true });
      room.on(RoomEvent.ParticipantConnected, () => syncRoomMembers(room));
      room.on(RoomEvent.ParticipantDisconnected, () => syncRoomMembers(room));
      room.on(RoomEvent.ParticipantPermissionsChanged, () => syncRoomMembers(room));
      room.on(RoomEvent.ActiveSpeakersChanged, () => syncRoomMembers(room));
      room.on(RoomEvent.TrackPublished, () => syncRoomMembers(room));
      room.on(RoomEvent.TrackUnpublished, () => syncRoomMembers(room));
      room.on(RoomEvent.TrackMuted, () => syncRoomMembers(room));
      room.on(RoomEvent.TrackUnmuted, () => syncRoomMembers(room));
      room.on(RoomEvent.TrackSubscribed, (track, publication, participant) => {
        if (track.kind === Track.Kind.Audio && audioContainerRef.current) {
          const element = track.attach(); element.autoplay = true; audioContainerRef.current.appendChild(element);
        }
        if (publication.source === Track.Source.ScreenShare) mountScreenShare(track, participant);
      });
      room.on(RoomEvent.LocalTrackPublished, (publication, participant) => {
        if (publication.source === Track.Source.ScreenShare && publication.track) {
          mountScreenShare(publication.track, participant || room.localParticipant);
          setShareEnabled(true);
        }
      });
      room.on(RoomEvent.LocalTrackUnpublished, (publication) => {
        if (publication.source === Track.Source.ScreenShare && publication.track) {
          unmountScreenShare(publication.track);
          setShareEnabled(false);
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => {
        if (track.kind === Track.Kind.Video) unmountScreenShare(track);
        track.detach().forEach(el => el.remove());
      });
      await room.connect(result.url, result.token);
      liveRoomRef.current = room; setLiveRoom(room); setIsLeader(!!result.leader);
      setMicEnabled(false); setActiveMeeting(meeting); syncRoomMembers(room);
      if (result.leader) {
        await room.localParticipant.setMicrophoneEnabled(true);
        setMicEnabled(true);
      }
    } catch (err) {
      setVoiceError(err?.message || 'Nu am putut intra în ședință.');
      setActiveMeeting(null);
    }
  };

  const endMeeting = async () => {
    if (!activeMeeting || !isLeader || endingMeeting) return;
    const confirmed = window.confirm('Sigur vrei să închizi această ședință pentru toți participanții?');
    if (!confirmed) return;
    setEndingMeeting(true); setMeetingError(''); setVoiceError('');
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch('/api/meetings/end', {
        method: 'POST',
        headers: { authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ meetingId: activeMeeting.id }),
        cache: 'no-store',
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Nu am putut închide ședința (${response.status}).`);
      if (liveRoomRef.current) { await liveRoomRef.current.disconnect(); liveRoomRef.current = null; }
      clearScreenShares();
      const closedMeetingId = activeMeeting.id;
      setLiveRoom(null); setRoomMembers([]); setActiveMeeting(null); setMicEnabled(false); setShareEnabled(false);
      setMeetings(current => current.filter(item => item.id !== closedMeetingId));
      setVoiceError(result.alreadyEnded ? 'Ședința era deja închisă. Sala a fost eliminată din sesiunea curentă.' : 'Ședința a fost închisă pentru toți participanții.');
      // Refresh the list from Supabase so the page cannot keep a stale live card.
      const { data: freshMeetings, error: refreshError } = await supabase.from('meetings').select('*').eq('status', 'live').order('created_at', { ascending: false });
      if (!refreshError && freshMeetings) setMeetings(freshMeetings);
    } catch (err) { setVoiceError(err.message || 'Nu am putut închide ședința.'); }
    finally { setEndingMeeting(false); }
  };

  const leaveMeeting = async () => {
    if (liveRoomRef.current) { await liveRoomRef.current.disconnect(); liveRoomRef.current = null; }
    clearScreenShares();
    setLiveRoom(null); setRoomMembers([]); setActiveMeeting(null); setMicEnabled(false); setShareEnabled(false); setVoiceError('');
  };

  const toggleMic = async () => {
    if (!liveRoomRef.current) return;
    try {
      const next = !micEnabled;
      await liveRoomRef.current.localParticipant.setMicrophoneEnabled(next);
      setMicEnabled(next);
    } catch (err) { setVoiceError(err.message || 'Nu am putut modifica microfonul.'); }
  };

  const toggleScreenShare = async () => {
    if (!liveRoomRef.current || !isLeader) {
      setVoiceError('Partajarea ecranului este disponibilă doar conducerii.');
      return;
    }
    try {
      const next = !shareEnabled;
      await liveRoomRef.current.localParticipant.setScreenShareEnabled(next);
      setShareEnabled(next);
    } catch (err) { setVoiceError(err.message || 'Partajarea ecranului nu a putut fi pornită.'); }
  };

  const setParticipantSpeaking = async (participant, allow) => {
    if (!isLeader || !liveRoomRef.current) return;
    setModerationBusy(participant);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch('/api/livekit/moderate', {
        method: 'POST', headers: { authorization: `Bearer ${data.session?.access_token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ room: `rush-${activeMeeting.id}`, participant, allow })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Comanda de moderare a eșuat.');
      // LiveKit broadcasts the updated participant permissions to everyone in the room.
      syncRoomMembers(liveRoomRef.current);
      window.setTimeout(() => { if (liveRoomRef.current) syncRoomMembers(liveRoomRef.current); }, 350);
    } catch (err) { setVoiceError(err.message || 'Nu am putut modifica permisiunea.'); }
    finally { setModerationBusy(''); }
  };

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
        <div className="side-bottom"><div className="profile-mini"><div className="avatar">{profile?.avatar ? <img src={profile.avatar} alt="" referrerPolicy="no-referrer"/> : (profile?.display_name || session.user.user_metadata?.full_name || 'R').slice(0,1).toUpperCase()}</div><div><b>{profile?.display_name || session.user.user_metadata?.full_name || session.user.email || 'Membru'}</b><small>{discordRoles?.departments?.length ? discordRoles.departments.map(item => `${item.department} · ${item.rank}`).join(' / ') : rolesLoading ? 'Se verifică rolurile Discord…' : (rolesError || 'Departament nealocat')}</small></div></div><button className="logout" onClick={logout}><LogOut size={16}/> Deconectare</button></div>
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
          <div className="dash-top"><div><div className="crumb">RUSH ROMANIA / CENTRU DE COMANDĂ</div><h2>Ședințe live</h2><p>Pornește o ședință, intră în sala vocală și discută în timp real.</p></div>{(discordRoles?.departments || []).some(d => ['1528758226437275791','1528758226437275788','1528758226437275787','1528758226437275786','1528758226428891368','1528758226420633746','1528758226420633745','1528758226416435219'].includes(d.roleId)) && <button className="primary-action" onClick={()=>setShowCreateMeeting(true)}><Plus size={17}/> Începe o ședință</button>}</div>
          <div className="meeting-hero"><div className="meeting-hero-orb"><Radio size={35}/></div><div><span className="card-kicker">LIVE CLASSROOM</span><h3>Un singur loc. Toată echipa.</h3><p>Ședințe pentru Poliție și DIICOT, cu sală vocală direct în browser.</p></div><div className="live-pill"><i/> SISTEM VOCAL</div></div>
          {meetingError && <div className="meeting-error">{meetingError}</div>}
          {voiceError && <div className="meeting-error">{voiceError}</div>}
          {showCreateMeeting && (discordRoles?.departments || []).some(d => ['1528758226437275791','1528758226437275788','1528758226437275787','1528758226437275786','1528758226428891368','1528758226420633746','1528758226420633745','1528758226416435219'].includes(d.roleId)) && <form className="meeting-create" onSubmit={createMeeting}>
            <div className="meeting-create-head"><div><span className="card-kicker">CONFIGURARE</span><h3>Pornește o ședință nouă</h3></div><button type="button" className="icon-button" onClick={()=>setShowCreateMeeting(false)}><X size={18}/></button></div>
            <label>Titlul ședinței<input required value={meetingTitle} onChange={e=>setMeetingTitle(e.target.value)} placeholder="Ex: Ședință operativă săptămânală"/></label>
            <label>Departament<select value={meetingDepartment} onChange={e=>setMeetingDepartment(e.target.value)}><option value="POLITIE">Poliție</option><option value="DIICOT">DIICOT</option><option value="COMUN">Poliție + DIICOT</option></select></label>
            <label>Descriere<textarea value={meetingDescription} onChange={e=>setMeetingDescription(e.target.value)} placeholder="Subiecte și informații pentru participanți…"/></label>
            <button className="primary-action" type="submit"><Radio size={16}/> Creează și intră în ședință</button>
          </form>}
          {activeMeeting && <section className="voice-room">
            <div className="classroom-topline"><div className="classroom-live"><span className="live-pulse"/> ȘEDINȚĂ ÎN DIRECT <span className="classroom-divider">/</span> RUSH ROMANIA</div><div className="classroom-top-actions">{isLeader && <button className="classroom-end" onClick={endMeeting} disabled={endingMeeting}><PhoneOff size={16}/> {endingMeeting?'Se închide…':'Închide ședința'}</button>}</div></div>
            <div className="classroom-heading"><div><span className="card-kicker">SALĂ DE CONFERINȚĂ · {activeMeeting.department}</span><h3>{activeMeeting.title}</h3><p>{activeMeeting.description || 'Ședință oficială Rush Romania'}</p></div><div className="classroom-attendance"><Users size={17}/><b>{Math.max(roomMembers.length, 1)}</b><span>ÎN SALĂ</span></div></div>
            <div className="classroom-layout"><div className="classroom-main"><div className="classroom-grid">
              <div className="classroom-person self"><div className="classroom-avatar">{roomMembers.find(m=>m.isLocal)?.avatar ? <img src={roomMembers.find(m=>m.isLocal).avatar} alt="" referrerPolicy="no-referrer"/> : (profile?.display_name||'R').slice(0,1).toUpperCase()}</div><div className="classroom-person-info"><b>{profile?.display_name || roomMembers.find(m=>m.isLocal)?.name || 'Tu'}</b><span>{micEnabled?'Microfon pornit':'Microfon oprit'}</span></div><span className={`mic-state ${micEnabled?'on':'off'}`}>{micEnabled?<Mic size={15}/>:<MicOff size={15}/>}</span><em>EU</em></div>
              {roomMembers.filter(m => !m.isLocal).map(member => <div className={`classroom-person ${member.speaking ? 'speaking' : ''}`} key={member.id}><div className="classroom-avatar remote">{member.avatar ? <img src={member.avatar} alt="" referrerPolicy="no-referrer"/> : member.name.slice(0,1).toUpperCase()}</div><div className="classroom-person-info"><b>{member.name}</b><span>{member.speaking ? 'Vorbește acum' : member.microphoneEnabled ? 'Microfon pornit' : member.canPublish ? 'Microfon oprit' : 'Microfon blocat de conducere'}</span></div><span className={`mic-state ${member.microphoneEnabled ? 'on' : 'off'}`}>{member.microphoneEnabled ? <Mic size={15}/> : <MicOff size={15}/>}</span></div>)}
              {roomMembers.length <= 1 && <div className="classroom-waiting"><div className="waiting-rings"><Users size={27}/></div><b>Invită echipa în sală</b><span>Participanții care se conectează vor apărea aici automat.</span></div>}
              </div></div><aside className="classroom-sidebar"><div className="classroom-side-title"><Users size={16}/> Participanți <b>{Math.max(roomMembers.length,1)}</b></div>{(roomMembers.length?roomMembers:[{id:session.user.id,name:profile?.display_name||'Tu',isLocal:true}]).map(member=><div className="classroom-member" key={member.id}><span className="classroom-member-avatar">{member.avatar ? <img src={member.avatar} alt="" referrerPolicy="no-referrer"/> : member.name.slice(0,1).toUpperCase()}</span><div className="classroom-member-copy"><b>{member.name}</b><small>{member.isLocal?'Tu':(member.canPublish?'Microfon permis':'Microfon blocat')}</small></div>{member.isLocal ? (micEnabled?<Mic size={14}/>:<MicOff size={14}/>) : isLeader ? <button className={`moderation-button ${member.canPublish?'allowed':'blocked'}`} disabled={moderationBusy===member.id} onClick={()=>setParticipantSpeaking(member.id,!member.canPublish)} title={member.canPublish?'Blochează microfonul':'Permite participantului să pornească microfonul'}>{moderationBusy===member.id?<RefreshCw size={13} className="spin"/>:member.canPublish?<><MicOff size={13}/> Pune pe mute</>:<><Mic size={13}/> Dă unmute</>}</button> : <span className={`member-mic-indicator ${member.canPublish?'allowed':'blocked'}`}>{member.canPublish?<Mic size={14}/>:<MicOff size={14}/>}</span>}</div>)}<div className="classroom-secure"><ShieldCheck size={16}/> {isLeader?'Controale de moderare active':'Conexiune audio securizată'}</div></aside></div>
            <section className={`screen-share-stage ${screenShareCount ? 'has-share' : ''}`}>
              <div className="screen-share-stage-head"><div><span className="card-kicker">PREZENTARE LIVE</span><b>{screenShareCount ? 'Ecran partajat' : 'Spațiu de prezentare'}</b></div><span className={`screen-share-status ${screenShareCount ? 'active' : ''}`}><i/>{screenShareCount ? `${screenShareCount} PARTAJARE ACTIVĂ` : 'ÎN AȘTEPTAREA PARTAJĂRII'}</span></div>
              <div ref={screenShareContainerRef} className="screen-share-feeds" />
              {!screenShareCount && <div className="screen-share-empty"><div><Video size={25}/></div><b>Nicio prezentare în desfășurare</b><span>Când un participant partajează ecranul, prezentarea apare aici pentru toată sala.</span></div>}
            </section>
            <div ref={audioContainerRef} className="livekit-audio-output" aria-hidden="true"/><div className="classroom-toolbar"><div className="toolbar-status"><span className="live-pulse"/> Sala este activă</div><button className={`voice-control ${micEnabled?'':'muted'}`} onClick={toggleMic} disabled={!roomMembers.find(m=>m.isLocal)?.canPublish && !isLeader}>{micEnabled?<Mic size={19}/>:<MicOff size={19}/>}<span>{micEnabled?'Oprește microfonul':(roomMembers.find(m=>m.isLocal)?.canPublish || isLeader?'Pornește microfonul':'Microfon blocat')}</span></button>{isLeader && <button className="voice-control share-control" onClick={toggleScreenShare}><Video size={18}/><span>{shareEnabled?'Oprește partajarea':'Partajează ecranul'}</span></button>}<button className="leave-button" onClick={leaveMeeting}><PhoneOff size={18}/><span>Ieși din ședință</span></button></div>
          </section>}
          <div className="meeting-list-head"><div><span className="card-kicker">AGENDA OPERAȚIONALĂ</span><h3>Ședințe disponibile</h3></div><span className="meeting-total">{meetings.filter(meeting => meeting.status === 'live').length} ȘEDINȚE</span></div>
          {meetingsLoading ? <div className="empty-panel"><RefreshCw className="spin" size={25}/><h3>Se încarcă ședințele…</h3></div> : meetings.some(meeting => meeting.status === 'live') ? <div className="meeting-list">{meetings.filter(meeting => meeting.status === 'live').map(meeting=><article className="meeting-card" key={meeting.id}><div className={`meeting-dept-icon ${meeting.department==='DIICOT'?'red':''}`}><CalendarDays size={21}/></div><div className="meeting-card-info"><div className="meeting-card-meta"><span>{meeting.department}</span><span><Clock3 size={12}/> {new Date(meeting.created_at).toLocaleString('ro-RO')}</span></div><h4>{meeting.title}</h4><p>{meeting.description || 'Ședință oficială Rush Romania.'}</p><small>Organizator: {meeting.host_name || 'Conducere'}</small></div><button className="join-button" onClick={()=>joinMeeting(meeting)}><Radio size={15}/> Conectează-te</button></article>)}</div> : <div className="empty-panel"><div className="empty-icon"><CalendarDays size={30}/></div><h3>Nu există ședințe active</h3><p>Poți începe o ședință nouă folosind butonul din partea de sus.</p></div>}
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


function RemoteAudio({ stream }) {
  const ref = React.useRef(null);
  useEffect(() => { if (ref.current) { ref.current.srcObject = stream; ref.current.play().catch(()=>{}); } }, [stream]);
  return <audio ref={ref} autoPlay playsInline />;
}

createRoot(document.getElementById('root')).render(<App/>);

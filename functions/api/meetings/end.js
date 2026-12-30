import { RoomServiceClient } from 'livekit-server-sdk';
const GUILD_ID = '1528758226252988488';
const LEADERSHIP = new Set(['1528758226437275791','1528758226437275788','1528758226437275787','1528758226437275786','1528758226428891368','1528758226420633746','1528758226420633745','1528758226416435219']);
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
export async function onRequestPost({ request, env }) {
  try {
    for (const key of ['VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','DISCORD_BOT_TOKEN','SUPABASE_SERVICE_ROLE_KEY','LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET']) if (!env[key]) return json({error:`Lipsește variabila ${key} în Cloudflare Pages.`},500);
    const auth = request.headers.get('authorization') || '', bearer = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!bearer) return json({error:'Autentificare necesară.'},401);
    const ar = await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/,'')}/auth/v1/user`, {headers:{apikey:env.VITE_SUPABASE_ANON_KEY,authorization:`Bearer ${bearer}`}});
    if (!ar.ok) return json({error:'Sesiunea a expirat. Reconectează-te.'},401);
    const user = await ar.json(), identity = (user.identities || []).find(x=>x.provider==='discord'), did = user.user_metadata?.provider_id || identity?.identity_data?.provider_id || identity?.identity_data?.sub;
    if (!did) return json({error:'Nu am putut identifica utilizatorul Discord.'},400);
    const mr = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${did}`,{headers:{authorization:`Bot ${env.DISCORD_BOT_TOKEN}`}});
    if (!mr.ok) return json({error:'Nu am putut verifica rolurile Discord.'},403);
    const member = await mr.json();
    if (!(member.roles || []).some(id=>LEADERSHIP.has(id))) return json({error:'Doar conducerea Poliției sau DIICOT poate închide o ședință.'},403);
    const body = await request.json(), meetingId = String(body.meetingId || '');
    if (!/^[0-9a-f-]{36}$/i.test(meetingId)) return json({error:'ID-ul ședinței este invalid.'},400);
    const db = await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/,'')}/rest/v1/meetings?id=eq.${meetingId}&status=eq.live`, {method:'PATCH',headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,authorization:`Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,'content-type':'application/json',prefer:'return=representation'},body:JSON.stringify({status:'ended'})});
    if (!db.ok) {
      const detail = await db.text().catch(() => '');
      return json({error:`Nu am putut închide ședința în baza de date (${db.status}). ${detail.slice(0, 500)}`},502);
    }
    const updated = await db.json();
    if (!updated.length) return json({error:'Ședința este deja închisă sau nu mai există.'},409);
    const service = new RoomServiceClient(env.LIVEKIT_URL,env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET);
    try { await service.deleteRoom(`rush-${meetingId}`); } catch (e) { if (!String(e?.message||'').toLowerCase().includes('not found')) throw e; }
    return json({ok:true,meeting:updated[0]});
  } catch (e) { return json({error:e?.message||'A apărut o eroare la închiderea ședinței.'},500); }
}

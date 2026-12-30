import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';

const GUILD_ID = '1528758226252988488';
const LEADERSHIP = new Set([
  '1528758226437275791', '1528758226437275788', '1528758226437275787',
  '1528758226437275786', '1528758226428891368', '1528758226420633746',
  '1528758226420633745', '1528758226416435219'
]);

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store, max-age=0',
    'pragma': 'no-cache'
  }
});

function clean(value) {
  return String(value ?? '').trim();
}

function liveKitUrls(value) {
  const configured = clean(value).replace(/\/+$/, '');
  if (!configured) throw new Error('LIVEKIT_URL este goală.');
  let parsed;
  try { parsed = new URL(configured); }
  catch { throw new Error('LIVEKIT_URL nu este un URL valid.'); }
  if (!['https:', 'http:', 'wss:', 'ws:'].includes(parsed.protocol)) {
    throw new Error('LIVEKIT_URL trebuie să înceapă cu https:// sau wss://.');
  }
  const httpUrl = configured.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  const wsUrl = configured.replace(/^https:/i, 'wss:').replace(/^http:/i, 'ws:');
  return { httpUrl, wsUrl };
}

export async function onRequestPost({ request, env }) {
  try {
    const required = [
      'LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET',
      'DISCORD_BOT_TOKEN', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY'
    ];
    for (const key of required) {
      if (!clean(env[key])) return json({ error: `Lipsește variabila ${key} în Cloudflare Pages.` }, 500);
    }

    const apiKey = clean(env.LIVEKIT_API_KEY);
    const apiSecret = clean(env.LIVEKIT_API_SECRET);
    const { httpUrl, wsUrl } = liveKitUrls(env.LIVEKIT_URL);

    const auth = request.headers.get('authorization') || '';
    const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
    if (!bearer) return json({ error: 'Autentificare necesară. Reconectează-te la site.' }, 401);

    const supabaseUrl = clean(env.VITE_SUPABASE_URL).replace(/\/+$/, '');
    const supabaseResponse = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: clean(env.VITE_SUPABASE_ANON_KEY),
        authorization: `Bearer ${bearer}`
      }
    });
    if (!supabaseResponse.ok) return json({ error: 'Sesiunea Supabase a expirat sau nu este validă. Deconectează-te și autentifică-te din nou.' }, 401);

    const user = await supabaseResponse.json();
    const identity = (user.identities || []).find(item => item.provider === 'discord');
    const discordId = user.user_metadata?.provider_id || identity?.identity_data?.provider_id || identity?.identity_data?.sub;
    if (!discordId) return json({ error: 'Nu am putut identifica utilizatorul Discord asociat contului.' }, 400);

    const memberResponse = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${discordId}`, {
      headers: { authorization: `Bot ${clean(env.DISCORD_BOT_TOKEN)}` }
    });
    if (!memberResponse.ok) {
      return json({ error: memberResponse.status === 404
        ? 'Nu ești membru în serverul Discord configurat pentru ședințe.'
        : `Verificarea rolurilor Discord a eșuat (HTTP ${memberResponse.status}).` }, 403);
    }

    const member = await memberResponse.json();
    const leader = (member.roles || []).some(id => LEADERSHIP.has(String(id)));
    const body = await request.json().catch(() => ({}));
    const roomName = String(body.room || '').trim();
    if (!/^[\w-]{1,100}$/.test(roomName)) return json({ error: 'Sala ședinței este invalidă.' }, 400);

    // Verify the configured API key/secret against LiveKit before issuing a JWT.
    // This turns a vague client-side "invalid token" into a useful server-side error.
    try {
      const service = new RoomServiceClient(httpUrl, apiKey, apiSecret);
      await service.listRooms([roomName]);
    } catch (error) {
      const message = String(error?.message || '');
      return json({ error: `LiveKit nu acceptă API Key / API Secret configurate în Cloudflare. Verifică să fie din același proiect LiveKit. ${message.slice(0, 180)}` }, 502);
    }

    const displayName = member.nick || member.user?.global_name || member.user?.username || 'Membru Discord';
    const accessToken = new AccessToken(apiKey, apiSecret, {
      identity: String(user.id),
      name: displayName,
      ttl: '2h',
      metadata: JSON.stringify({ discordId: String(discordId), leader })
    });
    accessToken.addGrant({
      roomJoin: true,
      room: roomName,
      canSubscribe: true,
      canPublish: leader,
      canPublishData: true
    });

    const jwt = await accessToken.toJwt();
    if (typeof jwt !== 'string' || jwt.split('.').length !== 3) {
      return json({ error: 'LiveKit SDK nu a putut genera un token JWT valid.' }, 500);
    }

    return json({ token: jwt, url: wsUrl, identity: String(user.id), name: displayName, leader });
  } catch (error) {
    return json({ error: error?.message || 'A apărut o eroare la generarea tokenului LiveKit.' }, 500);
  }
}

const GUILD_ID = '1528758226252988488';

const DEPARTMENTS = {
  POLITIE: [
    ['RESPONSABIL GUVERNAMENTALE', '1528758226437275791'],
    ['CHESTOR GENERAL', '1528758226437275788'],
    ['CHESTOR PRINCIPAL', '1528758226437275787'],
    ['CHESTOR SECUNDAR', '1528758226437275786'],
    ['COMISAR ȘEF', '1528758226428891368'],
    ['COMISAR', '1528758226428891366'],
    ['SUB-COMISAR', '1528758226428891365'],
    ['INSPECTOR PRINCIPAL', '1528758226428891364'],
    ['INSPECTOR', '1528758226428891363'],
    ['SUB INSPECTOR', '1528758226428891362'],
    ['AGENT ȘEF PRINCIPAL', '1528758226428891361'],
    ['AGENT ȘEF ADJUNCT', '1528758226428891360'],
    ['AGENT PRINCIPAL', '1528758226428891359'],
    ['AGENT', '1528758226420633752'],
    ['CADET', '1528758226420633750'],
  ],
  DIICOT: [
    ['PROCUROR ȘEF DIICOT', '1528758226420633746'],
    ['PROCUROR ȘEF ADJUNCT DIICOT', '1528758226420633745'],
    ['PROCUROR DIICOT', '1528758226420633744'],
    ['COORDONATOR DIICOT', '1528758226416435219'],
    ['COMISAR ȘEF DIICOT', '1528758226416435217'],
    ['COMISAR DIICOT', '1528758226416435216'],
    ['SUB COMISAR DIICOT', '1584606731017789573'],
    ['INSPECTOR PRINCIPAL DIICOT', '1569348460950458368'],
    ['INSPECTOR DIICOT', '1528758226416435213'],
    ['SUB INSPECTOR DIICOT', '1584606007970242651'],
    ['AGENT PRINCIPAL DIICOT', '1528758226416435210'],
    ['AGENT OPERATIV DIICOT', '1584605756148162642'],
    ['AGENT STAGIAR DIICOT', '1528758226407919644'],
  ],
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

export async function onRequestGet({ request, env }) {
  const auth = request.headers.get('authorization') || '';
  const accessToken = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!accessToken) return json({ error: 'Autentificare necesară.' }, 401);

  if (!env.DISCORD_BOT_TOKEN) {
    return json({ error: 'Tokenul botului nu este configurat în Cloudflare.' }, 500);
  }
  if (!env.VITE_SUPABASE_URL || !env.VITE_SUPABASE_ANON_KEY) {
    return json({ error: 'Configurarea Supabase pentru verificarea sesiunii lipsește.' }, 500);
  }

  // Validate the Supabase access token server-side; never trust a Discord ID sent by the browser.
  const userResponse = await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/, '')}/auth/v1/user`, {
    headers: {
      apikey: env.VITE_SUPABASE_ANON_KEY,
      authorization: `Bearer ${accessToken}`,
    },
  });
  if (!userResponse.ok) return json({ error: 'Sesiunea Discord a expirat. Conectează-te din nou.' }, 401);
  const user = await userResponse.json();
  const discordIdentity = (user?.identities || []).find((identity) => identity.provider === 'discord');
  const discordId =
    user?.user_metadata?.provider_id ||
    discordIdentity?.identity_data?.provider_id ||
    discordIdentity?.identity_data?.sub ||
    discordIdentity?.identity_data?.id ||
    user?.user_metadata?.sub;
  if (!discordId || !/^\d{17,20}$/.test(String(discordId))) {
    return json({ error: 'Nu am putut identifica ID-ul Discord al contului.' }, 400);
  }

  const guildId = env.DISCORD_GUILD_ID || GUILD_ID;
  if (guildId !== GUILD_ID) return json({ error: 'ID-ul serverului Discord nu corespunde configurării site-ului.' }, 500);

  const memberResponse = await fetch(`https://discord.com/api/v10/guilds/${guildId}/members/${discordId}`, {
    headers: { authorization: `Bot ${env.DISCORD_BOT_TOKEN}` },
  });
  if (memberResponse.status === 404) {
    return json({ member: false, department: null, rank: null, message: 'Nu ești membru în serverul DISCORD MAI.' }, 200);
  }
  if (!memberResponse.ok) {
    return json({ error: `Discord API a răspuns cu statusul ${memberResponse.status}. Verifică botul și accesul lui la server.` }, 502);
  }

  const member = await memberResponse.json();
  const roleIds = new Set(member.roles || []);
  const matches = Object.entries(DEPARTMENTS).flatMap(([department, ranks]) => {
    const found = ranks.find(([, roleId]) => roleIds.has(roleId));
    return found ? [{ department, rank: found[0], roleId: found[1] }] : [];
  });

  return json({
    member: true,
    discordId: String(discordId),
    username: member.user?.global_name || member.user?.username || user.user_metadata?.full_name || 'Membru Discord',
    avatar: member.user?.avatar
      ? `https://cdn.discordapp.com/avatars/${discordId}/${member.user.avatar}.${member.user.avatar.startsWith('a_') ? 'gif' : 'png'}?size=128`
      : `https://cdn.discordapp.com/embed/avatars/${Number(member.user?.discriminator || 0) % 5}.png`,
    departments: matches,
    department: matches.length === 1 ? matches[0].department : null,
    rank: matches.length === 1 ? matches[0].rank : null,
    message: matches.length > 1 ? 'Ai roluri în ambele departamente. Afișăm ambele apartenențe.' : undefined,
  });
}

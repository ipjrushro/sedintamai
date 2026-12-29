const GUILD_ID = '1528758226252988488';
const DEPARTMENTS = {
  POLITIE: [
    ['RESPONSABIL GUVERNAMENTALE','1528758226437275791'],['CHESTOR GENERAL','1528758226437275788'],
    ['CHESTOR PRINCIPAL','1528758226437275787'],['CHESTOR SECUNDAR','1528758226437275786'],
    ['COMISAR ȘEF','1528758226428891368'],['COMISAR','1528758226428891366'],['SUB-COMISAR','1528758226428891365'],
    ['INSPECTOR PRINCIPAL','1528758226428891364'],['INSPECTOR','1528758226428891363'],['SUB INSPECTOR','1528758226428891362'],
    ['AGENT ȘEF PRINCIPAL','1528758226428891361'],['AGENT ȘEF ADJUNCT','1528758226428891360'],
    ['AGENT PRINCIPAL','1528758226428891359'],['AGENT','1528758226420633752'],['CADET','1528758226420633750']
  ],
  DIICOT: [
    ['PROCUROR ȘEF DIICOT','1528758226420633746'],['PROCUROR ȘEF ADJUNCT DIICOT','1528758226420633745'],
    ['PROCUROR DIICOT','1528758226420633744'],['COORDONATOR DIICOT','1528758226416435219'],
    ['COMISAR ȘEF DIICOT','1528758226416435217'],['COMISAR DIICOT','1528758226416435216'],
    ['SUB COMISAR DIICOT','1584606731017789573'],['INSPECTOR PRINCIPAL DIICOT','1569348460950458368'],
    ['INSPECTOR DIICOT','1528758226416435213'],['SUB INSPECTOR DIICOT','1584606007970242651'],
    ['AGENT PRINCIPAL DIICOT','1528758226416435210'],['AGENT OPERATIV DIICOT','1584605756148162642'],
    ['AGENT STAGIAR DIICOT','1528758226407919644']
  ]
};
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}})}
export async function onRequestGet({request,env}) {
 const auth=request.headers.get('authorization')||'';
 const token=auth.startsWith('Bearer ')?auth.slice(7):'';
 if(!token)return json({error:'Autentificare necesară.'},401);
 if(!env.DISCORD_BOT_TOKEN||!env.VITE_SUPABASE_URL||!env.VITE_SUPABASE_ANON_KEY)return json({error:'Lipsesc variabilele Cloudflare pentru Discord/Supabase.'},500);
 const u=await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/,'')}/auth/v1/user`,{headers:{apikey:env.VITE_SUPABASE_ANON_KEY,authorization:`Bearer ${token}`}});
 if(!u.ok)return json({error:'Sesiunea a expirat. Reconectează-te.'},401);
 const user=await u.json();
 const guildId=env.DISCORD_GUILD_ID||GUILD_ID;
 if(guildId!==GUILD_ID)return json({error:'ID server Discord incorect.'},500);
 const members=[];
 let after='0';
 for(let page=0;page<10;page++){
   const r=await fetch(`https://discord.com/api/v10/guilds/${guildId}/members?limit=1000${after!=='0'?`&after=${after}`:''}`,{headers:{authorization:`Bot ${env.DISCORD_BOT_TOKEN}`}});
   if(!r.ok)return json({error:`Discord API: ${r.status}. Verifică botul și permisiunile.`},502);
   const batch=await r.json();
   if(!Array.isArray(batch))return json({error:'Răspuns Discord invalid.'},502);
   members.push(...batch);
   if(batch.length<1000)break;
   after=batch[batch.length-1].user.id;
 }
 const list=[];
 for(const m of members){
   const roleSet=new Set(m.roles||[]);
   const departments=[];
   for(const [department,ranks] of Object.entries(DEPARTMENTS)){
     const found=ranks.find(([,id])=>roleSet.has(id));
     if(found)departments.push({department,rank:found[0],roleId:found[1]});
   }
   if(!departments.length)continue;
   const user=m.user||{};
   const avatar=user.avatar
     ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${user.avatar.startsWith('a_')?'gif':'png'}?size=128`
     : `https://cdn.discordapp.com/embed/avatars/${Number(user.discriminator||0)%5}.png`;
   list.push({id:user.id,username:user.global_name||user.username||'Membru Discord',avatar,departments,callSign:m.nick||null});
 }
 const rankOrder = { POLITIE: DEPARTMENTS.POLITIE.map(([name])=>name), DIICOT: DEPARTMENTS.DIICOT.map(([name])=>name) };
 list.sort((a,b)=>{
   const da=a.departments[0], db=b.departments[0];
   return da.department.localeCompare(db.department) ||
     rankOrder[da.department].indexOf(da.rank)-rankOrder[db.department].indexOf(db.rank) ||
     a.username.localeCompare(b.username,'ro');
 });
 return json({members:list,total:list.length});
}

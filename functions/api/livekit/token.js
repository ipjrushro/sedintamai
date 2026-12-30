import { AccessToken, TrackSource } from 'livekit-server-sdk';
const GUILD_ID='1528758226252988488';
const LEADERSHIP=new Set(['1528758226437275791','1528758226437275788','1528758226437275787','1528758226437275786','1528758226428891368','1528758226420633746','1528758226420633745','1528758226416435219']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestPost({request,env}){try{
 for(const k of ['LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET','DISCORD_BOT_TOKEN','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'])if(!env[k])return json({error:`Lipsește variabila ${k} în Cloudflare.`},500);
 const auth=request.headers.get('authorization')||'', bearer=auth.startsWith('Bearer ')?auth.slice(7):'';if(!bearer)return json({error:'Autentificare necesară.'},401);
 const ur=await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/,'')}/auth/v1/user`,{headers:{apikey:env.VITE_SUPABASE_ANON_KEY,authorization:`Bearer ${bearer}`}});if(!ur.ok)return json({error:'Sesiunea a expirat. Reconectează-te.'},401);
 const user=await ur.json(), identity=(user.identities||[]).find(x=>x.provider==='discord'), did=user.user_metadata?.provider_id||identity?.identity_data?.provider_id||identity?.identity_data?.sub;if(!did)return json({error:'Nu am putut identifica utilizatorul Discord.'},400);
 const mr=await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${did}`,{headers:{authorization:`Bot ${env.DISCORD_BOT_TOKEN}`}});if(!mr.ok)return json({error:mr.status===404?'Nu ești membru în serverul Discord.':'Verificarea rolurilor Discord a eșuat.'},403);
 const member=await mr.json(), leader=(member.roles||[]).some(id=>LEADERSHIP.has(id)), body=await request.json(), room=String(body.room||'');if(!/^[\w-]{1,100}$/.test(room))return json({error:'Sală invalidă.'},400);
 const name=member.nick||member.user?.global_name||member.user?.username||'Membru Discord';
 const discordUser=member.user||{};
 const avatar=discordUser.avatar?`https://cdn.discordapp.com/avatars/${did}/${discordUser.avatar}.${discordUser.avatar.startsWith('a_')?'gif':'png'}?size=128`:`https://cdn.discordapp.com/embed/avatars/${Number(discordUser.discriminator||0)%5}.png`;
 // Everyone may publish microphone audio. Only leadership receives screen-share sources.
 const publishSources=leader?[TrackSource.MICROPHONE,TrackSource.CAMERA,TrackSource.SCREEN_SHARE,TrackSource.SCREEN_SHARE_AUDIO]:[TrackSource.MICROPHONE];
 const token=new AccessToken(env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET,{identity:user.id,name,ttl:'2h',metadata:JSON.stringify({discordId:did,leader,avatar})});
 token.addGrant({roomJoin:true,room,canSubscribe:true,canPublish:true,canPublishSources:publishSources,canPublishData:true});
 return json({token:await token.toJwt(),url:env.LIVEKIT_URL,identity:user.id,name,leader,avatar});
 }catch(e){return json({error:e.message||'Eroare LiveKit.'},500)}}

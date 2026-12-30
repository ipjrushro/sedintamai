import { RoomServiceClient, TrackSource } from 'livekit-server-sdk';
const GUILD_ID='1528758226252988488';
const LEADERSHIP=new Set(['1528758226437275791','1528758226437275788','1528758226437275787','1528758226437275786','1528758226428891368','1528758226420633746','1528758226420633745','1528758226416435219']);
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
export async function onRequestPost({request,env}){try{
 for(const k of ['LIVEKIT_URL','LIVEKIT_API_KEY','LIVEKIT_API_SECRET','DISCORD_BOT_TOKEN','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'])if(!env[k])return json({error:`Lipsește variabila ${k} în Cloudflare.`},500);
 const auth=request.headers.get('authorization')||'',bearer=auth.startsWith('Bearer ')?auth.slice(7):'';if(!bearer)return json({error:'Autentificare necesară.'},401);
 const ur=await fetch(`${env.VITE_SUPABASE_URL.replace(/\/$/,'')}/auth/v1/user`,{headers:{apikey:env.VITE_SUPABASE_ANON_KEY,authorization:`Bearer ${bearer}`}});if(!ur.ok)return json({error:'Sesiune invalidă.'},401);
 const user=await ur.json(),identity=(user.identities||[]).find(x=>x.provider==='discord'),did=user.user_metadata?.provider_id||identity?.identity_data?.provider_id||identity?.identity_data?.sub;if(!did)return json({error:'Nu am putut identifica utilizatorul Discord.'},400);
 const mr=await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${did}`,{headers:{authorization:`Bot ${env.DISCORD_BOT_TOKEN}`}});if(!mr.ok)return json({error:'Nu am putut verifica rolurile Discord.'},403);const member=await mr.json();if(!(member.roles||[]).some(id=>LEADERSHIP.has(id)))return json({error:'Doar conducerea Poliției sau DIICOT poate administra microfoanele.'},403);
 const body=await request.json(),room=String(body.room||''),participant=String(body.participant||''),allow=body.allow;if(!/^[\w-]{1,100}$/.test(room)||!participant||typeof allow!=='boolean')return json({error:'Date incomplete sau invalide.'},400);
 const svc=new RoomServiceClient(env.LIVEKIT_URL,env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET);
 const target=await svc.getParticipant(room,participant);let metadata={};try{metadata=JSON.parse(target.metadata||'{}')}catch{}
 const sources=metadata.leader?[TrackSource.MICROPHONE,TrackSource.CAMERA,TrackSource.SCREEN_SHARE,TrackSource.SCREEN_SHARE_AUDIO]:[TrackSource.MICROPHONE];
 await svc.updateParticipant(room,participant,{permission:{canSubscribe:true,canPublish:allow,canPublishSources:allow?sources:[],canPublishData:true}});
 return json({ok:true,allow,participant});
 }catch(e){return json({error:e.message||'Eroare la moderare.'},500)}}

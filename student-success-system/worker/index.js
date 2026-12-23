import {premiumArt} from '../src/world.js'
import {hasPremium,needsMembership,insights,sampleWeek} from './study.js'
import {validStudy,isDay} from '../src/study.js'
import {billing} from './paypal.js';
const enc = new TextEncoder();
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2,'0')).join('');
const digest = async x => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(x)));
const hex = async x => Array.from(await digest(x), b=>b.toString(16).padStart(2,'0')).join('');
const challenge = async x => btoa(String.fromCharCode(...await digest(x))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const cookie = (name,value,age) => '__Host-'+name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const readCookie = (req,name) => (req.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-'+name+'='))?.split('=')[1]||'';
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const json = (body,status=200,extra={}) => Response.json(body,{status,headers:{...headers,...extra}});
const redirect = (location,cookies=[]) => {const h=new Headers({...headers,Location:location});for(const c of cookies)h.append('Set-Cookie',c);return new Response(null,{status:303,headers:h})};
const now = () => Math.floor(Date.now()/1000);
const validToken = x => /^[a-f0-9]{64}$/.test(x);
async function session(req,env) {
 const token=readCookie(req,'sss_session');
 if(!validToken(token)) return null;
 return env.DB.prepare('SELECT users.id,users.email,users.name FROM sessions JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires_at>?').bind(await hex(token),now()).first();
}
function validData(data){
 if(!data||!Array.isArray(data.tasks)||!Array.isArray(data.grades)||data.tasks.length>300||data.grades.length>300)return false;
 const str=(x,max)=>typeof x==='string'&&x.length<=max;
 const num=x=>(typeof x==='number'||typeof x==='string')&&String(x).length<=20&&Number.isFinite(Number(x));
 if(data.study!==undefined&&!validStudy(data.study))return false;
 return data.tasks.every(t=>t&&str(t.id,100)&&str(t.title,500)&&str(t.category,100)&&str(t.date,30)&&typeof t.done==='boolean'&&(t.completedOn===undefined||isDay(t.completedOn)))&&data.grades.every(g=>g&&str(g.id,100)&&num(g.score)&&num(g.weight));
}
export async function handle(req,env){
 const url=new URL(req.url), path=url.pathname;
 if(!path.startsWith('/api/'))return env.ASSETS.fetch(req);
 if(!env.DB)return json({error:'Account service is not configured.'},503);
 const origin=env.PUBLIC_ORIGIN;
 if(!origin||url.origin!==origin)return json({error:'Invalid origin'},403);
 // /api/* runs before static assets. Keep subscription-only art out of shared caches.
 if(premiumArt.has(path)){
  if(req.method!=='GET')return json({error:'Expected GET'},405);
  const user=await session(req,env);
  if(!user)return json({error:'Sign in required'},401);
  if(!await hasPremium(env,user))return json({error:'Verified Premium required.'},403);
  const image=await env.ASSETS.fetch(new Request(origin+path));
  if(!image.ok||!image.headers.get('Content-Type')?.startsWith('image/webp'))return json({error:'Scene unavailable.'},404);
  return new Response(image.body,{headers:{...headers,'Content-Type':'image/webp','Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin'}});
 }
 if(path==='/api/study/example'&&req.method==='GET')return json(sampleWeek(new Date().toISOString().slice(0,10)));
 if(path==='/api/billing/webhook'&&req.method==='POST')return billing(req,env,null,path);
 // Browser mutations require same-origin Origin; OAuth callback is a GET with one-time state.
 if(req.method!=='GET'&&req.headers.get('Origin')!==origin)return json({error:'Invalid origin'},403);
 if(path.startsWith('/api/billing/'))return billing(req,env,await session(req,env),path);
 if(path==='/api/auth/start'&&req.method==='GET'){
  if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)return json({error:'Google login is not configured.'},503);
  const state=random(), verifier=random(), exp=now()+600;
  await env.DB.batch([env.DB.prepare('DELETE FROM oauth_attempts WHERE expires_at<=?').bind(now()),env.DB.prepare('INSERT INTO oauth_attempts VALUES(?,?,?)').bind(await hex(state),verifier,exp)]);
  const target=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  target.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:origin+'/api/auth/callback',response_type:'code',scope:'openid email profile',state,code_challenge:await challenge(verifier),code_challenge_method:'S256',prompt:'select_account'}).toString();
  return redirect(target.toString(),[cookie('sss_oauth',state,600)]);
 }
 if(path==='/api/auth/callback'&&req.method==='GET'){
  const state=url.searchParams.get('state')||'', code=url.searchParams.get('code')||'';
  const clear=cookie('sss_oauth','',0), fail=()=>redirect('/?auth=failed',[clear]);
  if(!validToken(state)||state!==readCookie(req,'sss_oauth')||!code||code.length>4096)return fail();
  const attempt=await env.DB.prepare('DELETE FROM oauth_attempts WHERE state_hash=? AND expires_at>? RETURNING verifier').bind(await hex(state),now()).first();
  if(!attempt)return fail();
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:origin+'/api/auth/callback',grant_type:'authorization_code',code_verifier:attempt.verifier})});
  if (!response.ok) {
  const details = await response.json().catch(() => ({}));
  console.error('Google OAuth failed', response.status, details.error);
  return fail();
}
  const tokens=await response.json();
  if(typeof tokens.access_token!=='string')return fail();
  const profileResponse=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+tokens.access_token}});
  if(!profileResponse.ok)return fail();
  const p=await profileResponse.json();
  if(typeof p.sub!=='string'||!p.sub||p.sub.length>255||p.email_verified!==true||typeof p.email!=='string'||p.email.length>320)return fail();
  const id='google:'+p.sub, token=random(), old=readCookie(req,'sss_session');
  const statements=[env.DB.prepare('INSERT INTO users VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name').bind(id,p.email,String(p.name||'Student').slice(0,200),now()),env.DB.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(now()),env.DB.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await hex(token),id,now()+604800)];
  if(validToken(old))statements.push(env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await hex(old)));
  await env.DB.batch(statements);
  return redirect('/?auth=success',[clear,cookie('sss_session',token,604800)]);
 }
 if(path==='/api/auth/me'&&req.method==='GET')return json({user:await session(req,env),configured:!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET)});
 if(path==='/api/auth/logout'&&req.method==='POST'){
  const token=readCookie(req,'sss_session');
  if(validToken(token))await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await hex(token)).run();
  return json({ok:true},200,{'Set-Cookie':cookie('sss_session','',0)});
 }
 if(path==='/api/data'||path==='/api/study/insights'){
  const user=await session(req,env);
  if(!user)return json({error:'Sign in required'},401);
  const compute=path==='/api/study/insights';
  if(compute&&req.method!=='POST')return json({error:'Expected POST'},405);
  if(req.method==='GET'){
   const row=await env.DB.prepare('SELECT data,updated_at FROM student_data WHERE user_id=?').bind(user.id).first();
   return json({data:row?JSON.parse(row.data):null,version:row?.updated_at??0});
  }
  if(req.method==='PUT'||compute){
   if(!req.headers.get('Content-Type')?.startsWith('application/json'))return json({error:'Expected JSON'},415);
   const reader=req.body?.getReader();if(!reader)return json({error:'Missing body'},400);
   const chunks=[];let size=0;while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>786432){await reader.cancel();return json({error:'Workspace exceeds 768 KB. Shorten notes or remove unused cards.'},413)}chunks.push(value)}
   const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
   let body;try{body=JSON.parse(new TextDecoder().decode(bytes))}catch{return json({error:'Invalid JSON'},400)}
   if(body?.account!==undefined&&body.account!==user.id)return json({error:'Your account changed. Reload before saving.'},409);
   if(!validData(body?.data))return json({error:'Check workspace entries and limits.'},400);
   if(compute){
    if(!body.data.study||!isDay(body.day)||Math.abs(Date.now()-Date.parse(body.day))>2*86400000)return json({error:'Check your device date.'},400);
    if(!await hasPremium(env,user))return json({error:'Verified Premium required.'},403);
    const clock=body.clockMinutes??0;
    if(!Number.isInteger(clock)||clock<0||clock>1439)return json({error:'Invalid clock'},400);
    return json(insights(body.data,body.day,clock));
   }
   if(!Number.isSafeInteger(body.version)||body.version<0)return json({error:'Invalid data'},400);
   const previous=await env.DB.prepare('SELECT data,updated_at FROM student_data WHERE user_id=?').bind(user.id).first();
   if((previous?.updated_at??0)!==body.version)return json({error:'Data changed on another device. Reload before saving.'},409);
   const original=previous?JSON.parse(previous.data).study:null;
   if(original&&!body.data.study)return json({error:'Refresh your app before saving to preserve study records.'},409);
   if(body.data.study&&needsMembership(body.data.study,original)&&!await hasPremium(env,user))return json({error:'Refresh your Premium membership to sync these changes.'},403);
   const version=Math.max(Date.now(),body.version+1);
   const result=await env.DB.prepare('INSERT INTO student_data(user_id,data,updated_at) SELECT ?,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM student_data WHERE user_id=? AND updated_at=?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data,updated_at=excluded.updated_at WHERE student_data.updated_at=?').bind(user.id,JSON.stringify(body.data),version,body.version,user.id,body.version,body.version).run();
   if(!result.meta.changes)return json({error:'Data changed on another device. Reload before saving.'},409);
   return json({version});
  }
 }
 return json({error:'Not found'},404);
}
export default {async fetch(req,env){try{return await handle(req,env)}catch{return json({error:'Service temporarily unavailable'},503)}}};

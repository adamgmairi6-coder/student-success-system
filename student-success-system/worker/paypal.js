// Payment modes are mutually exclusive; never mix credentials or subscription records.
export function config(env){
 const live=env.PAYPAL_LIVE_ENABLED==='true', sandbox=env.PAYPAL_SANDBOX_ENABLED==='true';
 const mode=live?'live':sandbox?'sandbox':'disabled';
 const prefix=live?'PAYPAL_LIVE_':'PAYPAL_';
 const origin=env.PUBLIC_ORIGIN;
 const configured=live!==sandbox && !!(origin && env[prefix+'CLIENT_ID'] && env[prefix+'CLIENT_SECRET'] && env[prefix+'WEBHOOK_ID'] && /^P-[A-Z0-9]+$/.test(env[prefix+'PLAN_ID']||'')) &&
 (live?env.PAYPAL_LIVE_ORIGIN===origin:origin!=='https://student-success-system.adamgomairi48.workers.dev');
 return {mode,configured,api:live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com',host:live?'www.paypal.com':'www.sandbox.paypal.com',table:live?'paypal_live_subscriptions':'paypal_subscriptions',client:env[prefix+'CLIENT_ID'],secret:env[prefix+'CLIENT_SECRET'],plan:env[prefix+'PLAN_ID'],webhook:env[prefix+'WEBHOOK_ID']};
}
const PRICE='4.99';
const currency='USD';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const now=()=>Math.floor(Date.now()/1000);
export const enabled=env=>config(env).configured;
const idOK=id=>typeof id==='string'&&/^I-[A-Z0-9]+$/.test(id);
const moneyOK=m=>m?.currency_code===currency && /^4\.99(0*)$/.test(m.value||'');
const getRow=(env,user)=>env.DB.prepare('SELECT * FROM '+config(env).table+' WHERE user_id=?').bind(user).first();
async function token(env){
 const r=await fetch(config(env).api+'/v1/oauth2/token',{method:'POST',headers:{Authorization:'Basic '+btoa(config(env).client+':'+config(env).secret),'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials'});
 if(!r.ok)throw Error('PayPal unavailable');const t=await r.json();if(!t.access_token)throw Error('PayPal unavailable');return t.access_token;
}
async function call(env,t,path,method='GET',body,extra={}){
 const r=await fetch(config(env).api+path,{method,headers:{Authorization:'Bearer '+t,'Content-Type':'application/json',...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
 if(!r.ok){
  // Keep the provider's error category internal; never return raw errors or credentials.
  let missing=false;if(r.status===404){try{missing=(await r.json())?.name==='RESOURCE_NOT_FOUND'}catch{}}
  throw Object.assign(Error('PayPal unavailable'),{resourceMissing:missing});
 }
 return r.status===204?null:r.json();
}
export function validPlan(p){
 const c=p?.billing_cycles;
 return p?.status==='ACTIVE' && Array.isArray(c)&&c.length===1&&c[0].tenure_type==='REGULAR'&&c[0].frequency?.interval_unit==='MONTH'&&c[0].frequency?.interval_count===1&&c[0].total_cycles===0&&moneyOK(c[0].pricing_scheme?.fixed_price)&&(!p.payment_preferences?.setup_fee||Number(p.payment_preferences.setup_fee.value)===0)&&(!p.taxes||Number(p.taxes.percentage)===0);
}
function approvalLink(env,s){
 const link=s.links?.find(l=>l.rel==='approve')?.href;
 if(!link)return null;
 const u=new URL(link);
 if(u.protocol!=='https:'||u.hostname!==config(env).host||u.username||u.password||u.port)throw Error('Invalid approval URL');
 return u.href;
}
export function entitlement(s,transactions,at=now()){
 const end=Math.floor(Date.parse(s.billing_info?.next_billing_time)/1000);
 const paid=s.billing_info?.last_payment;
 const paidAt=Math.floor(Date.parse(paid?.time)/1000);
 // ACTIVE alone is not evidence of payment; require matching settled transaction.
 const settled=transactions.some(x=>x.status==='COMPLETED'&&moneyOK(x.amount_with_breakdown?.gross_amount)&&Number.isFinite(Date.parse(x.time))&&Math.abs(Date.parse(x.time)/1000-paidAt)<=300);
 return s.status==='ACTIVE'&&moneyOK(paid?.amount)&&settled&&Number.isFinite(end)&&end>at&&end<=at+32*86400&&paidAt<=at+300&&paidAt>=at-32*86400&&Number(s.billing_info?.outstanding_balance?.value)===0&&s.billing_info?.failed_payments_count===0?end:0;
}
const terminal=s=>['CANCELLED','EXPIRED'].includes(s);
const recoverable=row=>row.status==='APPROVAL_PENDING'&&row.premium_until===0&&Number.isSafeInteger(row.created_at)&&now()-row.created_at>=3600&&idOK(row.paypal_id);
const reviewState=()=>({status:'SUBSCRIPTION_REVIEW_REQUIRED',premium:false});
const restartState=()=>({status:'CHECKOUT_RESTART_AVAILABLE',premium:false});
const historyTable=env=>config(env).table+'_history';
async function ensureHistory(env){
 await env.DB.prepare('CREATE TABLE IF NOT EXISTS '+historyTable(env)+" (request_id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,paypal_id TEXT NOT NULL UNIQUE,approval_url TEXT,created_at INTEGER NOT NULL,status TEXT NOT NULL,checked_at INTEGER,premium_until INTEGER NOT NULL,archive_reason TEXT NOT NULL,archived_at INTEGER NOT NULL)").bind().run();
}
// A 404 alone is insufficient: the ID could be outside the current credentials' scope.
// Require a complete, bounded merchant-wide listing (all plans and statuses) as well.
async function missingFromMerchant(env,t,row){
 for(let page=1;page<=10;page++){
  const list=await call(env,t,'/v1/billing/subscriptions?'+new URLSearchParams({page_size:'20',page:String(page)}));
  if(!Array.isArray(list?.subscriptions)||!Array.isArray(list?.links)||list.subscriptions.length>20||list.subscriptions.some(s=>!idOK(s?.id)))return false;
  if(list.subscriptions.some(s=>s.id===row.paypal_id||s.custom_id===row.request_id))return false;
  if(!list.links.some(l=>l?.rel==='next'))return list.subscriptions.length<20;
 }
 return false;
}
async function archive(env,row,reason){
 // D1 batch is atomic. The compare-and-swap prevents a recently updated paid/active
 // row from being moved. All original fields remain in the private history table.
 await ensureHistory(env);
 const table=config(env).table,hist=historyTable(env);
 const guard='user_id=? AND request_id=? AND paypal_id=? AND status=? AND premium_until=? AND checked_at IS ?';
 const args=[row.user_id,row.request_id,row.paypal_id,row.status,row.premium_until,row.checked_at??null];
 const result=await env.DB.batch([
  env.DB.prepare('INSERT INTO '+hist+'(request_id,user_id,paypal_id,approval_url,created_at,status,checked_at,premium_until,archive_reason,archived_at) SELECT request_id,user_id,paypal_id,approval_url,created_at,status,checked_at,premium_until,?,? FROM '+table+' WHERE '+guard).bind(reason,now(),...args),
  env.DB.prepare('DELETE FROM '+table+' WHERE '+guard+' AND EXISTS (SELECT 1 FROM '+hist+' WHERE request_id=? AND paypal_id=?)').bind(...args,row.request_id,row.paypal_id)
 ]);
 return result[0].meta.changes===1&&result[1].meta.changes===1;
}
// Recheck archived, previously unreachable checkout attempts before starting any
// replacement. If an old provider record reappears or cannot be checked, stop.
async function oldAttemptsAbsent(env,t,userId){
 await ensureHistory(env);
 const result=await env.DB.prepare('SELECT request_id,paypal_id FROM '+historyTable(env)+" WHERE user_id=? AND archive_reason='MISSING_UNAPPROVED' ORDER BY archived_at DESC LIMIT 6").bind(userId).all();
 if(!Array.isArray(result?.results)||result.results.length>5)return false;
 for(const row of result.results){
  if(!idOK(row.paypal_id))return false;
  try{await call(env,t,'/v1/billing/subscriptions/'+row.paypal_id);return false}catch(e){if(!e.resourceMissing)return false}
  try{if(!await missingFromMerchant(env,t,row))return false}catch{return false}
 }
 return true;
}
async function refresh(env,row,t){
 if(!row?.paypal_id)return {status:row?.status||'NONE',premium:false,approvalUrl:null};
 if(!idOK(row.paypal_id))throw Error('Invalid subscription');
 let s;try{s=await call(env,t,'/v1/billing/subscriptions/'+row.paypal_id)}catch(e){
  if(!e.resourceMissing)throw e;
  if(recoverable(row)){try{if(await missingFromMerchant(env,t,row))return restartState()}catch{}}
  return reviewState();
 }
 if(s.id!==row.paypal_id||s.plan_id!==config(env).plan||s.custom_id!==row.request_id||s.plan_overridden===true)throw Error('Subscription mismatch');
 let until=0;
 if(s.status==='ACTIVE'){
  const plan=await call(env,t,'/v1/billing/plans/'+config(env).plan);
  if(validPlan(plan)){
   const start=new Date(Date.now()-35*86400000).toISOString(),end=new Date().toISOString();
   const tx=await call(env,t,'/v1/billing/subscriptions/'+row.paypal_id+'/transactions?'+new URLSearchParams({start_time:start,end_time:end}));
   if(!Array.isArray(tx?.transactions))throw Error('Payment verification failed');
   until=entitlement(s,tx.transactions);
  }
 }
 await env.DB.prepare('UPDATE '+config(env).table+' SET status=?,checked_at=?,premium_until=? WHERE user_id=? AND request_id=?').bind(s.status,now(),until,row.user_id,row.request_id).run();
 return {status:s.status,premium:until>now(),premiumUntil:until,approvalUrl:s.status==='APPROVAL_PENDING'?row.approval_url:null};
}
async function create(env,user,t){
 let row=await getRow(env,user.id);
 if(row?.paypal_id){
  const state=await refresh(env,row,t);
  if(state.status==='APPROVAL_PENDING'&&!await oldAttemptsAbsent(env,t,user.id))return {error:'An earlier PayPal checkout needs review before this checkout can resume.'};
  if(!terminal(state.status))return state;
  // Only replace a confirmed terminal subscription, with a compare-and-swap.
  const requestId=row.request_id;row=await getRow(env,user.id);
  if(!row||row.request_id!==requestId||!terminal(row.status)||!await archive(env,row,'VERIFIED_TERMINAL'))return {error:'Subscription changed. Refresh before retrying.'};
 }
 const plan=await call(env,t,'/v1/billing/plans/'+config(env).plan);
 if(!validPlan(plan))return {error:'PayPal plan must be exactly USD 4.99 monthly, without trials, setup fees or taxes.'};
 if(!await oldAttemptsAbsent(env,t,user.id))return {error:'An earlier PayPal checkout needs review before a new subscription can be created.'};
 await env.DB.prepare('INSERT OR IGNORE INTO '+config(env).table+'(user_id,request_id,created_at) VALUES(?,?,?)').bind(user.id,crypto.randomUUID(),now()).run();
 row=await getRow(env,user.id);
 if(row.paypal_id)return refresh(env,row,t);
 // Do not retry a stale ambiguous creation after PayPal idempotency retention.
 if(now()-row.created_at>3600)return {error:'Pending checkout needs support before retrying.'};
 const s=await call(env,t,'/v1/billing/subscriptions','POST',{plan_id:config(env).plan,custom_id:row.request_id,application_context:{brand_name:config(env).mode==='live'?'Student Success System':'Student Success System (Sandbox)',shipping_preference:'NO_SHIPPING',user_action:'SUBSCRIBE_NOW',return_url:env.PUBLIC_ORIGIN+'/?billing=returned',cancel_url:env.PUBLIC_ORIGIN+'/?billing=cancelled'}},{'PayPal-Request-Id':row.request_id});
 if(!idOK(s.id)||s.status!=='APPROVAL_PENDING')throw Error('Unexpected subscription');
 const link=approvalLink(env,s);if(!link)throw Error('Missing approval URL');
 await env.DB.prepare('UPDATE '+config(env).table+' SET paypal_id=?,approval_url=?,status=? WHERE user_id=? AND request_id=? AND (paypal_id IS NULL OR paypal_id=?)').bind(s.id,link,s.status,user.id,row.request_id,s.id).run();
 return {status:s.status,premium:false,approvalUrl:link};
}
async function boundedEvent(req){
 const reader=req.body?.getReader();if(!reader)throw Error('Missing body');
 let size=0;const parts=[];while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>65536){await reader.cancel();throw Error('Too large')}parts.push(value)}
 const bytes=new Uint8Array(size);let offset=0;for(const p of parts){bytes.set(p,offset);offset+=p.length}return JSON.parse(new TextDecoder().decode(bytes));
}
export async function billing(req,env,user,path){
 const cfg=config(env);
 if(path==='/api/billing/config'&&req.method==='GET')return json({configured:cfg.configured,mode:cfg.mode});
 if(!enabled(env))return json({configured:false,mode:cfg.mode,premium:false,status:'UNCONFIGURED'},path==='/api/billing/status'?200:503);
 // Preserve the legacy sandbox table and initialize a separate live table idempotently.
 if(cfg.mode==='live')await env.DB.prepare("CREATE TABLE IF NOT EXISTS paypal_live_subscriptions (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, request_id TEXT NOT NULL UNIQUE, paypal_id TEXT UNIQUE, approval_url TEXT, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'CREATING', checked_at INTEGER, premium_until INTEGER NOT NULL DEFAULT 0)").bind().run();
 if(path==='/api/billing/webhook'&&req.method==='POST'){
  const keys={auth_algo:'paypal-auth-algo',cert_url:'paypal-cert-url',transmission_id:'paypal-transmission-id',transmission_sig:'paypal-transmission-sig',transmission_time:'paypal-transmission-time'};
  const verify={webhook_id:config(env).webhook};for(const [k,h] of Object.entries(keys)){verify[k]=req.headers.get(h);if(!verify[k])return json({error:'Missing signature'},400)}
  try{verify.webhook_event=await boundedEvent(req)}catch{return json({error:'Invalid event'},400)}
  const t=await token(env);const proof=await call(env,t,'/v1/notifications/verify-webhook-signature','POST',verify);
  if(proof.verification_status!=='SUCCESS')return json({error:'Invalid signature'},403);
  const e=verify.webhook_event;const id=e.event_type?.startsWith('BILLING.SUBSCRIPTION.')?e.resource?.id:e.event_type?.startsWith('PAYMENT.SALE.')?e.resource?.billing_agreement_id:null;
  if(idOK(id)){const row=await env.DB.prepare('SELECT * FROM '+config(env).table+' WHERE paypal_id=?').bind(id).first();if(row)await refresh(env,row,t)}
  return json({ok:true});
 }
 if(!user)return json({error:'Sign in required'},401);
 let row;try{row=await getRow(env,user.id)}catch{return json({configured:false,mode:cfg.mode,status:'BILLING_DATABASE_UNAVAILABLE',premium:false},path==='/api/billing/status'?200:503)}
 if(path==='/api/billing/status'&&req.method==='GET'){
  let t;try{t=await token(env)}catch{return json({configured:false,mode:cfg.mode,status:'PAYPAL_AUTH_FAILED',premium:false})}
  let plan;try{plan=await call(env,t,'/v1/billing/plans/'+cfg.plan)}catch{return json({configured:false,mode:cfg.mode,status:'PAYPAL_PLAN_UNAVAILABLE',premium:false})}
  if(!validPlan(plan))return json({configured:false,mode:cfg.mode,status:'INVALID_PLAN',premium:false});
  let state;try{state=row?.paypal_id?await refresh(env,row,t):{status:row?.status||'NONE',premium:false}}catch{return json({configured:false,mode:cfg.mode,status:'SUBSCRIPTION_VERIFICATION_FAILED',premium:false})}
  return json({configured:true,mode:cfg.mode,...state});
 }
 if(path==='/api/billing/restart'&&req.method==='POST'){
  // Explicit user action only. This clears the active slot after archiving;
  // it does NOT create a subscription, cancel a PayPal agreement or charge money.
  if(!row||!recoverable(row))return json({error:'This checkout cannot be restarted safely.'},409);
  try{
   const t=await token(env),plan=await call(env,t,'/v1/billing/plans/'+cfg.plan);
   if(!validPlan(plan)||(await refresh(env,row,t)).status!=='CHECKOUT_RESTART_AVAILABLE')return json({error:'PayPal could not confirm the previous checkout is missing. No changes made.'},409);
   if(!await archive(env,row,'MISSING_UNAPPROVED'))return json({error:'Subscription changed. Refresh before retrying.'},409);
   return json({ok:true});
  }catch{return json({error:'Could not verify and archive the previous checkout. No new subscription was created.'},503)}
 }
 if(path==='/api/billing/start'&&req.method==='POST'){
  const state=await create(env,user,await token(env));return json(state,state.error?409:200);
 }
 if(path==='/api/billing/cancel'&&req.method==='POST'){
  if(!row?.paypal_id)return json({error:'No subscription'},409);
  const t=await token(env),state=await refresh(env,row,t);
  if(!['ACTIVE','SUSPENDED','APPROVAL_PENDING','APPROVED'].includes(state.status))return json({error:'Subscription cannot be cancelled'},409);
  await call(env,t,'/v1/billing/subscriptions/'+row.paypal_id+'/cancel','POST',{reason:'Requested by account owner'});
  await env.DB.prepare('UPDATE '+config(env).table+' SET status=?,premium_until=0 WHERE user_id=? AND request_id=?').bind('CANCELLED',user.id,row.request_id).run();
  return json({ok:true});
 }
 if(path==='/api/billing/export'&&req.method==='GET'){
  if(!row?.paypal_id||!(await refresh(env,row,await token(env))).premium)return json({error:'Verified premium required'},403);
  const data=await env.DB.prepare('SELECT data FROM student_data WHERE user_id=?').bind(user.id).first();
  return new Response(JSON.stringify(data?JSON.parse(data.data):{tasks:[],grades:[]},null,2),{headers:{'Content-Type':'application/json','Content-Disposition':'attachment; filename="student-success-backup.json"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 return json({error:'Not found'},404);
}


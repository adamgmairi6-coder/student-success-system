// PayPal Live subscription integration.
const API='https://api-m.paypal.com';
const PRICE='4.99';
const currency='USD';

const json=(body,status=200)=>Response.json(body,{
 status,
 headers:{
  'Cache-Control':'no-store',
  'X-Content-Type-Options':'nosniff'
 }
});

const now=()=>Math.floor(Date.now()/1000);

export const enabled=env=>
 env.PAYPAL_LIVE_ENABLED==='true' &&
 env.PAYPAL_SANDBOX_ENABLED==='false' &&
 !!(
  env.PAYPAL_CLIENT_ID &&
  env.PAYPAL_CLIENT_SECRET &&
  env.PAYPAL_WEBHOOK_ID &&
  /^P-[A-Z0-9]+$/.test(env.PAYPAL_PLAN_ID||'')
 );

const idOK=id=>typeof id==='string'&&/^I-[A-Z0-9]+$/.test(id);

const moneyOK=m=>
 m?.currency_code===currency &&
 /^4\.99(0*)$/.test(m.value||'');

const getRow=(env,user)=>
 env.DB.prepare(
  'SELECT * FROM paypal_subscriptions WHERE user_id=?'
 ).bind(user).first();

async function token(env){
 const r=await fetch(API+'/v1/oauth2/token',{
  method:'POST',
  headers:{
   Authorization:'Basic '+btoa(
    env.PAYPAL_CLIENT_ID+':'+env.PAYPAL_CLIENT_SECRET
   ),
   'Content-Type':'application/x-www-form-urlencoded'
  },
  body:'grant_type=client_credentials'
 });

 if(!r.ok)throw Error('PayPal unavailable');

 const t=await r.json();

 if(!t.access_token)throw Error('PayPal unavailable');

 return t.access_token;
}

async function call(t,path,method='GET',body,extra={}){
 const r=await fetch(API+path,{
  method,
  headers:{
   Authorization:'Bearer '+t,
   'Content-Type':'application/json',
   ...extra
  },
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 });

 if(!r.ok)throw Error('PayPal unavailable');

 return r.status===204?null:r.json();
}

export function validPlan(p){
 const c=p?.billing_cycles;

 return p?.status==='ACTIVE' &&
  Array.isArray(c) &&
  c.length===1 &&
  c[0].tenure_type==='REGULAR' &&
  c[0].frequency?.interval_unit==='MONTH' &&
  c[0].frequency?.interval_count===1 &&
  c[0].total_cycles===0 &&
  moneyOK(c[0].pricing_scheme?.fixed_price) &&
  (
   !p.payment_preferences?.setup_fee ||
   Number(p.payment_preferences.setup_fee.value)===0
  ) &&
  (
   !p.taxes ||
   Number(p.taxes.percentage)===0
  );
}

function approvalLink(s){
 const link=s.links?.find(l=>l.rel==='approve')?.href;

 if(!link)return null;

 const u=new URL(link);

 if(
  u.protocol!=='https:' ||
  u.hostname!=='www.paypal.com' ||
  u.username ||
  u.password ||
  u.port
 ){
  throw Error('Invalid approval URL');
 }

 return u.href;
}

export function entitlement(s,transactions,at=now()){
 const end=Math.floor(
  Date.parse(s.billing_info?.next_billing_time)/1000
 );

 const paid=s.billing_info?.last_payment;
 const paidAt=Math.floor(Date.parse(paid?.time)/1000);

 const settled=transactions.some(x=>
  x.status==='COMPLETED' &&
  moneyOK(x.amount_with_breakdown?.gross_amount) &&
  Number.isFinite(Date.parse(x.time)) &&
  Math.abs(Date.parse(x.time)/1000-paidAt)<=300
 );

 return s.status==='ACTIVE' &&
  moneyOK(paid?.amount) &&
  settled &&
  Number.isFinite(end) &&
  end>at &&
  end<=at+32*86400 &&
  paidAt<=at+300 &&
  paidAt>=at-32*86400 &&
  Number(s.billing_info?.outstanding_balance?.value)===0 &&
  s.billing_info?.failed_payments_count===0
  ?end:0;
}

async function refresh(env,row,t){
 if(!row?.paypal_id){
  return {
   status:row?.status||'NONE',
   premium:false,
   approvalUrl:null
  };
 }

 if(!idOK(row.paypal_id)){
  throw Error('Invalid subscription');
 }

 const s=await call(
  t,
  '/v1/billing/subscriptions/'+row.paypal_id
 );

 if(
  s.id!==row.paypal_id ||
  s.plan_id!==env.PAYPAL_PLAN_ID ||
  s.custom_id!==row.request_id ||
  s.plan_overridden===true
 ){
  throw Error('Subscription mismatch');
 }

 let until=0;

 if(s.status==='ACTIVE'){
  const plan=await call(
   t,
   '/v1/billing/plans/'+env.PAYPAL_PLAN_ID
  );

  if(validPlan(plan)){
   const start=new Date(
    Date.now()-35*86400000
   ).toISOString();

   const end=new Date().toISOString();

   const tx=await call(
    t,
    '/v1/billing/subscriptions/'+row.paypal_id+
    '/transactions?'+new URLSearchParams({
     start_time:start,
     end_time:end
    })
   );

   if(!Array.isArray(tx?.transactions)){
    throw Error('Payment verification failed');
   }

   until=entitlement(s,tx.transactions);
  }
 }

 await env.DB.prepare(
  'UPDATE paypal_subscriptions SET status=?,checked_at=?,premium_until=? WHERE user_id=? AND request_id=?'
 ).bind(
  s.status,
  now(),
  until,
  row.user_id,
  row.request_id
 ).run();

 return {
  status:s.status,
  premium:until>now(),
  premiumUntil:until,
  approvalUrl:s.status==='APPROVAL_PENDING'
   ?row.approval_url:null
 };
}

async function create(env,user,t){
 let row=await getRow(env,user.id);

 if(row?.paypal_id){
  const state=await refresh(env,row,t);

  if(!['CANCELLED','EXPIRED'].includes(state.status)){
   return state;
  }

  await env.DB.prepare(
   "DELETE FROM paypal_subscriptions WHERE user_id=? AND request_id=? AND status IN ('CANCELLED','EXPIRED')"
  ).bind(user.id,row.request_id).run();
 }

 const plan=await call(
  t,
  '/v1/billing/plans/'+env.PAYPAL_PLAN_ID
 );

 if(!validPlan(plan)){
  return {
   error:'Live plan must be exactly USD 4.99 monthly, without trials, setup fees or taxes.'
  };
 }

 await env.DB.prepare(
  'INSERT OR IGNORE INTO paypal_subscriptions(user_id,request_id,created_at) VALUES(?,?,?)'
 ).bind(
  user.id,
  crypto.randomUUID(),
  now()
 ).run();

 row=await getRow(env,user.id);

 if(row.paypal_id){
  return refresh(env,row,t);
 }

 if(now()-row.created_at>3600){
  return {
   error:'Pending checkout needs support before retrying.'
  };
 }

 const s=await call(
  t,
  '/v1/billing/subscriptions',
  'POST',
  {
   plan_id:env.PAYPAL_PLAN_ID,
   custom_id:row.request_id,
   application_context:{
    brand_name:'Student Success System',
    shipping_preference:'NO_SHIPPING',
    user_action:'SUBSCRIBE_NOW',
    return_url:env.PUBLIC_ORIGIN+'/?billing=returned',
    cancel_url:env.PUBLIC_ORIGIN+'/?billing=cancelled'
   }
  },
  {
   'PayPal-Request-Id':row.request_id
  }
 );

 if(!idOK(s.id)||s.status!=='APPROVAL_PENDING'){
  throw Error('Unexpected subscription');
 }

 const link=approvalLink(s);

 if(!link)throw Error('Missing approval URL');

 await env.DB.prepare(
  'UPDATE paypal_subscriptions SET paypal_id=?,approval_url=?,status=? WHERE user_id=? AND request_id=? AND (paypal_id IS NULL OR paypal_id=?)'
 ).bind(
  s.id,
  link,
  s.status,
  user.id,
  row.request_id,
  s.id
 ).run();

 return {
  status:s.status,
  premium:false,
  approvalUrl:link
 };
}

async function boundedEvent(req){
 const reader=req.body?.getReader();

 if(!reader)throw Error('Missing body');

 let size=0;
 const parts=[];

 while(true){
  const {done,value}=await reader.read();

  if(done)break;

  size+=value.length;

  if(size>65536){
   await reader.cancel();
   throw Error('Too large');
  }

  parts.push(value);
 }

 const bytes=new Uint8Array(size);
 let offset=0;

 for(const p of parts){
  bytes.set(p,offset);
  offset+=p.length;
 }

 return JSON.parse(new TextDecoder().decode(bytes));
}

export async function billing(req,env,user,path){

 if(!enabled(env)){
  return json({
   configured:false,
   mode:'live',
   premium:false,
   status:'UNCONFIGURED'
  },path==='/api/billing/status'?200:503);
 }

 if(path==='/api/billing/webhook'&&req.method==='POST'){

  const keys={
   auth_algo:'paypal-auth-algo',
   cert_url:'paypal-cert-url',
   transmission_id:'paypal-transmission-id',
   transmission_sig:'paypal-transmission-sig',
   transmission_time:'paypal-transmission-time'
  };

  const verify={
   webhook_id:env.PAYPAL_WEBHOOK_ID
  };

  for(const [k,h] of Object.entries(keys)){
   verify[k]=req.headers.get(h);

   if(!verify[k]){
    return json({error:'Missing signature'},400);
   }
  }

  try{
   verify.webhook_event=await boundedEvent(req);
  }catch{
   return json({error:'Invalid event'},400);
  }

  const t=await token(env);

  const proof=await call(
   t,
   '/v1/notifications/verify-webhook-signature',
   'POST',
   verify
  );

  if(proof.verification_status!=='SUCCESS'){
   return json({error:'Invalid signature'},403);
  }

  const e=verify.webhook_event;

  const id=e.event_type?.startsWith('BILLING.SUBSCRIPTION.')
   ?e.resource?.id
   :e.event_type?.startsWith('PAYMENT.SALE.')
   ?e.resource?.billing_agreement_id
   :null;

  if(idOK(id)){
   const row=await env.DB.prepare(
    'SELECT * FROM paypal_subscriptions WHERE paypal_id=?'
   ).bind(id).first();

   if(row)await refresh(env,row,t);
  }

  return json({ok:true});
 }

 if(!user){
  return json({error:'Sign in required'},401);
 }

 const row=await getRow(env,user.id);

 if(path==='/api/billing/status'&&req.method==='GET'){

  const state=row?.paypal_id
   ?await refresh(env,row,await token(env))
   :{
    status:row?.status||'NONE',
    premium:false
   };

  return json({
   configured:true,
   mode:'live',
   ...state
  });
 }

 if(path==='/api/billing/start'&&req.method==='POST'){

  const state=await create(
   env,
   user,
   await token(env)
  );

  return json(state,state.error?409:200);
 }

 if(path==='/api/billing/cancel'&&req.method==='POST'){

  if(!row?.paypal_id){
   return json({error:'No subscription'},409);
  }

  const t=await token(env);
  const state=await refresh(env,row,t);

  if(
   !['ACTIVE','SUSPENDED','APPROVAL_PENDING','APPROVED']
   .includes(state.status)
  ){
   return json({
    error:'Subscription cannot be cancelled'
   },409);
  }

  await call(
   t,
   '/v1/billing/subscriptions/'+row.paypal_id+'/cancel',
   'POST',
   {
    reason:'Requested by account owner'
   }
  );

  await env.DB.prepare(
   'UPDATE paypal_subscriptions SET status=?,premium_until=0 WHERE user_id=? AND request_id=?'
  ).bind(
   'CANCELLED',
   user.id,
   row.request_id
  ).run();

  return json({ok:true});
 }

 if(path==='/api/billing/export'&&req.method==='GET'){

  if(
   !row?.paypal_id ||
   !(await refresh(env,row,await token(env))).premium
  ){
   return json({
    error:'Verified premium subscription required'
   },403);
  }

  const data=await env.DB.prepare(
   'SELECT data FROM student_data WHERE user_id=?'
  ).bind(user.id).first();

  return new Response(
   JSON.stringify(
    data?JSON.parse(data.data):{tasks:[],grades:[]},
    null,
    2
   ),
   {
    headers:{
     'Content-Type':'application/json',
     'Content-Disposition':'attachment; filename="student-success-backup.json"',
     'Cache-Control':'no-store',
     'X-Content-Type-Options':'nosniff'
    }
   }
  );
 }

 return json({error:'Not found'},404);
}

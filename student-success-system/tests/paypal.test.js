import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handle} from '../worker/index.js';
import {validPlan,entitlement} from '../worker/paypal.js';
const origin='https://sandbox.example.com';
const at=Math.floor(Date.now()/1000),iso=n=>new Date(n*1000).toISOString();
const money={value:'4.99',currency_code:'USD'};
const plan={status:'ACTIVE',billing_cycles:[{tenure_type:'REGULAR',frequency:{interval_unit:'MONTH',interval_count:1},total_cycles:0,pricing_scheme:{fixed_price:money}}],payment_preferences:{setup_fee:{value:'0'}}};
const sub={id:'I-EXAMPLE',plan_id:'P-EXAMPLE',status:'ACTIVE',billing_info:{next_billing_time:iso(at+28*86400),last_payment:{amount:money,time:iso(at-60)},outstanding_balance:{value:'0'},failed_payments_count:0}};
const tx={status:'COMPLETED',time:iso(at-60),amount_with_breakdown:{gross_amount:money}};
function sqliteAdapter(sqlite){return{
 prepare(sql){return{bind(...args){return{first:async()=>sqlite.prepare(sql).get(...args)||null,all:async()=>({results:sqlite.prepare(sql).all(...args)}),run:async()=>({meta:{changes:sqlite.prepare(sql).run(...args).changes}})}}}},
 async batch(statements){sqlite.exec('BEGIN');try{const r=[];for(const s of statements)r.push(await s.run());sqlite.exec('COMMIT');return r}catch(e){sqlite.exec('ROLLBACK');throw e}}
}}
test('only exact monthly USD 4.99 subscription plan accepted',()=>{assert.equal(validPlan(plan),true);assert.equal(validPlan({...plan,billing_cycles:[{...plan.billing_cycles[0],pricing_scheme:{fixed_price:{...money,value:'1.00'}}}]}),false);assert.equal(validPlan({...plan,billing_cycles:[...plan.billing_cycles,{}]}),false);assert.equal(validPlan({...plan,taxes:{percentage:'5'}}),false)});
test('active alone, failed, refunded, reversed or expired cannot unlock',()=>{assert.equal(entitlement(sub,[],at),0);assert.equal(entitlement(sub,[tx],at),at+28*86400);for(const status of ['CANCELLED','SUSPENDED','EXPIRED','APPROVAL_PENDING'])assert.equal(entitlement({...sub,status},[tx],at),0);for(const status of ['REFUNDED','REVERSED','PENDING'])assert.equal(entitlement(sub,[{...tx,status}],at),0);assert.equal(entitlement({...sub,billing_info:{...sub.billing_info,failed_payments_count:1}},[tx],at),0)});
for(const live of [false,true])test((live?'live':'sandbox')+' lifecycle with real local SQLite and mocked PayPal HTTPS',async(t)=>{
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());sqlite.exec(readFileSync(new URL('../migrations/0001_accounts.sql',import.meta.url),'utf8'));sqlite.exec(readFileSync(new URL('../migrations/0002_paypal.sql',import.meta.url),'utf8'));
 const DB=sqliteAdapter(sqlite);
 const user='google:fake',other='google:other',cookie='a'.repeat(64),otherCookie='b'.repeat(64);
 for(const [id,c] of [[user,cookie],[other,otherCookie]]){sqlite.prepare('INSERT INTO users VALUES(?,?,?,?)').run(id,'test@example.com','Test',at);const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c))).toString('hex');sqlite.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,id,at+1000)}
 sqlite.prepare('INSERT INTO student_data VALUES(?,?,?)').run(user,'{"tasks":[{"title":"my test task"}],"grades":[]}',at);
 let status='APPROVAL_PENDING',reference='',created=0,signature='SUCCESS',transactions=[tx];
 t.mock.method(globalThis,'fetch',async(url,opts={})=>{
  const u=new URL(url);assert.equal(u.origin,live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com');
  if(u.pathname==='/v1/oauth2/token')return Response.json({access_token:'fake'});
  if(u.pathname==='/v1/billing/plans/P-EXAMPLE')return Response.json(plan);
  if(u.pathname==='/v1/billing/subscriptions'&&opts.method==='POST'){created++;const b=JSON.parse(opts.body);reference=b.custom_id;assert.equal(b.plan_id,'P-EXAMPLE');assert.equal(opts.headers['PayPal-Request-Id'],reference);return Response.json({id:sub.id,status,links:[{rel:'approve',href:(live?'https://www.paypal.com':'https://www.sandbox.paypal.com')+'/webapps/billing/subscriptions?ba_token=fake'}]})}
  if(u.pathname.endsWith('/transactions'))return Response.json({transactions});
  if(u.pathname.endsWith('/cancel')){status='CANCELLED';return new Response(null,{status:204})}
  if(u.pathname==='/v1/billing/subscriptions/I-EXAMPLE')return Response.json({...sub,status,custom_id:reference});
  if(u.pathname==='/v1/notifications/verify-webhook-signature')return Response.json({verification_status:signature});
  throw Error('unexpected URL '+url);
 });
 const env={DB,PUBLIC_ORIGIN:origin,PAYPAL_SANDBOX_ENABLED:live?'false':'true',PAYPAL_CLIENT_ID:'test',PAYPAL_CLIENT_SECRET:'fake',PAYPAL_PLAN_ID:'P-EXAMPLE',PAYPAL_WEBHOOK_ID:'fake',PAYPAL_LIVE_ENABLED:live?'true':'false',PAYPAL_LIVE_ORIGIN:origin,PAYPAL_LIVE_CLIENT_ID:'live-test',PAYPAL_LIVE_CLIENT_SECRET:'fake',PAYPAL_LIVE_PLAN_ID:'P-EXAMPLE',PAYPAL_LIVE_WEBHOOK_ID:'fake'};
 const req=(path,method='GET',c=cookie,headers={},body)=>new Request(origin+'/api/billing/'+path,{method,headers:{...(c?{Cookie:'__Host-sss_session='+c}:{}),...(method==='POST'?{Origin:origin}:{}),...headers},body});
 const invoke=(...args)=>handle(req(...args),env);
 assert.equal((await invoke('start','POST',null)).status,401);
 assert.equal((await invoke('start','POST',cookie,{Origin:'https://evil.example'})).status,403);
 assert.equal((await handle(req('start','POST'),{...env,PAYPAL_SANDBOX_ENABLED:'false',PAYPAL_LIVE_ENABLED:'false'})).status,503);
 assert.equal((await invoke('export')).status,403);
 const start=await (await invoke('start','POST')).json();assert.equal(start.premium,false);assert.equal(new URL(start.approvalUrl).hostname,live?'www.paypal.com':'www.sandbox.paypal.com');
 if(live)assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM paypal_subscriptions').get().n,0);
 await invoke('start','POST');assert.equal(created,1);
 status='ACTIVE';assert.equal((await (await invoke('status')).json()).premium,true);
 assert.equal((await invoke('export')).status,200);assert.equal((await invoke('export','GET',otherCookie)).status,403);
 assert.equal((await invoke('webhook','POST',null)).status,400);
 const h=Object.fromEntries(['auth-algo','cert-url','transmission-id','transmission-sig','transmission-time'].map(x=>['paypal-'+x,'test']));
 const event=JSON.stringify({event_type:'BILLING.SUBSCRIPTION.UPDATED',resource:{id:sub.id}});
 signature='FAILURE';assert.equal((await invoke('webhook','POST',null,h,event)).status,403);
 signature='SUCCESS';transactions=[{...tx,status:'REFUNDED'}];assert.equal((await invoke('webhook','POST',null,h,event)).status,200);assert.equal((await invoke('export')).status,403);
 transactions=[tx];assert.equal((await invoke('cancel','POST')).status,200);assert.equal((await (await invoke('status')).json()).premium,false);
});


test('live mode fails closed with mismatched origin, incomplete credentials or simultaneous sandbox',async()=>{
 const {config}=await import('../worker/paypal.js');
 const e={PUBLIC_ORIGIN:origin,PAYPAL_LIVE_ORIGIN:origin,PAYPAL_LIVE_ENABLED:'true',PAYPAL_SANDBOX_ENABLED:'false',PAYPAL_LIVE_CLIENT_ID:'fake',PAYPAL_LIVE_CLIENT_SECRET:'fake',PAYPAL_LIVE_PLAN_ID:'P-EXAMPLE',PAYPAL_LIVE_WEBHOOK_ID:'fake'};
 assert.equal(config(e).configured,true);
 for(const override of [{PAYPAL_LIVE_ORIGIN:'https://wrong.example'},{PAYPAL_LIVE_CLIENT_SECRET:''},{PAYPAL_SANDBOX_ENABLED:'true'}])assert.equal(config({...e,...override}).configured,false);
});

for(const live of [false,true])test((live?'live':'sandbox')+' safely recovers missing unapproved checkout without charging or losing history',async(t)=>{
 const sqlite=new DatabaseSync(':memory:');t.after(()=>sqlite.close());sqlite.exec(readFileSync(new URL('../migrations/0001_accounts.sql',import.meta.url),'utf8'));sqlite.exec(readFileSync(new URL('../migrations/0002_paypal.sql',import.meta.url),'utf8'));
 const DB=sqliteAdapter(sqlite),user='google:recover',other='google:other',cookie='c'.repeat(64),otherCookie='d'.repeat(64);
 for(const [id,c] of [[user,cookie],[other,otherCookie]]){sqlite.prepare('INSERT INTO users VALUES(?,?,?,?)').run(id,'test@example.com','Test',at);const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c))).toString('hex');sqlite.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,id,at+1000)}
 const env={DB,PUBLIC_ORIGIN:origin,PAYPAL_SANDBOX_ENABLED:live?'false':'true',PAYPAL_CLIENT_ID:'test',PAYPAL_CLIENT_SECRET:'fake',PAYPAL_PLAN_ID:'P-EXAMPLE',PAYPAL_WEBHOOK_ID:'fake',PAYPAL_LIVE_ENABLED:live?'true':'false',PAYPAL_LIVE_ORIGIN:origin,PAYPAL_LIVE_CLIENT_ID:'test',PAYPAL_LIVE_CLIENT_SECRET:'fake',PAYPAL_LIVE_PLAN_ID:'P-EXAMPLE',PAYPAL_LIVE_WEBHOOK_ID:'fake'};
 const table=live?'paypal_live_subscriptions':'paypal_subscriptions',history=table+'_history';
 const req=(path,method='GET',c=cookie,headers={})=>new Request(origin+'/api/billing/'+path,{method,headers:{...(c?{Cookie:'__Host-sss_session='+c}:{}),...(method==='POST'?{Origin:origin}:{}),...headers}});
 const invoke=(...args)=>handle(req(...args),env);
 const missing=()=>Response.json({name:'RESOURCE_NOT_FOUND'},{status:404});
 let oldResponse=missing,merchantPage=()=>({subscriptions:[],links:[]}),created=0,planResponse=plan;
 t.mock.method(globalThis,'fetch',async(url,opts={})=>{
  const u=new URL(url);assert.equal(u.origin,live?'https://api-m.paypal.com':'https://api-m.sandbox.paypal.com');
  if(u.pathname==='/v1/oauth2/token')return Response.json({access_token:'fake'});
  if(u.pathname==='/v1/billing/plans/P-EXAMPLE')return Response.json(planResponse);
  if(u.pathname==='/v1/billing/subscriptions/I-OLD')return oldResponse();
  if(u.pathname==='/v1/billing/subscriptions'&&opts.method==='GET'){const p=merchantPage(Number(u.searchParams.get('page')));return p instanceof Response?p:Response.json(p)}
  if(u.pathname==='/v1/billing/subscriptions'&&opts.method==='POST'){created++;return Response.json({id:'I-NEW',status:'APPROVAL_PENDING',links:[{rel:'approve',href:(live?'https://www.paypal.com':'https://www.sandbox.paypal.com')+'/webapps/billing/subscriptions?ba_token=fake'}]})}
  if(u.pathname==='/v1/billing/subscriptions/I-NEW')return Response.json({...sub,id:'I-NEW',status:'APPROVAL_PENDING',custom_id:sqlite.prepare('SELECT request_id FROM '+table+' WHERE user_id=?').get(user).request_id});
  throw Error('Unexpected URL '+u.pathname);
 });
 await invoke('status'); // initializes the production table if needed
 const original={user_id:user,request_id:'old-request',paypal_id:'I-OLD',approval_url:'old-approval',created_at:at-7200,status:'APPROVAL_PENDING',checked_at:null,premium_until:0};
 sqlite.prepare('INSERT INTO '+table+' VALUES(?,?,?,?,?,?,?,?)').run(...Object.values(original));
 const current=()=>({...sqlite.prepare('SELECT * FROM '+table+' WHERE user_id=?').get(user)});
 const status=async()=>(await (await invoke('status')).json());
 const assertBlocked=async(expected)=>{assert.equal((await status()).status,expected);assert.equal((await invoke('restart','POST')).status>=400,true);assert.equal(created,0);assert.equal(current().paypal_id,'I-OLD')};
 assert.equal((await invoke('restart','POST',null)).status,401);
 assert.equal((await invoke('restart','POST',otherCookie)).status,409);
 assert.equal((await invoke('restart','POST',cookie,{Origin:'https://evil.example'})).status,403);
 // Unknown API errors are not safe to reset.
 for(const code of [401,403,429,500]){oldResponse=()=>Response.json({name:'ERROR'},{status:code});await assertBlocked('SUBSCRIPTION_VERIFICATION_FAILED')}
 oldResponse=()=>Response.json({name:'OTHER_ERROR'},{status:404});await assertBlocked('SUBSCRIPTION_VERIFICATION_FAILED');oldResponse=missing;
 // A possibly approved, paid or recent checkout cannot be reset automatically.
 for(const s of ['ACTIVE','APPROVED','SUSPENDED','CANCELLED','EXPIRED']){sqlite.prepare('UPDATE '+table+' SET status=? WHERE user_id=?').run(s,user);await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED')}
 sqlite.prepare("UPDATE "+table+" SET status='APPROVAL_PENDING',premium_until=? WHERE user_id=?").run(at+100,user);await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 sqlite.prepare('UPDATE '+table+' SET premium_until=0,created_at=? WHERE user_id=?').run(at,user);await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');sqlite.prepare('UPDATE '+table+' SET created_at=? WHERE user_id=?').run(at-7200,user);
 // Never treat a failed, incomplete or matching merchant list as proof of absence.
 merchantPage=()=>Response.json({name:'ERROR'},{status:403});await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 merchantPage=()=>({subscriptions:[{id:'I-OLD'}],links:[]});await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 merchantPage=()=>({subscriptions:[{id:'I-DIFFERENT',custom_id:'old-request'}],links:[]});await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 merchantPage=()=>({subscriptions:Array.from({length:20},(_,i)=>({id:'I-OTHER'+i})),links:[]});await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 merchantPage=p=>p===1?{subscriptions:Array.from({length:20},(_,i)=>({id:'I-OTHER'+i})),links:[{rel:'next'}]}:{subscriptions:[{id:'I-OLD'}],links:[]};await assertBlocked('SUBSCRIPTION_REVIEW_REQUIRED');
 merchantPage=()=>({subscriptions:[],links:[]});
 assert.equal((await status()).status,'CHECKOUT_RESTART_AVAILABLE');assert.deepEqual(current(),original);assert.equal((await (await invoke('start','POST')).json()).status,'CHECKOUT_RESTART_AVAILABLE');assert.equal(created,0);
 // Restart re-verifies provider state and plan, and is never a payment action.
 planResponse={...plan,status:'INACTIVE'};assert.equal((await invoke('restart','POST')).status,409);planResponse=plan;
 oldResponse=()=>Response.json({...sub,id:'I-OLD',status:'APPROVAL_PENDING',custom_id:'old-request'});assert.equal((await invoke('restart','POST')).status,409);oldResponse=missing;
 sqlite.prepare('UPDATE '+table+' SET checked_at=NULL WHERE user_id=?').run(user);
 assert.equal((await invoke('restart','POST')).status,200);assert.equal(created,0);assert.equal(Object.keys(current()).length,0);
 const archived=sqlite.prepare('SELECT * FROM '+history+' WHERE request_id=?').get('old-request');for(const [key,value] of Object.entries(original))assert.equal(archived[key],value);assert.equal(archived.archive_reason,'MISSING_UNAPPROVED');
 assert.equal((await status()).status,'NONE');assert.equal((await invoke('restart','POST')).status,409);
 // The old attempt is checked again immediately before a replacement is created.
 oldResponse=()=>Response.json({...sub,id:'I-OLD',status:'APPROVAL_PENDING',custom_id:'old-request'});assert.equal((await invoke('start','POST')).status,409);assert.equal(created,0);oldResponse=missing;
 const next=await (await invoke('start','POST')).json();assert.equal(created,1);assert.equal(next.premium,false);assert.equal(current().paypal_id,'I-NEW');assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM '+history).get().n,1);
 oldResponse=()=>Response.json({...sub,id:'I-OLD',status:'APPROVAL_PENDING',custom_id:'old-request'});assert.equal((await invoke('start','POST')).status,409);assert.equal(created,1);
});

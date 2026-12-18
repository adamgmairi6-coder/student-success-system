import React,{useEffect,useState} from 'react';
export default function Billing({auth,dirty}){
 const [state,setState]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const mode=state?.mode; const sandbox=mode==='sandbox';
 const refresh=async()=>{setBusy(true);try{const r=await fetch(auth.user?'/api/billing/status':'/api/billing/config',{cache:'no-store'});if(!r.ok)throw Error('Could not verify subscription. Try again.');setState(await r.json());setMessage('')}catch(e){setState(null);setMessage(e.message)}finally{setBusy(false)}};
 useEffect(()=>{refresh()},[auth.user?.id]);
 async function action(path){
  if(busy)return;
  if(path==='start'&&dirty&&!confirm('You have unsaved changes. Continue to PayPal checkout?'))return;
  if(path==='cancel'&&!confirm('Cancel your subscription? Premium access ends immediately.'))return;
  if(path==='restart'&&!confirm('Archive the old unapproved checkout? This will not charge you or start a new subscription.'))return;
  setBusy(true);setMessage('');
  try{
   const r=await fetch('/api/billing/'+path,{method:'POST'});const s=await r.json();if(!r.ok)throw Error(s.error||'Billing service unavailable.');
   if(s.approvalUrl){const u=new URL(s.approvalUrl);if(u.protocol!=='https:'||u.hostname!==(sandbox?'www.sandbox.paypal.com':'www.paypal.com')||u.username||u.password||u.port)throw Error('Invalid checkout link');location.assign(u.href);return}
   await refresh();
  }catch(e){setMessage(e.message);setState(null)}finally{setBusy(false)}
 }
 if(!auth.user)return <><p className="muted small">{sandbox?'Test payments only. No real charges.':mode==='live'?'Real monthly subscription via PayPal.':'Payment setup pending.'}</p><button className="primary wide" disabled={!auth.configured} onClick={auth.login}>Sign in for Premium</button></>;
 return <div className="billing-actions">
  <p className="muted small">{sandbox?'SANDBOX ONLY · No real charges.':mode==='live'?'PAYPAL LIVE · Real monthly charges.':'Payment mode unavailable.'}</p>
  <p role="status">{busy?'Checking PayPal…':state?.premium?'Verified Premium':state?.status==='CHECKOUT_RESTART_AVAILABLE'?'An older unapproved checkout could not be found in PayPal. You can safely restart it after verification.':state?.status==='SUBSCRIPTION_REVIEW_REQUIRED'?'The previous subscription needs review before another checkout can start. No new subscription was created.':state?.configured===false?(state.status==='INVALID_PLAN'?'PayPal plan must be active and exactly USD 4.99 per month.':state.status==='SUBSCRIPTION_VERIFICATION_FAILED'?'PayPal could not verify your previous subscription. Please refresh or contact support.':'PayPal setup pending'):state?.status==='NONE'?'No subscription':state?.status||'Status not verified'}</p>
  {state?.configured&&state.status==='CHECKOUT_RESTART_AVAILABLE'&&<button className="primary wide" disabled={busy} onClick={()=>action('restart')}>Restart old PayPal checkout</button>}
  {state?.configured&&['NONE','CANCELLED','EXPIRED','APPROVAL_PENDING','CREATING'].includes(state.status)&&<button className="primary wide" disabled={busy} onClick={()=>action('start')}>{state.status==='APPROVAL_PENDING'?'Resume PayPal checkout':sandbox?'Subscribe in PayPal Sandbox':'Subscribe with PayPal'}</button>}
  {state?.premium&&<a className="outline wide" href="/api/billing/export">Download cloud data backup</a>}
  {['ACTIVE','SUSPENDED','APPROVAL_PENDING','APPROVED'].includes(state?.status)&&<button className="outline wide" disabled={busy} onClick={()=>action('cancel')}>Cancel subscription</button>}
  <button className="outline wide" disabled={busy} onClick={refresh}>Refresh subscription</button>
  {message&&<p role="alert">{message}</p>}
 </div>
}


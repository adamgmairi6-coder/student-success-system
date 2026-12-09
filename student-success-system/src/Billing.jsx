import React,{useEffect,useState} from 'react';
export default function Billing({auth,dirty}){
 const [state,setState]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const refresh=async()=>{setBusy(true);try{const r=await fetch('/api/billing/status',{cache:'no-store'});if(!r.ok)throw Error('Could not verify subscription. Try again.');setState(await r.json());setMessage('')}catch(e){setState(null);setMessage(e.message)}finally{setBusy(false)}};
 useEffect(()=>{if(auth.user)refresh()},[auth.user?.id]);
 async function action(path){
  if(busy)return;
  if(path==='start'&&dirty&&!confirm('You have unsaved changes. Continue to sandbox checkout?'))return;
  if(path==='cancel'&&!confirm('Cancel your sandbox subscription? Test Premium access ends immediately.'))return;
  setBusy(true);setMessage('');
  try{
   const r=await fetch('/api/billing/'+path,{method:'POST'});const s=await r.json();if(!r.ok)throw Error(s.error||'Billing service unavailable.');
   if(s.approvalUrl){const u=new URL(s.approvalUrl);if(u.protocol!=='https:'||u.hostname!=='www.sandbox.paypal.com')throw Error('Invalid checkout link');location.assign(u.href);return}
   await refresh();
  }catch(e){setMessage(e.message);setState(null)}finally{setBusy(false)}
 }
 if(!auth.user)return <><p className="muted small">Test payments only. No real charges.</p><button className="primary wide" disabled={!auth.configured} onClick={auth.login}>Sign in to test Premium</button></>;
 return <div className="billing-actions">
  <p className="muted small">SANDBOX ONLY · No real charges. Test access ends on cancellation.</p>
  <p role="status">{busy?'Checking PayPal…':state?.premium?'Verified test Premium':state?.configured===false?'Sandbox setup pending':state?.status==='NONE'?'No test subscription':state?.status||'Status not verified'}</p>
  {state?.configured&&['NONE','CANCELLED','EXPIRED','APPROVAL_PENDING','CREATING'].includes(state.status)&&<button className="primary wide" disabled={busy} onClick={()=>action('start')}>{state.status==='APPROVAL_PENDING'?'Resume sandbox checkout':'Subscribe in PayPal Sandbox'}</button>}
  {state?.premium&&<a className="outline wide" href="/api/billing/export">Download cloud data backup</a>}
  {['ACTIVE','SUSPENDED','APPROVAL_PENDING','APPROVED'].includes(state?.status)&&<button className="outline wide" disabled={busy} onClick={()=>action('cancel')}>Cancel test subscription</button>}
  <button className="outline wide" disabled={busy} onClick={refresh}>Refresh subscription</button>
  {message&&<p role="alert">{message}</p>}
 </div>
}

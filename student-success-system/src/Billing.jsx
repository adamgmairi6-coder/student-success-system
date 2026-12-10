import React,{useEffect,useState} from 'react';

export default function Billing({auth,dirty}){
 const [state,setState]=useState(null);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');

 const refresh=async()=>{
  setBusy(true);
  try{
   const r=await fetch('/api/billing/status',{
    cache:'no-store'
   });

   if(!r.ok){
    throw Error('Could not verify subscription. Try again.');
   }

   setState(await r.json());
   setMessage('');
  }catch(e){
   setState(null);
   setMessage(e.message);
  }finally{
   setBusy(false);
  }
 };

 useEffect(()=>{
  if(auth.user)refresh();
 },[auth.user?.id]);

 async function action(path){
  if(busy)return;

  if(state?.configured!==true||state?.mode!=='live'){
   setMessage('PayPal Live is not available yet.');
   return;
  }

  if(path==='start'&&dirty&&!confirm(
   'You have unsaved changes. Continue to PayPal checkout?'
  ))return;

  if(path==='cancel'&&!confirm(
   'Cancel your subscription? Premium access ends immediately.'
  ))return;

  setBusy(true);
  setMessage('');

  try{
   const r=await fetch('/api/billing/'+path,{
    method:'POST'
   });

   const s=await r.json();

   if(!r.ok){
    throw Error(s.error||'Billing service unavailable.');
   }

   if(s.approvalUrl){
    const u=new URL(s.approvalUrl);

    if(
     u.protocol!=='https:'||
     u.hostname!=='www.paypal.com'||
     u.username||
     u.password||
     u.port
    ){
     throw Error('Invalid checkout link');
    }

    location.assign(u.href);
    return;
   }

   await refresh();

  }catch(e){
   setMessage(e.message);
   setState(null);
  }finally{
   setBusy(false);
  }
 }

 if(!auth.user)return <>
  <p className="muted small">
   Premium subscription · $4.99 USD/month
  </p>

  <button
   className="primary wide"
   disabled={!auth.configured}
   onClick={auth.login}
  >
   Sign in to unlock Premium
  </button>
 </>;

 const live=state?.configured===true&&state?.mode==='live';

 return <div className="billing-actions">

  <p className="muted small">
   Premium · $4.99 USD/month · Recurring subscription
  </p>

  <p role="status">
   {busy
    ?'Checking PayPal…'
    :!state
    ?'Status not verified'
    :!live
    ?'PayPal Live setup pending'
    :state.premium
    ?'Verified Premium subscription'
    :state.status==='NONE'
    ?'No active subscription'
    :state.status||'Status not verified'}
  </p>

  {live&&[
   'NONE',
   'CANCELLED',
   'EXPIRED',
   'APPROVAL_PENDING',
   'CREATING'
  ].includes(state.status)&&

   <button
    className="primary wide"
    disabled={busy}
    onClick={()=>action('start')}
   >
    {state.status==='APPROVAL_PENDING'
     ?'Resume PayPal checkout'
     :'Subscribe with PayPal — $4.99/month'}
   </button>
  }

  {live&&state?.premium&&
   <a
    className="outline wide"
    href="/api/billing/export"
   >
    Download cloud data backup
   </a>
  }

  {live&&[
   'ACTIVE',
   'SUSPENDED',
   'APPROVAL_PENDING',
   'APPROVED'
  ].includes(state?.status)&&

   <button
    className="outline wide"
    disabled={busy}
    onClick={()=>action('cancel')}
   >
    Cancel subscription
   </button>
  }

  <button
   className="outline wide"
   disabled={busy}
   onClick={refresh}
  >
   Refresh subscription
  </button>

  {message&&<p role="alert">{message}</p>}

 </div>
}

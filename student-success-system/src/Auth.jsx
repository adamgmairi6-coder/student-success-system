import React,{useEffect,useState} from 'react';
export default function Auth({children}){
 const [state,setState]=useState({loading:true,user:null,configured:false});
 const [error,setError]=useState('');
 useEffect(()=>{let active=true;fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(async s=>{
  let data=null,version=0;if(s.user){const r=await fetch('/api/data',{cache:'no-store'});if(!r.ok)throw Error();({data,version}=await r.json())}
  if(active)setState({...s,loading:false,data,version});
 }).catch(()=>{if(active){setState({loading:false,user:null,configured:false});setError('Account service unavailable. Guest demo still works.')}});return()=>{active=false}},[]);
 useEffect(()=>{const url=new URL(location.href);if(url.searchParams.has('auth')){if(url.searchParams.get('auth')==='failed')setError('Sign-in failed. Please try again.');url.searchParams.delete('auth');history.replaceState(null,'',url)}},[]);
 async function logout(){try{const r=await fetch('/api/auth/logout',{method:'POST'});if(!r.ok)throw Error();location.assign('/')}catch{setError('Could not sign out. Please retry.');}}
 if(state.loading)return <div className="app auth-loading" role="status">Loading your workspace…</div>;
 return children({...state,error,logout,login:()=>location.assign('/api/auth/start')});
}

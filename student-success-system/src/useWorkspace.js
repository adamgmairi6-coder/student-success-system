import {useEffect,useState,useRef} from 'react'
import {dateKey} from './study'

export function useToday(){
  const [today,set]=useState(dateKey)
  useEffect(()=>{
    const check=()=>set(dateKey())
    const timer=setInterval(check,30000)
    document.addEventListener('visibilitychange',check)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',check)}
  },[])
  return today
}

export function useCloud(auth,data){
  const snapshot=JSON.stringify(data)
  const [saved,setSaved]=useState(snapshot)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState('')
  const version=useRef(auth.version||0),pending=useRef(false)
  const dirty=Boolean(auth.user)&&snapshot!==saved
  const save=async()=>{
    if(!dirty||pending.current)return
    pending.current=true
    setSaving(true)
    try{
      const r=await fetch('/api/data',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({data,version:version.current,account:auth.user.id})})
      const result=await r.json()
      if(!r.ok)throw Error(result.error||'Cloud save failed.')
      version.current=result.version
      setSaved(snapshot)
      setError('')
    }catch(e){setError(e.message||'Save failed. Retry when connected.')}
    finally{pending.current=false;setSaving(false)}
  }
  useEffect(()=>{
    if(!dirty||saving||error)return
    const t=setTimeout(save,900)
    return ()=>clearTimeout(t)
  },[snapshot,dirty,saving,error])
  useEffect(()=>{
    if(!dirty)return
    const warn=e=>{e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[dirty])
  return {dirty,saving,save,syncMessage:error}
}

export function useInsights(premium,data,today,account){
  const [state,setState]=useState({})
  const [check,setCheck]=useState(0)
  const [clock,setClock]=useState(()=>new Date())
  useEffect(()=>{
    if(!premium)return
    const update=()=>{if(!document.hidden)setClock(new Date())}
    update()
    const timer=setInterval(update,60000)
    document.addEventListener('visibilitychange',update)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update)}
  },[premium])
  // Recalculate only when the next available block changes.
  const [hour,minute]=data.study.settings.time.split(':').map(Number)
  const start=hour*60+minute
  const elapsed=Math.max(0,clock.getHours()*60+clock.getMinutes()-start)
  const clockMinutes=Math.min(1439,start+Math.min(Math.ceil(elapsed/25)*25,data.study.settings.minutes))
  const payload=JSON.stringify({data,day:today,account,clockMinutes})
  useEffect(()=>{
    if(!premium){setState({});return}
    const controller=new AbortController()
    const timer=setTimeout(async()=>{
      try{
        const r=await fetch('/api/study/insights',{method:'POST',headers:{'Content-Type':'application/json'},body:payload,signal:controller.signal})
        const result=await r.json()
        if(!r.ok)throw Error(result.error||'Refresh your membership in Pricing.')
        if(!controller.signal.aborted)setState({payload,result})
      }catch(e){if(!controller.signal.aborted)setState({payload,error:e.message})}
    },280)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[payload,premium,check])
  return {result:premium&&state.payload===payload?state.result:null,error:state.payload===payload?state.error:null,retry:()=>setCheck(n=>n+1)}
}

export function useFocus(setStudy,logStudy){
  const [minutes,setMinutes]=useState(25),[seconds,setSeconds]=useState(1500)
  const [end,setEnd]=useState(null)
  const finished=useRef(false)
  useEffect(()=>{
    if(!end)return
    const tick=()=>{
      const left=Math.max(0,Math.ceil((end-Date.now())/1000))
      setSeconds(left)
      if(!left&&!finished.current){
        finished.current=true
        setEnd(null)
        const day=dateKey(new Date(end))
        setStudy(s=>logStudy(s,day,minutes))
      }
    }
    const timer=setInterval(tick,500)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[end,minutes])
  function reset(m=minutes){setMinutes(m);setEnd(null);setSeconds(m*60)}
  function toggle(){
    if(end){setEnd(null);return}
    finished.current=false
    const left=seconds||minutes*60
    setSeconds(left);setEnd(Date.now()+left*1000)
  }
  return {seconds,minutes,running:Boolean(end),toggle,reset}
}

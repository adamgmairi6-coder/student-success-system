import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft, ArrowRight, BookOpen, Check, ChevronDown, CircleHelp, CloudRain, Crosshair,
  FlaskConical, Headphones, Leaf, Lock, Maximize, Minimize, Minus, Moon, Orbit,
  Palette, Pause, Play, Plus, RotateCcw, Sparkles, Trees, Volume2, VolumeX, X
} from 'lucide-react'
import { worlds, formatClock, focusXP } from './world.js'
import { createRain } from './ambience.js'
import { WorldEffects } from './WorldEffects.jsx'

const symbols = [Moon, Trees, Orbit]
const places = [
  { id:'library', name:'Library', icon:BookOpen },
  { id:'lab', name:'Science Lab', icon:FlaskConical },
  { id:'garden', name:'Study Garden', icon:Leaf }
]

const countLabel = (n, noun) => n + ' ' + noun + (n===1?'':'s')

function Level({ stats }) {
  const {xp,level,target} = stats
  return <div className="world-level">
    <div className="level-emblem" aria-hidden="true"><span>{level}</span></div>
    <div>
      <strong>Level {level}</strong>
      <p>{xp.toLocaleString('en-US')} / {target.toLocaleString('en-US')} XP</p>
      <progress max="100" value={xp%100} aria-label="Progress to next level" />
      <small>{target-xp} XP to Level {level+1}</small>
    </div>
  </div>
}

export function CampusBanner({ctx}){
  return <button className="campus-banner" onClick={()=>ctx.go('Study World')}>
    <span><small>LEVEL {ctx.stats.level} · {ctx.stats.xp} XP</small>
      <b>My Study World <ArrowRight size={20}/></b>
      <span>Explore your campus or start a focus session.</span>
    </span>
    <img aria-hidden="true" alt="" src={ctx.world.art} onError={ctx.fallback} />
  </button>
}

function WorldPicker({ctx, room=false}){
  const [open,setOpen]=useState(false)
  const box=useRef(null)
  const trigger=useRef(null)
  const selected=room?ctx.room:ctx.world
  const Icon=room?symbols[worlds.indexOf(selected)]:Palette
  const label=room?selected.room:'Customize world'
  useEffect(()=>{
    if(!open)return
    const dismiss=e=>{if(!box.current?.contains(e.target))setOpen(false)}
    const escape=e=>{if(e.key==='Escape'){setOpen(false);trigger.current?.focus()}}
    document.addEventListener('pointerdown',dismiss)
    document.addEventListener('keydown',escape)
    return ()=>{
      document.removeEventListener('pointerdown',dismiss)
      document.removeEventListener('keydown',escape)
    }
  },[open])
  return <div ref={box} className={'world-picker'+(room?' room-picker':'')}>
    <button ref={trigger} className="world-tool" aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Icon size={19}/>{label}<ChevronDown size={16}/>
    </button>
    {open && <div className="scene-options" role="group" aria-label={room?'Focus rooms':'Campus themes'}>
      {worlds.map((w,i)=>{
        const Symbol=symbols[i]
        const locked = i>0&&!ctx.premium
        return <button key={w.id} aria-pressed={selected===w} disabled={locked&&ctx.checking} onClick={()=>{
          setOpen(false)
          if(locked){ctx.go('Pricing');return}
          if(room)ctx.setRoom(w.id)
          else{ctx.setWorld(w.id);ctx.setRoom(w.id)}
          trigger.current?.focus()
        }}>
          <Symbol size={19}/>
          <span>{room?w.room:w.name}<small>{locked?(ctx.checking?'Verifying…':'Premium · See plans'):room?w.name:w.room}</small></span>
          {locked?<Lock size={15}/>:selected===w?<Check size={17}/>:null}
        </button>
      })}
    </div>}
  </div>
}

function MapScene({ ctx, selected, select }){
  const [zoom,setZoom]=useState(1)
  const [pan,setPan]=useState([0,0])
  const drag=useRef(null)
  const stage=useRef(null)
  function adjust(next){
    setZoom(next)
    setPan([0,0])
  }
  function move(event){
    const d=drag.current
    if(!d || d.id!==event.pointerId)return
    const clip=(n,dim)=>Math.max(-dim*(zoom-1)/2,Math.min(dim*(zoom-1)/2,n))
    setPan([clip(d.left+event.clientX-d.x,d.width),clip(d.top+event.clientY-d.y,d.height)])
  }
  return <div className="campus-map">
    <div className="map-frame" ref={stage} data-zoomed={zoom>1}
      onPointerDown={e=>{
        if(zoom<=1 || e.target.closest('button'))return
        const rect=stage.current.getBoundingClientRect()
        stage.current.setPointerCapture(e.pointerId)
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,left:pan[0],top:pan[1],width:rect.width,height:rect.height}
      }}
      onPointerMove={move} onLostPointerCapture={()=>{drag.current=null}}>
      <div className="map-zoom" style={{'--zoom':zoom,'--pan-x':pan[0]+'px','--pan-y':pan[1]+'px'}}>
        <img className="island-art" draggable="false" alt={ctx.world.name+' floating island with a library, observatory and study garden'} src={ctx.world.art} onError={ctx.fallback} />
        {places.map(({id,name,icon:Icon})=>
          <button key={id} className={'place-pin pin-'+id} aria-pressed={selected===id}
            onFocus={e=>{if(zoom>1&&e.currentTarget.matches(':focus-visible'))adjust(1)}}
            onClick={()=>select(id)}>
            <Icon size={18}/>{name}
          </button>
        )}
        <div className="world-growth" aria-hidden="true">
          {places.map(({id})=><div key={id} className={'growth-'+id}>
            {Array.from({length:Math.min(6,Math.floor(ctx.stats[id]/25))},(_,i)=>
              <i key={i} style={{'--n':i}}>✦</i>)}
          </div>)}
        </div>
      </div>
    </div>
    <div className="map-tools" role="group" aria-label="Map controls">
      <button aria-label="Zoom out" title="Zoom out" disabled={zoom<=1} onClick={()=>adjust(zoom-.25)}><Minus/></button>
      <button aria-label="Zoom in" title="Zoom in" disabled={zoom>=1.75} onClick={()=>adjust(zoom+.25)}><Plus/></button>
      <button aria-label="Center map" title="Center map" onClick={()=>adjust(1)}><Crosshair/></button>
    </div>
  </div>
}

export function StudyWorld({ctx}){
  const [selected,select]=useState('library')
  const [info,setInfo]=useState(false)
  const {name,icon:Icon}=places.find(p=>p.id===selected)
  const {stats,go,timer,world}=ctx
  const inSession=timer.running || (timer.seconds>0 && timer.seconds<timer.minutes*60)
  const duration=inSession
    ? (timer.running?'In focus · ':'Paused · ')+formatClock(timer.seconds)
    : timer.minutes+' min'
  const ref=useRef(null)
  const close=useRef(null)
  useEffect(()=>{
    if(info)ref.current?.showModal?.()
  },[info])
  function look(e){
    if(ctx.still||e.pointerType!=='mouse'||e.target.closest('button,select,input'))return
    const box=e.currentTarget.getBoundingClientRect()
    e.currentTarget.style.setProperty('--look-x',((e.clientX-box.left)/box.width-.5)*2)
    e.currentTarget.style.setProperty('--look-y',((e.clientY-box.top)/box.height-.5)*2)
  }
  return <main className={'world-page scene-'+world.id} onPointerMove={look}>
    <div className="campus-sky" aria-hidden="true"/>
    <WorldEffects still={ctx.still} theme={world.id} level={stats.level}/>
    <div className="world-layout">
      <header className="world-title"><span>{ctx.firstName?ctx.firstName+'’s campus':'Student campus'}</span>
        <h1>My Study World</h1>
        <Level stats={stats}/>
      </header>
      <MapScene ctx={ctx} selected={selected} select={select}/>
      <section className="world-actions">
        <div className="destination" aria-live="polite">
          <h2><Icon size={26}/>{name}</h2>
          {selected==='library'?<>
            <p>{ctx.subject || 'Choose a study topic in the room'}</p>
            <div className="destination-info">{duration}<b>+{focusXP(timer.minutes)} XP</b></div>
            <button className="world-action" onClick={ctx.openRoom}>{inSession?'Return to session':'Enter library'} <ArrowRight size={19}/></button>
          </>:selected==='lab'?<>
            <p>{countLabel(stats.correct,'correct review')} · {countLabel(stats.topics,'exam topic')} complete</p>
            <div className="destination-info">Per correct card <b>+5 XP</b></div>
            <button className="world-action" onClick={()=>go('Flashcards')}>Practice cards <ArrowRight size={19}/></button>
            <button className="map-link" onClick={()=>go('Exams')}>Plan an exam</button>
          </>:<>
            <p>{countLabel(stats.completed,'task')} complete · {countLabel(stats.checks,'habit check-in')}</p>
            <div className="destination-info">Per habit check-in <b>+10 XP</b></div>
            <button className="world-action" onClick={()=>go('Goals & habits')}>Grow your habits <ArrowRight size={19}/></button>
            <button className="map-link" onClick={()=>go('Tasks')}>Open tasks</button>
          </>}
        </div>
        <div className="map-secondary"><WorldPicker ctx={ctx}/>
          <button ref={close} className="world-help" aria-label="How to earn XP" title="How to earn XP" onClick={()=>setInfo(true)}><CircleHelp size={21}/></button>
        </div>
      </section>
    </div>
    {info&&<dialog className="xp-help" ref={ref} aria-labelledby="xp-heading" onClose={()=>{setInfo(false);close.current?.focus()}}>
      <button className="world-tool" aria-label="Close" onClick={()=>ref.current.close()}><X size={19}/></button>
      <h2 id="xp-heading">Grow your campus</h2>
      <p>Every 100 XP raises your level. Each place gains a star for every 25 XP earned there, up to six stars.</p>
      <h3>Library · {stats.library} XP</h3><p>2 XP per minute of a completed focus session.</p>
      <h3>Science Lab · {stats.lab} XP</h3><p>5 XP per correct card review and 10 per completed exam topic.</p>
      <h3>Study Garden · {stats.garden} XP</h3><p>20 XP per completed task and 10 per habit check-in.</p>
      <small>XP reflects your saved records. Undoing or removing work adjusts your score. Demo tasks on the home page do not award XP.</small>
    </dialog>}
  </main>
}

function SoundBar({frame}){
  const player=useRef(null)
  const [volume,setVolume]=useState(.38)
  const [playing,setPlaying]=useState(false)
  const [pending,setPending]=useState(false)
  const [full,setFull]=useState(false)
  const [error,setError]=useState('')
  const [cinema,setCinema]=useState(false)
  useEffect(()=>{
    const sync=()=>setFull(document.fullscreenElement===frame.current)
    const exit=e=>{if(e.key==='Escape')setCinema(false)}
    document.addEventListener('fullscreenchange',sync)
    document.addEventListener('keydown',exit)
    return ()=>{
      document.removeEventListener('fullscreenchange',sync)
      document.removeEventListener('keydown',exit)
      player.current?.close().catch(()=>{})
      player.current=null
    }
  },[frame])
  useEffect(()=>{
    frame.current?.classList?.toggle('cinema',cinema)
  },[frame,cinema])
  async function sound(){
    if(pending)return
    setPending(true)
    setError('')
    try{
      player.current ??= createRain()
      if(playing)await player.current.suspend()
      else{
        const next=volume||.38
        setVolume(next)
        player.current.level(next)
        await player.current.resume()
      }
      setPlaying(!playing)
    }catch{
      setError('Sound unavailable. Try again in a browser with audio enabled.')
    }finally{setPending(false)}
  }
  async function expand(){
    try{
      if(cinema)setCinema(false)
      else if(document.fullscreenElement)await document.exitFullscreen()
      else if(frame.current?.requestFullscreen)await frame.current.requestFullscreen()
      else setCinema(true)
    }catch{setCinema(true)}
  }
  return <div className="sound-area">
    {error && <p role="alert">{error}</p>}
    <div className="sound-bar">
      <button className="world-tool" disabled={pending} aria-pressed={playing} aria-label={playing?'Pause soft rain':'Play soft rain'} onClick={sound}>
        <Headphones size={19}/>Soft rain {playing?<Pause size={15}/>:<Play size={15}/>}
      </button>
      <input aria-label="Rain volume" type="range" min="0" max="1" step=".01" value={volume}
        onChange={e=>{const n=Number(e.target.value);setVolume(n);player.current?.level(n)}}/>
      {volume>0?<Volume2 size={17}/>:<VolumeX size={17}/>}
      <button className="world-tool" onClick={expand} aria-label={full||cinema?'Exit full screen':'Full screen'}>{full||cinema?<Minimize size={19}/>:<Maximize size={19}/>}</button>
    </div>
  </div>
}

export function FocusRoom({ctx}){
  const frame=useRef(null)
  const {timer,room,go,still}=ctx
  const {minutes,seconds,running,toggle,reset}=timer
  const ready=seconds===minutes*60&&!running
  const [editing,setEditing]=useState(false)
  const complete=!running&&seconds===0
  const label=running?'Pause':complete?'Start again':ready?'Start focus':'Resume'
  const ratio=seconds/(minutes*60)
  return <main className={'focus-room scene-'+room.id} ref={frame} aria-label="Focus timer">
    <img className="room-art" alt="" src={room.backdrop} onError={ctx.fallback}/>
    <WorldEffects still={still} room theme={room.id} level={ctx.stats.level}/>
    <div className="room-header">
      <button className="world-tool" onClick={()=>go('Study World')}><ArrowLeft size={20}/>My Study World</button>
      <WorldPicker ctx={ctx} room/>
    </div>
    <div className="room-center">
      <section className="timer-glass">
        {editing?
          <form className="topic-line" onSubmit={e=>{e.preventDefault();setEditing(false)}}>
            <input autoFocus aria-label="Focus topic" type="text" placeholder="What will you study?" list="room-topics"
              maxLength={90} value={ctx.subject} onChange={e=>ctx.setSubject(e.target.value)} onFocus={e=>e.target.select()}/>
            <datalist id="room-topics">{ctx.tasks.filter(t=>!t.done).map(t=><option key={t.id} value={t.title.slice(0,90)}/>)}</datalist>
            <button className="world-tool" aria-label="Save topic"><Check/></button>
          </form>:
          <h1><button aria-label="Edit focus topic" disabled={running} onClick={()=>setEditing(true)}>
            {ctx.subject.trim()||'Focus session'}{!running&&<ChevronDown size={18}/>}
          </button></h1>}
        <div className="countdown">
          <svg aria-hidden="true" viewBox="0 0 216 216">
            <circle cx="108" cy="108" r="100" fill="none" stroke="#ecdbff2e" strokeWidth="4"/>
            <circle cx="108" cy="108" r="100" fill="none" stroke="#d6a0ff" strokeWidth="4" pathLength="100"
              strokeDasharray={100*ratio+' 100'} transform="rotate(-90 108 108)"/>
            <circle cx="108" cy="8" r="6" fill="white" transform={'rotate('+ratio*360+' 108 108)'}/>
          </svg>
          <strong role="timer">{formatClock(seconds)}</strong>
        </div>
        <div className="room-controls">
          <button className="world-action" onClick={()=>{setEditing(false);toggle()}}>
            {running?<Pause size={18} fill="currentColor"/>:<Play size={18} fill="currentColor"/>}{label}
          </button>
          {!ready&&<button className="world-tool reset-room" aria-label="Reset" title="Reset" onClick={()=>reset()}><RotateCcw size={19}/></button>}
        </div>
        <div className="session-reward" role="status">
          <Sparkles size={16}/>{complete?'Session complete · +':'Earn '}{focusXP(minutes)} XP
        </div>
        <div className="room-duration">
          <select aria-label="Focus duration" disabled={running} value={minutes} onChange={e=>reset(Number(e.target.value))}>
            {[15,25,45].map(n=><option value={n} key={n}>{n} min</option>)}
          </select>
          <button className="map-link" onClick={ctx.classic}>Simple timer</button>
        </div>
      </section>
    </div>
    <div className="room-foot">
      <SoundBar frame={frame}/>
      <small>{countLabel(ctx.study.activity[ctx.today]?.minutes||0,'minute')} focused today · Keep this tab open</small>
    </div>
  </main>
}

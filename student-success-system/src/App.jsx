import {StudyWorld, FocusRoom, CampusBanner} from './StudyWorld.jsx'
import {worldStats, chooseWorld, viewFromHash, viewHash} from './world.js'
import {Globe2} from 'lucide-react'
import {MobileNavigation, ProgressMeter, Celebration, usePageEffects} from './Experience.jsx'
import {finishesList} from './interactions.js'
import DashboardPreview from './DashboardPreview.jsx'
import Billing,{useBilling} from './Billing.jsx'
import {Exams,Habits,Planner,Alerts,Report,Forecast,QuickLinks} from './StudyTools'
import {Cards,Copilot,SampleWeek} from './Practice'
import {useToday,useCloud,useFocus,useInsights} from './useWorkspace'
import {uid,emptyStudy,dateKey,shift,streak,logStudy} from './study'
import {Layers,Bell,ChartNoAxesColumn,BookOpenCheck,Pencil,Rocket,Pause,Play} from 'lucide-react'
import Auth from './Auth.jsx';
import React,{useEffect,useMemo,useState,useRef} from 'react';
import {GraduationCap,CheckCircle2,CalendarDays,BookOpen,BarChart3,Bot,Timer,Flame,Plus,Trash2,ArrowRight,Moon,Sun,Target,Menu,X,Lock,ChevronRight,ChartColumnIncreasing} from 'lucide-react';
import {averageGrade,requiredScore} from './grades.js';
const initialTasks=[{id:'1',title:'Review Calculus chapter 4',category:'Mathematics',date:shift(dateKey(),0),done:false},{id:'2',title:'Submit English essay draft',category:'English',date:shift(dateKey(),2),done:false},{id:'3',title:'Practice physics problems',category:'Physics',date:shift(dateKey(),-1),done:true}];
const items=[
  ['Dashboard',BarChart3],['Study World',Globe2],['Planner',CalendarDays],['Tasks',CheckCircle2],['Exams',BookOpenCheck],
  ['Flashcards',Layers],['Grades',ChartColumnIncreasing],['Focus',Timer],['Goals & habits',Target],
  ['Reminders',Bell],['Weekly report',ChartNoAxesColumn],['AI Copilot',Bot]
]
const taglines={
  Dashboard:'Your priorities, upcoming exams and study progress.',
  Tasks:'Track assignments and check them off as you finish.',
  Planner:'Turn assignments and exam topics into a study schedule.',
  Exams:'Count down to test day and review one topic at a time.',
  Flashcards:'Practice recall and revisit the cards you missed.',
  Grades:'Check your average and plan for your target grade.',
  Focus:'Set aside time for one task.',
  'Goals & habits':'Build a routine you can keep.',
  Reminders:'Stay ahead of deadlines and study sessions.',
  'Weekly report':'See where your time went over the last seven days.',
  'Sample week':'Explore Premium with sample data. Your practice here is temporary and does not affect your account.',
  'AI Copilot':'Bring a lesson and turn it into practice.'
}
const tools={'Exams':Exams,'Flashcards':Cards,'AI Copilot':Copilot,'Weekly report':Report,'Goals & habits':Habits,'Reminders':Alerts}
function useLocal(key,defaultValue){const account=key.startsWith('sss-account-');const [state,setState]=useState(()=>{try{if(account)return defaultValue;return JSON.parse(localStorage.getItem(key))??defaultValue}catch{return defaultValue}});useEffect(()=>{try{if(!account)localStorage.setItem(key,JSON.stringify(state))}catch{}},[key,state]);return [state,setState]}
function Logo(){return <div className="brand"><span className="brand-mark"><GraduationCap size={29}/></span><span>Student<br/>Success System</span></div>}
function App(){return <Auth>{auth=><Workspace key={auth.user?.id||'guest'} auth={auth}/>}</Auth>}
function Workspace({auth}){const [view,setView]=useState(()=>viewFromHash(location.hash));const [tasks,setTasks]=useLocal(auth.user?'sss-account-tasks:'+auth.user.id:'sss-demo-tasks',auth.user?(auth.data?.tasks||[]):initialTasks);const [grades,setGrades]=useLocal(auth.user?'sss-account-grades:'+auth.user.id:'sss-demo-grades',auth.user?(auth.data?.grades||[]):[{id:'a',score:82,weight:25},{id:'b',score:91,weight:25}]);const [goal,setGoal]=useState(90);const [remaining,setRemaining]=useState(50);const [draft,setDraft]=useState('');const [editing,setEditing]=useState(null);const [due,setDue]=useState('');const [subject,setSubject]=useState('General');const [theme,setTheme]=useLocal('sss-theme','dark');const [mobile,setMobile]=useState(false);const today=useToday()
  const appRoot=useRef(null)
  const [notice,notify]=useState(null)
  const [paused,setPaused]=useLocal('sss-pause-motion',false)
  const {reduced,still}=usePageEffects(appRoot,view,paused)
  useEffect(()=>{notify(null)},[view])
  const [study,setStudy]=useLocal(auth.user?'sss-account-study:'+auth.user.id:'sss-demo-study',auth.user?(auth.data?.study||emptyStudy()):emptyStudy())
  const {save,syncMessage,dirty,saving}=useCloud(auth,{tasks,grades,study})
  const billing=useBilling(auth,dirty)
  const premium=Boolean(auth.user&&billing.state?.premium&&billing.state.premiumUntil*1000>Date.now())
  const insights=useInsights(premium&&['Dashboard','Planner','Weekly report','Reminders','Grades'].includes(view),{tasks,grades:[],study},today,auth.user?.id)
  const timer=useFocus(setStudy,logStudy)
  const {seconds,minutes,running,toggle,reset}=timer
  const [classic,setClassic]=useState(false)
  const [focusSubject,setFocusSubject]=useState(()=>auth.user?(tasks.find(t=>!t.done)?.title?.slice(0,90)||''):'French spelling practice')
  const [campusKey,setWorld]=useLocal('sss-world:'+(auth.user?.id||'guest'),'academy')
  const [roomKey,setRoom]=useLocal('sss-room:'+(auth.user?.id||'guest'),'academy')
  const [sceneError,setSceneError]=useState(false)
  const stats=useMemo(()=>worldStats(study,tasks),[study,tasks])
  const complete=tasks.filter(t=>t.done).length;const percent=tasks.length?Math.round(complete/tasks.length*100):0;const current=useMemo(()=>averageGrade(grades),[grades]);const needed=useMemo(()=>requiredScore(grades,goal,remaining),[grades,goal,remaining]);
  useEffect(()=>{
    const onHash=()=>{setClassic(false);setView(viewFromHash(location.hash));setMobile(false)}
    window.addEventListener('hashchange',onHash)
    return ()=>window.removeEventListener('hashchange',onHash)
  },[])
  const go=(v)=>{
    if(location.hash!==viewHash(v))history.replaceState(null,'',location.pathname+location.search+viewHash(v))
    setView(v)
    setClassic(false)
    setMobile(false)
    setSceneError(false)
    window.scrollTo({top:0,behavior:still?'auto':'smooth'})
  }
  const campus={
    firstName:auth.user?.name?.trim().split(/\s+/)[0]?.slice(0,28), stats, still, go, timer, study, tasks, today,
    subject:focusSubject, setSubject:setFocusSubject, premium, checking:!!auth.user&&billing.checking,
    world:chooseWorld(campusKey,premium),room:chooseWorld(roomKey,premium),
    setWorld:id=>{setSceneError(false);setWorld(id)},setRoom:id=>{setSceneError(false);setRoom(id)},
    classic:()=>setClassic(true),openRoom:()=>go('Focus'),
    fallback:()=>{setSceneError(true);setRoom('academy');setWorld('academy')}
  }
  const clearTask=()=>{setDraft('');setDue('');setEditing(null)}
  const addTask=e=>{
    e.preventDefault()
    if(!draft.trim()||(!editing&&tasks.length>=300))return
    notify(null)
    const entry={title:draft.trim(),category:subject.trim()||'General',date:due}
    setTasks(rows=>editing?rows.map(t=>t.id===editing?{...t,...entry}:t):[{id:uid(),...entry,done:false},...rows])
    clearTask()
  }
  const editTask=t=>{
    setEditing(t.id);setDraft(t.title);setSubject(t.category);setDue(t.date)
    document.querySelector('.task-form input')?.focus()
  }
  const toggleTask=id=>{
    notify(finishesList(tasks,id)?'tasks':null)
    setTasks(rows=>rows.map(t=>t.id===id?{...t,done:!t.done,completedOn:t.done?undefined:today}:t))
  }
  const toggleTopic=(exam,id)=>setStudy(s=>({...s,exams:s.exams.map(e=>e.id!==exam?e:{...e,topics:e.topics.map(t=>t.id===id?{...t,done:!t.done,completedOn:t.done?undefined:today}:t)})}))
  const patch=values=>setStudy(s=>({...s,...values}))
  const settings=values=>setStudy(s=>({...s,settings:{...s.settings,...values}}))
  const ctx={study,setStudy,patch,settings,today,premium,insights,go,toggleTask,toggleTopic,checking:auth.user&&billing.checking}
  const Tool=tools[view]
  const plans=<div className="pricing-grid">
  <div className="price-card"><h3>Free</h3>
  <div className="price">$0 <small>/ month</small></div><p>Everything you need to get organized.</p>{['Planner & task tracking','Grade calculator','Focus timer & study streak','Study World, Night Library & soft rain','Exam countdowns & topic checklists','Weekly goals & habits','20 flashcards with spaced review','Use on any device'].map(t=><div className="tick" key={t}><CheckCircle2 size={17}/>{t}</div>)}<button className="outline wide" onClick={()=>go('Dashboard')}>{auth.user?'Open dashboard':'Try the free demo'}</button></div>
  <div className="price-card premium"><div className="pill">Monthly membership</div><h3>Premium ✦</h3>
  <div className="price">$4.99 <small>/ month</small></div><p>Monthly membership with PayPal.</p>{['Everything in Free','All three worlds & focus rooms','Automatic 14-day study plan','Practice quizzes & up to 400 cards','Notes to cards & summaries','AI explanations on supported devices','Credit-weighted GPA forecasts','In-app reminders & weekly reports','Cloud data backup','Monthly renewal with PayPal','Cancel subscription anytime'].map(t=><div className="tick" key={t}><CheckCircle2 size={17}/>{t}</div>)}{!premium&&<button className="outline wide" onClick={()=>go('Sample week')}>Preview a sample week <ArrowRight size={16}/></button>}<Billing auth={auth} billing={billing}/></div></div>;
return <div ref={appRoot} data-still={still} className={theme==='light'?'app light':'app'}>
  <header className="topbar"><Logo/>
  <nav id="site-navigation" aria-label="Main navigation" className={mobile?'nav active':'nav'}>{['Home',...items.map(([name])=>name),'Pricing'].map(x=><button className={(view===x?'nav-current ':'')+(['Home','Dashboard','Study World','Planner','Tasks','Grades','Focus','Pricing'].includes(x)?'':'menu-extra')} aria-current={view===x?'page':undefined} onClick={()=>go(x)} key={x}>{x==='Study World'?<><Globe2 size={15}/> Study World</>:x}</button>)}</nav><div className="head-actions">
    {!reduced&&<button className="icon-button motion-toggle" aria-label={paused?'Resume animations':'Pause animations'} title={paused?'Resume animations':'Pause animations'} onClick={()=>setPaused(x=>!x)}>{paused?<Play size={16}/>:<Pause size={16}/>}</button>}
    <button className="icon-button" aria-label="Toggle theme" aria-pressed={theme==='light'} onClick={()=>setTheme(x=>x==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={19}/>:<Moon size={19}/>}</button>{auth.user?<button className="outline" onClick={()=>{if(!dirty||confirm("Unsaved changes will be lost. Sign out?"))auth.logout()}}>Sign out</button>:<button className="primary login" disabled={!auth.configured} onClick={auth.login}><span className="sign-label">Sign in / Sign up</span><span className="sign-mini">Sign in</span> <ArrowRight size={16}/></button>}<button className="icon-button mobile-toggle" onClick={()=>setMobile(!mobile)} aria-label="Menu" aria-controls="site-navigation" aria-expanded={mobile}>{mobile?<X/>:<Menu/>}</button></div></header>{auth.error&&<p className="auth-banner" role="status">{auth.error}</p>}{auth.user&&
  <div className="auth-banner"><span>{auth.user.name} · {dirty?"Unsaved changes":premium?"Premium · Saved":"Saved to cloud"}</span><button className="outline" disabled={saving||!dirty} onClick={save}>{saving?"Saving…":"Save to cloud"}</button><span role="status">{syncMessage}</span></div>}{sceneError&&<p role="status" className="auth-banner">Scene unavailable. Check your connection or membership. Your study tools are still available.</p>}
  {view==='Study World'?<StudyWorld ctx={campus}/>:view==='Focus'&&!classic?<FocusRoom ctx={campus}/>:view==='Home'?<>
  <section className="hero">
  <div className="aurora" aria-hidden="true"><i/><i/><i/></div>
  <div className="hero-copy"><div className="eyebrow"><Rocket size={15} aria-hidden="true"/> YOUR ALL-IN-ONE STUDENT WORKSPACE</div><h1>Your Academic Life.<br/><span>Organized. Smarter.<br/>Stress-Free.</span></h1><p>Plan your classes, track assignments, and see exactly what matters next. One beautifully organized place for every student.</p>
  <div className="hero-buttons"><button className="primary" onClick={()=>go('Dashboard')}>{auth.user?'Open dashboard':'Explore free demo'} <ArrowRight size={18}/></button><button className="outline" onClick={()=>go('Planner')}>See planner <ChevronRight size={18}/></button></div>
  <div className="hero-notes">{['Plan','Study','Track','Improve'].map(x=><span key={x}><CheckCircle2 size={15}/>{x}</span>)}</div></div>
  <DashboardPreview tasks={tasks} percent={percent} examples={initialTasks} signedIn={!!auth.user} go={go} still={still} notify={notify}/></section>
  <div className="feature-ribbon">
    {[[Bot,'Study Copilot','AI Copilot'],[CalendarDays,'Smart Planner','Planner'],[BarChart3,'Grade Calculator','Grades'],[BookOpen,'Exam prep','Exams'],[Target,'Focus Mode','Focus'],[Layers,'Flashcards','Flashcards']].map(([Icon,label,destination])=>
      <button key={label} onClick={()=>go(destination)}><Icon size={22}/><span>{label}</span></button>)}
  </div>
  <section className="bottom-sections"><div><h2>Everything in one <span>student workspace</span></h2><p>No more scattered to-do lists and missed deadlines. Try your first dashboard free.</p><div className="benefits">{['Plan your week around deadlines','Track tasks without the clutter','Calculate weighted grades','Keep your focus time intentional'].map(t=><div key={t}><CheckCircle2 size={18}/>{t}</div>)}</div><button className="outline" onClick={()=>go('Tasks')}>Try task tracker <ArrowRight size={16}/></button></div><div><h2>Simple & <span>student-friendly</span> pricing</h2>{plans}</div></section></>:view==='Pricing'?
  <main className="page"><h1>Pricing that makes sense.</h1><p>Start free. Premium subscriptions renew monthly through PayPal.</p>{plans}</main>:
  <div className="workspace">
  <aside className="sidebar"><Logo/><span className="side-caption">YOUR WORKSPACE</span>{items.map(([name,Icon])=><button className={name===view?'selected':''} onClick={()=>go(name)} key={name}><Icon size={19}/>{name}</button>)}<div className="side-footer"><Lock size={16}/> {auth.user?'Changes sync to your account.':'Guest demo: local browser data only.'}</div></aside>
  <main className="workspace-main">
  <div className="workspace-top"><div><span className="eyebrow">STUDENT WORKSPACE</span><h1>{view==='Dashboard'?'Good to see you! 👋':view}</h1><p>{taglines[view]}</p></div><button className="outline" onClick={()=>go('Pricing')}>{premium?'Manage plan':'See plans'} <ArrowRight size={16}/></button></div>{view==='Dashboard'?<>
  <CampusBanner ctx={campus}/>
  <div className="stat-grid"><Stat icon={CheckCircle2} value={tasks.filter(t=>!t.done).length} label="Open tasks"/><Stat icon={Target} value={percent+'%'} label="Completed"/><Stat icon={ChartColumnIncreasing} value={current===null?'—':current.toFixed(1)+'%'} label="Weighted grade"/><Stat icon={Flame} value={streak(study,today)+(streak(study,today)===1?' day':' days')} label="Study streak"/></div><QuickLinks ctx={ctx}/>{premium&&study.settings.alerts&&<Alerts ctx={ctx} compact/>}
  <div className="two-cols">
  <div className="panel"><h2>Today’s priorities</h2><TaskList tasks={tasks.filter(t=>!t.done).sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')).slice(0,5)} toggle={toggleTask}/><button className="link-button" onClick={()=>go('Tasks')}>See all tasks <ArrowRight size={16}/></button></div>
  <div className="panel"><h2>Study progress</h2><ProgressMeter percent={percent} still={still}/><p className="center muted">{complete} of {tasks.length} tasks complete</p><button className="outline wide" onClick={()=>go('Planner')}>Open planner</button></div></div>
  <div className="panel ai-panel"><Bot/><div><h2>AI Student Copilot</h2><p>Extract key ideas and create review cards from a lesson. AI explanations depend on your device.</p></div><button className="outline" onClick={()=>go('AI Copilot')}>Open Copilot</button></div></>:view==='Tasks'||view==='Planner'?<>{view==='Planner'&&<Planner ctx={ctx}/>}
  <div className="panel"><h2>{view==='Planner'?'Manual planner':'Assignments & tasks'}</h2>
  <form className="task-form" onSubmit={addTask}><input required maxLength={500} value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Add an assignment or study task" aria-label="Task name"/><input type="date" value={due} onChange={e=>setDue(e.target.value)} aria-label="Due date"/><input list="course-subjects" maxLength={100} value={subject} onChange={e=>setSubject(e.target.value)} placeholder="Subject" aria-label="Subject"/>
    <datalist id="course-subjects">{[...new Set(['General','Mathematics','English','Physics','Science','History',...tasks.map(t=>t.category)])].map(s=><option value={s} key={s}/>)}</datalist><button className="primary" type="submit" disabled={!editing&&tasks.length>=300}>{editing?'Save task':<><Plus size={16}/> Add</>}</button></form>
    {editing&&<button className="link-button" onClick={clearTask}>Cancel edit</button>}
    {tasks.length>=300&&<p>Remove a task to add another.</p>}
    <TaskList edit={editTask} tasks={[...tasks].sort((a,b)=>(a.done-b.done)||((a.date||'9999').localeCompare(b.date||'9999')))} toggle={toggleTask} remove={id=>{if(id===editing)clearTask();setTasks(x=>x.filter(t=>t.id!==id))}}/><p className="muted small">{auth.user?'Your changes sync automatically.':'Tasks are stored only in this browser. Clearing browser data will erase them.'}</p></div></>:view==='Grades'?<>
  <div className="panel"><h2>Weighted grade calculator</h2><p className="muted">Enter percentage scores and course weight values. This is a weighted percentage calculator, not an official university GPA conversion.</p>
  <div className="grade-grid"><div><h3>Completed assessments</h3>{grades.map(g=>
  <div className="grade-row" key={g.id}><label>Score %<input type="number" min="0" max="100" value={g.score} onChange={e=>setGrades(x=>x.map(y=>y.id===g.id?{...y,score:e.target.value}:y))}/></label><label>Weight<input type="number" min="1" max="100" value={g.weight} onChange={e=>setGrades(x=>x.map(y=>y.id===g.id?{...y,weight:e.target.value}:y))}/></label><button className="icon-button" aria-label="Remove grade" onClick={()=>setGrades(x=>x.filter(y=>y.id!==g.id))}><Trash2 size={18}/></button></div>)}<button className="outline" disabled={grades.length>=300} onClick={()=>setGrades(x=>[...x,{id:uid(),score:80,weight:10}])}><Plus size={16}/> Add assessment</button></div>
  <div className="grade-result"><div className="result-label">Current weighted average</div><div className="result-value">{current===null?'—':current.toFixed(1)+'%'}</div>
  <div className="grade-row"><label>Target final %<input type="number" min="0" max="100" value={goal} onChange={e=>setGoal(e.target.value)}/></label><label>Remaining weight<input type="number" min="1" max="100" value={remaining} onChange={e=>setRemaining(e.target.value)}/></label></div><div className="result-label">Required score on remaining assessments</div><div className="result-value smaller">{needed===null?'—':needed.toFixed(1)+'%'}</div><p className="muted small">{needed===null?'Enter a remaining weight.':needed>100?'Target is impossible within a 100% score cap.':needed<0?'Your target is already met.':'Assumes remaining assessments average this score.'} Weights are relative and should match your course syllabus.</p></div></div></div><Forecast ctx={ctx}/></>:view==='Focus'?
  <div className="panel focus-panel"><h2>Focus timer</h2><button className="outline" onClick={()=>setClassic(false)}>Open focus room</button><p className="muted">Keep this tab open. Completed sessions count toward your streak.</p><div className="clock">{String(Math.floor(seconds/60)).padStart(2,'0')}:{String(seconds%60).padStart(2,'0')}</div>
  <div className="timer-buttons"><button className="primary" onClick={toggle}>{running?'Pause':seconds===0?'Start again':'Start focus'}</button><button className="outline" onClick={()=>reset()}>Reset</button><select aria-label="Focus duration" value={minutes} onChange={e=>reset(Number(e.target.value))}><option value="15">15 min</option><option value="25">25 min</option><option value="45">45 min</option></select></div><p role="status" className="muted">{seconds===0?'Session complete. ':''}{study.activity[today]?.minutes||0} minutes focused today</p></div>:view==='Sample week'?<SampleWeek go={go}/>:Tool?<Tool ctx={ctx}/>:null}</main></div>}
  <MobileNavigation view={view} go={go}/>
  <Celebration notice={notice} clear={notify}/>
  <footer><span>© Student Success System</span><span>PayPal subscriptions · Google accounts · Guest demo available</span></footer></div>}
function Stat({icon:Icon,value,label}){return <div className="stat"><span><Icon size={21}/></span><div><strong>{value}</strong><small>{label}</small></div></div>}
function TaskList({tasks,toggle,remove,edit}){return <div className="task-list">{tasks.length?tasks.map(t=><div className="task" key={t.id}><input type="checkbox" checked={t.done} onChange={()=>toggle(t.id)} aria-label={'Complete '+t.title}/><div className={t.done?'struck':''}><strong>{t.title}</strong><small>{t.category}{t.date?' · '+t.date:''}</small></div>{edit&&<button className="icon-button" onClick={()=>edit(t)} aria-label={'Edit '+t.title}><Pencil size={16}/></button>}{remove&&<button className="icon-button" onClick={()=>remove(t.id)} aria-label={'Delete '+t.title}><Trash2 size={16}/></button>}</div>):<p className="muted">No tasks here yet.</p>}</div>}
export default App;


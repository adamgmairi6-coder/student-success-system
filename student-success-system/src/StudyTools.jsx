import React,{useState} from 'react'
import {CalendarDays,ArrowRight,BookOpenCheck,Check,ChevronRight,Flame,Clock3,LockKeyhole,Plus,Trash2,Pencil,BellRing,Target,CalendarCheck2,GraduationCap} from 'lucide-react'
import {uid,shift,distance,dateLabel,limits,habitTotal,toggleHabit,streak,nextCards} from './study'

export function Gate({ctx,title,description,children}){
  if(ctx.checking)return <p role="status">Checking membership…</p>
  if(ctx.premium)return children
  return <div className="panel premium-intro">
    <div className="study-icon"><LockKeyhole size={22}/></div>
    <div><h2>{title}</h2><p>{description}</p></div>
    <div className="gate-options"><button className="outline" onClick={()=>ctx.go('Pricing')}>See Premium <ArrowRight size={16}/></button><button className="link-button" onClick={()=>ctx.go('Sample week')}>Preview sample</button></div>
  </div>
}
export function Results({ctx,children}){
  const {result,error,retry}=ctx.insights
  if(result)return children(result)
  return error?<div className="panel tools" role="alert"><p>{error}</p><button className="outline" onClick={retry}>Retry</button></div>:
    <p className="muted" role="status">Updating your insights…</p>
}
export function Remove({name,action}){
  return <button type="button" className="icon-button" aria-label={'Remove '+name} onClick={()=>{if(confirm('Remove “'+name+'”?'))action()}}><Trash2 size={16}/></button>
}
function Heading({icon:Icon,children,detail}){
  return <div className="section-title"><Icon size={20}/><h2>{children}</h2>{detail&&<small>{detail}</small>}</div>
}
function Countdown({today,date}){
  const n=distance(today,date)
  return <span className={'countdown'+(n<=2&&n>=0?' soon':'')}>{n<0?'Past exam':n===0?'Today':n===1?'Tomorrow':n+' days left'}</span>
}
export function Exams({ctx}){
  const {study,patch,today,go,premium}=ctx
  const [edit,setEdit]=useState(null),[error,setError]=useState('')
  const exams=[...study.exams].sort((a,b)=>Number(a.date<today)-Number(b.date<today)||a.date.localeCompare(b.date))
  function save(e){
    e.preventDefault()
    const f=e.currentTarget, fields=new FormData(f)
    const title=fields.get('title').trim(),date=fields.get('date')
    const list=[...new Set(fields.get('topics').split(/\n/).map(t=>t.trim()).filter(Boolean))]
    if(!title||!list.length||list.length>40||list.some(t=>t.length>160))return setError('Enter a name and 1–40 topics, up to 160 characters each.')
    if(!edit&&exams.length>=limits.exams)return setError('Remove an old exam to add another.')
    const topics=list.map(name=>edit?.topics.find(t=>t.title===name)||{id:uid(),title:name,done:false})
    const exam={title,date,topics,id:edit?.id||uid()}
    patch({exams:[...exams.filter(x=>x.id!==exam.id),exam]})
    setError('');setEdit(null);f.reset()
  }
  return <div className="study-layout">
    <div>
      <form className="panel tools" key={edit?.id||'add'} onSubmit={save}>
        <Heading icon={CalendarDays}>{edit?'Edit exam':'Add an exam'}</Heading>
        <label>Course or exam<input name="title" required maxLength={100} placeholder="Biology midterm" defaultValue={edit?.title}/></label>
        <label>Exam date<input name="date" type="date" required min={edit?.date<today?edit.date:today} defaultValue={edit?.date}/></label>
        <label>Review topics · one per line<textarea name="topics" required rows={5} placeholder={'Cell structure\nDNA replication\nGenetics'} defaultValue={edit?.topics.map(t=>t.title).join('\n')}/></label>
        {error&&<p role="alert">{error}</p>}
        <div className="actions"><button className="primary">{edit?<Check size={17}/>:<Plus size={17}/>}{edit?'Save exam':'Add exam'}</button>
        {edit&&<button type="button" className="outline" onClick={()=>{setEdit(null);setError('')}}>Cancel</button>}</div>
      </form>
      <button className="outline wide" onClick={()=>go('Planner')}>{premium?'See my study plan':'Explore smart planning'}<ArrowRight size={16}/></button>
    </div>
    <div>
      {!exams.length&&<div className="panel tools empty"><BookOpenCheck/><h2>Your first review plan</h2><p>Add the topics on your syllabus. Check them off as you study and watch your progress here.</p></div>}
      {exams.map(ex=>{
        const n=ex.topics.filter(t=>t.done).length
        return <article key={ex.id} className="panel tools exam">
          <div className="spread"><Countdown today={today} date={ex.date}/><div>
            <button className="icon-button" aria-label={'Edit '+ex.title} onClick={()=>{setEdit(ex);setError('');window.scrollTo(0,0)}}><Pencil size={16}/></button>
            <Remove name={ex.title} action={()=>{patch({exams:exams.filter(x=>x.id!==ex.id)});if(edit?.id===ex.id)setEdit(null)}}/></div></div>
          <h2>{ex.title}</h2>
          <div className="spread"><small>{dateLabel(ex.date)}</small><small>{n} of {ex.topics.length} reviewed</small></div>
          <progress value={n} max={ex.topics.length} aria-label={ex.title+' progress'}/>
          {ex.topics.map(t=><label className="check-line" key={t.id}><input type="checkbox" checked={t.done} onChange={()=>ctx.toggleTopic(ex.id,t.id)}/><span>{t.title}</span></label>)}
        </article>
      })}
    </div>
  </div>
}
export function Habits({ctx}){
  const {today,study,patch}=ctx
  const days=Array.from({length:7},(_,i)=>shift(today,i-6))
  const habits=study.habits
  function add(e){
    e.preventDefault()
    const f=e.currentTarget, d=new FormData(f),title=d.get('title').trim()
    if(!title)return
    patch({habits:[...habits,{title,target:Number(d.get('target')),id:uid(),days:[]}]})
    f.reset()
  }
  return <>
    <div className="panel tools">
      <Heading icon={Target}>Set a weekly goal</Heading>
      <form className="line-form" onSubmit={add}>
        <label>Daily habit<input name="title" maxLength={100} required pattern=".*\S.*" placeholder="Read for 20 minutes"/></label>
        <label>Target<select name="target" defaultValue="5">{[1,2,3,4,5,6,7].map(n=><option key={n} value={n}>{n} {n===1?'day':'days'} a week</option>)}</select></label>
        <button className="primary" disabled={habits.length>=limits.habits}><Plus size={16}/> Add goal</button>
      </form>
      {habits.length>=limits.habits&&<p>Remove a goal to add another.</p>}
    </div>
    <div className="tools panel">
      <Heading icon={Flame} detail={streak(study,today)+' day streak'}>Last 7 days</Heading>
      {!habits.length&&<p>Choose a daily habit above, then check in each day you practice.</p>}
      {habits.map(h=>{
        const done=h.days.includes(today), count=habitTotal(h,today)
        return <div key={h.id} className="habit-row">
          <div><strong>{h.title}</strong><small>{count} / {h.target} days {count>=h.target?'· Goal reached':''}</small></div>
          <div className="week-dots">{days.map(d=><div key={d} title={dateLabel(d)}><small>{dateLabel(d).slice(0,1)}</small><span className={h.days.includes(d)?'hit':''}>{h.days.includes(d)?<Check size={15}/>:Number(d.slice(-2))}</span></div>)}</div>
          <div className="actions"><button className={done?'outline':'primary'} aria-pressed={done} onClick={()=>patch({habits:habits.map(x=>x.id===h.id?toggleHabit(x,today):x)})}>{done?'Undo today':'Check in'}</button>
          <Remove name={h.title} action={()=>patch({habits:habits.filter(x=>x.id!==h.id)})}/></div>
        </div>
      })}
      <small>Check in, finish a focus session or review a card to keep your study streak going.</small>
    </div>
  </>
}
export function Planner({ctx}){
  const {study,settings,go,today,toggleTask,toggleTopic}=ctx
  const p=study.settings
  const [error,setError]=useState('')
  function update(e){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const days=data.getAll('days').map(Number)
    if(!days.length)return setError('Choose at least one day.')
    const time=data.get('time'),minutes=Number(data.get('minutes'))
    const [h,m]=time.split(':').map(Number)
    if(h*60+m+minutes>1440)return setError('Choose a study window that ends before midnight.')
    setError('')
    settings({days,time,minutes})
  }
  return <Gate ctx={ctx} title="Smart study plan" description="Turn deadlines and exam topics into a 14-day plan that fits your available time. Keep using the manual planner below.">
    <div className="panel tools">
      <Heading icon={CalendarDays}>Your study window</Heading>
      <form onSubmit={update}>
        <div className="line-form">
          <label>Start time<input type="time" name="time" defaultValue={p.time} required/></label>
          <label>Time per day<select name="minutes" defaultValue={p.minutes}>{[25,50,60,75,100,125,150,200].map(n=><option key={n} value={n}>{n} minutes</option>)}</select></label>
          <button className="primary">Update plan</button>
        </div>
        <div className="day-picker">{[1,2,3,4,5,6,0].map(i=><label key={i}><input defaultChecked={p.days.includes(i)} type="checkbox" name="days" value={i}/><span>{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][i]}</span></label>)}</div>
        {error&&<p role="alert">{error}</p>}
      </form>
      <small>One 25-minute block per task or topic. Earlier deadlines come first. Exam review ends the day before the test.</small>
    </div>
    <Results ctx={ctx}>{({plan})=><div className="panel tools">
      <Heading icon={CalendarCheck2} detail="Next 14 days">Study plan</Heading>
      {plan.overflow.length>0&&<div className="study-warning"><strong>Outside available time</strong><p>Adjust your hours or move a deadline. These items need attention.</p>{plan.overflow.map(x=><button className="link-button" key={x.id+(x.topic||'')} onClick={()=>go(x.type==='task'?'Tasks':'Exams')}>{x.title} · {dateLabel(x.deadline)} <ChevronRight size={14}/></button>)}</div>}
      {!plan.schedule.length&&<p>No sessions scheduled. Add an assignment below or <button className="inline-link" onClick={()=>go('Exams')}>add exam topics</button>.</p>}
      {plan.schedule.map(({day,sessions})=><div key={day} className="plan-day">
        <h3>{day===today?'Today · ':''}{dateLabel(day)}</h3>
        {sessions.map(x=><div key={x.id+(x.topic||'')} className="block-row">
          <time>{x.time}</time><label className="check-line"><input type="checkbox" checked={false} onChange={()=>x.type==='task'?toggleTask(x.id):toggleTopic(x.id,x.topic)}/><span>{x.title}<small>{x.subject}</small></span></label>
          <button className="icon-button" aria-label={'Focus on '+x.title} onClick={()=>go('Focus')}><Clock3 size={18}/></button>
        </div>)}
      </div>)}
      {plan.later>0&&<small>{plan.later} more items beyond this window.</small>}
    </div>}</Results>
  </Gate>
}
export function Alerts({ctx,compact=false}){
  const p=ctx.study.settings
  return <Gate ctx={ctx} title="Smart reminders" description="Get a heads-up about deadlines, planned sessions and flashcards due for review, right in your dashboard.">
    <div className="panel tools">
      <Heading icon={BellRing}>Upcoming reminders</Heading>
      {!compact&&<><div className="line-form"><label>Show deadlines<select value={p.lead} onChange={e=>ctx.settings({lead:Number(e.target.value)})}>{[0,1,2,3,7,14].map(n=><option key={n} value={n}>{n?n+' day'+(n>1?'s':'')+' in advance':'On the day'}</option>)}</select></label>
      <label className="check-line"><input type="checkbox" checked={p.alerts} onChange={()=>ctx.settings({alerts:!p.alerts})}/>Show reminders</label></div>
      <p>Reminders appear here and on your dashboard while you use the app. No email or push notifications.</p></>}
      {!p.alerts?<p>Reminders paused.</p>:<Results ctx={ctx}>{({alerts})=><>
        {!alerts.length&&<p>No reminders in this window.</p>}
        {alerts.slice(0,compact?3:undefined).map((a,i)=><button key={i} className="alert-row" onClick={()=>ctx.go(a.view)}>
          <span>{a.title}<small>{a.view} · {dateLabel(a.date)}</small></span>
          <b className={a.remaining<=0?'urgent':''}>{a.remaining<0?'Overdue':a.remaining===0?'Today':a.remaining===1?'Tomorrow':'In '+a.remaining+' days'}</b><ChevronRight size={16}/>
        </button>)}
      </>}</Results>}
      {compact&&<button className="link-button" onClick={()=>ctx.go('Reminders')}>All reminders <ArrowRight size={15}/></button>}
    </div>
  </Gate>
}
export function Report({ctx}){
  return <Gate ctx={ctx} title="Your weekly report" description="Compare focus minutes with last week, see which goals you reached and find out what to practice next.">
    <Results ctx={ctx}>{({report:r})=>{
      const high=Math.max(25,...r.days.map(d=>d.minutes))
      const delta=r.minutes-r.previous
      return <div className="tools">
        <div className="panel">
          <Heading icon={Clock3} detail={dateLabel(r.days[0].day)+' – '+dateLabel(ctx.today)}>Focus time</Heading>
          <strong className="study-big">{Math.floor(r.minutes/60)}h {r.minutes%60}m</strong>
          <p>{delta>0?'+':''}{delta} min compared with the previous 7 days</p>
          <div className="study-chart" aria-label="Minutes of completed focus sessions by day">{r.days.map(d=><div key={d.day}><span>{d.minutes}</span><div style={{height:Math.max(2,d.minutes/high*120)}}/><small>{dateLabel(d.day).slice(0,3)}</small></div>)}</div>
        </div>
        <div className="stat-grid">{[[r.tasks,'Tasks completed'],[r.reviews,'Card reviews'],[r.reviews?Math.round(r.correct/r.reviews*100)+'%':'—','Recall rate'],[r.goals+' / '+ctx.study.habits.length,'Weekly goals met']].map(([v,k])=><div className="stat" key={k}><div><strong>{v}</strong><small>{k}</small></div></div>)}</div>
        <div className="panel advice"><Heading icon={Target}>Next step</Heading><p>{r.tip}</p><button className="outline" onClick={()=>ctx.go('Planner')}>Plan my week <ArrowRight size={16}/></button></div>
        <small>Based on completed sessions, retained tasks with completion dates, and self-rated or quizzed cards from the last 7 days.</small>
      </div>
    }}</Results>
  </Gate>
}
export function Forecast({ctx}){
  const {study,patch,settings}=ctx, {courses,settings:p}=study
  function add(e){
    e.preventDefault()
    const f=e.currentTarget,d=new FormData(f),title=d.get('title').trim()
    if(!title)return
    patch({courses:[...courses,{id:uid(),title,points:Number(d.get('points')),credits:Number(d.get('credits'))}]})
    f.reset()
  }
  return <Gate ctx={ctx} title="GPA forecast" description="Use course credits and grade points to estimate what you need next term to reach your target GPA.">
    <div className="panel tools">
      <Heading icon={GraduationCap}>GPA forecast</Heading>
      <small>Unofficial estimate on a 4.0 scale. Enter the grade points your school awards for each course.</small>
      <form className="line-form" onSubmit={add}>
        <label>Course<input name="title" required maxLength={100} placeholder="Biology"/></label>
        <label>Credits<input name="credits" required type="number" step=".01" min=".01" max="60" defaultValue="3"/></label>
        <label>Grade points<input name="points" type="number" required step=".01" min="0" max="4" placeholder="3.7"/></label>
        <button className="primary" disabled={courses.length>=limits.courses}>Add course</button>
      </form>
      {courses.map(c=><div className="block-row" key={c.id}><strong>{c.title}</strong><small>{c.credits} credits · {c.points.toFixed(2)} points</small><Remove name={c.title} action={()=>patch({courses:courses.filter(x=>x.id!==c.id)})}/></div>)}
      <form className="line-form" onSubmit={e=>{e.preventDefault();const d=new FormData(e.currentTarget);settings({gpa:Number(d.get('target')),credits:Number(d.get('future'))})}}>
        <label>Target GPA<input name="target" defaultValue={p.gpa} type="number" min="0" max="4" step=".01" required/></label>
        <label>Upcoming credits<input name="future" defaultValue={p.credits} type="number" min=".01" max="200" step=".01" required/></label>
        <button className="outline">Calculate forecast</button>
      </form>
      <Results ctx={ctx}>{({gpa:g})=><div className="advice"><h3>Current GPA · {g.current===null?'—':g.current.toFixed(2)}</h3>
        <p>To reach {p.gpa.toFixed(2)} after {p.credits} more credits</p>
        <strong>{g.required>4?'Above the 4.0 limit. Highest possible GPA is '+g.best.toFixed(2)+'.':g.required<=0?'Target secured even at 0.00.':'Aim for '+(Math.ceil(g.required*100-1e-8)/100).toFixed(2)+' in your next courses.'}</strong></div>}</Results>
    </div>
  </Gate>
}
export function QuickLinks({ctx}){
  const {study,today,go}=ctx
  const exam=study.exams.filter(e=>e.date>=today).sort((a,b)=>a.date.localeCompare(b.date))[0]
  const due=nextCards(study.cards,today).length
  const links=[[CalendarDays,'Exams',exam?exam.title+' · '+dateLabel(exam.date):'Add an exam'],[BookOpenCheck,'Flashcards',due?due+' ready to review':'Build a deck'],[Target,'Goals & habits',study.habits.filter(h=>h.days.includes(today)).length+' of '+study.habits.length+' today']]
  return <div className="quick-grid">{links.map(([Icon,key,label])=><button key={key} onClick={()=>go(key)}><Icon size={21}/><span><b>{key}</b><small>{label}</small></span><ChevronRight size={16}/></button>)}</div>
}

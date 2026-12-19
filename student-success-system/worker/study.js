import {config,billing} from './paypal.js'
import {distance,shift,isDay,weekday,emptyStudy,FREE_CARDS,habitTotal} from '../src/study.js'

// Trust only a recent server-verified entitlement. Checkout, payment handling
// and webhook reconciliation continue to use the existing billing module.
export async function hasPremium(env,user){
  const cfg=config(env)
  if(!cfg.configured || !user)return false
  const row=await env.DB.prepare('SELECT status,checked_at,premium_until,paypal_id FROM '+cfg.table+' WHERE user_id=?').bind(user.id).first()
  if(!row?.paypal_id || row.status!=='ACTIVE')return false
  const now=Math.floor(Date.now()/1000)
  if(row.checked_at<=now && row.checked_at>=now-300 && row.premium_until>now)return true
  const res=await billing({method:'GET'},env,user,'/api/billing/status')
  return res.ok && (await res.json()).premium===true
}

// Downgraded accounts can keep their work. Old clients cannot erase study data.
export function needsMembership(s,previous){
  const baseline=previous||emptyStudy()
  const changed=key=>JSON.stringify(s[key])!==JSON.stringify(baseline[key])
  if(changed('settings')||changed('courses'))return true
  if(s.cards.length<=FREE_CARDS)return false
  const old=new Set(baseline.cards.map(c=>c.id))
  return s.cards.some(c=>!old.has(c.id))
}

function makePlan(tasks,s,today,clockMinutes){
  const {minutes,days,time}=s.settings
  const [hr,min]=time.split(':').map(Number)
  const start=hr*60+min
  const slots=Math.floor(Math.min(minutes,1440-start)/25)
  const end=shift(today,13)
  const work=tasks.filter(t=>!t.done).map(t=>({
    type:'task',id:t.id,title:t.title,subject:t.category,
    deadline:isDay(t.date)?t.date:null
  }))
  // The last full day before an exam is the final revision day.
  for(const e of s.exams.filter(e=>e.date>today)){
    for(const topic of e.topics.filter(t=>!t.done)){
      work.push({type:'exam',id:e.id,topic:topic.id,subject:e.title,title:topic.title,deadline:shift(e.date,-1)})
    }
  }
  work.sort((a,b)=>(a.deadline||'9999').localeCompare(b.deadline||'9999'))
  const schedule=[],overflow=[]
  const completed=tasks.filter(t=>t.done&&t.completedOn===today).length+
    s.exams.reduce((n,e)=>n+e.topics.filter(t=>t.done&&t.completedOn===today).length,0)
  for(let day=today;day<=end;day=shift(day,1)){
    if(!days.includes(weekday(day)))continue
    const sessions=[]
    const elapsed=Math.max(0,Math.ceil((clockMinutes-start)/25))
    for(let i=day===today?Math.max(completed,elapsed):0;i<slots&&work.length;i++){
      while(work[0]?.deadline&&work[0].deadline<day)overflow.push(work.shift())
      if(!work.length)break
      // Rotate subjects with the same deadline.
      const previous=sessions.at(-1)?.subject
      const other=work.findIndex(w=>w.deadline===work[0].deadline&&w.subject!==previous)
      const [item]=work.splice(Math.max(0,other),1)
      const clock=start+25*i
      const hour=String(Math.floor(clock/60)).padStart(2,'0')
      const minute=String(clock%60).padStart(2,'0')
      sessions.push({...item,time:hour+':'+minute})
    }
    if(sessions.length)schedule.push({day,sessions})
    if(!work.length)break
  }
  for(const w of work)if(w.deadline&&w.deadline<=end)overflow.push(w)
  return {schedule,overflow,later:work.filter(w=>!w.deadline||w.deadline>end).length}
}
function report(tasks,s,today){
  const days=Array.from({length:7},(_,i)=>{
    const day=shift(today,i-6)
    return {day,minutes:s.activity[day]?.minutes||0,reviews:s.activity[day]?.reviews||0,
      correct:s.activity[day]?.correct||0,tasks:tasks.filter(t=>t.done&&t.completedOn===day).length}
  })
  const total=key=>days.reduce((n,d)=>n+d[key],0)
  const minutes=total('minutes'), reviews=total('reviews')
  const previous=days.reduce((n,d)=>n+(s.activity[shift(d.day,-7)]?.minutes||0),0)
  const below=s.habits.filter(h=>habitTotal(h,today)<h.target)
  const overdue=tasks.filter(t=>!t.done&&isDay(t.date)&&t.date<today).length
  const difficult=s.cards.filter(c=>c.level===0&&c.next<=today)
  const tip=overdue?'Reschedule '+overdue+' past-due task'+(overdue===1?'':'s')+' before adding new work.':
    difficult.length?'Review '+difficult[0].subject+' first. Start with new or missed cards.':
    below.length?'Make time for “'+below[0].title+'” to get closer to your weekly goal.':
    minutes?'Keep your momentum with a short review tomorrow.':'Finish a focus session to start tracking study time.'
  return {days,minutes,previous,reviews,correct:total('correct'),tasks:total('tasks'),goals:s.habits.length-below.length,tip}
}
function gpa(s){
  const credits=s.courses.reduce((sum,c)=>sum+c.credits,0)
  const earned=s.courses.reduce((sum,c)=>sum+c.credits*c.points,0)
  const future=s.settings.credits
  return {credits,current:credits?earned/credits:null,required:(s.settings.gpa*(credits+future)-earned)/future,
    best:(earned+4*future)/(credits+future)}
}
export function insights({tasks,study:s},today,clockMinutes=0){
  const plan=makePlan(tasks,s,today,clockMinutes)
  const alerts=[]
  if(s.settings.alerts){
    const add=(date,title,view)=>{
      if(!isDay(date))return
      const remaining=distance(today,date)
      if(remaining<=s.settings.lead&&(remaining>=0||view==='Tasks'))alerts.push({date,title,view,remaining})
    }
    for(const t of tasks)if(!t.done)add(t.date,t.title,'Tasks')
    for(const e of s.exams)add(e.date,e.title,'Exams')
    const due=s.cards.filter(c=>c.next<=today).length
    if(due)add(today,due+' cards ready to review','Flashcards')
    for(const day of plan.schedule){
      const next=day.sessions[0]
      add(day.day,next.time+' · '+next.title,'Planner')
    }
    alerts.sort((a,b)=>a.remaining-b.remaining)
  }
  return {plan,report:report(tasks,s,today),gpa:gpa(s),alerts}
}

// Public walkthrough. Only this fixture can be used without membership.
export function sampleWeek(day){
  const study=emptyStudy()
  const topicNames=['Cell structure','DNA replication','Photosynthesis']
  study.exams=[{id:'science',title:'Biology midterm',date:shift(day,3),topics:topicNames.map((title,i)=>({id:String(i),title,done:i===0}))}]
  study.habits=[{id:'reading',title:'Read a chapter',target:4,days:[0,1,3,5].map(n=>shift(day,-n))}]
  const questions=[
    ['Which pigment absorbs light in plants?','Chlorophyll'],
    ['Which molecule stores genetic information?','DNA'],
    ['Which structures build proteins?','Ribosomes'],
    ['What is the main energy carrier in cells?','ATP']
  ]
  study.cards=questions.map(([question,answer],i)=>({id:String(i),question,answer,next:day,subject:'Biology',level:0}))
  ;[25,50,0,45,75,25,50,25,50,25,25,25,0,45].forEach((minutes,i)=>{
    study.activity[shift(day,-i)]={minutes,reviews:minutes?4:0,correct:minutes?3:0}
  })
  const tasks=[
    ['Essay outline','English',1],['Practice derivatives','Calculus',4],['Read chapter 3','History',5],
    ['Lab worksheet','Biology',-1],['Annotated bibliography','English',-2],['Problem set','Calculus',-4]
  ].map(([title,category,n],i)=>({id:String(i),title,category,date:shift(day,n),done:n<0,...(n<0?{completedOn:shift(day,n)}:{})}))
  return {day,study,result:insights({tasks,study},day)}
}

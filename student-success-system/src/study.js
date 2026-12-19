// Calendar dates are local to each student. Arithmetic uses UTC calendar days
// to avoid a 23/25-hour day changing a deadline across daylight saving.
export const dateKey = (d = new Date()) =>
  [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-')
export const isDay = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  Number.isFinite(Date.parse(x)) && new Date(x).toISOString().slice(0,10) === x
export const shift = (day,n) => new Date(Date.parse(day)+86400000*n).toISOString().slice(0,10)
export const distance = (from,to) => Math.round((Date.parse(to)-Date.parse(from))/86400000)
export const weekday = day => new Date(day).getUTCDay()
export const dateLabel = d => new Date(d+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
export const uid = () => globalThis.crypto?.randomUUID?.() || String(Date.now()+Math.random())
export const FREE_CARDS = 20
export const limits = {exams:60, habits:30, cards:400, courses:50}
export function emptyStudy(){
  return {exams:[], habits:[], cards:[], activity:{}, courses:[],
    settings:{minutes:60, days:[1,2,3,4,5,6,0], time:'16:00', lead:2, alerts:true, gpa:3.5, credits:12}}
}
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const num = (x,min,max) => Number.isFinite(x) && x>=min && x<=max
const integer = (x,min,max) => Number.isInteger(x) && num(x,min,max)
const text = (x,n=100) => typeof x === 'string' && x.trim().length>0 && x.length<=n
const all = (a,max,valid) => Array.isArray(a) && a.length<=max && a.every(valid)
const rows = (a,max,valid) => all(a,max,x=>record(x)&&text(x.id)&&valid(x)) && new Set(a.map(x=>x.id)).size===a.length
export function validStudy(s){
  if(!record(s)||!record(s.settings)||!record(s.activity))return false
  const p=s.settings
  return Object.keys(s).every(key=>Object.hasOwn(emptyStudy(),key)) &&
    rows(s.exams,limits.exams,e=>text(e.title)&&isDay(e.date)&&rows(e.topics,40,t=>text(t.title,160)&&typeof t.done==="boolean"&&(t.completedOn===undefined||isDay(t.completedOn)))) &&
    rows(s.habits,limits.habits,h=>text(h.title)&&integer(h.target,1,7)&&all(h.days,400,isDay)&&new Set(h.days).size===h.days.length) &&
    rows(s.cards,limits.cards,c=>text(c.subject,60)&&text(c.question,600)&&text(c.answer,800)&&integer(c.level,0,6)&&isDay(c.next)) &&
    rows(s.courses,limits.courses,c=>text(c.title)&&num(c.points,0,4)&&num(c.credits,0.01,60)) &&
    all(Object.entries(s.activity),400,([day,a])=>isDay(day)&&record(a)&&integer(a.minutes,0,1440)&&
      integer(a.reviews,0,100000)&&integer(a.correct,0,a.reviews)) &&
    integer(p.minutes,25,300)&&all(p.days,7,d=>integer(d,0,6))&&p.days.length>0&&new Set(p.days).size===p.days.length&&
    typeof p.time==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time)&&integer(p.lead,0,14)&&typeof p.alerts==='boolean'&&
    num(p.gpa,0,4)&&num(p.credits,0.01,200)
}
export function logStudy(s,day,minutes=0,review=null){
  const a=s.activity[day]||{minutes:0,reviews:0,correct:0}
  const entry={minutes:Math.min(1440,a.minutes+minutes),reviews:a.reviews+Number(review!==null),correct:a.correct+Number(review===true)}
  const activity={...s.activity,[day]:entry}
  const days=Object.keys(activity).sort()
  if(days.length>400)delete activity[days[0]]
  return {...s,activity}
}
export function markCard(s,id,known,day){
  if(!s.cards.some(c=>c.id===id))return s
  const cards=s.cards.map(c=>{
    if(c.id!==id)return c
    const level=known?Math.min(6,c.level+1):0
    return {...c,level,next:shift(day,[0,1,3,7,14,30,60][level])}
  })
  return logStudy({...s,cards},day,0,known)
}
export function streak(s,today){
  const active=new Set(s.habits.flatMap(h=>h.days))
  for(const [d,a] of Object.entries(s.activity))if(a.minutes||a.reviews)active.add(d)
  let n=0, day=active.has(today)?today:shift(today,-1)
  while(active.has(day)){n++;day=shift(day,-1)}
  return n
}
export function toggleHabit(h,today){
  return {...h,days:h.days.includes(today)?h.days.filter(d=>d!==today):[...h.days,today].sort().slice(-400)}
}
export const habitTotal = (h,today) => h.days.filter(d=>d<=today&&d>=shift(today,-6)).length
export function nextCards(cards,day){
  return cards.filter(c=>c.next<=day).sort((a,b)=>a.level-b.level||a.next.localeCompare(b.next))
}
export function quizChoices(cards,card,random=Math.random){
  const answers=new Map([[card.answer.trim().toLowerCase(),card.answer]])
  for(const c of [...cards.filter(c=>c.subject===card.subject),...cards]){
    const key=c.answer.trim().toLowerCase()
    if(!answers.has(key))answers.set(key,c.answer)
    if(answers.size===4)break
  }
  const choices=Array.from(answers.values())
  for(let i=choices.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[choices[i],choices[j]]=[choices[j],choices[i]]
  }
  return choices
}

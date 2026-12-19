import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {handle} from '../worker/index.js'
import {insights,needsMembership} from '../worker/study.js'
import {emptyStudy,validStudy,shift,distance,markCard,quizChoices,logStudy,streak,toggleHabit,nextCards,habitTotal,dateKey} from '../src/study.js'
import {studyNotes,explain} from '../src/notes.js'
const day='2026-03-07'
const tomorrow=shift(day,1)
const task={id:'task',title:'Essay',date:tomorrow,category:'English',done:false}
const card={id:'q',subject:'Biology',question:'What is ATP?',answer:'An energy carrier',next:day,level:0}
const habit={id:'h',title:'Read',days:[],target:2}
const exam={id:'bio',title:'Biology',date:tomorrow,topics:[{id:'abc',title:'DNA',done:false}]}
const example=()=>({...emptyStudy(),exams:[exam],habits:[habit],cards:[card]})
test('calendar days cross daylight saving and year boundaries',()=>{
 assert.equal(shift(day,2),'2026-03-09')
 assert.equal(distance(day,shift(day,2)),2)
 assert.equal(shift('2026-12-31',1),'2027-01-01')
})
test('planner schedules before exams, respects availability and flags overload',()=>{
 const study=example()
 study.settings.minutes=25
 const result=insights({study,tasks:[task,{...task,id:'late',date:shift(day,-1)}]},day)
 assert.equal(result.plan.schedule[0].sessions[0].topic,'abc')
 assert.equal(result.plan.schedule[1].sessions[0].id,'task')
 assert.equal(result.plan.overflow[0].id,'late')
 assert.equal(result.alerts[0].remaining,-1)
 study.settings.days=[1]
 const unavailable=insights({study,tasks:[task]},day)
 assert.equal(unavailable.plan.schedule.length,0)
 assert.equal(unavailable.plan.overflow.length,2)
 study.settings.days=[0,6]
 const done=insights({study,tasks:[{...task,done:true,completedOn:day}]},day)
 assert.equal(done.plan.overflow.length,1)
 assert.equal(done.report.tasks,1)
})
test('study blocks and reminders use local time, lead days and mute',()=>{
 const study=emptyStudy()
 const tasks=[task,{...task,id:'a',date:shift(day,3)},{...task,id:'b',date:''}]
 study.settings.time='12:45'
 const {plan,alerts}=insights({tasks,study},day)
 assert.deepEqual(plan.schedule[0].sessions.map(x=>x.time),['12:45','13:10'])
 assert.equal(alerts.filter(a=>a.view==='Tasks').length,1)
 study.settings.alerts=false
 assert.deepEqual(insights({tasks,study},day).alerts,[])
})
test('review queue learns from mistakes, correct answers advance and duplicate options are excluded',()=>{
 let s=markCard(example(),'q',true,day)
 assert.equal(s.cards[0].next,tomorrow)
 assert.equal(nextCards(s.cards,day).length,0)
 s=markCard(s,'q',false,tomorrow)
 assert.equal(nextCards(s.cards,tomorrow)[0].level,0)
 assert.equal(insights({tasks:[],study:s},tomorrow).report.correct,1)
 assert.equal(insights({tasks:[],study:s},tomorrow).report.reviews,2)
 const options=quizChoices([card,{...card,answer:' A carrier '},{...card,answer:'a carrier'}],card)
 assert.equal(options.length,2)
 assert.ok(options.includes(card.answer))
})
test('habit check-in undo, streak and seven-day totals',()=>{
 const h=toggleHabit(toggleHabit(habit,day),tomorrow)
 assert.equal(habitTotal(h,tomorrow),2)
 assert.deepEqual(toggleHabit(h,tomorrow).days,[day])
 let s=logStudy({...emptyStudy(),habits:[h]},shift(day,-1),25)
 s=logStudy(s,shift(day,-6),45)
 assert.equal(streak(s,tomorrow),3)
 assert.equal(streak(s,shift(day,3)),0)
 const r=insights({tasks:[],study:s},tomorrow).report
 assert.deepEqual([r.minutes,r.previous,r.goals],[25,45,1])
})
test('GPA is credit weighted and reports unreachable targets',()=>{
 const study=emptyStudy()
 study.courses=[{id:'1',title:'Bio',credits:3,points:4},{id:'2',title:'Art',credits:1,points:2}]
 study.settings.gpa=4
 const {gpa}=insights({study,tasks:[]},day)
 assert.equal(gpa.current,3.5)
 assert.ok(gpa.required>4)
 assert.equal(gpa.best,3.875)
})
test('note tools use matching sentences and real content to generate cards',()=>{
 const text='Chlorophyll is a green pigment that absorbs light. Cells use glucose to make energy. Plants store energy in sugars.'
 const summary=studyNotes(text,'What is chlorophyll?').summary
 assert.deepEqual(summary,['Chlorophyll is a green pigment that absorbs light.'])
 assert.equal(studyNotes(text,'literature').summary.length,0)
 assert.ok(studyNotes(text).cards.some(c=>c.answer==='Chlorophyll'))
 assert.equal(studyNotes('').cards.length,0)
})
test('device model receives question and is released on failure',async()=>{
 let closed=false
 const fake={create:async()=>({prompt:async p=>{assert.ok(p.includes('explain cells'));throw Error('offline')},destroy:()=>closed=true})}
 await assert.rejects(()=>explain(fake,'notes','explain cells','college',new AbortController().signal,()=>{}),/offline/)
 assert.ok(closed)
})
test('invalid academic data is rejected and premium changes are recognized',()=>{
 const s=example()
 assert.equal(validStudy(s),true)
 for(const broken of [{cards:[null]},{courses:[{id:'1',title:'q',points:5,credits:3}]},{settings:{}},{habits:[habit,habit]},{exams:[{...exam,date:'2026-02-30'}]},{activity:{foo:{}}}])assert.equal(validStudy({...s,...broken}),false)
 const extended={...s,cards:Array.from({length:21},(_,i)=>({...card,id:String(i)}))}
 assert.ok(needsMembership(extended,s))
 assert.equal(needsMembership(extended,extended),false)
 assert.equal(needsMembership(s),false)
})
test('D1 account sync, old client, free vs paid access, expiry, conflicting edits and sign-out',async t=>{
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 for(const file of ['0001_accounts','0002_paypal'])db.exec(readFileSync(new URL('../migrations/'+file+'.sql',import.meta.url),'utf8'))
 const DB={prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args),run:()=>({meta:db.prepare(sql).run(...args)})})})}
 const origin='https://test.example',at=Math.floor(Date.now()/1000)
 const env={PUBLIC_ORIGIN:origin,DB,PAYPAL_SANDBOX_ENABLED:'true',PAYPAL_CLIENT_ID:'example',PAYPAL_CLIENT_SECRET:'example',PAYPAL_WEBHOOK_ID:'test',PAYPAL_PLAN_ID:'P-TEST'}
 const id='a',other='b'
 for(const key of [id,other]){
  db.prepare('INSERT INTO users VALUES(?,?,?,?)').run(key,key+'@example.com',key,at)
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key.repeat(64)))).toString('hex')
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,key,at+600)
 }
 const call=(path,method='GET',body,key=id,from=origin)=>handle(new Request(origin+'/api/'+path,{method,headers:{Cookie:'__Host-sss_session='+key.repeat(64),Origin:from,'Content-Type':'application/json'},body:JSON.stringify(body)}),env)
 const data={tasks:[task],grades:[]}
 const first=await (await call('data','PUT',{data,version:0})).json()
 data.study=example()
 const saved=await (await call('data','PUT',{data,version:first.version})).json()
 assert.ok(saved.version>first.version)
 assert.deepEqual((await (await call('data')).json()).data,data)
 assert.equal((await (await call('data','GET',undefined,other)).json()).data,null)
 assert.equal((await call('data','PUT',{data,version:first.version})).status,409)
 assert.equal((await call('data','PUT',{data:{tasks:[],grades:[]},version:saved.version})).status,409)
 assert.equal((await call('data','PUT',{data,account:other,version:saved.version})).status,409)
 const body={data,day:dateKey(),version:saved.version}
 const query=(key=id,from=origin)=>call('study/insights','POST',body,key,from)
 assert.equal((await query('c')).status,401)
 assert.equal((await query(id,'https://elsewhere.example')).status,403)
 body.premium=true
 assert.equal((await query()).status,403)
 data.study.settings.lead=7
 assert.equal((await call('data','PUT',body)).status,403)
 db.prepare('INSERT INTO paypal_subscriptions(user_id,request_id,paypal_id,created_at,status,checked_at,premium_until) VALUES(?,?,?,?,?,?,?)').run(id,'request','I-EXAMPLE',at,'ACTIVE',at,at+600)
 assert.equal((await query()).status,200)
 assert.equal((await query(other)).status,403)
 assert.equal((await call('data','PUT',body)).status,200)
 db.exec("UPDATE paypal_subscriptions SET status='CANCELLED',premium_until=0")
 assert.equal((await query()).status,403)
 await call('auth/logout','POST')
 assert.equal((await query()).status,401)
})
test('guest sample only serves fixed examples and never reads private data',async()=>{
 const origin='https://public.example'
 const reply=await handle(new Request(origin+'/api/study/example'),{DB:{},PUBLIC_ORIGIN:origin})
 assert.equal(reply.status,200)
 const demo=await reply.json()
 assert.ok(validStudy(demo.study))
 assert.equal(demo.study.cards.length,4)
 assert.equal(demo.result.report.minutes,270)
 assert.equal(demo.result.plan.schedule[0].sessions.length,2)
 assert.equal(demo.result.plan.overflow.length,0)
})
test('elapsed study windows never suggest a past session',()=>{
 const s=example()
 const {plan}=insights({study:s,tasks:[task]},day,18*60)
 assert.equal(plan.overflow[0].topic,'abc')
 assert.equal(plan.schedule[0].day,tomorrow)
})

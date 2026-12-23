import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { worldStats, chooseWorld, worlds, premiumArt, focusXP, formatClock, viewHash, viewFromHash } from '../src/world.js'
import { logStudy, emptyStudy, markCard, toggleHabit, validStudy } from '../src/study.js'
import { handle } from '../worker/index.js'
import { createRain } from '../src/ambience.js'

test('levels, remaining XP, and task undo are derived from the stored records',()=>{
  const study=emptyStudy()
  const tasks=[{done:false},{done:true}]
  assert.equal(worldStats(study,[]).level,1)
  assert.equal(worldStats(study,tasks).xp,20)
  tasks[0].done=true
  assert.equal(worldStats(study,tasks).xp,40)
  tasks[0].done=false
  assert.equal(worldStats(study,tasks).xp,20)
  const past=logStudy(study,'2026-12-22',189)
  const current=logStudy(past,'2026-12-23',51)
  const result=worldStats(current,tasks)
  assert.equal(result.xp,500)
  assert.equal(result.level,6)
  assert.equal(result.target,600)
  assert.deepEqual(worldStats(JSON.parse(JSON.stringify(current)),tasks),result)
  assert.ok(validStudy(current))
})

test('library, lab and garden accumulate from distinct activities',()=>{
  const day='2026-12-23'
  const study=logStudy(emptyStudy(),day,25)
  const habit={id:'h',title:'Read',days:[],target:4}
  study.habits=[toggleHabit(habit,day)]
  study.cards=[{id:'c',level:0,subject:'Physics',question:'unit?',answer:'m',next:day}]
  study.exams=[{id:'e',title:'Physics',date:day,topics:[{id:'p',title:'Light',done:true}]}]
  const reviewed=markCard(markCard(study,'c',false,day),'c',true,day)
  assert.ok(validStudy(reviewed))
  const stats=worldStats(reviewed,[{done:true}])
  assert.deepEqual([stats.library,stats.lab,stats.garden,stats.xp],[50,15,30,95])
  assert.deepEqual([15,25,45].map(focusXP),[30,50,90])
  assert.deepEqual([0,59,60,1500,2700].map(formatClock),['00:00','00:59','01:00','25:00','45:00'])
})

test('new views have stable links and retain the existing pricing and sample links',()=>{
  for(const view of ['Study World','Focus','Home','Pricing','Sample week']){
    assert.equal(viewFromHash(viewHash(view)),view)
  }
  assert.equal(viewFromHash('#unknown'),'Home')
})

test('only entitled accounts can use saved premium scenes and all files exist',()=>{
  assert.equal(worlds.length,3)
  assert.equal(premiumArt.size,4)
  for(const w of worlds){
    assert.equal(chooseWorld(w.id,false),worlds[0])
    assert.equal(chooseWorld(w.id,true),w)
    for(const path of [w.art,w.backdrop]){
      const data=readFileSync(new URL('../public'+path,import.meta.url))
      assert.equal(data.toString('ascii',8,12),'WEBP')
      assert.equal(premiumArt.has(path),w!==worlds[0])
    }
  }
  assert.equal(chooseWorld('unknown',true),worlds[0])
})

test('Worker gates every paid image, strips shared caching, and denies expired memberships',async t=>{
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  for(const file of ['0001_accounts','0002_paypal'])db.exec(readFileSync(new URL('../migrations/'+file+'.sql',import.meta.url),'utf8'))
  const DB={prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args)})})}
  const origin='https://test.example',at=Math.floor(Date.now()/1000)
  let reads=0
  const ASSETS={fetch:async req=>{
    assert.equal(req.headers.get('Cookie'),null)
    reads++
    return new Response(readFileSync(new URL('../public'+new URL(req.url).pathname,import.meta.url)),{headers:{'Content-Type':'image/webp','Cache-Control':'public'}})
  }}
  const env={PUBLIC_ORIGIN:origin,ASSETS,DB,PAYPAL_SANDBOX_ENABLED:'true',PAYPAL_CLIENT_ID:'example',PAYPAL_CLIENT_SECRET:'example',PAYPAL_WEBHOOK_ID:'test',PAYPAL_PLAN_ID:'P-TEST'}
  db.prepare('INSERT INTO users VALUES(?,?,?,?)').run('a','a@example.com','Student',at)
  const token='b'.repeat(64)
  const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex')
  db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(hash,'a',at+600)
  const fetchArt=(path,signed=true)=>handle(new Request(origin+path,{headers:signed?{Cookie:'__Host-sss_session='+token}:{}}),env)
  for(const path of premiumArt){
    assert.equal((await fetchArt(path,false)).status,401)
    assert.equal((await fetchArt(path)).status,403)
  }
  assert.equal(reads,0)
  db.prepare('INSERT INTO paypal_subscriptions(user_id,request_id,paypal_id,created_at,status,checked_at,premium_until) VALUES(?,?,?,?,?,?,?)').run('a','request','I-EXAMPLE',at,'ACTIVE',at,at+600)
  for(const path of premiumArt){
    const image=await fetchArt(path)
    assert.equal(image.status,200)
    assert.equal(image.headers.get('Cache-Control'),'private, no-store')
    assert.equal(image.headers.get('Content-Type'),'image/webp')
    assert.ok((await image.arrayBuffer()).byteLength>10000)
  }
  assert.equal((await fetchArt('/api/world/unknown.webp')).status,404)
  db.exec("UPDATE paypal_subscriptions SET status='CANCELLED',premium_until=0")
  for(const path of premiumArt) assert.equal((await fetchArt(path)).status,403)
  assert.equal(reads,4)
})

test('rain is generated locally and has a volume control and cleanup', async t=>{
  const events=[]
  const channels=[]
  class AudioContext{
    sampleRate=16000
    createGain(){return {connect(){},gain:{setTargetAtTime(n){events.push(n)}}}}
    createBuffer(count,length){
      for(let i=0;i<count;i++)channels.push(new Float32Array(length))
      return {getChannelData:i=>channels[i]}
    }
    createBufferSource(){return {connect(){},start(){events.push('start')},stop(){events.push('stop')}}}
    resume(){events.push('resume')}
    suspend(){events.push('suspend')}
    close(){events.push('close')}
  }
  globalThis.window={AudioContext}
  t.after(()=>delete globalThis.window)
  const sound=createRain()
  await sound.resume()
  sound.level(0)
  await sound.suspend()
  await sound.close()
  assert.deepEqual(events,['start','resume',0,'suspend','stop','close'])
  assert.equal(channels.length,2)
  for(const channel of channels){
    assert.ok(channel.every(Number.isFinite))
    assert.ok(channel.some(x=>x>0))
    assert.ok(channel.some(x=>x<0))
  }
})

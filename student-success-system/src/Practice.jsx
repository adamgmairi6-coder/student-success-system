import React,{useState,useEffect,useRef} from 'react'
import {ArrowRight,Check,Layers,Plus,Sparkles,RotateCcw} from 'lucide-react'
import {FREE_CARDS,limits,markCard,nextCards,quizChoices,uid,dateLabel} from './study'
import {studyNotes,explain,modelOptions} from './notes'
import {Gate,Remove,Report} from './StudyTools'

function Review({ctx,queue,quiz,end}){
  const [index,setIndex]=useState(0),[revealed,show]=useState(false),[missed,setMissed]=useState([])
  const [choice,pick]=useState(null)
  const card=queue[index]
  const choices=card?.options
  function score(known){
    if(!known)setMissed(old=>[...old,card])
    ctx.setStudy(s=>markCard(s,card.id,known,ctx.today))
  }
  function next(){
    setIndex(i=>i+1)
    show(false)
    pick(null)
  }
  if(!card)return <div className="panel tools empty">
    <Check/><h2>{queue.length-missed.length} of {queue.length} remembered</h2>
    <p>{missed.length?'Missed cards stay due. Give them another try.':'Your next review dates are set.'}</p>
    <div className="actions">{missed.length>0&&<button className="primary" onClick={()=>end(missed,quiz)}><RotateCcw size={16}/>Retry missed</button>}
    <button className="outline" onClick={()=>end()}>Finish review</button></div>
  </div>
  return <div className="panel tools practice">
    <div className="spread"><small>{quiz?'Practice quiz':'Review'} · {index+1} of {queue.length}</small><button className="link-button" onClick={()=>end()}>End session</button></div>
    <progress aria-label="Session progress" max={queue.length} value={index+1}/>
    <div className="study-card"><small>{card.subject}</small><h2>{card.question}</h2>
    {!quiz&&revealed&&<p>{card.answer}</p>}</div>
    {quiz?<><div className="answer-list">{choices.map((a,i)=><button disabled={choice!==null} key={i} className={'outline '+(choice!==null?(a===card.answer?'correct':a===choice?'wrong':''):'')} onClick={()=>{pick(a);score(a===card.answer)}}>{a}</button>)}</div>
    {choice!==null&&<><p role="status">{choice===card.answer?'Correct!':'Correct answer: '+card.answer}</p><button className="primary" onClick={next}>{index+1===queue.length?'See results':'Next question'} <ArrowRight size={17}/></button></>}</>:
    revealed?<div className="actions"><button className="outline" onClick={()=>{score(false);next()}}>Review again</button><button className="primary" onClick={()=>{score(true);next()}}>Got it <Check size={16}/></button></div>:
    <button className="primary" onClick={()=>show(true)}>Reveal answer</button>}
  </div>
}
export function Cards({ctx}){
  const {study,patch,today,premium}=ctx
  const {cards}=study
  const [filter,setFilter]=useState(''),[session,setSession]=useState(null)
  const deck=cards.filter(c=>!filter||c.subject===filter)
  const due=nextCards(deck,today)
  const cap=premium?limits.cards:FREE_CARDS
  const quizReady=new Set(deck.map(c=>c.answer.toLowerCase().trim())).size>1
  function start(list,quiz=false){
    if(!list){setSession(null);return}
    const queue=list.map(c=>({...c,options:quiz?quizChoices(deck,c):null}))
    setSession({queue,quiz,id:uid()})
  }
  function add(e){
    e.preventDefault()
    const f=e.currentTarget,d=new FormData(f)
    const [subject,question,answer]=['subject','question','answer'].map(k=>d.get(k).trim())
    if(!question||!answer||!subject||cards.length>=cap)return
    patch({cards:[{subject,question,answer,next:today,id:uid(),level:0},...cards]})
    setFilter(subject)
    f.elements.question.value='';f.elements.answer.value=''
    f.elements.question.focus()
  }
  if(session&&(!session.quiz||premium))return <Review key={session.id} ctx={ctx} {...session} end={start}/>
  return <div className="study-layout">
    <div>
      <form className="panel tools" onSubmit={add}>
        <div className="section-title"><Layers size={19}/><h2>New flashcard</h2><small>{cards.length} / {cap}</small></div>
        <label>Subject<input key={filter} name="subject" list="subjects" required pattern=".*\S.*" maxLength={60} defaultValue={filter||'General'}/></label>
        <datalist id="subjects">{[...new Set(cards.map(c=>c.subject))].map(t=><option key={t}>{t}</option>)}</datalist>
        <label>Question<input name="question" required pattern=".*\S.*" maxLength={600} placeholder="What is mitosis?"/></label>
        <label>Answer<input name="answer" required pattern=".*\S.*" maxLength={800} placeholder="Cell division into two identical cells"/></label>
        <button className="primary" disabled={cards.length>=cap}><Plus size={16}/> Add card</button>
        {cards.length>=cap&&<p>Card limit reached. {premium?'Remove an old card to add more.':'Premium includes up to 400 cards.'}</p>}
      </form>
      {premium&&<button className="outline wide" onClick={()=>ctx.go('AI Copilot')}><Sparkles size={17}/> Make cards from notes</button>}
    </div>
    <div>
      <section className="panel tools">
        <div className="spread"><h2>{due.length} due today</h2>
          <select className="deck-select" aria-label="Choose subject" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All subjects</option>{[...new Set(cards.map(c=>c.subject))].map(s=><option key={s}>{s}</option>)}</select>
        </div>
        <p>Missed cards stay due. Each successful review increases the interval up to 60 days.</p>
        <div className="actions"><button className="primary" disabled={!deck.length} onClick={()=>start(due.length?due:deck)}>{due.length?'Review due cards':'Review all'}</button>
        {premium&&<button className="outline" disabled={!quizReady} onClick={()=>start(deck,true)}>Start quiz</button>}</div>
        {premium&&!quizReady&&<p>Add two different answers to take a quiz.</p>}
        {deck.map(c=><div key={c.id} className="block-row"><details><summary>{c.question}</summary><p>{c.answer}</p><small>{c.subject} · {c.next<=today?'Due now':'Next review '+dateLabel(c.next)}</small></details>
          <Remove name={c.question} action={()=>{if(deck.length===1)setFilter('');patch({cards:cards.filter(x=>x.id!==c.id)})}}/></div>)}
      </section>
      {!premium&&<Gate ctx={ctx} title="Practice quizzes" description="Create multiple-choice quizzes, retry mistakes and save up to 400 cards with Premium."/>}
    </div>
  </div>
}
const example='Photosynthesis is the process that plants use to turn light into chemical energy. Chlorophyll is a green pigment that absorbs light. Plants take in carbon dioxide and water. During photosynthesis, plants release oxygen and store energy in sugars.'
export function Copilot({ctx}){
  const [notes,setNotes]=useState(''),[question,setQuestion]=useState(''),[level,setLevel]=useState('high school')
  const [result,setResult]=useState(null),[subject,setSubject]=useState('General')
  const [availability,setAvailability]=useState('unavailable'),[busy,setBusy]=useState(''),[error,setError]=useState('')
  const controller=useRef(null)
  useEffect(()=>{
    let active=true
    if(ctx.premium&&globalThis.LanguageModel?.availability){
      globalThis.LanguageModel.availability(modelOptions).then(s=>{if(active)setAvailability(s)}).catch(()=>{})
    }
    return ()=>{active=false;controller.current?.abort()}
  },[ctx.premium])
  function clear(){setResult(null);setError('')}
  function extract(kind){
    clear()
    const output=studyNotes(notes,kind==='Find in notes'?question:'')
    setResult({kind,...output})
  }
  async function generate(){
    clear()
    const abort=new AbortController()
    controller.current=abort
    setBusy('Preparing your explanation…')
    try{
      const text=await explain(globalThis.LanguageModel,notes,question,level,abort.signal,p=>setBusy(p<100?'Downloading on-device model · '+p+'%':'Writing explanation…'))
      if(!abort.signal.aborted){setAvailability('available');setResult({kind:'AI explanation',text})}
    }catch{if(!abort.signal.aborted)setError('The local AI model could not respond. Try a shorter passage or use the notes tools.')}
    finally{setBusy('')}
  }
  const ready=notes.trim().length>0&&!busy
  const supported=['available','downloading','downloadable'].includes(availability)
  return <Gate ctx={ctx} title="Study from your own notes" description="Extract key sentences, find answers and make flashcards. On supported devices, get a personalized AI explanation.">
    <div className="study-layout copilot">
      <div className="panel tools">
        <div className="spread"><h2>Study notes</h2><button className="link-button" disabled={!!busy} onClick={()=>{if(notes.trim()&&!confirm('Replace your current notes with the example?'))return;clear();setNotes(example);setQuestion('')}}>Load example</button></div>
        <label>Paste a lesson in English · 12,000 characters max<textarea rows={8} disabled={!!busy} maxLength={12000} value={notes} placeholder="Paste a passage from class…" onChange={e=>{clear();setNotes(e.target.value)}}/></label>
        <div className="actions">
          <button className="primary" disabled={!ready} onClick={()=>extract('Key sentences')}>Summarize</button>
          <button className="outline" disabled={!ready} onClick={()=>extract('Review questions')}>Make flashcards</button>
        </div>
        <label>Question about the lesson<input maxLength={320} disabled={!!busy} value={question} placeholder="What does chlorophyll do?" onChange={e=>{clear();setQuestion(e.target.value)}}/></label>
        <button className="outline" disabled={!ready||!question.trim()} onClick={()=>extract('Find in notes')}>Find in notes</button>
        {supported?<><label>Explanation level<select disabled={!!busy} value={level} onChange={e=>{clear();setLevel(e.target.value)}}><option value="high school">High school</option><option value="college">College</option></select></label>
          {availability!=='available'&&<p>Your browser needs a local AI model. Downloading it may use several GB of data and disk space.</p>}
          {busy?<button className="outline" onClick={()=>controller.current?.abort()}>Stop</button>:<button className="primary" disabled={!ready} onClick={generate}><Sparkles size={16}/>{availability==='available'?'Explain with device AI':'Download model & explain'}</button>}
        </>:<p>Generative explanations are unavailable in this browser. The local tools above select original sentences and build practice questions.</p>}
        <small>Local tools use the first 120 distinct sentences. Notes and questions stay on this device and clear when you leave this page. Only cards you add to your deck are saved.</small>
      </div>
      <div className="panel tools" aria-live="polite">
        <div className="section-title"><Sparkles size={18}/><h2>{result?.kind||'Study guide'}</h2></div>
        {busy&&<p>{busy}</p>}
        {error&&<p role="alert">{error}</p>}
        {!result&&!busy&&!error&&<p>Paste your notes or try the example, then choose a study tool.</p>}
        {result?.text&&<><p className="note-text">{result.text}</p><small>AI can make mistakes. Compare with your lesson.</small></>}
        {result?.summary&&result.kind!=='Review questions'&&<>
          <small>Excerpts ranked from your notes</small>
          {result.summary.length?result.summary.map(line=><p key={line} className="excerpt">{line}</p>):<p>No matching passage. Try keywords from your notes.</p>}
        </>}
        {result?.kind==='Review questions'&&<>
          {!result.cards.length?<p>Use longer, descriptive sentences with a clear term and definition.</p>:<>
            <label>Deck subject<input required maxLength={60} value={subject} onChange={e=>setSubject(e.target.value)}/></label>
            {result.cards.map(c=>{
              const saved=ctx.study.cards.some(x=>x.question===c.question&&x.answer===c.answer&&x.subject===subject.trim())
              return <div className="excerpt" key={c.question+c.answer}><strong>{c.question}</strong><p>{c.answer}</p>
                <button className="outline" disabled={saved||!subject.trim()||ctx.study.cards.length>=limits.cards}
                  onClick={()=>ctx.patch({cards:[{...c,id:uid(),subject:subject.trim(),level:0,next:ctx.today},...ctx.study.cards]})}>{saved?'Added':ctx.study.cards.length>=limits.cards?'Card limit reached':'Add to deck'}</button></div>
            })}
            <button className="link-button" onClick={()=>ctx.go('Flashcards')}>Practice cards <ArrowRight size={16}/></button>
          </>}
        </>}
      </div>
    </div>
  </Gate>
}

// The example has no account data and cannot invoke a cloud save or checkout.
export function SampleWeek({go}){
  const [demo,setDemo]=useState(null),[error,setError]=useState(false),[tab,setTab]=useState('Plan')
  const [session,setSession]=useState(null)
  useEffect(()=>{
    const c=new AbortController()
    fetch('/api/study/example',{signal:c.signal,credentials:'omit'}).then(r=>{
      if(!r.ok)throw Error()
      return r.json()
    }).then(data=>{if(!data.result||!data.study)throw Error();setDemo(data)})
      .catch(()=>{if(!c.signal.aborted)setError(true)})
    return ()=>c.abort()
  },[])
  if(error)return <p role="alert">The sample could not load. Please try again later.</p>
  if(!demo)return <p role="status">Loading the sample week…</p>
  const ctx={today:demo.day,study:demo.study,premium:true,insights:{result:demo.result},go:()=>setTab('Plan'),
    setStudy:edit=>setDemo(s=>({...s,study:edit(s.study)}))}
  const start=(cards=demo.study.cards)=>setSession({queue:cards.map(c=>({...c,options:quizChoices(demo.study.cards,c)})),id:uid()})
  return <>
    <div className="actions sample-tabs">{['Plan','Practice quiz','Weekly report'].map(t=><button className={t===tab?'primary':'outline'} key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==='Plan'?<div className="panel tools">
      <h2>Biology midterm in 3 days</h2>
      <p>Two topics left, plus assignments in English, calculus and history. This plan uses one hour a day, starting at 4 PM.</p>
      {demo.result.plan.schedule.map(d=><div className="plan-day" key={d.day}><h3>{dateLabel(d.day)}</h3>
        {d.sessions.map(x=><div key={x.id+(x.topic||'')} className="block-row"><time>{x.time}</time><strong>{x.title}</strong><small>{x.subject}</small></div>)}
      </div>)}
      <button className="outline" onClick={()=>setTab('Practice quiz')}>Try a biology quiz <ArrowRight size={16}/></button>
    </div>:tab==='Weekly report'?<Report ctx={ctx}/>:session?
      <Review ctx={ctx} queue={session.queue} quiz key={session.id} end={cards=>cards?start(cards):setSession(null)}/>:
      <div className="panel tools empty"><Layers/><h2>Practice biology</h2><p>Answer four questions and retry the ones you missed.</p><button className="primary" onClick={()=>start()}>Start sample quiz</button></div>}
    <button className="link-button" onClick={()=>go('Pricing')}>Compare plans <ArrowRight size={16}/></button>
  </>
}

// XP describes saved study records. It never authorizes access to paid features.
export const worlds = [
  { id:'academy', name:'Twilight Campus', room:'Night Library', art:'/world/academy.webp', backdrop:'/world/library.webp' },
  { id:'kyoto', name:'Maple Heights', room:'Kyoto Tea House', art:'/api/world/kyoto.webp', backdrop:'/api/world/tea.webp' },
  { id:'orbit', name:'Starlight Station', room:'Orbital Lounge', art:'/api/world/orbit.webp', backdrop:'/api/world/station.webp' }
]
export const premiumArt = new Set(worlds.slice(1).flatMap(w => [w.art,w.backdrop]))
export const chooseWorld = (id, premium) => (premium && worlds.find(w=>w.id===id)) || worlds[0]
export const focusXP = minutes => minutes * 2
export const formatClock = seconds => [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
export function worldStats(study, tasks) {
  const activity = Object.values(study.activity)
  const minutes = activity.reduce((sum, day) => sum+day.minutes, 0)
  const correct = activity.reduce((sum, day) => sum+day.correct, 0)
  const topics = study.exams.reduce((sum, exam) => sum+exam.topics.filter(t=>t.done).length, 0)
  const checks = study.habits.reduce((sum,h) => sum+h.days.length,0)
  const completed = tasks.filter(t => t.done).length
  const library = focusXP(minutes)
  const lab = correct*5 + topics*10
  const garden = completed*20 + checks*10
  const xp = library+lab+garden
  const level = Math.floor(xp/100)+1
  return {minutes,correct,topics,checks,completed,library,lab,garden,xp,level,target:level*100}
}

export const viewFromHash = hash => ({
  '#world':'Study World', '#focus':'Focus', '#pricing':'Pricing', '#sample':'Sample week'
})[hash] || 'Home'
export const viewHash = view => ({
  'Study World':'#world', Focus:'#focus', Pricing:'#pricing', 'Sample week':'#sample'
})[view] || ''

// Generate a seamless stereo rain bed locally. Audio starts only on a user gesture.
export function createRain() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) throw new Error('Web Audio unavailable')
  const context = new Audio()
  const volume = context.createGain()
  volume.gain.value = 0
  volume.connect(context.destination)
  const duration = 10
  const rate = context.sampleRate
  const buffer = context.createBuffer(2, rate*duration, rate)
  for(let channel=0;channel<2;channel++){
    const samples = buffer.getChannelData(channel)
    let low=0, mid=0
    for(let i=0;i<samples.length;i++){
      const noise=Math.random()*2-1
      low = low*.986 + noise*.014
      mid = mid*.78 + noise*.22
      samples[i]=(low*1.5 + mid*.34 + noise*.033)*(.9+.1*Math.sin(2*Math.PI*i/samples.length))
    }
    // Short, softly pitched droplets at different positions in the loop.
    for(let j=0;j<230;j++){
      const start = Math.floor(Math.random()*samples.length)
      const hz = 520+Math.random()*2100
      const amount = .03+.11*Math.random()
      for(let i=0;i<rate*.07;i++){
        const t=i/rate
        samples[(start+i)%samples.length]+=amount*Math.sin(2*Math.PI*hz*t*(1+t))*Math.exp(-77*t)
      }
    }
  }
  const source = context.createBufferSource()
  source.buffer=buffer
  source.loop=true
  source.connect(volume)
  source.start()
  return {
    resume:()=>context.resume(),
    suspend:()=>context.suspend(),
    level(value){volume.gain.setTargetAtTime(value*.55,context.currentTime,.04)},
    close(){source.stop();return context.close()}
  }
}

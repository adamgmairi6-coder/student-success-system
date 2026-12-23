import React, { useEffect, useRef } from 'react'

// Draw the weather separately from the scenery. A perspective projection gives
// each mote its own position, apparent size and parallax in the camera volume.
export function WorldEffects({ still, room = false, theme, level }) {
  const canvas = useRef(null)
  useEffect(() => {
    if (still || !canvas.current?.getContext) return
    const el = canvas.current
    const g = el.getContext('2d')
    if (!g) return
    const rain = room && theme === 'academy'
    const autumn = theme === 'kyoto'
    const particles = Array.from({ length: rain ? 170 : 48 + Math.min(level * 4,60) }, () => ({
      x: Math.random(), y: Math.random(), z: Math.random()*1.5+.55,
      phase: Math.random()*Math.PI*2, speed: Math.random()*.6+.65
    }))
    let frame, width=0, height=0, last=0, eyeX=0, eyeY=0
    const resize = () => {
      const ratio = Math.min(1.5, window.devicePixelRatio || 1)
      width = el.clientWidth
      height = el.clientHeight
      el.width = Math.round(width*ratio)
      el.height = Math.round(height*ratio)
      g.setTransform(ratio,0,0,ratio,0,0)
    }
    function draw(ms) {
      frame = requestAnimationFrame(draw)
      if (ms-last<33 || !width || !height) return
      last=ms
      const t = ms/1000
      const px = Number(el.parentElement.style.getPropertyValue('--look-x')) || 0
      const py = Number(el.parentElement.style.getPropertyValue('--look-y')) || 0
      eyeX += (px-eyeX)*.1
      eyeY += (py-eyeY)*.1
      g.clearRect(0,0,width,height)
      g.lineCap='round'
      for (const p of particles) {
        const k=1/p.z
        const wave=Math.sin(t*p.speed+p.phase)
        const x=p.x*width + (wave*10 - eyeX*13)*k
        const y=((p.y*height + t*p.speed*k*(rain?260:autumn?15:-9) - eyeY*8*k) % (height+25) + height+25)%(height+25)-12
        if(rain){
          g.strokeStyle='rgba(205,199,255,'+(.12*k)+')'
          g.lineWidth=.8*k
          g.beginPath()
          g.moveTo(x,y)
          g.lineTo(x-1.6*k,y+13*k)
          g.stroke()
        }else{
          g.globalAlpha=.5+wave*.38
          g.fillStyle=theme==='orbit'?'#b7fcff':autumn?'#ffc582':'#fff2ae'
          g.beginPath()
          g.ellipse(x,y,k*(autumn?2.7:1.45),k,t+p.phase,0,2*Math.PI)
          g.fill()
          g.globalAlpha=.08
          g.beginPath()
          g.arc(x,y,4*k,0,2*Math.PI)
          g.fill()
        }
      }
      g.globalAlpha=1
    }
    resize()
    const observer = window.ResizeObserver && new ResizeObserver(resize)
    observer?.observe(el)
    window.addEventListener('resize',resize)
    frame=requestAnimationFrame(draw)
    return ()=>{
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize',resize)
    }
  },[room,still,theme,level])
  return <canvas ref={canvas} aria-hidden="true" className={'world-weather'+(room?' room-weather':'')} />
}

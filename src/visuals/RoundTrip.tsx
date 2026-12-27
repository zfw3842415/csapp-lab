import {RangeInput} from '@/components/ui/dial'
import {motion} from 'motion/react'
import {LaptopMinimal,Server} from 'lucide-react'
import type {Frame} from '@/lab'
import type {VisualProps} from './types'
import './RoundTrip.css'

type Phase={turn:number;event:number;now:number;ready:number;transit:number;work:number}
const state=(f:Frame)=>f.data as unknown as Phase
const height=(event:number)=>event===1||event===2?105:13
const controls=[['n','项目数',2,5],['delay','单程时延',1,60],['cost','单项处理',1,20]] as const
const labels=['发出请求','收到请求','发出响应','收到响应']

export default function RoundTrip(p:VisualProps){
  if(p.id!=='11.1'||p.fig.kind!=='graph'||!p.frames[p.index]?.data)return <>{p.fallback}</>
  const {values,frames,index,tune}=p
  const {now,ready,turn,event,work,transit}=state(frames[index])
  const count=Number(values.n),rounds=frames.length/4,total=state(frames.at(-1)!).now
  const duration=p.reduced?0:.49/Math.sqrt(p.speed)
  const transition={duration,ease:[.16,.72,.28,1] as [number,number,number,number]}
  const x=(i:number)=>state(frames[i]).now/total*600
  const showTotals=!!tune||index===frames.length-1
  const choices=Array.from({length:rounds},(_,i)=>i)
  const stepTo=(i:number)=>{p.pause();p.jump(i)}
  return <div className="rtt" data-still={p.reduced||undefined}>
    {tune&&<div className="rtt-controls">{controls.map(([key,name,min,max])=>
      <label key={key}><span>{name}<b>{values[key]}{key==='n'?' 项':' ms'}</b></span>
        <RangeInput min={min} max={max} step="1" value={values[key]} aria-label={name}
          onChange={e=>tune({[key]:e.currentTarget.value})}/>
      </label>
    )}</div>}
    <div className="rtt-strip"><span>第 {turn+1} / {rounds} 次往返</span><b>{labels[event]}</b><span>已取回 {ready} / {count} 项</span></div>
    <div className="rtt-lanes">
      <div className="rtt-names"><span><LaptopMinimal/>客户</span><span><Server/>服务端</span></div>
      <div className="rtt-chart">
        <svg viewBox="0 0 600 118" width="100%" height="118" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 13H600M0 105H600" stroke="var(--edge)" fill="none" strokeDasharray="3 4"/>
          {choices.map(t=>{
            const a=t*4,one=x(a+1),two=x(a+2)
            return <g key={a}>
              <path d={'M'+x(a)+' 13L'+one+' 105H'+two+'L'+x(a+3)+' 13'} fill="none" stroke="var(--strong-line)" strokeWidth="2.25" vectorEffect="non-scaling-stroke"/>
              {Array.from({length:3},(_,k)=>{
                const to=a+k+1
                return <motion.path key={k} stroke={k===1?'var(--green)':'var(--blue)'}
                  strokeWidth={k===1?6:2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke"
                  animate={{pathLength:index>=to?1:0,opacity:index>=to?1:0}}
                  d={'M'+x(to-1)+' '+height(k)+' L'+x(to)+' '+height(k+1)}
                  initial={false} transition={transition}/>
              })}
            </g>
          })}
        </svg>
        {choices.map(t=><span className="rtt-turn" key={t} data-selected={turn===t} style={{left:(t+.5)/rounds*100+'%'}}>{t+1}</span>)}
        <motion.i className="rtt-point" initial={false} transition={transition} animate={{left:now/total*100+'%',top:height(event)}} aria-hidden="true"/>
        <div className="rtt-axis"><span>0</span><span>时间 →</span><span>{showTotals?total:'?'} ms</span></div>
        {tune&&<input type="range" min="0" max={total} step="1" aria-label="请求时间线" aria-valuetext={now+' ms，'+labels[event]} value={now}
          onKeyDown={e=>{
            const n=['ArrowLeft','ArrowDown'].includes(e.key)?-1:['ArrowRight','ArrowUp'].includes(e.key)?1:0
            if(n){e.preventDefault();stepTo(Math.max(0,Math.min(frames.length-1,index+n)))}
          }} onChange={e=>{
          const v=+e.currentTarget.value
          const at=frames.reduce((best,f,i)=>Math.abs(state(f).now-v)<Math.abs(state(frames[best]).now-v)?i:best,0)
          stepTo(at)
        }}/>}
      </div>
    </div>
    <div className="rtt-points" role="group" aria-label="本次往返的四个事件">
      {labels.map((label,i)=><button key={label} disabled={!tune} type="button" aria-pressed={event===i}
        onClick={()=>stepTo(turn*4+i)}>{label}<span>{index>=turn*4+i||showTotals?state(frames[turn*4+i]).now:'–'} ms</span></button>)}
    </div>
    <div className="rtt-math"><span>传输 {transit} ms</span> + <span>处理 {work} ms</span> = <strong>{now} ms</strong></div>
    {tune&&<p>假设连接已建立，且每次收到响应后才发下一次请求。合并 {count} 项可省去 {count-1} 次往返，共 {2*(count-1)*+values.delay} ms。</p>}
  </div>
}

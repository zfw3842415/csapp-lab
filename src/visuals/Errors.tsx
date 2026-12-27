import {RangeInput} from '@/components/ui/dial'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { ArrowDown, ArrowRight, Check, ChevronDown, Minus, Plus, RotateCcw } from 'lucide-react'
import type { Figure } from '../lab/model'
import type { VisualProps } from './types'
import './Errors.css'

type View=VisualProps & {fig:Extract<Figure,{kind:'trace'}>; w:number}
const paint=(ink:string)=>({'--era-accent':'var(--'+ink+')'} as CSSProperties)
const seek=(p:View,i:number)=>({
  type:'button' as const, disabled:!p.tune, onClick:()=>p.jump(i),
  'aria-current':p.index===i?'step' as const:undefined,
})

// The gray trace is the possible route. The colored trace transfers only
// the datum that the current interface actually consumes.
function Wire({d,on,pulse=false}:{d:string;on:boolean;pulse?:boolean}) {
  return <g fill="none" strokeLinecap="round">
    <path d={d} stroke="var(--era-wire)" strokeWidth={3.5}/>
    <motion.path d={d} stroke="var(--era-accent)" strokeWidth={3}
      initial={pulse ? {pathLength:0}:false}
      animate={{pathLength:on?1:0, opacity:on?1:0}}/>
  </g>
}

function Decision(p:View) {
  const {fig:{rows,footer},index:i,values:v,tune,w}=p
  const [call,rc,errno,rule,action]=rows.map(r=>r.cells[0])
  const read=i>=1, tested=i>=2, done=i===3
  const failed=v.state==='失败'
  const useErrno=failed && v.mode==='文件'
  const left=w*.24,right=w*.76,mid=w/2
  const ink=tested?(failed?'orange':'green'):'blue'
  const label=!tested?'等待判断':failed?'条件成立':'条件不成立'
  const priorText=read&&useErrno?'本次写入':'上次的值'
  return <div style={paint(ink)}>
    <div className="era-tools">
      <label>旧 errno {tune?<span className="era-select">
        <select value={v.prior} onChange={e=>tune({prior:e.target.value})} aria-label="上次的 errno">
          {['ENOENT','EBADF','0'].map(s=><option key={s}>{s}</option>)}
        </select><ChevronDown size={15}/>
      </span>:<b>{v.prior}</b>}</label>
      {tune?<div className="era-toggle" role="group" aria-label="调用结果">
        {['成功','失败'].map(state=><button type="button" key={state} aria-pressed={v.state===state}
          onClick={()=>tune({state})}>{state}</button>)}
      </div>:<span>{v.mode}接口</span>}
    </div>
    <div className="era-source">
      <button {...seek(p,0)} aria-label={'回到调用 '+call+' 之前'}><b>{call}</b></button>
    </div>
    <svg className="era-lines" width="100%" height={38} aria-hidden="true">
      <Wire d={`M${mid} 0 V5 Q${mid} 18 ${mid-13} 18 H${left+12} Q${left} 18 ${left} 30 V36`} on={read}/>
      {useErrno && read ?
        <Wire d={`M${mid} 0 V5 Q${mid} 18 ${mid+13} 18 H${right-12} Q${right} 18 ${right} 30 V36`}
          on pulse={!p.reduced}/> :
        <path d={`M${right} 4 V36`} stroke="var(--edge)" strokeWidth="2" strokeDasharray="3 4"/>}
      {[left,right].map((x,k)=><path key={k} d={`M${x-4} 30 l4 5 4 -5`} fill="none" strokeWidth="2"
        stroke={read&&(!k||useErrno)?'var(--era-accent)':'var(--edge)'}/>)}
    </svg>
    <div className="era-fork">
      {[rc,errno].map((value,k)=>{
        const selected=tested&&Number(useErrno)===k
        return <button {...seek(p,selected?2:1)} key={k} className="era-register"
          data-lit={selected||i===1&&k===0||undefined}>
          <span><b>{k?'errno':'rc'}</b><small>{k?priorText:'返回值'}</small></span>
          <strong>{value}</strong>
        </button>
      })}
    </div>
    <div className="era-decision">
      <svg width="100%" height={78} className="era-lines" aria-hidden="true">
        <Wire on={tested} d={`M${left} 0 V4 Q${left} 12 ${left+8} 12 H${mid-8} Q${mid} 12 ${mid} 20 V31`}/>
        {tested&&useErrno&&<Wire on pulse={!p.reduced}
          d={`M${right} 0 Q${right} 12 ${right+12} 12 H${w-20} Q${w-9} 12 ${w-9} 23 V54 Q${w-9} 65 ${w-20} 65 H${mid}`}/>}
        <Wire d={`M${mid} 52 V76`} on={done}/>
        <path d={`M${mid-5} 70 l5 6 5 -6`} fill="none" stroke={done?'var(--era-accent)':'var(--edge)'} strokeWidth="2"/>
      </svg>
      <button {...seek(p,2)} data-checked={tested||undefined}>
        {tested&&<b>{rule}</b>}<span>{label}</span>
      </button>
    </div>
    <button {...seek(p,3)} className="era-output" data-lit={done||undefined}>
      {done?(failed?<b>{footer}</b>:<><Check size={17}/>{action}</>):tested?
        <>{failed?(useErrno?'保存 errno':'保存 rc'):'调用成功'}<ArrowRight size={16}/>{failed?'解释错误':'取出结果'}</>:'等待处理'}
    </button>
  </div>
}

function Retry(p:View) {
  const {fig:{rows,footer},index:i,w,values:v,tune}=p
  const n=Number(v.interrupts), capacity=Number(v.want), last=p.frames.length-1
  const trail=i?rows[1].cells:[]
  const current=trail.at(-1), again=current==='EINTR', error=current==='EIO', eof=current==='0'
  const decided=!!current, finished=i===last
  const rc=again||error?'−1':current??'—'
  const outcome=eof?'文件末尾':decided?'读取成功':'等待结果'
  const left=w*.21,right=w*.79,mid=w*.5
  const color=!decided?'blue':again?'orange':error?'red':'green'
  const leave=decided&&!again
  const bytes=parseInt(rows[2].cells[0])
  const returned=rows[3].cells[0]
  const loopTarget=finished?0:i+1
  const moving=!p.reduced&&p.previous+1===i
  return <div style={paint(color)}>
    <div className="era-tools">
      <label>请求 <b>{rows[0].cells[0]}</b>
        {tune&&<RangeInput aria-label="请求字节数" min={4} max={32}
          value={v.want} onChange={e=>tune({want:e.target.value})}/>}
      </label>
      {tune?<div className="era-count">中断
        <button type="button" disabled={n===0} aria-label="减少中断次数" onClick={()=>p.change({...v,interrupts:String(n-1)})}><Minus size={15}/></button>
        <b>{n}</b>
        <button type="button" disabled={n===4} aria-label="增加中断次数" onClick={()=>p.change({...v,interrupts:String(n+1)})}><Plus size={15}/></button>
      </div>:<b>read_once</b>}
    </div>
    <div className="era-loop">
      <svg className="era-lines" width="100%" height={153} aria-hidden="true">
        <Wire key={'retry'+i} on={again} pulse={again&&moving}
          d={`M${right} 63 V36 Q${right} 14 ${right-22} 14 H${left+22} Q${left} 14 ${left} 36 V58`}/>
        <Wire on={decided} d={`M${w*.42} 91 H${w*.58-4}`}/>
        <Wire on={leave} d={`M${right} 119 V123 Q${right} 134 ${right-11} 134 H${mid+9} Q${mid} 134 ${mid} 143 V151`}/>
        {[ [left,56,again], [mid,151,leave] ].map(([x,y,on],j)=>
          <path d={`M${Number(x)-5} ${Number(y)-6} l5 6 5 -6`} key={j} strokeWidth="2.4"
            stroke={on?'var(--era-accent)':'var(--edge)'} fill="none"/>)}
        <path d={`M${w*.58-12} 86 l6 5 -6 5`} fill="none" strokeWidth="2.4"
          stroke={decided?'var(--era-accent)':'var(--edge)'}/>
      </svg>
      <button {...seek(p,loopTarget)} className="era-loop-label" data-on={again||undefined}
        aria-label={finished?'重新读取':leave?'查看包装函数的返回值':'执行下一次读取'}>
        <RotateCcw size={15}/>{again?'再次读取':leave?'停止重试':'仅重试 EINTR'}
      </button>
      <button {...seek(p,finished?i-1:loopTarget)} className="era-read" aria-label={finished?'查看最后一次 read 的结果':'前往下一步'}>
        <small>read 返回</small><motion.b key={i} initial={moving?{opacity:.2,y:4}:false}
          animate={{opacity:1,y:0}}>{rc}</motion.b>
      </button>
      <button {...seek(p,loopTarget)} className="era-branch" aria-label={finished?'重新运行包装函数':again?'重试读取':leave?'返回调用者':'查看第一次读取'} data-lit={decided||undefined}>
        <small>{again||error?'errno':decided?'判定':'检查返回值'}</small>
        <b>{again||error?current:outcome}</b>
      </button>
    </div>
    <div className="era-buffer">
      <div>交付 <b>{rows[2].cells[0]}</b><span>包装器返回 <b>{returned}</b></span></div>
      <div className="era-track" role="meter" aria-label="交付字节数" aria-valuemin={0} aria-valuemax={capacity} aria-valuenow={bytes}>
        <motion.div initial={false} animate={{width:(100*bytes/capacity)+'%'}}/>
        <i style={{backgroundSize:(100/capacity)+'% 100%'}}/>
      </div>
    </div>
    <div className="era-log">
      <button {...seek(p,0)} className="era-restart" aria-label="回到第一次读取前"><RotateCcw size={15}/>{decided?footer:'实际调用 0 次'}</button>
      <div className="era-trail" role="group" aria-label="各次读取的结果">
        {trail.map((v,k)=><button {...seek(p,k+1)} key={k} title={'第 '+(k+1)+' 次读取'}
          style={paint(v==='EINTR'?'orange':v==='EIO'?'red':'green')}><b>{v}</b></button>)}
      </div>
    </div>
  </div>
}

export default function Errors(p:VisualProps) {
  if(p.fig.kind!=='trace'||(p.id!=='A.1'&&p.id!=='A.2')) return <>{p.fallback}</>
  return <Chart {...p} fig={p.fig}/>
}

function Chart(p:VisualProps & {fig:Extract<Figure,{kind:'trace'}>}) {
  const ref=useRef<HTMLDivElement>(null)
  const [w,setWidth]=useState(530)
  useLayoutEffect(()=>{
    const el=ref.current!
    const measure=()=>{if(el.clientWidth)setWidth(el.clientWidth)}
    const observer=new ResizeObserver(measure)
    observer.observe(el)
    measure()
    return ()=>observer.disconnect()
  },[])
  const View=p.id==='A.1'?Decision:Retry
  const duration=p.reduced?0:.45/Math.sqrt(p.speed)
  return <div className="era-art" ref={ref} data-reduced={p.reduced||undefined} style={{'--era-time':duration+'s'} as CSSProperties}>
    <MotionConfig reducedMotion={p.reduced?'always':'user'} transition={{duration,ease:[.23,.82,.36,1]}}>
      <View {...p} w={w}/>
    </MotionConfig>
  </div>
}

import {RangeInput} from '@/components/ui/dial'
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { motion, MotionConfig } from 'motion/react'
import { ArrowRight, Check, ChevronDown, CornerDownRight, Minus, Plus, X } from 'lucide-react'
import type { VisualProps } from './types'
import './Events.css'

type Props = VisualProps & { w: number }
type Exception = { pc:number; next:number; bytes:number; resume:number|null; userPC:number|null; state:string }
type Context = { cpu:'A'|'B'|null; xA:number; xB:number; switches:number; history:string }
type Stack = { stack:string[]; result:number|null; recorded:number; branch:string|null }

const hex = (n:number) => '0x' + n.toString(16).toUpperCase()
const at = <T,>(p:Props,i=p.index) => p.frames[i].data as T
const tint = (c:string) => ({'--ev-ink':'var(--'+c+')'} as CSSProperties)
const stepTo = (p:Props,i:number) => ({
  type:'button' as const, disabled:!p.tune || i < 0, onClick:()=>p.jump(i),
  'aria-current':i===p.index?'step' as const:undefined
})

// A moving PC follows the actual saved address. There is no return wire on
// the fatal path. In prediction mode only traversed edges are shown.
function ExceptionPath(p:Props) {
  const d = at<Exception>(p)
  const {index:i,w} = p
  const left=w*.25, right=w*.75, top=13, bottom=90
  const ended = d.state==='进程终止'
  const kernel = d.userPC===null && !ended
  const resumeIndex = p.frames.findIndex((f,k)=>k>0 && f.data?.userPC===d.pc)
  const retry = resumeIndex>0 && i>=resumeIndex
  const fetched = d.userPC===d.next
  const current = d.userPC===d.pc
  const from = at<Exception>(p,Math.min(p.previous,p.frames.length-1))
  const node = (f:Exception) => f.userPC===f.pc ? 0 : f.userPC===f.next ? 3 : f.state==='内核态' ? 1 : 2
  const xs=[left,left,right,right], ys=[top,bottom,bottom,top]
  const pos=node(d), start=node(from)
  const jumped = !p.reduced && Math.abs(i-p.previous)===1 && Math.abs(start-pos)===2 && start+pos===2
  const path = `M${right} ${bottom} C${right} 35 ${left} 68 ${left} ${top}`
  const edge=(wire:string,active:boolean,visible=true)=>visible && <g>
    <path d={wire} stroke="var(--ev-line)" strokeWidth="3.5"/>
    <motion.path d={wire} initial={false} animate={{pathLength:active?1:0,opacity:active?1:0}}
      stroke="var(--ev-ink)" strokeLinecap="round" strokeWidth="3"/>
  </g>
  const dest = p.frames.findIndex(f=>f.data?.userPC===d.next)
  const address = (next:boolean) => {
    const live = next?fetched:current
    const target=next?dest:resumeIndex>0&&i>=2?resumeIndex:0
    const caption=next?'顺序后继':d.bytes===2?'syscall':'mov'
    return <button {...stepTo(p,target)} data-on={live||undefined} className="ev-instruction"
      aria-label={caption+' '+hex(next?d.next:d.pc)}>
      <span><b>{hex(next?d.next:d.pc)}</b><small>{caption}</small></span>
      <span className="ev-octets">{next?<span>下一条指令</span>:(d.bytes===2?['0F','05']:['48','8B','08']).map(b=><code key={b}>{b}</code>)}</span>
    </button>
  }
  const heading=i<2?'内核分派':String(p.frames[2].data!.state)
  return <div style={tint(ended?'red':kernel?'orange':'blue')}>
    <div className="ev-bar">
      <label>偏移 <b>+{p.values.offset} B</b>
        {p.tune && <RangeInput min={0} max={255} value={p.values.offset}
          aria-label="相对 0x4000 的字节偏移" onChange={e=>p.tune!({offset:e.target.value})}/>}
      </label>
      <span>{p.values.mode} · {d.bytes} 字节</span>
    </div>
    <div className="ev-halves">{address(false)}{address(true)}</div>
    <svg className="ev-wires" width="100%" height={103} viewBox={`0 0 ${w} 103`} aria-hidden="true">
      <g fill="none">
        {edge(`M${left} ${top} V${bottom}`,i>=1)}
        {edge(`M${left} ${bottom} H${right}`,i>=2)}
        {edge(path,retry,retry)}
        {edge(`M${right} ${bottom} V${top}`,fetched,fetched&&!retry)}
        {edge(`M${left} ${top} H${right}`,fetched&&retry,fetched&&retry)}
      </g>
      {!(fetched&&retry)&&<g>
        <path d={`M${left+15} ${top} H${right-15}`} stroke="var(--edge)" strokeDasharray="2 5" fill="none"/>
        <rect x={w/2-21} y={2} width={42} height={22} rx={8} fill="var(--scene)"/>
        <text x={w/2} y={17} textAnchor="middle" fill="var(--sub)" fontSize={12}>+{d.bytes} B</text>
      </g>}
      {xs.map((x,j)=><circle key={j} cx={x} cy={ys[j]} r={5} fill="var(--paper)" stroke="var(--edge)" strokeWidth={2}/>)}
      {i>=1 && <path d={`M${left-5} 46 l5 6 5 -6`} className="ev-arrow"/>}
      {i>=2 && <path d={`M${w/2-3} 85 l6 5 -6 5`} className="ev-arrow"/>}
      {fetched&&!retry && <path d={`M${right-5} 55 l5 -6 5 6`} className="ev-arrow"/>}
      {retry && <path d={`M${w/2+4} 46 l-8 4 6 6`} className="ev-arrow"/>}
      {fetched&&retry && <path d={`M${w/2-3} 8 l6 5 -6 5`} className="ev-arrow"/>}
      <motion.g initial={false} animate={{
        x:jumped?[xs[start],w/2,xs[pos]]:xs[pos],
        y:jumped?[ys[start],51,ys[pos]]:ys[pos],
      }}>
        <circle r={12} fill="var(--ev-ink)" opacity={.18}/>
        <circle r={7} fill="var(--paper)" stroke="var(--ev-ink)" strokeWidth={2}/>
        {ended?<path d="M-3 -3L3 3 M-3 3L3 -3" className="ev-arrow"/>:<circle r={3} fill="var(--ev-ink)"/>}
      </motion.g>
    </svg>
    <div className="ev-halves">
      <button {...stepTo(p,1)} data-on={i===1||undefined} className="ev-unit"><small>保存的地址</small><b>{d.resume===null?'—':hex(d.resume)}</b></button>
      <button {...stepTo(p,2)} data-on={pos===2||undefined} className="ev-unit"><small>{heading}</small>
        <strong>{ended?'SIGSEGV':i<2?'等待处理':p.values.mode==='非法访问'?'访问被拒':p.values.mode==='缺页'?'修复映射':p.values.mode==='时钟中断'?'更新计时':'getpid'}</strong>
      </button>
    </div>
    <div className="ev-foot"><strong>{ended?'进程终止':kernel?'内核态':'用户态'}</strong><ArrowRight size={15}/>
      {ended?'不再恢复':kernel?d.state==='内核态'?'保存返回位置':heading:<b>PC = {hex(d.userPC!)}</b>}
    </div>
  </div>
}

function Stepper({name,value,min,max,set}:{name:string;value:number;min:number;max:number;set?:(v:string)=>void}) {
  return <span className="ev-stepper">
    {set&&<button type="button" aria-label={'减少'+name} disabled={value<=min} onClick={()=>set(String(value-1))}><Minus size={15}/></button>}
    <b>{value}</b>
    {set&&<button type="button" aria-label={'增加'+name} disabled={value>=max} onClick={()=>set(String(value+1))}><Plus size={15}/></button>}
  </span>
}

// The columns show independent progress even at frames where only the
// scheduler runs. A timeline position links to the frame that executed it.
function RoundRobin(p:Props) {
  const d=at<Context>(p), {w,frames,index:i}=p
  const n=d.history.length, length=Number(p.values.a)+Number(p.values.b)
  const color=d.cpu==='A'?'blue':d.cpu==='B'?'purple':'sub'
  const upcoming=frames.findIndex(f=>Number(f.data?.switches)>d.switches)
  const lanes=['A','B'] as const
  const previous=at<Context>(p,Math.max(0,i-1))
  const switching=d.switches!==previous.switches
  const position=(lane:'A'|'B')=>[...d.history].filter(c=>c===lane).length
  const describe=(lane:'A'|'B')=>{
    const done=position(lane)
    if(done===Number(p.values[lane.toLowerCase()])) return lane+' 已完成'
    const action=switching?(d.cpu===lane?'进入':'暂停在'):'下次执行'
    return lane+' '+action+'第 '+(done+1)+' 步'+(switching&&d.cpu!==lane?'前':'')
  }
  return <div style={tint(color)}>
    <div className="ev-header">
      <span>单核轮转<small>每片 {p.values.mode}</small></span>
      <button {...stepTo(p,upcoming)} className="ev-die" title="前往下一次进程切换" aria-label={'处理器当前分配给 '+(d.cpu??'无进程')+'，前往下一次切换'}>
        <span>CPU</span><motion.b key={d.cpu} initial={p.reduced?false:{y:4,opacity:0}} animate={{y:0,opacity:1}}>{d.cpu??'空闲'}</motion.b>
      </button>
      <span>切换 {d.switches} 次<small>共 {n} 步</small></span>
    </div>
    <svg className="ev-wires" width="100%" height={45} viewBox={`0 0 ${w} 45`} aria-hidden="true">
      {lanes.map((lane,k)=>{
        const x=w*(k ? .75 : .25), cx=w/2+(k?18:-18)
        const path=`M${cx} 0 V7 Q${cx} 21 ${cx+(k?14:-14)} 21 H${x+(k?-12:12)} Q${x} 21 ${x} 33 V41`
        const on=d.cpu===lane,ink=on?'var(--ev-ink)':'var(--edge)'
        return <g key={lane}>
          <path d={path} stroke="var(--ev-line)" strokeWidth={5} fill="none"/>
          <motion.path d={path} initial={false} stroke={ink} strokeWidth={3} fill="none" animate={{pathLength:on?1:0,opacity:on?1:0}}/>
          <circle cx={x} cy={40} r={4} fill="var(--paper)" stroke={ink} strokeWidth={2}/>
        </g>
      })}
    </svg>
    <div className="ev-halves">
      {lanes.map((lane,k)=>{
        const key=k?'b':'a', target=Number(p.values[key])
        const done=position(lane)
        const state=p.fig.kind==='trace'?p.fig.rows[k].cells[0]:''
        return <div key={lane} style={tint(k?'purple':'blue')} className="ev-process" data-on={d.cpu===lane||undefined}>
          <div><strong>进程 {lane}</strong><small>{state}</small></div>
          <div className="ev-counter"><span>x {k?'−':'+'} 1</span>
            <motion.b key={done} initial={p.reduced?false:{opacity:.3,y:k?-5:5}} animate={{opacity:1,y:0}}>x={k?d.xB:d.xA}</motion.b>
          </div>
          <div className="ev-ruler" role="group" aria-label={'进程 '+lane+' 完成 '+done+' 步'}>
            {Array.from({length:target},(_,j)=>{
              const f=frames.findIndex(s=>[...String(s.data?.history)].filter(c=>c===lane).length===j+1)
              return <button {...stepTo(p,f)} key={j} aria-label={lane+' 的第 '+(j+1)+' 步'} data-made={j<done||undefined}/>
            })}
          </div>
          <div><small>总步数</small><Stepper name={lane+' 的总步数'} min={2} max={5} value={target}
            set={p.tune?(v)=>p.change({...p.values,[key]:v}):undefined}/></div>
        </div>
      })}
    </div>
    <div className="ev-context">
      <span>{describe('A')}</span>
      {switching?<ArrowRight size={15} style={{rotate:d.cpu==='A'?'180deg':'0deg'}}/>:<i/>}
      <span>{describe('B')}</span>
    </div>
    <div className="ev-timeline" role="group" style={{gridTemplateColumns:`repeat(${w<390&&length>5?5:length},1fr)`}} aria-label="核心执行顺序">
      {Array.from({length},(_,j)=>{
        const f=frames.findIndex(s=>String(s.data!.history).length===j+1)
        const who=d.history[j]
        return <button {...stepTo(p,f)} key={j} style={tint(who==='A'?'blue':who?'purple':'sub')}
          aria-label={`执行到第 ${j+1} 步${who?'，进程 '+who:''}`} data-made={!!who||undefined} data-now={f===i||undefined}>
          <small>{j+1}</small><b>{who??'·'}</b>
        </button>
      })}
    </div>
  </div>
}

// Stack slots stay aligned as frames are pushed or discarded. A checkmark
// belongs to a return path, not to the disappearance of an activation.
function JumpStack(p:Props) {
  const d=at<Stack>(p), count=Number(p.values.depth), top=d.stack.length-1
  const jump=p.values.mode==='非本地跳转', moved=d.result!==null&&d.result!==0
  const h=40, bottom=count*h+20, width=Math.round(p.w*.21)
  const begin=(level:number)=>p.frames.findIndex(f=>(f.data as Stack).stack.length===level+1)
  const abandon=(level:number)=>p.frames.findIndex((f,k)=>k>begin(level)&&(f.data as Stack).stack.length<=level)
  const ready=top===count && p.tune
  const branch=d.branch??(moved?'跳回 main':top?'栈顶 f'+top:d.recorded?'返回 main':d.result===0?'环境已保存':'等待保存')
  return <div style={tint(moved?'purple':'blue')}>
    <div className="ev-bar">
      <label>调用层数
        {p.tune?<span className="ev-select"><select aria-label="嵌套调用层数" value={count}
          onChange={e=>p.change({...p.values,depth:e.target.value})}>
          {[2,3,4,5].map(n=><option value={n} key={n}>{n}</option>)}
        </select><ChevronDown size={14}/></span>:<b>{count}</b>}
      </label>
      {jump?<span>longjmp 值 <Stepper value={Number(p.values.value)} min={0} max={9}
        name="跳转参数" set={p.tune?v=>p.tune!({value:v}):undefined}/></span>:<span>逐层返回</span>}
    </div>
    <div className="ev-stack" style={{height:h*(count+1)}}>
      <motion.div className="ev-sp" initial={false} animate={{y:(count-top)*h}} aria-hidden="true">▸</motion.div>
      <svg className="ev-returns" width={width} height={h*(count+1)} aria-hidden="true">
        {Array.from({length:jump?1:count},(_,j)=>{
          const a=j*h+(jump?20:24), b=jump?bottom:a+h-8
          const bend=width-5, active=jump?moved:j<d.recorded
          const hot=!!ready&&j===0 || !jump&&top>0&&d.recorded>0&&j===d.recorded
          const path=`M0 ${a} H${bend-10} Q${bend} ${a} ${bend} ${a+10} V${b-10} Q${bend} ${b} ${bend-10} ${b} H5`
          const ink=active?jump?'var(--purple)':'var(--green)':hot?'var(--blue)':'var(--ev-line)'
          return <g key={j} fill="none" strokeLinecap="round">
            <path d={path} stroke={active?'var(--ev-line)':ink} strokeDasharray="3 5" strokeWidth={2}/>
            <motion.path d={path} initial={false} animate={{pathLength:active?1:0,opacity:active?1:0}}
              stroke={ink} strokeWidth={3}/>
            <path d={`M10 ${b-5} l-6 5 6 5`} stroke={ink} strokeWidth={2.5}/>
          </g>
        })}
      </svg>
      {Array.from({length:count+1},(_,k)=>{
        const level=count-k, live=level<=top, marked=k<d.recorded
        const label=level?'f'+level:'main'
        const status=marked?'已记账':moved?'已跳过':live?'待返回':'未调用'
        const target=level?abandon(level):1
        return <div className="ev-level" key={label}>
          <button {...stepTo(p,begin(level))} className="ev-slot" aria-label={'查看 '+label+' 刚进入栈时的状态'}
            data-live={live||undefined} data-on={level===top||undefined} data-past={marked||moved||undefined}>
            <motion.b initial={false} animate={{x:level===top?4:0}}>{label}</motion.b>
            <small>{!level?'setjmp':live?level===top?'栈顶':'调用中':marked?'已返回':moved?'已移除':'空位'}</small>
          </button>
          <button {...stepTo(p,target)} className="ev-mark" data-passed={marked||undefined} data-skip={moved&&level>0||undefined}
            aria-label={level?'查看离开 '+label+' 时的状态':'查看保存环境的步骤'}>
            {!level?<><CornerDownRight size={15}/>保存点</>:<>
              {marked?<Check size={16}/>:moved?<X size={16}/>:<i/>}{status}</>}
          </button>
        </div>
      })}
    </div>
    <div className="ev-foot ev-account">
      <span>setjmp <b>{d.result??'—'}</b></span>
      <strong>{branch}</strong>
      <span>记账 <b>{d.recorded}/{count}</b></span>
    </div>
  </div>
}

function Diagram(p:VisualProps) {
  const ref=useRef<HTMLDivElement>(null)
  const [w,setWidth]=useState(600)
  useLayoutEffect(()=>{
    const box=ref.current!
    const measure=()=>{if(box.clientWidth) setWidth(box.clientWidth)}
    const resize=new ResizeObserver(measure)
    resize.observe(box)
    measure()
    return ()=>resize.disconnect()
  },[])
  const seconds=p.reduced?0:.44/Math.sqrt(p.speed)
  const View=p.id==='8.1'?ExceptionPath:p.id==='8.2'?RoundRobin:JumpStack
  return <div className="ev-eight" ref={ref} data-reduced={p.reduced||undefined}
    style={{'--ev-time':seconds+'s'} as CSSProperties}>
    <MotionConfig reducedMotion={p.reduced?'always':'user'} transition={{duration:seconds,ease:[.25,.76,.31,1]}}>
      <View {...p} w={w}/>
    </MotionConfig>
  </div>
}

export default function Events(p:VisualProps) {
  if(!['8.1','8.2','8.6'].includes(p.id)||!p.frames[p.index]?.data) return <>{p.fallback}</>
  return <Diagram {...p}/>
}

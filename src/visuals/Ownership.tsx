import { Choice } from '@/components/Choice'
import {RangeInput} from '@/components/ui/dial'
import {useId,useLayoutEffect,useRef,useState,type CSSProperties} from 'react'
import {motion,MotionConfig} from 'motion/react'
import {ChevronLast,LockKeyhole,LockKeyholeOpen,Terminal} from 'lucide-react'
import type {VisualProps} from './types'
import './Ownership.css'

type Panel = VisualProps & {w:number}
const blue='var(--blue)', mint='var(--green)', purple='var(--purple)', wire='var(--ow-wire)'

function Dial({p,label,name,min,max,unit=''}:{p:Panel;label:string;name:string;min:number;max:number;unit?:string}){
  const value=p.values[name]
  return <label className="ow-dial">{label}
    {p.tune && <RangeInput min={min} max={max} value={value} aria-label={label}
      aria-valuetext={value+unit} onChange={e=>p.tune?.({[name]:e.currentTarget.value})}/>}
    <b>{value}{unit}</b>
  </label>
}

type Sample={elapsed:number;cpu:number;delta:number;state:string;windowMs:number;average:number|null}
const percent=(n:number)=>Number(n.toFixed(2))+'%'

function Sampling(p:Panel) {
  const {index:i,w}=p, s=p.frames[i].data as unknown as Sample
  const step=(w-42)/4
  const x=(v:number)=>32+step*v/100, y=(v:number)=>162-v*.36
  const windows=p.frames.slice(1,5).map(f=>f.data as unknown as Sample)
  const wide=s.windowMs===400
  return <>
    <div className="ow-row"><Dial p={p} label="CPU 总计" name="ms" min={1} max={399} unit=" ms"/>
      <span>段末 <b className="ow-code">{s.state==='R'?'R 运行':s.state==='S'?'S 睡眠':'—'}</b></span></div>
    <div className="ow-axis"><span>累计 CPU 时间 · ms</span><span>每段 100 ms</span></div>
    <svg width="100%" height="190" aria-hidden="true">
      <motion.rect initial={false} animate={{x:x(s.elapsed-s.windowMs),width:step*s.windowMs/100}} y="10" height="152" rx="5" fill="var(--ow-wash)"/>
      {[0,100,200,300,400].map(n=><g key={n}>
        <path d={`M${x(n)},11 V162 M32,${y(n)} H${w-10}`} stroke={wire} strokeDasharray="2 4"/>
        <text x="25" y={y(n)+4} textAnchor="end">{n}</text>
        <text x={x(n)} y="183" textAnchor={n===400?'end':'middle'}>{n}</text>
      </g>)}
      {windows.map((a,k)=>{
        const t=a.elapsed-100, before=a.cpu-a.delta
        // The state at the sampling instant tells which end of this window
        // contains the run. Durations and cumulative totals come from c8.
        const run=a.state==='R'?a.elapsed-a.delta:t
        const path=`M${x(t)},${y(before)} H${x(run)} L${x(run+a.delta)},${y(a.cpu)} H${x(a.elapsed)}`
        const seen=k<i
        return <g key={k}>
          {p.tune && <path d={path} stroke={wire} fill="none" strokeWidth="2"/>}
          {(p.tune||seen) && <motion.path d={path} fill="none" stroke={blue} strokeWidth="3.2"
            strokeLinecap="round" initial={false} animate={{pathLength:seen?1:0,opacity:seen?1:0}}/>}
          {seen && <circle cx={x(a.elapsed)} cy={y(a.cpu)} r={3} fill={blue}/>}
        </g>
      })}
      <motion.circle initial={false} animate={{cx:x(s.elapsed),cy:y(s.cpu)}} r={5.5} fill="var(--paper)" stroke={blue} strokeWidth="3"/>
    </svg>
    <div className="ow-times">{windows.map((a,k)=>{
      const seen=k<i
      return <button type="button" key={k} onClick={()=>p.jump(k+1)} disabled={!p.tune}
        aria-pressed={i===k+1||wide} aria-label={a.elapsed-100+' 到 '+a.elapsed+' 毫秒'+(seen?'，占用 '+a.delta+'%':'')}>
        <i><motion.span initial={false} style={{[a.state==='R'?'right':'left']:0}}
          animate={{width:(seen?a.delta:0)+'%'}}/></i>
        {seen?a.delta+'%':'·'}
      </button>
    })}</div>
    <div className="ow-row ow-sum">
      <span>{wide?'全程':'本段'} <b>{s.windowMs?s.delta+' ms · '+percent(s.delta*100/s.windowMs):'—'}</b></span>
      <button type="button" disabled={!p.tune} onClick={()=>p.jump(p.frames.length-1)}
        aria-current={wide?'step':undefined} title="查看全程">
        累计 <b>{s.cpu} ms{s.average!==null&&!wide?' · '+percent(s.average):''}</b>
        {p.tune&&<><ChevronLast size={15} aria-hidden="true"/><span className="sr-only">查看全程</span></>}
      </button>
    </div>
  </>
}

interface Sweep {phase:string;marked:string[];freed:string[];bytes:number}

function Collector(p:Panel) {
  const id='ow'+useId().replace(/[^a-z0-9]/gi,'')
  if(p.fig.kind!=='graph') return <>{p.fallback}</>
  const {w,fig}=p, s=p.frames[p.index].data as unknown as Sweep
  const r=Math.min(21,w*.066)
  const points:Record<string,[number,number]>={R:[w*.09,93],A:[w*.38,52],B:[w*.73,26],C:[w*.73,90],
    D:[w*.38,163],E:[w*.71,163],F:[w*.92,127]}
  const blocks=fig.nodes.filter(n=>n.id!=='R')
  const cursor=blocks.findIndex(n=>n.active)
  const focus=(label:string)=>{
    if(label==='R') return p.jump(1)
    const k=p.frames.findIndex(f=>f.fig.kind==='graph'&&f.fig.nodes.some(n=>n.id===label&&n.active))
    if(k>=0)p.jump(k)
  }
  return <>
    <div className="ow-row">
      <label className="ow-root">真实根
        {p.tune?<Choice label="真实根" value={p.values.roots}
          options={['指向 A', '指向 A 和 D', '无']} onChange={roots => p.tune?.({roots})}/>:<b>{p.values.roots}</b>}
      </label>
      <span>{p.values.mode==='保守识别'?'虚线为候选引用':'仅跟随指针'}</span>
    </div>
    <div className="ow-map">
      <svg width="100%" height="217" aria-hidden="true">
        <defs>{[0,1,2].map((k)=><marker key={k} id={id+k} orient="auto" markerUnits="userSpaceOnUse"
          markerWidth="9" markerHeight="9" refX="8" refY="4.5">
          <path d="M0,0 L9,4.5 0,9 2,4.5Z" fill={[wire,blue,'var(--orange)'][k]}/>
        </marker>)}</defs>
        {fig.edges.map(({from,to,bend,dashed,active})=>{
          const [x,y]=points[from], [a,b]=points[to], dx=a-x,dy=b-y
          const bulge=bend?Math.min(.54,59/Math.hypot(dx,dy)):0
          const u=(a+x)/2-dy*bulge,v=(b+y)/2+dx*bulge
          const shift=(r+4)/Math.hypot(a-u,b-v)
          const path=dashed?`M${x},${y} C${x},238 ${a},234 ${a},${b+r+4}`:
            `M${x},${y} Q${u},${v} ${a-(a-u)*shift},${b-(b-v)*shift}`
          const tint=dashed?2:active||s.marked.includes(from)||(from==='R'&&s.phase!=='start')?1:0
          return <g key={from+to}>
            <path d={path} stroke={[wire,blue,'var(--orange)'][tint]} strokeWidth="2" fill="none"
              strokeDasharray={dashed?'5 5':undefined} markerEnd={`url(#${id+tint})`}/>
            {active && !p.reduced && <motion.path key={p.index} d={path} fill="none" strokeWidth="3"
              stroke={dashed?'var(--orange)':blue} initial={{pathLength:0}} animate={{pathLength:1,opacity:[1,1,0]}}/>}
          </g>
        })}
      </svg>
      {fig.nodes.map(n=>{
        const [x,y]=points[n.id], freed=s.freed.includes(n.id)
        const state=n.id==='R'?'root':freed?'free':s.marked.includes(n.id)||s.phase==='reset'?'live':'idle'
        return <button type="button" key={n.id} className="ow-node" data-state={state}
          disabled={!p.tune} onClick={()=>focus(n.id)} aria-current={n.active?'step':undefined}
          aria-label={n.label+' '+(n.note||'')} style={{left:x,top:y,width:2*r,height:2*r}}>
          {n.label}
        </button>
      })}
    </div>
    <div className="ow-objects">
      <motion.i className="ow-probe" initial={false} animate={{left:Math.max(0,cursor)*100/6+'%',
        opacity:cursor<0?0:1,backgroundColor:s.phase==='free'?'var(--orange)':mint}}/>
      {blocks.map(n=>
      <button type="button" key={n.id} disabled={!p.tune} onClick={()=>focus(n.id)}
        className={s.freed.includes(n.id)?'ow-free':n.note?'ow-live':''}>
        {n.id} <b>{s.freed.includes(n.id)?'空':s.marked.includes(n.id)?'✓':s.phase==='reset'?'留':'·'}</b>
      </button>)}</div>
    <div className="ow-row ow-sum">
      <span>每块 16 B · {s.phase==='reset'?'保留 '+(6-s.freed.length):'标记 '+s.marked.length} 块</span>
      <span>已回收 <b>{s.bytes} B</b></span>
    </div>
  </>
}

interface Page {page:Record<string,number>;memory:Record<number,number>;loaded?:number;output:string;phase:string}
interface Objects {values:number[];targets:number[];loads:(number|null)[]}

function Pointers(p:Panel) {
  if(p.fig.kind!=='graph')return <>{p.fallback}</>
  const mem=p.id==='1.7',i=p.index,{fig,w}=p
  const d=p.frames[i].data as unknown as Page & Objects
  const actors=fig.nodes.slice(0,2)
  const storage=fig.nodes.filter(n=>mem?n.id.startsWith('p'):n.id.startsWith('obj'))
  const center=111, lane=(k:number)=>k===0?56:166
  const targetY=(k:number)=>storage.length===1?center:lane(k)
  const labelW=Math.min(w*.32,130), boxW=Math.min(w*.44,196)
  const x=labelW/2+(w<=460?18:21),end=w-boxW-5
  const locked=!mem && i%2===1
  const active=actors.find(n=>n.active)
  const exchange=(k:number)=>mem?(k===0?1:4):(i===k*2+1?i+1:k*2+1)
  return <>
    <div className="ow-row">
      <Dial p={p} name={mem?'value':'n'} min={mem?1:0} max={mem?255:20} label={mem?'A 写入':'初值'}/>
      {mem?<span>页大小 <b>4 KiB</b></span>:<span className="ow-lock">
        {locked?<LockKeyhole size={16}/>:<LockKeyholeOpen size={16}/>}
        {locked?active?.id+' 持锁':i===0?'锁空闲':active?.id+' 已解锁'}
      </span>}
    </div>
    <div className="ow-bind">
      <svg width="100%" height="222" aria-hidden="true">
        {actors.map((n,k)=>{
          const edge=fig.edges.find(e=>e.from===n.id)
          const y=lane(k)-20
          const dest=targetY(storage.findIndex(v=>v.id===edge?.to))+(storage.length===1?(k?15:-15):0)
          const q=(x+end)/2
          const path=`M${x},${y} C${q},${y} ${q},${dest} ${end},${dest}`
          const tint=edge?.active?(k===0?blue:purple):wire
          const read=mem?d.phase==='load':edge?.label==='读取'
          const tag=mem?(d.phase==='store'?'写入':read?'读出':'查表'):edge?.label
          return <g key={k}>
            <path d={path} stroke={tint} strokeWidth={edge?.active?3:2} fill="none"/>
            <path d={`M${end-9},${dest-5} l9 5 -9 5`} stroke={tint} strokeWidth="2" fill="none"/>
            {edge?.active&&<text className="ow-action" x={q} y={(y+dest)*.5-16} textAnchor="middle" style={{fill:tint}}>{tag}</text>}
            {edge?.active&&!p.reduced&&<motion.circle key={i} r={5} fill={k?purple:blue} stroke="var(--paper)" strokeWidth="1.5"
              style={{offsetPath:`path("${path}")`}} initial={{offsetDistance:read?'100%':'0%'}}
              animate={{offsetDistance:read?'0%':'100%',opacity:[0,1,1,0]}}/>}
          </g>
        })}
      </svg>
      {actors.map((n,k)=><button key={n.id} type="button" className="ow-actor" aria-current={n.active?'step':undefined}
        style={{top:lane(k),width:labelW,'--ow-c':k?purple:blue} as CSSProperties} disabled={!p.tune}
        onClick={()=>p.jump(exchange(k))} title={mem?(k?'B 读取':'A 写入'):n.id+(exchange(k)%2?' 读取 x':' 写回 x')}>
        <b>{n.id}</b>
        <span>{mem?'0x1234':'指针 p'}</span>
        <small>{mem?n.note:d.loads[k]===null?'尚未读取':'读到 '+d.loads[k]}</small>
      </button>)}
      {storage.map((n,k)=>{
        const v=mem?d.memory[Number(n.id.slice(1))]:d.values[k]
        return <div key={n.id} className={'ow-target '+(mem?'ow-page':'ow-object')} data-on={n.active||undefined}
          style={{top:targetY(k),width:boxW}}>
          <span>{mem?n.label.split(' · ')[0]:n.note}</span>
          <motion.b className="ow-code" key={v} initial={p.reduced?false:{y:-7,opacity:.1}} animate={{y:0,opacity:1}}>
            {mem?v:'x = '+v}
          </motion.b>
          {mem?<><div className="ow-bits">{v.toString(2).padStart(8,'0').split('').map((bit,j)=>
            <i key={j} data-high={bit==='1'||undefined}>{bit}</i>)}</div><small>{n.note}</small></>:
            <small>{storage.length===1?'共同指向':'仅 '+actors[k].id+' 指向'}</small>}
        </div>
      })}
    </div>
    {mem?<div className="ow-output">
      <span>B 读到 <b>{d.loaded??'—'}</b></span>
      <span><Terminal size={16}/>标准输出</span>
      {d.output?<span>{d.output.split('').map((c,j)=>
        <motion.i key={j+c} initial={p.reduced?false:{x:-7,opacity:0}} animate={{x:0,opacity:1}}
          transition={{duration:p.reduced?0:.25,delay:p.reduced?0:j*.09}}>
          {c}<small>0x{c.charCodeAt(0).toString(16)}</small></motion.i>)} {d.output.length} B</span>:<b>待写</b>}
    </div>:<div className="ow-row ow-sum"><span>2 份 p · {d.values.length} 份 x</span>
      <b>{i===0?'等待加锁':locked?active?.id+' 读取 x':d.loads[i===2?0:1]+' + '+(i===2?1:2)+' = '+d.values[d.targets[i===2?0:1]]}</b>
    </div>}
  </>
}

const panels:Record<string,(p:Panel)=>React.JSX.Element>={'8.7':Sampling,'9.10':Collector,'1.7':Pointers,'12.4':Pointers}

function Body(p:VisualProps) {
  const el=useRef<HTMLDivElement>(null)
  const [w,setW]=useState(0)
  useLayoutEffect(()=>{
    const node=el.current!
    const measure=()=>setW(node.clientWidth)
    measure()
    const obs=new ResizeObserver(measure)
    obs.observe(node)
    return ()=>obs.disconnect()
  },[])
  const View=panels[p.id]
  return <div className="ow-lab" ref={el} data-still={p.reduced||undefined}>
    <MotionConfig transition={{duration:p.reduced?0:.54/Math.sqrt(p.speed),ease:[.25,.74,.31,1]}}>
      {w>0 && <View {...p} w={w}/>}
    </MotionConfig>
  </div>
}

export default function Ownership(p:VisualProps){
  return panels[p.id]&&p.frames[p.index]?.data ? <Body {...p}/> : <>{p.fallback}</>
}

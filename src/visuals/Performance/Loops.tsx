import {Fragment, useId, useRef, type CSSProperties, type PointerEvent} from 'react'
import {motion} from 'motion/react'
import {range} from '../../lab/model'
import type {VisualProps} from '../types'
import {Choices, Slider, dataAt, pct} from './Shared'

type Point = {n:number; cycles:number}
type CostData = {cpe:number; base:number; points:Point[]}

export function CostPlot(p:VisualProps) {
  const {base,cpe,points}=dataAt<CostData>(p)
  const gradient=useId().replace(/:/g,'')
  const grid=useRef<HTMLDivElement>(null)
  const dragged=useRef(false)
  const current=points.at(-1)
  const before=points.at(-2)
  const last=64
  // The same y scale is kept while the intercept is dragged.
  const ceiling=last*cpe+64
  const x=(n:number)=>640*n/last
  const y=(t:number)=>204*(1-t/ceiling)
  const end=current??{n:0,cycles:base}
  const deltaN=current&&before?current.n-before.n:0
  const deltaC=current&&before?current.cycles-before.cycles:0
  const drag=(e:PointerEvent<HTMLButtonElement>)=>{
    if(!p.tune||!grid.current||!e.currentTarget.hasPointerCapture(e.pointerId))return
    const box=grid.current.getBoundingClientRect()
    const value=Math.max(0,Math.min(64,Math.round(ceiling*(box.bottom-e.clientY)/box.height)))
    if(value!==base){dragged.current=true;p.tune({base:String(value)})}
  }
  return <div className="pm-cost">
    <div className="pm-head">
      <span>总周期 <b>T(n) = {base} + {p.tune||deltaN?cpe:'CPE'} × n</b></span>
      <Slider p={p} label="固定开销" name="base" min={0} max={64} unit=" 拍"/>
    </div>
    <div className="pm-chart-row">
      <div className="pm-chart" ref={grid}>
        <svg aria-hidden="true" viewBox="0 0 640 204" preserveAspectRatio="none">
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop stopColor="var(--blue)" stopOpacity=".22"/>
              <stop offset="1" stopColor="var(--blue)" stopOpacity=".02"/>
            </linearGradient>
          </defs>
          {range(5).map(i=><path key={i} d={'M0 '+51*i+'h640 M'+160*i+' 0v204'} stroke="var(--pm-line)" fill="none"/>)}
          <motion.path initial={false} animate={{d:'M0 204 V'+y(base)+' L'+x(end.n)+' '+y(end.cycles)+' V204 Z'}}
            fill={'url(#'+gradient+')'}/>
          {p.tune&&<motion.line initial={false} x1={0} x2={640} animate={{y1:y(base),y2:y(base+last*cpe)}}
            className="pm-preview-line"/>}
          <motion.line initial={false} x1={0} x2={640} animate={{y1:y(base),y2:y(base)}}
            stroke="var(--orange)" strokeDasharray="4 6" vectorEffect="non-scaling-stroke"/>
          {before&&<motion.path initial={false} fill="none" stroke="var(--green)" strokeWidth={1.6}
            vectorEffect="non-scaling-stroke"
            animate={{d:'M'+x(before.n)+' '+y(before.cycles)+' H'+x(end.n)+' V'+y(end.cycles)}}/>}
          <motion.line initial={false} x1={0} animate={{x2:x(end.n),y1:y(base),y2:y(end.cycles)}}
            stroke="var(--blue)" strokeWidth={2.7} vectorEffect="non-scaling-stroke"/>
        </svg>
        {range(5).map(i=>{
          const n=i*16
          return <Fragment key={n}>
            <span className="pm-tick-y" style={{bottom:pct(i,4)}}>{ceiling*i/4}</span>
            <button className="pm-tick-x" type="button" style={{left:pct(i,4)}}
              aria-current={n===end.n?'step':undefined} aria-label={'查看 n 等于 '+n+' 的样本'}
              onClick={()=>p.jump(i)}>{n}</button>
          </Fragment>
        })}
        {points.map(({n,cycles},i)=>
          <button key={n} type="button" className="pm-dot" data-handle={!i&&!!p.tune} data-now={n===end.n}
            aria-label={n+' 个元素，'+cycles+' 周期'} title={!i&&p.tune?'上下拖动，调整固定开销':n+' 个元素，'+cycles+' 周期'}
            style={{left:pct(n,last),bottom:pct(cycles,ceiling)}}
            onPointerDown={e=>{
              if(!i&&p.tune){p.pause();dragged.current=false;e.currentTarget.setPointerCapture(e.pointerId)}
            }}
            onPointerMove={!i?drag:undefined}
            onClick={e=>{if(i||!dragged.current||e.detail===0)p.jump(i)}}/>)}
        <span className="pm-x-name">n</span>
      </div>
      <div className="pm-math">
        <div><span>当前样本</span><strong>{end.n} 项 · {end.cycles} 拍</strong></div>
        <div className="pm-slope"><span>斜率 CPE</span><strong>{deltaN?deltaC+' / '+deltaN+' = '+deltaC/deltaN:'等待第 2 个点'}</strong></div>
        <div><span>单点均值 T(n) / n</span><strong>{end.n?Number((end.cycles/end.n).toFixed(3))+' 拍/项':'n = 0，无均值'}</strong></div>
      </div>
    </div>
    <div className="pm-note">
      <span><i className="pm-key pm-warm"/>固定开销</span>
      <span><i className="pm-key pm-blue"/>总周期</span>
      <span><i className="pm-key pm-cool"/>相邻点增量</span>
    </div>
  </div>
}

type LoopData = {width:number; n:number; values:number[]; start:number; end:number; sum:number; groups:number; tail:number}

export function LoopGroups(p:VisualProps) {
  const d=dataAt<LoopData>(p)
  const {values,width,n,start,end,sum,groups,tail}=d
  const chunks=p.frames.map((_,i)=>dataAt<LoopData>(p,i))
  const previousSum=p.index?chunks[p.index-1].sum:0
  const complete=p.index===p.frames.length-1
  // Group buttons are the actual iterations, including the single-element cleanup loop.
  return <div className="pm-unroll">
    <div className="pm-head">
      <span>每轮处理 <b>{width}</b> 项</span>
      <Slider p={p} name="n" label="元素数" min={8} max={16}/>
    </div>
    <div className="pm-groups">
      {chunks.map((chunk,j)=>{
        const size=chunk.end-chunk.start
        if(size<=0)return null
        const rest=size<width
        return <button type="button" key={chunk.start}
          style={{gridColumn:'span '+size,gridTemplateColumns:'repeat('+size+',1fr)'}}
          aria-label={(rest?'尾循环':'主循环')+'，处理下标 '+chunk.start+(size===1?'':' 到 '+(chunk.end-1))}
          aria-current={p.index===j?'step':undefined} data-done={p.index>j} data-tail={rest}
          onClick={()=>p.jump(j)}>
          {range(size).map(i=><span key={i}>
            <small>{chunk.start+i}</small>
            <b>{values[chunk.start+i]}</b>
          </span>)}
        </button>
      })}
    </div>
    <div className="pm-note">
      <span><i className="pm-key pm-blue"/>主循环 <b>{groups}</b> 轮</span>
      <span><i className="pm-key pm-warm"/>尾循环 <b>{tail}</b> 轮</span>
      <span>已处理 <b>{end} / {n}</b></span>
    </div>
    <div className="pm-equation" data-tail={end>start&&end-start<width}>
      <span>{complete?'求和完成':p.index?'本轮求和':'初始累积器'}</span>
      <div>
        {end>start&&<><b>{previousSum}</b>
          {values.slice(start,end).map((v,i)=><Fragment key={start+i}><span>+</span>
            <motion.b initial={p.reduced?false:{opacity:.35,y:-7}} animate={{opacity:1,y:0}}>{v}</motion.b>
          </Fragment>)}<span>=</span></>}
        <strong>{sum}</strong>
      </div>
    </div>
  </div>
}

type Op = {index:number; lane:number; label:string; start:number; end:number; pred?:number}
type Plan = {ops:Op[]; cycle:number; focus:number; latency:number; k:number; n:number; sums?:number[]}
const colors=['var(--blue)','var(--green)','var(--purple)','var(--orange)']

export function Schedule(p:VisualProps) {
  const d=dataAt<Plan>(p)
  const {n,ops,latency,focus}=d
  const plan=dataAt<Plan>(p,p.frames.length-1)
  const accum=p.id==='5.9'
  const laneName=(i:number)=>(accum?'s':'U')+i
  // During predictions, leave future assignments and the finishing time concealed.
  const limit=p.tune?plan.cycle:n*latency
  const unit=[1,2,3,4,6,8,12].find(v=>Math.ceil(limit/v)<=8)??12
  const ticks=range(Math.floor(limit/unit)+1).map(i=>i*unit)
  const current=ops[focus]
  const previous=current?.pred===undefined?null:ops[current.pred]
  const h=accum?28:32
  const rowColor=(op?:Op)=>op?colors[op.lane]:'var(--sub)'
  return <div className="pm-schedule" style={{'--pm-row':h+'px'} as CSSProperties}>
    <div className="pm-head">
      <Choices p={p} name="latency" label="延迟（拍）" items={[1,2,3,4]}/>
      {accum?<div className="pm-sums" aria-label="各累积器的部分和">
        {d.sums?.map((v,i)=><span key={i} style={{color:colors[i]}}>{laneName(i)} <b>{v}</b></span>)}
      </div>:<Choices p={p} name="units" label="功能单元" items={[1,2]}/>}
    </div>
    <div className="pm-gantt" role="group" aria-label="按发射顺序查看各项运算">
      <div className="pm-grid" aria-hidden="true">
        <span className="pm-axis-title">周期</span>
        {ticks.map(i=><i key={i} style={{left:pct(i,limit)}}><span>{i}</span></i>)}
        <svg viewBox={'0 0 1000 '+(n*h)} preserveAspectRatio="none">
          {ops.map(op=>{
            const parent=op.pred===undefined?null:ops[op.pred]
            if(!parent)return null
            const a=parent.end*1000/limit
            const b=op.start*1000/limit
            const top=parent.index*h+h/2
            const bottom=op.index*h+h/2
            const path='M'+a+' '+top+' C'+a+' '+(top+h*.5)+' '+b+' '+(bottom-h*.5)+' '+b+' '+bottom
            const chosen=op.index===focus
            return <g key={op.index} fill="none" strokeLinecap="round" opacity={chosen||focus<0?1:.68}>
              <motion.path vectorEffect="non-scaling-stroke" stroke="var(--scene)" strokeWidth={chosen?4.6:3.2}
                initial={false} animate={{d:path}}/>
              <motion.path vectorEffect="non-scaling-stroke" stroke={rowColor(op)} strokeWidth={chosen?2.3:1.4}
                initial={false} animate={{d:path}}/>
            </g>
          })}
        </svg>
        <div className="pm-cursor" style={{left:pct(d.cycle,limit)}}/>
      </div>
      {range(n).map(i=>{
        const op=ops[i]??(p.tune?plan.ops[i]:undefined)
        const label=plan.ops[i].label
        const live=!!ops[i]
        const text=op?laneName(op.lane)+'，周期 '+op.start+' 发射，'+op.end+' 可用':'尚未发射'
        return <button type="button" key={i} className="pm-operation" data-live={live}
          style={{'--pm-lane':rowColor(op)} as CSSProperties} aria-current={i===focus?'step':undefined}
          aria-label={'运算 '+(i+1)+'，'+label+'，'+text} title={label+' · '+text}
          onClick={()=>p.jump(i+1)}>
          <span>{label}</span><b>{op?laneName(op.lane):'··'}</b>
          <span className="pm-track">
            {op&&<span className="pm-block" style={{left:pct(op.start,limit),width:pct(op.end-op.start,limit)}}>
              {range(latency).map(j=><i key={j}/>)}
            </span>}
          </span>
        </button>
      })}
    </div>
    <div className="pm-note">
      {current?<span>{previous&&<>{previous.label} → </>}<b>{current.label}</b>　发射 <b>{current.start}</b>　可用 <b>{current.end}</b></span>:
        <span>{ops.length?accum?'各路合计 '+d.sums?.reduce((a,b)=>a+b,0):'全部运算已排程':p.tune?'点选运算，查看发射时刻':'尚未发射'}</span>}
      <span>{accum?'主循环':'排程'} <b>{d.cycle}</b> 拍</span>
    </div>
  </div>
}

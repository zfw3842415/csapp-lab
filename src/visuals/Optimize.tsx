import {RangeInput} from '@/components/ui/dial'
import {MotionConfig, motion} from 'motion/react'
import {useRef,useState,type CSSProperties,type PointerEvent} from 'react'
import {range} from '../lab/model'
import type {VisualProps as Props} from './types'
import './Optimize.css'

const read = <T,>(p:Props, i=p.index) => p.frames[i].data as T
const cells = (p:Props, i:number) => p.fig.kind==='trace' ? p.fig.rows[i].cells : []
const pct = (n:number, max:number) => (100*n/max)+'%'
const grid = (n:number) => ({gridTemplateColumns:`repeat(${n},minmax(0,1fr))`})
const colors = ['var(--blue)','var(--orange)','var(--green)']
const tone = (i:number) => ({'--o5-hue':colors[i]} as CSSProperties)
const now = (active:boolean) => active ? 'step' as const : undefined

function Adjust({p,name,label,min,max,value,onValue}:{
  p:Props; name:string; label:string; min:number; max:number; value?:number; onValue?:(v:number)=>void
}) {
  const v=value??Number(p.values[name])
  return <label className="o5-adjust">{label}
    {p.tune&&<RangeInput aria-label={label} value={v} min={min} max={max}
      onChange={e=>onValue?onValue(+e.target.value):p.tune?.({[name]:e.target.value})}/>}
    <b>{v}</b>
  </label>
}

type AliasData={p:number; q:number; saved:number|null; actual:number|null; same:boolean}
function Aliases(p:Props){
  const d=read<AliasData>(p)
  const [hover,setHover]=useState<boolean|null>(null)
  const moved=useRef(false)
  const anchor=useRef(0)
  const x=(hover??d.same)?106:306
  const drag=(e:PointerEvent<HTMLButtonElement>)=>{
    if(!p.tune||!e.currentTarget.hasPointerCapture(e.pointerId)||(!moved.current&&Math.abs(e.clientX-anchor.current)<6))return
    const r=e.currentTarget.parentElement!.getBoundingClientRect()
    moved.current=true
    setHover(e.clientX<r.left+r.width/2)
  }
  const slots=[['保存 t',d.saved,1],['重读 *p',d.actual,3],['复用 t',p.index>=3?d.saved:null,4]] as const
  return <>
    <div className="o5-head">
      <Adjust p={p} name="seed" label="A 初值" min={1} max={20}/>
      <Adjust p={p} name="delta" label="写入增量" min={1} max={9}/>
    </div>
    <div className="o5-alias">
      <button type="button" onClick={()=>p.jump(1)} aria-current={now(p.index===1)}>读取 <b>*p</b></button>
      <button type="button" aria-current={now(p.index===2)} data-drag={!!p.tune}
        onPointerDown={e=>{
          moved.current=false
          if(!p.tune||!e.isPrimary||e.button!==0)return
          anchor.current=e.clientX
          p.pause()
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={drag}
        onPointerUp={e=>{
          if(!p.tune||!e.currentTarget.hasPointerCapture(e.pointerId))return
          e.currentTarget.releasePointerCapture(e.pointerId)
          const r=e.currentTarget.parentElement!.getBoundingClientRect()
          if(moved.current)p.tune?.({mode:e.clientX<r.left+r.width/2?'同址':'分离'})
          setHover(null)
        }}
        onLostPointerCapture={()=>setHover(null)}
        onClick={e=>{if(!e.detail||!moved.current)p.jump(2)}}>写入 <b>*q</b></button>
      <svg viewBox="0 0 400 66" preserveAspectRatio="none" aria-hidden="true">
        <path d="M100 2 C100 30 94 36 94 59" stroke="var(--blue)"/>
        <path d="M89 54L94 62L99 54" stroke="var(--blue)"/>
        <motion.path initial={false} animate={{d:`M300 2 C300 33 ${x} 33 ${x} 59`}} stroke="var(--orange)"/>
        <motion.path initial={false} animate={{d:`M${x-5} 54L${x} 62L${x+5} 54`}} stroke="var(--orange)"/>
      </svg>
      {[true,false].map((same,i)=><button key={i} type="button" disabled={!p.tune} aria-pressed={same===d.same}
        data-over={hover===same} onClick={()=>p.tune?.({mode:same?'同址':'分离'})}>
        <span>{same?'A':'B'}</span><b>{same?d.p:d.same?'—':d.q}</b>
      </button>)}
    </div>
    <div className="o5-reads">
      {slots.map(([label,value,step])=><button type="button" key={label} onClick={()=>p.jump(step)} aria-current={now(p.index===step)}>
        {label}<b>{value??'—'}</b>
      </button>)}
    </div>
    <div className="o5-foot">
      <span>{d.same?'p 和 q 指向 A':'p 指向 A，q 指向 B'}</span>
      {p.tune&&<span>拖动 *q 或点选 A、B</span>}
    </div>
  </>
}

type FoldData={acc:number|null; count:number; xs:number[]; done:boolean; ys:number[]; reads:number; writes:number}
function Fold(p:Props){
  const d=read<FoldData>(p)
  const prefix=p.id==='5.13'
  const a=prefix?cells(p,0).map(Number):d.xs
  const n=prefix?d.ys.length:d.count
  const peak=Math.max(1,...a.map(Math.abs))
  const focus=Math.max(0,n-1), offset=prefix?1:2
  const active=p.index>=offset&&p.index<offset+a.length
  const prev=read<FoldData>(p,Math.max(0,p.index-1)).acc
  const op=p.values.mode==='求积'?'×':'+'
  const limit=prefix?99:9
  const grip=useRef({y:0,v:0,slope:0})
  const edit=(at:number,value:number)=>{
    if(value!==a[at])p.tune?.({source:a.map((v,i)=>i===at?value:v).join(' ')})
  }
  return <>
    <div className="o5-head">
      <span>{prefix?'前缀和':p.values.mode} · 已处理 <b>{n} / {a.length}</b></span>
      {p.tune&&!!a.length&&<span>点选或上下拖动柱形</span>}
      {!!a.length&&<Adjust p={p} name="source" label={`a[${focus}]`} min={-limit} max={limit}
        value={a[focus]} onValue={x=>edit(focus,x)}/>}
    </div>
    {a.length?<div className="o5-fold" style={grid(a.length)}>
      {a.map((x,i)=><button key={i} type="button" onClick={()=>p.jump(i+offset)} aria-current={now(active&&focus===i)}
        aria-label={`处理 a[${i}]，值为 ${x}`} data-done={i<n} data-neg={x<0}>
        <span>{i}</span>
        <span className="o5-stick">
          <i data-drag={!!p.tune} style={{height:pct(Math.abs(x),2*peak),bottom:x<0?'auto':'50%',top:x<0?'50%':'auto'}}
            onPointerDown={e=>{
              if(!p.tune||!e.isPrimary||e.button!==0)return
              const h=e.currentTarget.parentElement!.getBoundingClientRect().height
              grip.current={y:e.clientY,v:x,slope:2*peak/h}
              e.currentTarget.setPointerCapture(e.pointerId)
              p.jump(i+offset)
            }}
            onPointerMove={e=>{
              if(!e.currentTarget.hasPointerCapture(e.pointerId))return
              const {y,v,slope}=grip.current
              edit(i,Math.max(-limit,Math.min(limit,Math.round(v+(y-e.clientY)*slope))))
            }}/>
        </span>
        <b>{x}</b>
        {prefix&&<strong>{d.ys[i]??'·'}</strong>}
      </button>)}
    </div>:<div className="o5-empty">空向量
      {p.tune&&<button type="button" onClick={()=>p.change({...p.values,source:'2 3 4'})}>放入 2、3、4</button>}
    </div>}
    <div className="o5-foot">
      <span>{prefix?`输出回读 ${d.reads} 次 · 写 ${d.writes} 次`:d.done?'最终输出':d.acc===null?'尚未设置初值':n?'累积值':'单位元'}</span>
      <span className="o5-eq">{active&&<>{prev} {op} {a[focus]<0?`(${a[focus]})`:a[focus]} = </>}<b>{d.acc??'—'}</b></span>
    </div>
  </>
}

type ScanData={i:number; calls:number; bytes:number; chars:string[]}
function Scan(p:Props){
  const d=read<ScanData>(p)
  const chars=[...d.chars,'\\0']
  const warm=p.values.mode==='循环之前'
  const size=chars.length
  const layout={gridTemplateColumns:`49px repeat(${size},minmax(0,1fr)) 37px`}
  return <>
    <div className="o5-head">
      <span>逐字节求长 · 每格 <b>1 B</b></span>
      <Adjust p={p} name="n" label="字符数" min={2} max={6}/>
    </div>
    <div className="o5-scan">
      <div style={layout}><span>字节</span>{chars.map((c,j)=><b key={j}>{c}</b>)}<span>累计</span></div>
      {range(p.frames.length-2).map(i=>{
        const s=read<ScanData>(p,i+1), done=i<p.index
        const scan=s.calls>read<ScanData>(p,i).calls
        const title=s.i<0?'预取':s.i===size-1?'退出':`i = ${s.i}`
        return <button type="button" key={i} style={layout} aria-current={now(p.index===i+1)} onClick={()=>p.jump(i+1)}
          aria-label={`${title}${done?'，累计 '+s.bytes+' 字节':''}`}>
          <span>{title}</span>
          {scan?chars.map((_,j)=><i key={j} data-lit={done} style={{transitionDelay:done&&!p.reduced?j*.027/p.speed+'s':'0s'}}/>):
            <span className="o5-reuse" style={{gridColumn:`span ${size}`}}>{done?'复用长度':'·'}</span>}
          <b>{done?s.bytes:'·'}</b>
        </button>
      })}
    </div>
    <div className="o5-foot">
      <span>{warm?'循环前':'逐轮'}求长 <b>{d.calls}</b> 次</span>
      <span className="o5-eq">{d.calls} × {size} = <b>{d.bytes} B</b></span>
    </div>
  </>
}

type AccessData={i:number; accessCalls:number; checks:number; sum:number; limit:number}
function Access(p:Props){
  const d=read<AccessData>(p)
  const m=+p.values.m, values=cells(p,0)
  const steps=p.frames.map((_,i)=>read<AccessData>(p,i))
  const reads=steps.slice(0,p.index+1).filter(s=>s.i>=0&&s.i<d.limit).length
  const layers=[['函数调用',d.accessCalls],['额外检查',d.checks],['实际读取',reads]] as const
  return <>
    <div className="o5-head">
      <span>数组长度 <b>{values.length}</b></span>
      <Adjust p={p} name="m" label="请求项数" min={2} max={6}/>
    </div>
    <div className="o5-memory" style={grid(Math.max(values.length,m))}>
      {range(Math.max(values.length,m)).map(i=>{
        const step=steps.findIndex(s=>s.i===i)
        return <button type="button" key={i} disabled={step<0} data-out={i>=values.length} data-off={i>=m}
          aria-current={now(d.i===i)} onClick={()=>p.jump(step)} aria-label={`下标 ${i}，${values[i]?'值 '+values[i]:'越界'}`}>
          <small>a[{i}]</small><b>{values[i]??'×'}</b>
        </button>
      })}
    </div>
    <div className="o5-counts">
      {layers.map(([label,count],i)=><div key={label} style={tone(i)}>
        <span>{label}</span><span style={grid(m)}>{range(m).map(j=><i key={j} data-lit={j<count}/>)}</span><b>{count}</b>
      </div>)}
    </div>
    <div className="o5-foot">
      <span>{d.i>=values.length?'检查失败，停止访问':`已读取 ${reads} 项`}</span><span>部分和 <b>{d.sum}</b></span>
    </div>
  </>
}

type PairData={i:number; early:number[]; late:number[]; direct:number; acc:number; stores:number; lateStores:number; slot:number}
function Writeback(p:Props){
  const d=read<PairData>(p)
  const before=read<PairData>(p,Math.max(0,p.index-1))
  const reading=p.index>=2&&p.index<p.frames.length-1
  const slots=[0,1,2,3,-1]
  const paths=[['逐轮写',d.early,d.direct,d.stores],['末尾写',d.late,d.acc,d.lateStores]] as const
  return <>
    <div className="o5-head"><span>输出 <b>{d.slot<0?'独立':`指向 a[${d.slot}]`}</b></span>
      <Adjust p={p} name="seed" label="首项初值" min={1} max={3}/>
    </div>
    <div className="o5-bank">
      <div><span>输出位置</span>
        {slots.map(j=>{
          const mode=j<0?'独立':j===0?'指向首项':j===3?'指向末项':''
          return <button type="button" key={j} disabled={!mode||!p.tune} aria-pressed={j===d.slot}
            aria-label={`输出目标 ${j<0?'独立':'a['+j+']'}`} onClick={()=>p.tune?.({mode})}>{j<0?'独立':`a[${j}]`}</button>
        })}
      </div>
      {paths.map(([label,xs,acc,stores],k)=><div key={label} style={tone(k+1)}>
        <span>{label}</span>
        {slots.map(j=><button type="button" key={j} className="o5-box" data-target={j===d.slot}
          aria-label={`${label}，${j<0?'独立输出':'a['+j+']'}，${j>=0?xs[j]:d.slot<0&&stores?acc:'空'}`}
          aria-current={now(j===d.i&&reading)} onClick={()=>p.jump(j<0?p.frames.length-1:j+2)}>
          <b key={j>=0?xs[j]:stores}>{j>=0?xs[j]:d.slot<0&&stores?acc:'—'}</b>
        </button>)}
      </div>)}
    </div>
    <div className="o5-counts">
      {paths.map(([label,,acc,n],i)=><div key={label} style={tone(i+1)}>
        <span>{i?'局部':'逐轮'} <b>{d.stores?acc:'—'}</b></span>
        <span style={grid(5)}>{range(5).map(j=><i key={j} data-lit={j<n}/>)}</span><b>写 {n} 次</b>
      </div>)}
    </div>
    <div className="o5-foot">
      {reading?<span>本轮读入 <b>{before.early[d.i]}</b> 与 <b>{before.late[d.i]}</b></span>:<span>实线框标出输出位置</span>}
      {d.lateStores?<b>{d.direct===d.acc?'结果相同':'结果不同'}</b>:p.tune?<span>点首项、末项或独立切换</span>:null}
    </div>
  </>
}

type LimitData={stage:string;dependency:number;execution:number;memory:number;floor:number;limits:string[]}
function Bounds(p:Props){
  const d=read<LimitData>(p), scale=+p.values.latency
  const kinds=['依赖','发射','供数']
  const numbers=(f:LimitData)=>[f.dependency,f.execution,f.memory]
  return <>
    <div className="o5-head">
      <span>供数 <b>{p.values.mode}</b> 项/拍</span>
      <Adjust p={p} name="latency" label="延迟" min={1} max={5}/>
      <Adjust p={p} name="units" label="每拍发射上限" min={1} max={2}/>
    </div>
    <div className="o5-bounds">
      <div><span>方式</span><span><span>0</span><span>{scale} 周期/元素</span></span><span>下界</span></div>
      {p.frames.map((_,i)=>{
        const f=read<LimitData>(p,i)
        const visible=i<=p.index
        return <button type="button" onClick={()=>p.jump(i)} key={f.stage} aria-current={now(i===p.index)}>
          <span>{f.stage}</span>
          <span>
            {numbers(f).map((value,j)=><i key={j} style={{...tone(j),width:visible||p.tune?pct(value,scale):0,opacity:visible?1:.13}}
              title={visible?`${kinds[j]} ${value}`:undefined}/>)}
          </span>
          <b>{visible?f.floor:'·'}</b>
        </button>
      })}
    </div>
    <div className="o5-foot">
      {kinds.map((name,i)=><span key={name} style={tone(i)} className="o5-key">{name} <b>{numbers(d)[i]}</b></span>)}
      <span>受 <b>{d.limits.join('、')}</b> 限制</span>
    </div>
  </>
}

type GuessData={outcomes:number[];predictions:number[];misses:number;state:number;extra:number}
function Branch(p:Props){
  const {outcomes,predictions,misses,state,extra}=read<GuessData>(p)
  const text=(x:number)=>x?'跳转':'不跳'
  const path=(a:number[])=>a.map((v,i)=>`${i?'L':'M'}${50+100*i} ${v?20:80}`).join(' ')
  return <>
    <div className="o5-head">
      <span>状态位 <b>{state}</b> · 下次猜<b>{text(state)}</b></span>
      <Adjust p={p} name="penalty" label="错误代价（拍）" min={1} max={16}/>
    </div>
    <div className="o5-wave">
      <div><span>跳转</span><span>不跳</span></div>
      <div style={grid(outcomes.length)}>
        <svg viewBox="0 0 600 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 20H600 M0 80H600" stroke="var(--o5-line)"/>
          <path d={path(outcomes)} stroke="var(--blue)"/>
          {predictions.length>1&&<path d={path(predictions)} stroke="var(--purple)" strokeDasharray="5 4"/>}
        </svg>
        {outcomes.map((v,i)=>{
          const g=predictions[i], known=g!==undefined, miss=known&&v!==g
          return <button type="button" key={i} onClick={()=>p.jump(i+1)} aria-current={now(i===p.index-1)} data-miss={miss}
            aria-label={`第 ${i+1} 次，实际${text(v)}${known?'，预测'+text(g):''}`}>
            <span>{i+1}</span>
            <i style={{top:v?'20%':'80%'}}/>
            {known&&<b style={{top:g?'20%':'80%'}}/>}
            {miss&&<em>×</em>}
            <strong>{!known?'·':miss?'+'+p.values.penalty:'✓'}</strong>
          </button>
        })}
      </div>
    </div>
    <div className="o5-foot">
      <span className="o5-key">实际</span><span className="o5-key o5-ring">预测</span>
      <span className="o5-eq">错 {misses} 次 · <b>+{extra} 拍</b></span>
    </div>
  </>
}

type LoadData={order:number[];starts:number[];ends:number[];cycles:number}
function Requests(p:Props) {
  const {order,starts,ends,cycles}=read<LoadData>(p)
  const full=read<LoadData>(p,p.frames.length-1)
  const linked=p.values.mode==='追指针', next=cells(p,1)
  const span=next.length*+p.values.latency
  const current=p.index>0 && p.index<=next.length ? order.at(-1) : -1
  return <>
    <div className="o5-head">
      <Adjust p={p} name="latency" label="加载延迟（拍）" min={2} max={6}/>
      <Adjust p={p} name="ports" label="每拍加载上限" min={1} max={2}/>
    </div>
    <div className="o5-slots">
      <svg viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
        {order.slice(1).map((to,i)=>{
          const x=50+100*order[i], y=50+100*to
          const h=60-12-Math.abs(to-order[i])*11
          return <g key={i} style={{color:to===current?'var(--blue)':'var(--edge)'}}>
            <motion.path initial={p.reduced?false:{pathLength:0}} animate={{pathLength:1}} d={`M${x} 59 C${x} ${h} ${y} ${h} ${y} 54`}
              fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" strokeWidth={to===current?2:1.3}/>
            <path d={`M${y-6} 52h12l-6 8Z`} fill="currentColor"/>
          </g>
        })}
      </svg>
      <div style={grid(next.length)}>
        {next.map((v,i)=>{
          const at=order.indexOf(i)
          return <button type="button" key={i} aria-current={now(current===i)} data-seen={at>=0}
            aria-label={`槽位 ${i}，存放${v}，查看加载步骤`}
            onClick={()=>p.jump(p.frames.findIndex(f=>(f.data as LoadData).order.includes(i)))}>
            <span>#{i}</span><b>{linked&&v!=='空'?'→':''}{v}</b>
          </button>
        })}
      </div>
    </div>
    <div className="o5-requests">
      {range(next.length).map(i=>{
        const visible=i<order.length
        return <button type="button" key={i} aria-current={now(i+1===p.index)} onClick={()=>p.jump(i+1)}
          aria-label={visible?`槽位 ${order[i]}，周期 ${starts[i]} 发起，周期 ${ends[i]} 可用`:`第 ${i+1} 次加载`}>
          <span>{visible?'#'+order[i]:'·'}</span>
          <span>{p.tune&&<i className="o5-ghost" style={{left:pct(full.starts[i],span),width:pct(full.ends[i]-full.starts[i],span)}}/>}
            <i style={{left:pct(starts[i]??(p.tune?full.starts[i]:0),span),width:visible?pct(ends[i]-starts[i],span):0}}/></span>
          <b>{visible?`${starts[i]} → ${ends[i]}`:'—'}</b>
        </button>
      })}
      <div className="o5-scale"><span>拍</span><span>{range(7).map(i=><span key={i}>{i*+p.values.latency}</span>)}</span><span>发起 → 可用</span></div>
    </div>
    <div className="o5-foot">
      <span>{linked?'按存放值找下一项':'按地址号递增'} · 轴长 {span} 拍</span>
      <span>已排 <b>{cycles} 拍</b></span>
    </div>
  </>
}

type TimeData={times:number[];total:number|null;speedup:number|null;hottest:string|null}
function Profile(p:Props) {
  const rows=p.fig.kind==='table'?p.fig.data:[]
  const d=read<TimeData>(p)
  const base=read<TimeData>(p,1).times
  const sum=(xs:number[])=>xs.reduce((a,b)=>a+b,0)
  const full=sum(base), live=p.index>=2
  const shares=p.index?base:rows.map(r=>+r[1])
  const path=(i:number)=>{
    const x=sum(base.slice(0,i)), y=sum(d.times.slice(0,i))
    const a=x+base[i], b=y+(d.times[i]??base[i])
    return `M${x} 0 H${a} C${a} 36 ${b} 36 ${b} 72 H${y} C${y} 36 ${x} 36 ${x} 0 Z`
  }
  const strip=(xs:number[],caption:string)=><div className="o5-strip" role="group" aria-label={caption}>
    {xs.map((v,i)=><button type="button" key={i} disabled={!p.tune}
      aria-label={`${caption}${rows[i][0]} ${v} 毫秒`} aria-pressed={p.values.mode===rows[i][0]}
      style={{...tone(i),width:pct(v,full)}} onClick={()=>p.tune?.({mode:rows[i][0]})}/>)}
  </div>
  return <>
    <div className="o5-head">
      <span>只加速 <b>{p.values.mode}</b></span>
      <Adjust p={p} name="factor" label="提速倍数" min={2} max={6}/>
    </div>
    <div className="o5-profile">
      <div><span>阶段</span><span>次数</span><span>原μs/次</span><span>原 ms</span><span>新 ms</span></div>
      {rows.map((row,i)=><button type="button" key={row[0]} disabled={!p.tune} style={tone(i)}
        aria-pressed={row[0]===p.values.mode} onClick={()=>p.tune?.({mode:row[0]})}>
        <span className="o5-key">{row[0]}</span>{row.slice(1).map((v,j)=><span key={j} data-hot={j===3&&!!d.hottest&&d.times[i]===Math.max(...d.times)}>{v}</span>)}
      </button>)}
    </div>
    {live?<div className="o5-ribbon">
      <span>原</span>{strip(base,'原耗时')}
      <svg viewBox={`0 0 ${full} 72`} preserveAspectRatio="none" aria-hidden="true">
        {base.map((_,i)=><motion.path key={i} animate={{d:path(i)}} initial={false} fill={colors[i]}/>)}
      </svg>
      <span>新</span>{strip(d.times,'新耗时')}
    </div>:<div className="o5-shares">
      {rows.map(([name],i)=>{
        const percent=100*shares[i]/sum(shares)
        return <button type="button" key={name} style={tone(i)} disabled={!p.tune}
          onClick={()=>p.tune?.({mode:name})}>
          {name}<span><i style={{width:percent+'%'}}/></span>
          <b>{percent<.01?'< 0.01':+percent.toFixed(2)}%</b>
        </button>
      })}
    </div>}
    <div className="o5-foot">
      <span>{p.index?`原耗时 ${full} ms`:'调用次数 × 单次自耗时'}</span>
      {d.total!==null?<><span>现耗时 <b>{d.total} ms</b></span><b>{d.speedup?.toFixed(2)} 倍</b></>:<span>{live?'下方斜纹为节省时间':p.index?'原耗时占比':'调用次数占比'}</span>}
    </div>
  </>
}

const panels:Record<string,(p:Props)=>React.JSX.Element>={
  '5.1':Aliases, '5.3':Fold, '5.4':Scan, '5.5':Access, '5.6':Writeback, '5.10':Bounds,
  '5.11':Branch, '5.12':Requests, '5.13':Fold, '5.14':Profile
}

export default function Optimize(p:Props){
  const Panel=panels[p.id]
  if(!Panel||!p.frames[p.index]?.data)return <>{p.fallback}</>
  const duration=p.reduced?0:.4/Math.max(.75,p.speed)
  return <MotionConfig transition={{duration,ease:[.22,.75,.2,1]}} reducedMotion={p.reduced?'always':'user'}>
    <div className="o5" data-still={p.reduced} style={{'--o5-d':duration+'s'} as CSSProperties}>
      <div className="o5-view"><Panel {...p}/></div>
    </div>
  </MotionConfig>
}

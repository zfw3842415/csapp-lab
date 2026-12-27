import {ArrowLeftRight, Repeat2} from 'lucide-react'
import {animate, motion} from 'motion/react'
import {useLayoutEffect, useRef} from 'react'
import type {Plate} from '../Systems'

interface LinkData {
  base:number
  call:number
  S:number
  P:number
  A:number
  next:number
  delta:number
  bytes:string[]
  patched:boolean
}

const hex = (n:number) => '0x'+n.toString(16)
const signed = (n:number) => (n < 0 ? '−' : '+')+Math.abs(n)

// Follow the actual SVG track. Crossing a right-angle switch must not cut
// through the diagram, and going back a step should retrace the same path.
function Pulse({path, color, speed, reverse=false, delay=0}:
  {path:string; color:string; speed:number; reverse?:boolean; delay?:number}) {
  const rail = useRef<SVGPathElement>(null)
  const bead = useRef<SVGCircleElement>(null)
  useLayoutEffect(()=>{
    const guide = rail.current!, ball = bead.current!
    const length = guide.getTotalLength()
    ball.setAttribute('opacity','0')
    const movement = animate(0,1,{
      duration:.65/Math.sqrt(speed), delay:delay/Math.sqrt(speed), ease:'easeInOut',
      onUpdate(t) {
        const pos = guide.getPointAtLength(length*(reverse?1-t:t))
        ball.setAttribute('cx',String(pos.x))
        ball.setAttribute('cy',String(pos.y))
        ball.setAttribute('opacity',String(Math.min(1,t*14,(1-t)*14)))
      }
    })
    return ()=>movement.stop()
  },[path,reverse,speed,delay])
  return <g><path ref={rail} d={path} fill="none"/>
    <circle ref={bead} r={5} opacity="0" stroke="var(--paper)" strokeWidth="1.5" fill={color}/>
  </g>
}

export function Relocation(p:Plate) {
  const d = p.frames[p.index].data as unknown as LinkData
  const w = p.width, i = p.index, middle = w/2
  const step = (w-36)/64
  const n = (d.S-d.call)/16
  const target = middle + n*step
  const next = middle + 5*step/16
  const label = Math.max(41, Math.min(w-41,target))
  const path = `M${next},66 C${next},22 ${target},22 ${target},57`
  const showPath = i>=2
  const baseLabel = <span className="syx-mono">.text <b>{hex(d.base)}</b></span>
  const moveTarget = (value:number) => {
    // The executable never places its callee on top of the call instruction.
    const pos = value || (n<0 ? 1 : -1)
    p.tune?.({mode:pos>0 ? '向前调用' : '向后调用', n:String(Math.abs(pos))})
  }
  return <div className="syx-link">
    <div className="syx-line">
      {p.tune ? <button type="button" className="syx-rebase" aria-label={'平移整个节，当前基址 '+hex(d.base)}
        title="切换 .text 基址，比较位移" onClick={()=>p.tune?.({base:d.base===0x4000?'0x6000':'0x4000'})}>
        {baseLabel}<Repeat2 size={16}/></button> : baseLabel}
      {p.tune && <span className="syx-tip"><ArrowLeftRight size={15}/>拖动 S · 每格 16 B</span>}
    </div>
    <div className="syx-ruler">
      <svg width="100%" height="134" viewBox={`0 0 ${w} 134`} aria-hidden="true">
        <path d={`M${middle-2},88 L0,134 H${w} L${next+2},88 Z`} fill="var(--syx-beam)"/>
        <path d={`M${middle-2},88 L0,134 M${next+2},88 L${w},134`} stroke="var(--syx-wire)" strokeWidth="1"/>
        <rect x={6} width={w-12} y={64} height={24} rx={5} fill="var(--syx-metal)" stroke="var(--syx-wire)"/>
        {Array.from({length:65},(_,j) =>
          <path key={j} d={`M${18+j*step},87 v-${j%8===0 ? 19 : j%4===0 ? 12 : 6}`}
            stroke={j%8===0?'var(--sub)':'var(--edge)'} strokeWidth={j%8===0?1.5:1}/>)}
        <rect x={middle-1} y={62} width={Math.max(3,next-middle+1)} height={28} rx={1.5} fill="var(--blue)"/>
        <path d={`M${middle},91 V103`} stroke="var(--blue)" strokeWidth="2"/>
        <text x={middle} y={120} textAnchor="middle" className="syx-svg-mono" fill="var(--blue)">call {hex(d.call)}</text>
        <motion.path d={path} fill="none" stroke={i===4?'var(--green)':'var(--blue)'} strokeWidth={2}
          strokeLinecap="round" initial={false} animate={{pathLength:showPath?1:0,opacity:showPath?1:0}}/>
        {!p.reduced && (i===4 && p.previous!==i || i===3 && p.previous===4) &&
          <Pulse path={path} color="var(--green)" speed={p.speed} reverse={i===3}/>}
        <g transform={`translate(${target} 0)`}>
          <path d="M0,59 V87" stroke="var(--green)" strokeWidth="2.5"/>
          <path d="M-9 53 Q-11 49 -7 49 H7 Q11 49 9 53 L2 62 Q0 64 -2 62 Z" fill="var(--green)"/>
          <circle cx={0} cy={53.5} r={2.2} fill="var(--paper)"/>
        </g>
        <text x={label} y={20} textAnchor="middle" fill="var(--green)" className="syx-svg-mono">S {hex(d.S)}</text>
      </svg>
      {p.tune && <input type="range" className="syx-drag" min={-32} max={32} value={n}
        aria-label="目标符号相对 call 的位置，每格 16 字节"
        aria-valuetext={hex(d.S)+'，相对 call '+signed(n*16)+' 字节'}
        onChange={e=>moveTarget(e.currentTarget.valueAsNumber)}/>}
    </div>
    <div className="syx-bytes" role="group" aria-label="call 指令的五个字节，点击查看相应步骤">
      {d.bytes.map((byte,k) => {
        const patched = i>=3 && d.patched
        const value = k===0 || patched ? byte : '00'
        const mark = k===0 ? 'call' : k===1 ? 'P' : 'P+'+(k-1)
        return <button type="button" key={k} data-set={k===0?'op':patched?'done':i===1?'focus':'empty'}
          onClick={()=>p.jump(k===0?0:k===1?1:3)}
          aria-label={mark+'，'+hex(d.call+k)+'，字节 '+value+'，'+(k===0?'查看布局':k===1?'查看重定位条目':'查看写回')}>
          <small>{mark}</small>
          <motion.b key={String(patched && k>0)} initial={patched && k && !p.reduced ? {y:-13,opacity:0} : false}
            animate={{y:0,opacity:1}} transition={{duration:p.reduced?0:.29/Math.sqrt(p.speed),delay:p.reduced?0:.055*k}}>
            {value.toUpperCase()}
          </motion.b>
        </button>
      })}
    </div>
    <div className="syx-line syx-bytenote">
      <span>操作码</span>
      <span>{d.patched?'小端序 · 低字节在前':i===0?'预留 4 字节':`P = ${hex(d.P)} · A = ${signed(d.A)}`}</span>
    </div>
    <div className="syx-eq">
      {i===0 ? <><b>PC32</b><span>下一条指令 <strong className="syx-mono">{hex(d.next)}</strong></span></> :
        i===1 ? <><span>有符号位移</span><b className="syx-mono">S + A − P</b></> :
        i===4 ? <><span>落点</span><b className="syx-mono">{hex(d.next)} {signed(d.delta)} = {hex(d.S)}</b></> :
        <><span className="syx-mono">S + A − P</span><b className="syx-mono">{signed(d.delta)} B</b></>}
    </div>
  </div>
}

interface Pic {
  next:number
  slot:number
  content:number|null
  target:number
  distance:number
  calls:number
  lookups:number
}

export function Binding(p:Plate) {
  const d = p.frames[p.index].data as unknown as Pic
  const {base,lib} = p.values
  const w = p.width, i = p.index
  const left = w*.14, pivot = w*.43, right = w*.84
  const y = 134, high = 58, low = 203
  const radius = Math.min(24,.071*w)
  const waiting = d.content===null
  const bound = d.content===d.target
  const address = p.tune || i>0 ? hex(d.slot) : '?'
  const resolvedAt = p.frames.findIndex(frame=>frame.data?.lookups===1)
  const writing = i===resolvedAt
  const forward = i>=p.previous
  const event = forward ? i : p.previous
  const moving = !p.reduced && i!==p.previous
  const direct = `M${pivot},${y} L${right},${low}`
  const lookup = `M${pivot},${y} L${right},${high}`
  const entry = `M${left},${y} H${pivot}`
  const dispatch = `M${right},${high} C${w*.997},${high} ${w*.997},${low} ${right},${low}`
  const arm = Math.min(49,w*.11)
  const angle = waiting ? 0 : Math.atan2((bound?low:high)-y,right-pivot)*180/Math.PI
  const target = event===2 ? entry+(resolvedAt===3?` L${right},${high}`:'') :
    event===3 ? resolvedAt===3?dispatch:direct :
      event===4 ? entry+` L${right},${low}` : ''
  const led = waiting?'var(--edge)':bound?'var(--green)':'var(--orange)'
  const slotWidth = Math.min(w*.41,158)
  const write = `M${right-radius},${high} L${pivot+slotWidth/2},49`
  const config = (value:string, title:string, action:()=>void) => p.tune
    ? <button type="button" className="syx-rebase" onClick={action} aria-label={title+'，点击切换，当前 '+value}>
      {value} <Repeat2 size={16}/></button> : <b>{value}</b>
  return <div className="syx-binding">
    <div className="syx-line">
      <span>主模块 {config(base,'主模块基址',()=>p.tune?.({base:base==='0x4000'?'0x6000':'0x4000'}))}</span>
      <span>函数来自 {config(lib,'函数来源',()=>p.tune?.({lib:lib==='库甲'?'库乙':'库甲'}))}</span>
    </div>
    <div className="syx-switch">
      <svg width="100%" height={254} viewBox={`0 0 ${w} 254`} role="img"
        aria-label={`解析 ${d.lookups} 次，到达 tone ${d.calls} 次。`}>
        <g fill="none" strokeLinecap="round">
          <path d={entry} stroke={i>=2?'var(--blue)':'var(--syx-wire)'} strokeWidth={4}/>
          <path d={lookup} stroke={!waiting && !bound?'var(--orange)':'var(--syx-wire)'} strokeWidth={3.5}/>
          <path d={direct} stroke={bound?'var(--green)':'var(--syx-wire)'} strokeWidth={3.5}/>
          <path d={dispatch} stroke={writing && i===3?'var(--orange)':'var(--syx-wire)'} strokeWidth={2}
            strokeDasharray="4 6"/>
          {writing && <>
            <path d={write} stroke="var(--orange)" strokeWidth="2" strokeDasharray="3 5"/>
            <path d={`M${pivot+slotWidth/2+7},46 l-6 3 5 5`} stroke="var(--orange)" strokeWidth="2"/>
          </>}
          <path d={`M${pivot},74 V${y-15} m-4 -5 4 5 4 -5`} stroke={led} strokeWidth={2}/>
        </g>
        <g fill="var(--sub)" textAnchor="middle">
          <text x={left} y={95} className="syx-svg-mono">tone@plt</text>
          <text x={left} y={175} className="syx-svg-mono">RIP</text>
          <text x={left} y={193} className="syx-svg-mono">{hex(d.next)}</text>
          {writing && <text x={(pivot+slotWidth/2+right-radius)/2} y={40} fill="var(--orange)">写回</text>}
          <text x={pivot+22} y={98}>{i===2||i===4?'读槽':'槽值'}</text>
          <text x={right} y={21}>解析次数</text>
          <text x={right} y={163}>到达次数</text>
          <text x={right} y={245} className="syx-svg-mono" fill="var(--green)">
            {bound?hex(d.target):'tone'}
          </text>
        </g>
        <circle cx={left} cy={y} r={radius} fill="var(--paper)" stroke="var(--blue)" strokeWidth={2}/>
        <path d={`M${left-5},${y-8} l13 8 -13 8 Z`} fill="var(--blue)"/>
        <g transform={`translate(${pivot},${y})`}>
          <motion.g initial={false} style={{transformOrigin:'0px 0px'}} animate={{rotate:angle}}>
            <path d={`M0,0 H${arm}`} stroke={led} strokeWidth={9} strokeLinecap="round"/>
            <circle cx={arm} r="2.5" fill="var(--paper)"/>
          </motion.g>
          <circle r={10} fill="var(--paper)" stroke={led} strokeWidth={3}/>
          <circle r={4} fill={led}/>
        </g>
        {([high,low] as const).map((py,k)=>{
          const n = k?d.calls:d.lookups, tone = k?'var(--green)':'var(--orange)'
          return <g key={py} transform={`translate(${right},${py})`}>
            <circle r={radius+3} fill="var(--paper)" stroke="var(--syx-wire)" strokeWidth="1"/>
            <circle r={radius} fill={n ? k?'var(--syx-mint)':'var(--syx-honey)' : 'var(--paper)'} stroke={tone} strokeWidth="2.5"/>
            <text className="syx-wheel" fill={tone} y={1}>{n}</text>
          </g>
        })}
        {moving && event===resolvedAt && <Pulse path={write} color="var(--orange)" speed={p.speed} reverse={!forward}/>}
        {moving && !!target && <Pulse key={event} path={target} color="var(--blue)" speed={p.speed}
          delay={event===3 && resolvedAt===3 && forward ? .28 : 0} reverse={!forward}/>}
      </svg>
      <div className="syx-slot" style={{left:pivot,width:slotWidth}}>
        <span className="syx-mono">GOT {address}</span>
        <motion.b className="syx-mono" style={{color:waiting?'var(--sub)':led}} key={d.content}
          initial={p.reduced?false:{opacity:.15,y:-8}} animate={{opacity:1,y:0}}>
          {d.content===null ? '未装入' : '值 '+hex(d.content)}
        </motion.b>
      </div>
      <span className="syx-route" style={{left:pivot,color:waiting?'var(--sub)':led}}>
        {waiting ? '等待装入' : writing ? '已绑定 tone' : bound ? '直达 tone' : '经 PLT 后续'}
      </span>
    </div>
    <div className="syx-equation"><span>槽地址</span>
      <b className="syx-mono">{hex(d.next)} + {hex(d.distance)} = {address}</b>
    </div>
  </div>
}

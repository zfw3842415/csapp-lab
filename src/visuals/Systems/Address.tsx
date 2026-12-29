import {motion} from 'motion/react'
import {MousePointerClick} from 'lucide-react'
import type {Plate} from '../Systems'

interface Translation {
  phase:'va'|'split'|'tlb'|'l1'|'l2'|'fault'|'retry'|'pa'|'cache'
  va:number
  vpn:number
  offset:number
  tlbi:number
  tlbt:number
  l1:number
  l2:number
  ppn:number
  pa:number
  ci:number
  co:number
  ct:number
  hit:boolean
  fault:boolean
}

const hex = (v:number) => '0x'+v.toString(16).padStart(3,'0')
const bits = (v:number,k:number) => v.toString(2).padStart(k,'0').split('')

function description(t:Translation):[string,string] {
  switch(t.phase) {
    case 'va': return ['MMU','等待拆分']
    case 'split': return ['虚拟页号','VPN = '+t.vpn]
    case 'tlb': return ['TLB '+(t.hit?'命中':'未命中'),t.hit?'PPN = '+t.ppn:'转查页表']
    case 'l1': return ['一级页表','第 '+t.l1+' 项']
    case 'l2': return ['二级页表',t.fault?'缺页':'PPN = '+t.ppn]
    case 'fault': return ['缺页处理','调入页面']
    case 'retry': return ['重试指令','PPN = '+t.ppn]
    default: return ['页号翻译',t.vpn+' → '+t.ppn]
  }
}

export function Address(p:Plate) {
  const t = p.frames[p.index].data as unknown as Translation
  const w = p.width, {phase} = t
  const split = phase!=='va'
  const addressed = phase==='pa' || phase==='cache'
  const ready = (t.hit && phase==='tlb') || (!t.fault && phase==='l2') || phase==='retry' || addressed
  const tlb = phase==='tlb'
  const pageTable = phase==='l1' || phase==='l2' || phase==='retry'
  const cached = phase==='cache'
  const fault = (phase==='l2' && t.fault) || phase==='fault'
  const [label,value] = description(t)
  const toggle = (i:number) => {
    const key = i<6?'vpn':'offset'
    p.tune?.({[key]:String(t[key] ^ (1<<(5-i%6)))})
  }
  const vaTone = (i:number) => !split ? 'plain' : i>=6 ? 'green' :
    (tlb && i>=4) || (pageTable && i>=3) ? 'purple' : 'blue'
  const output = [...(ready ? bits(t.ppn,4) : Array(4).fill('·') as string[]),
    ...(addressed ? bits(t.offset,6) : Array(6).fill('·') as string[])]
  const paTone = (i:number) => i<4 ? ready?'purple':'idle' :
    !addressed ? 'idle' : cached&&i<6 ? 'orange' : 'green'
  // Keep each six-bit path intact when the controls stack on a phone.
  const stacked = !!p.tune && w<584
  const busWidth = stacked ? w : w/2
  const wireX = (i:number)=>(i+.5)*busWidth/6
  const pin = Array.from({length:6},(_,i)=>i)
  const input = bits(t.va,12)
  const addressBits = (start:number) => pin.map(j=>{
    const i=start+j, b=input[i]
    const v = <motion.b key={b} initial={p.reduced?false:{y:-9,opacity:.3}} animate={{y:0,opacity:1}}>{b}</motion.b>
    return p.tune ? <button type="button" className="syx-bit" data-tint={vaTone(i)} key={i}
      aria-label={'翻转虚拟地址第 '+(11-i)+' 位'} aria-pressed={b==='1'} aria-description={'当前为 '+b}
      onClick={()=>toggle(i)} title={'第 '+(11-i)+' 位'}>{v}</button> :
      <span className="syx-bit" data-tint={vaTone(i)} key={i}>{v}</span>
  })
  const physicalBits = output.map((bit,i)=><span key={i} className="syx-bit" data-tint={paTone(i)}>
    <motion.b key={bit} initial={bit==='·'||p.reduced?false:{y:-12,opacity:.15}}
      animate={{y:0,opacity:1}}>{bit}</motion.b>
  </span>)
  const core = (high:boolean) => {
    const y = stacked ? high?80:44 : 136
    const lead = stacked ? 14 : 33
    const color = !split?'var(--syx-wire)':high?'var(--blue)':'var(--green)'
    const translated = ready?'var(--purple)':'var(--syx-wire)'
    return <div className="syx-die">
      <svg width="100%" height={y} viewBox={`0 0 ${busWidth} ${y}`} aria-hidden="true">
        {pin.map(i=>{
          const path = `M${wireX(i)},0 V${high?lead:y}`
          return <g key={i}>
            <path d={path} stroke={color} strokeWidth="1.6" opacity={.42}/>
            <motion.path d={path} stroke={color} strokeWidth="2" initial={false}
              animate={{pathLength:!split?0:high || addressed?1:.23}}/>
            {high && <rect x={wireX(i)-3} y={lead-8} width="6" height="10" rx="1" fill={color}/>}
            {!high && phase==='pa' && !p.reduced && <motion.circle cx={wireX(i)} r={3.5}
              initial={{cy:0,opacity:0}} animate={{cy:y,opacity:[0,1,1,0]}} fill={color}
              transition={{duration:.56/Math.sqrt(p.speed),delay:i*.032,ease:'easeInOut'}}/>}
          </g>
        })}
        {high && pin.slice(2).map(i=><g key={i}>
          <rect x={wireX(i)-3} y={y-lead-2} width="6" height="10" rx="1" fill={translated}/>
          <path d={`M${wireX(i)},${y-lead+8} V${y}`} stroke={translated} strokeWidth="2"/>
        </g>)}
      </svg>
      {high ? <div className="syx-chip" data-tint={fault?'orange':ready?'purple':split?'blue':'plain'}>
        <motion.span key={phase} initial={p.reduced?false:{y:3,opacity:0}} animate={{y:0,opacity:1}}>
          <strong>{label}</strong><b className="syx-mono">{value}</b>
        </motion.span>
      </div> : <span className="syx-bypass">{split?'低 6 位直通':'等待拆分'}</span>}
    </div>
  }
  return <div className="syx-addr" data-stacked={stacked}>
    <div className="syx-line"><b className="syx-mono">VA {hex(t.va)}</b>
      {p.tune ? <span className="syx-tip"><MousePointerClick size={16} aria-hidden="true"/>点按任一位翻转</span> : <span>12 位虚拟地址</span>}
    </div>
    {!stacked && !split && <div className="syx-bitlabels"><span style={{gridColumn:'span 6'}}>虚拟地址 · 12 位</span></div>}
    <div className="syx-buses">
      <div>
        {(stacked || split) && <div className="syx-bitlabels">
          {!split ? <span style={{gridColumn:'span 6'}}>虚拟地址高 6 位 · 第 11–6 位</span> :
            tlb ? <><span className="syx-blue" style={{gridColumn:'span 4'}}>标记 {t.tlbt}</span>
              <span className="syx-purple" style={{gridColumn:'span 2'}}>组 {t.tlbi}</span></> :
            pageTable ? <><span className="syx-blue" style={{gridColumn:'span 3'}}>一级 {t.l1}</span>
              <span className="syx-purple" style={{gridColumn:'span 3'}}>二级 {t.l2}</span></> :
            <span className="syx-blue" style={{gridColumn:'span 6'}}>VPN {t.vpn}</span>}
        </div>}
        <div className="syx-bits" role="group" aria-label="虚拟地址第 11 至 6 位">{addressBits(0)}</div>
        {core(true)}
        <div className="syx-bits syx-physical" aria-label="物理地址高 4 位" role="group">
          <span className="syx-out">PA</span>{physicalBits.slice(0,4)}
        </div>
        <div className="syx-bitlabels">
          <span style={{gridColumn:'3/span 4'}} className={ready?'syx-purple':''}>{cached?'标记 '+t.ct:ready?'PPN '+t.ppn:'页号'}</span>
        </div>
      </div>
      <div>
        {(stacked || split) && <div className="syx-bitlabels">
          <span className={split?'syx-green':''} style={{gridColumn:'span 6'}}>{split?'页内偏移 '+t.offset:'虚拟地址低 6 位 · 第 5–0 位'}</span>
        </div>}
        <div className="syx-bits" role="group" aria-label="虚拟地址第 5 至 0 位">{addressBits(6)}</div>
        {core(false)}
        <div className="syx-bits syx-physical" aria-label="物理地址低 6 位" role="group">{physicalBits.slice(4)}</div>
        <div className="syx-bitlabels">
          {cached ? <><span className="syx-orange" style={{gridColumn:'span 2'}}>组 {t.ci}</span>
            <span className="syx-green" style={{gridColumn:'span 4'}}>块内偏移 {t.co}</span></> :
            <span className={addressed?'syx-green':''} style={{gridColumn:'span 6'}}>{addressed?'页内偏移 '+t.offset:'偏移'}</span>}
        </div>
      </div>
    </div>
    <div className="syx-line syx-addrnote">
      <span>{cached?'数据缓存 · 16 B 块':'页大小 64 B'}</span>
      <b className="syx-mono">{addressed?'PA '+hex(t.pa)+' · '+t.pa:'PA —'}</b>
    </div>
  </div>
}

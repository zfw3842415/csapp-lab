import {RangeInput} from '@/components/ui/dial'
import {useState} from 'react'
import {motion} from 'motion/react'
import {ScanSearch} from 'lucide-react'
import type {Plate} from '../Systems'

type Block = {start:number; size:number; name:'空闲'|'A'|'B'|'C'}
interface Memory {
  phase:'start'|'align'|'scan'|'grow'|'place'|'free'|'merge'
  blocks:Block[]
  hot:number[]
  candidate:number
  need:number
  request:number
  total:number
  largest:number
}
const tints = {'空闲':'plain',A:'blue',B:'purple',C:'green'}

export function Heap(p:Plate) {
  const frame = p.frames[p.index]
  const m = frame.data as unknown as Memory
  const {blocks,total,hot,candidate,request} = m
  const [choice,setChoice] = useState<{frame:typeof frame,idx:number}>()
  const idx = choice?.frame===frame ? choice.idx : hot[0]??0
  const selected = blocks[idx]
  const w = p.width, unit = w/total
  const x = (v:number) => v*unit
  // Percentages anchor moving blocks to the actual pool during the first layout and resize.
  const extent = (start:number, size:number) => ({left:start*100/total+'%',width:size*100/total+'%'})
  const active = m.phase==='scan' || m.phase==='grow'
  const hint = active && candidate>=0 ? '候选 +'+blocks[candidate].start : '最大空闲 '+m.largest+' B'
  const tick = w<410 ? 64 : w<740 ? 32 : 16
  const {name,size,start} = selected
  const spare = name==='C' ? size-request-8 : 0
  const body = name==='C' ? request : size-8
  const bodyLabel = name==='空闲' ? '可用' : name==='C' ? '载荷' : '载荷与填充'
  const rim = 400/size+'%'
  const inspect = (i:number) => {
    p.pause()
    setChoice({frame,idx:i})
  }
  const edge = (offset:number) => Math.max(2,Math.min(w-2,x(offset)))
  const beam = `M${edge(start)},0 H${edge(start+size)} L${w},49 H0 Z`
  return <div className="syx-heap">
    <div className="syx-line syx-request">
      <label className="syx-size"><span>申请 C</span>
        {p.tune && <RangeInput min="1" max="72" value={request}
          aria-label="C 的有效载荷，单位字节" aria-valuetext={request+' 字节'}
          onChange={e=>p.tune?.({size:e.currentTarget.value})}/>}
        <b className="syx-mono">{request} B</b>
      </label>
      <span>所需 <b>{m.phase==='start'?'?':m.need+' B'}</b></span>
    </div>
    <div className="syx-line syx-small">
      <span>堆偏移 · B</span><span className={candidate>=0?'syx-orange':''}>{hint}</span>
    </div>
    <svg width="100%" height={36} viewBox={`0 0 ${w} 36`} aria-hidden="true">
      {Array.from({length:total/8+1},(_,i)=>{
        const v = i*8, major = v%tick===0 || v===total
        return <g key={i} transform={`translate(${x(v)},0)`}>
          <path d={`M0,35 v-${major?13:6}`} stroke={major?'var(--sub)':'var(--edge)'}/>
          {major && <text y={15} textAnchor={v===0?'start':v===total?'end':'middle'}
            className="syx-svg-mono" fill="var(--sub)">{v}</text>}
        </g>
      })}
    </svg>
    <div className="syx-pool" role="group" aria-label={'堆共 '+total+' 字节，选择任一块查看内部布局'}>
      {blocks.map((block,i)=>{
        const bw = x(block.size), free = block.name==='空闲'
        const title = '偏移 '+block.start+'，'+block.name+' 块，'+block.size+' 字节'
        return <motion.button type="button" key={block.start}
          initial={p.reduced?false:{...extent(block.start,block.size),opacity:.12}}
          animate={{...extent(block.start,block.size),opacity:1}}
          className="syx-block" data-tint={tints[block.name]} data-free={free || undefined}
          data-hot={hot.includes(i) || undefined} data-best={candidate===i || undefined}
          aria-label={title} aria-pressed={i===idx} title={title} onClick={()=>inspect(i)}>
          <strong>{free && bw<42 ? '空' : block.name}</strong>
          {bw>=21 && <small>{block.size}</small>}
        </motion.button>
      })}
      <motion.div className="syx-lens" initial={false} animate={extent(start,size)}/>
    </div>
    <div className="syx-zoom" data-tint={tints[name]}>
      <svg width="100%" height="49" viewBox={`0 0 ${w} 49`} aria-hidden="true">
        <motion.path initial={false} animate={{d:beam}} fill="var(--syx-beam)" stroke="var(--syx-wire)" strokeWidth={1}/>
      </svg>
      <span><ScanSearch size={16}/>{name} · +{start} · {size} B</span>
    </div>
    <div className="syx-detail" data-tint={tints[name]} aria-hidden="true">
      <motion.i className="syx-tag" initial={false} animate={{width:rim}}/>
      <motion.i className="syx-body" data-free={name==='空闲'||undefined}
        initial={false} animate={{width:100*body/size+'%'}}/>
      <motion.i className="syx-pad" initial={false} animate={{width:100*spare/size+'%'}}/>
      <motion.i className="syx-tag" initial={false} animate={{width:rim}}/>
      <i className="syx-bytegrid" style={{backgroundSize:(w/size)+'px 100%'}}/>
    </div>
    <div className="syx-details" aria-live="polite">
      <span><i className="syx-tag"/>头尾各 4 B</span>
      <span data-tint={tints[name]}><i className="syx-body"/>{bodyLabel} {body} B</span>
      {spare>0 && <span><i className="syx-pad"/>块内余量 {spare} B</span>}
    </div>
    <div className="syx-legend">点按堆块查看内部布局 · 斜线表示空闲</div>
  </div>
}

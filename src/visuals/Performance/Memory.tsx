import {Fragment, type CSSProperties, type KeyboardEvent} from 'react'
import {motion} from 'motion/react'
import {range} from '../../lab/model'
import type {VisualProps} from '../types'
import {Choices, dataAt, pct} from './Shared'

type Line = {tag:number; block:number; dirty:boolean; last:number}
type CacheData = {
  sets:number; ways:number; blockBytes:number; slots:(Line|null)[]; ops:{addr:number; write:boolean}[]
  set:number; tag:number; offset:number; slot:number; block:number; hit:boolean; evicted:number|null
  writeBack:boolean; bypass:boolean; hits:number; misses:number; readBytes:number; writeBytes:number; reason:string
}
const policies=['写回＋写分配','直写＋非写分配']

function Route({from,to,paths,active}:{from:number; to:number; paths?:number[]; active:boolean}) {
  const curve=(end:number)=>'M0 '+from+' C50 '+from+' 50 '+end+' 100 '+end
  return <svg className="pm-route" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
    {paths?.map(y=><path key={y} d={curve(y)}/>)}
    <motion.path className="pm-route-live" initial={false} animate={{d:curve(to),opacity:active?1:0}}/>
  </svg>
}

function Counters({hits,misses}:{hits:number;misses:number}) {
  return <>
    <span><i className="pm-key pm-cool"/>命中 <b>{hits}</b></span>
    <span><i className="pm-key pm-warm"/>未命中 <b>{misses}</b></span>
  </>
}

function Address({d,step}:{d:CacheData; step:number}) {
  const op=d.ops[step-1]
  const setBits=Math.log2(d.sets)
  const fields=[
    {label:'标记',size:6-setBits,value:d.tag,color:'var(--blue)'},
    {label:'组',size:setBits,value:d.set,color:'var(--purple)'},
    {label:'偏移',size:2,value:d.offset,color:'var(--green)'},
  ]
  return <div className="pm-address">
    <div className="pm-head">
      <span>{op?(op.write?'写':'读')+'地址':'字节地址'} <b>{op?.addr??'—'}</b></span>
      <b className="pm-result" data-hit={step?d.hit:undefined}>{step?(d.hit?'命中':'未命中'):'8 位'}</b>
    </div>
    <div className="pm-address-bits">
      {fields.map(({label,size,value,color})=>{
        if(!size)return null
        const bits=op?value.toString(2).padStart(size,'0'):'·'.repeat(size)
        return <div key={label} style={{gridColumn:'span '+size,color}}>
          <span className="pm-bit-row">{Array.from(bits,(bit,i)=><b key={i}>{bit}</b>)}</span>
          <span>{label}</span>
          <b>{op?value:'—'}</b>
        </div>
      })}
    </div>
    <div className="pm-replacement">
      {!op?d.sets+' 组 × '+d.ways+' 路 × '+d.blockBytes+' B':
        d.bypass?'直接向下层写 1 B':
        d.evicted!==null?(d.writeBack?'写回':'淘汰')+' B'+d.evicted+' → 装入 B'+d.block:
        d.hit?'访问 B'+d.block+' 的第 '+d.offset+' 号字节':'装入 B'+d.block+' · '+d.reason}
    </div>
  </div>
}

export function Cache(p:VisualProps) {
  const d=dataAt<CacheData>(p)
  const {hits,misses,ops,sets,ways}=d
  const routes=range(sets).map(i=>(i+.5)*100/sets)
  return <div className="pm-cache">
    <div className="pm-requests" role="group" aria-label="访问序列，点选跳转">
      {ops.map((op,j)=>{
        const past=j<p.index
        const event=past?dataAt<CacheData>(p,j+1):undefined
        const title='第 '+(j+1)+' 次，'+(op.write?'写':'读')+'地址 '+op.addr+(event?'，'+event.reason:'')
        return <button type="button" key={j} data-hit={event?.hit} title={title}
          aria-label={title} aria-current={p.index===j+1?'step':undefined} onClick={()=>p.jump(j+1)}>
          <span data-write={op.write}>{op.write?'W':'R'}</span>{op.addr}
        </button>
      })}
    </div>
    <div className="pm-cache-core">
      <Address d={d} step={p.index}/>
      <Route from={50} to={routes[d.set]??50} paths={routes} active={d.set>=0}/>
      <div className="pm-lines">
        <div className="pm-cache-row pm-line-head">
          <span>组</span><span>路</span><span>标记</span><span>块号</span><span>字节地址</span><span>脏</span>
        </div>
        {d.slots.map((line,j)=>{
          const set=Math.floor(j/ways), way=j%ways, active=j===d.slot
          const label='组 '+set+'，第 '+way+' 路，'+(line?
            '块 '+line.block+'，'+(line.dirty?'脏':'干净')+'，查看第 '+line.last+' 次访问':'无效')
          return <button type="button" className="pm-cache-row" key={j} data-set={set===d.set}
            data-edge={way===0} data-line={active} disabled={!line}
            title={label} aria-label={label} onClick={()=>line&&p.jump(line.last)}>
            <b>{set}</b><span>{way}</span>
            <span>{line?.tag??'—'}</span>
            <span>{line?'B'+line.block:'—'}</span>
            <motion.span key={line?.block??'empty'} className="pm-bytes"
              initial={!p.reduced&&active&&line?{opacity:.25,x:-9}:false} animate={{opacity:1,x:0}}>
              {range(4).map(i=><span key={i} data-byte={active&&d.offset===i}>{line?line.block*4+i:'·'}</span>)}
            </motion.span>
            <span data-dirty={line?.dirty}>{line?Number(line.dirty):'—'}</span>
          </button>
        })}
      </div>
    </div>
    <div className="pm-note pm-cache-counts">
      <Counters hits={hits} misses={misses}/>
      <span>下层读 <b>{d.readBytes} B</b></span><span>下层写 <b>{d.writeBytes} B</b></span>
    </div>
    <Choices p={p} name="policy" label="写策略" items={policies}/>
  </div>
}

type MatrixData = {
  n:number; lines:number; order:number[]; slots:(number|null)[]; slot:number
  hit:boolean; evicted:number|null; hits:number; misses:number; sum:number
}

// The keyboard operates on logical matrix coordinates, not on traversal order.
function navigate(e:KeyboardEvent<HTMLButtonElement>,x:number,n:number) {
  let target=x
  switch(e.key){
    case 'ArrowLeft': if(x%n>0)target--; break
    case 'ArrowRight': if(x%n<n-1)target++; break
    case 'ArrowUp': if(x>=n)target-=n; break
    case 'ArrowDown': if(x<n*(n-1))target+=n; break
    default:return
  }
  e.preventDefault()
  const next=e.currentTarget.parentElement?.querySelector<HTMLButtonElement>('[data-cell="'+target+'"]')
  if(next&&target!==x){next.focus({preventScroll:true});next.click()}
}

export function Matrix(p:VisualProps) {
  const d=dataAt<MatrixData>(p)
  const {n,lines,slots,slot,hit,order,hits,misses,sum}=d
  const x=order[p.index-1]??-1
  const row=Math.floor(x/n), col=x%n
  const sequence=Array<number>(order.length)
  const last=Array<number>(lines).fill(0)
  order.forEach((v,i)=>{
    sequence[v]=i+1
    if(i<p.index)last[dataAt<MatrixData>(p,i+1).slot]=i+1
  })
  const hue=!p.index?'var(--blue)':hit?'var(--green)':'var(--orange)'
  return <div className="pm-matrix" style={{'--pm-signal':hue,'--pm-side':n,'--pm-count':lines} as CSSProperties}>
    <div className="pm-head">
      <Choices p={p} name="n" label="矩阵边长" items={[4,8]} reset/>
      <Choices p={p} name="lines" label="缓存行数" items={[2,4,8]}/>
    </div>
    <div className="pm-matrix-board">
      <div className="pm-matrix-grid" role="group" aria-label="矩阵元素，点击以跳转。可用方向键逐格查看。">
        {range(n).map(i=><Fragment key={i}>
          <span className="pm-row-label" style={{top:pct(i+.5,n)}} data-lit={i===row}>{i}</span>
          <span className="pm-col-label" style={{left:pct(i+.5,n)}} data-lit={i===col}>{i}</span>
        </Fragment>)}
        {range(n*n).map(i=>{
          const step=sequence[i], visited=step<=p.index
          const status=visited?dataAt<MatrixData>(p,step).hit:undefined
          const title='a['+Math.floor(i/n)+']['+(i%n)+'] = '+(i+1)+'，第 '+step+' 次访问'
          return <button type="button" key={i} data-cell={i} data-hit={status} data-pair={Math.floor(i/4)%2}
            aria-current={x===i?'step':undefined} tabIndex={i===Math.max(0,x)?0:-1} aria-label={title}
            title={title} onClick={()=>p.jump(step)} onKeyDown={e=>navigate(e,i,n)}>{i+1}</button>
        })}
        {x>=0&&<>
          <span className="pm-square pm-block-ring" style={{top:pct(row,n),left:pct(col-col%4,n)}}/>
          <span className="pm-square pm-current" style={{top:pct(row,n),left:pct(col,n)}}/>
        </>}
      </div>
      <Route from={(Math.max(0,row)+.5)*100/n} to={(Math.max(0,slot)+.5)*100/lines} active={x>=0}/>
      <div className="pm-resident">
        <div className="pm-bank-title"><span>缓存块</span><span>每块 4 个整数</span></div>
        {slots.map((block,i)=>{
          const label=block===null?'空行':'块 '+block+'，跳到第 '+last[i]+' 次访问'
          return <button type="button" key={i} data-active={slot===i} disabled={block===null}
            title={label} aria-label={label} onClick={()=>p.jump(last[i])}>
            <b>{block===null?'—':'B'+block}</b>
            <motion.span key={block??'empty'} initial={block===null||p.reduced?false:{x:-8,opacity:.2}} animate={{x:0,opacity:1}}>
              {range(4).map(j=><span key={j} data-byte={i===slot&&x%4===j}>{block===null?'·':4*block+j+1}</span>)}
            </motion.span>
          </button>
        })}
      </div>
    </div>
    <div className="pm-head pm-matrix-read">
      <span>{x<0?'点选矩阵元素定位访问':<b>a[{row}][{col}] = {x+1}</b>}</span>
      <span>{x<0?'空缓存':hit?'命中 B'+Math.floor(x/4):d.evicted===null?'装入 B'+Math.floor(x/4):'B'+d.evicted+' → B'+Math.floor(x/4)}</span>
    </div>
    <div className="pm-note">
      <Counters hits={hits} misses={misses}/>
      <span>累积和 <b>{sum}</b></span>
    </div>
  </div>
}

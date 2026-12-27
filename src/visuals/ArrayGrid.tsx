import {RangeInput} from '@/components/ui/dial'
import {useState,type CSSProperties,type KeyboardEvent} from 'react'
import type {VisualProps} from './types'
import './ArrayGrid.css'

type Props=VisualProps<'matrix'>
const at=<T,>(p:Props,i=p.index)=>p.frames[i].data as T
const seq=(n:number)=>Array.from({length:n},(_,i)=>i)
const style=(v:Record<string,number|string>)=>v as CSSProperties

function Choose({p,field,start,label}:{p:Props;field:string;start:number;label:string}) {
  return <div className="agx-choose" role="group" aria-label={label}>
    <span>{label}</span>
    {seq(3).map(i=><button type="button" key={i} aria-pressed={+p.values[field]===start+i}
      disabled={!p.tune} onClick={()=>p.tune?.({[field]:String(start+i)})}>{start+i}</button>)}
  </div>
}

// Arrow keys stay inside a row or column. Moving focus selects the new address.
function arrows(e:KeyboardEvent<HTMLButtonElement>,index:number,w:number,h:number,select:(next:number)=>void) {
  const x=index%w, y=Math.floor(index/w)
  const next:Record<string,number>={
    ArrowLeft:x?index-1:index,ArrowRight:x<w-1?index+1:index,
    ArrowUp:y?index-w:index,ArrowDown:y<h-1?index+w:index,
  }
  if(!(e.key in next))return
  e.preventDefault()
  e.stopPropagation()
  const j=next[e.key]
  if(j===index)return
  e.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-byte="${j}"]`)?.focus()
  select(j)
}

type Lookup={addresses:number[];cache:number[];hits:number;misses:number;cycles:number;address?:number;hit?:boolean}
function Cache(p:Props) {
  const d=at<Lookup>(p), {fig,index}=p, second=fig.second!
  const block=d.address===undefined?null:Math.floor(d.address/4)
  const evicted=index?at<Lookup>(p,index-1).cache.find(b=>!d.cache.includes(b)):undefined
  const path=block===null?'':`M0 ${50+100*block} C58 ${50+100*block} 42 50 100 50`
  return <div className="agx-cache">
    <div className="agx-top">
      <span>{p.tune?'点地址回放':'访问顺序'}</span>
      <strong>{d.cycles} 周期</strong>
    </div>
    <div className="agx-access" role="group" aria-label="按顺序读取的字节地址">
      {d.addresses.map((address,j)=>{
        const past=index>j, hit=past?at<Lookup>(p,j+1).hit:undefined
        const status=hit===undefined?'待访问':hit?'命中':'未命中'
        return <button type="button" key={j} aria-current={index===j+1?'step':undefined}
          onClick={()=>p.jump(j+1)} disabled={!p.tune} data-result={hit===undefined?undefined:hit?'hit':'miss'}
          aria-label={`第 ${j+1} 次读地址 ${address}，${status}`}>
          {address}<i aria-hidden="true"/>
        </button>
      })}
    </div>
    <div className="agx-tags"><span>{fig.title} · 4 B 一块</span><span>{second.title}</span></div>
    <div className="agx-machine">
      <div className="agx-store" aria-label="主存，带色行在缓存中" role="group">
        {fig.labels!.map((s,j)=>{
          const next=d.addresses.indexOf(j,index)
          const pos=next<0?d.addresses.indexOf(j):next
          const current=fig.active.includes(j), resident=fig.visited?.includes(j)
          return <button type="button" key={j} disabled={!p.tune||pos<0} onClick={()=>p.jump(pos+1)}
            data-resident={resident||undefined} aria-current={current?'step':undefined}
            aria-label={`地址 ${s}${resident?'，已缓存':''}${pos>=0&&p.tune?'，跳到第 '+(pos+1)+' 次读':''}`}>{s}</button>
        })}
      </div>
      <svg className="agx-path" viewBox="0 0 100 800" preserveAspectRatio="none" fill="none" aria-hidden="true">
        {d.hit===false&&<>
          <path d={path} vectorEffect="non-scaling-stroke"/>
          <path key={index} pathLength="1" d={path} vectorEffect="non-scaling-stroke"/>
        </>}
      </svg>
      <div className="agx-bank">
        <div className="agx-lines" style={style({'--agx-lines':second.h})}>
          {seq(second.h).map(i=><div className="agx-slot" aria-hidden="true" key={'slot'+i}>
            {seq(4).map(j=><span key={j}>·</span>)}
          </div>)}
          {d.cache.map((b,i)=><div className="agx-slot agx-live" key={'cache'+b}
            style={{transform:`translateY(${100*i}%)`}} data-hit={!i&&d.hit||undefined}
            role="group" aria-label={`缓存从上往下第 ${i+1} 行，块 ${b}`}>
            {second.labels!.slice(i*4,i*4+4).map((s,j)=>
              <span key={j} data-target={second.active.includes(i*4+j)||undefined}>{s}</span>)}
          </div>)}
        </div>
        <div className="agx-observe" data-result={d.hit===undefined?undefined:d.hit?'hit':'miss'}>
          <strong key={index}>{block===null?'缓存为空':d.hit?'命中 · 1 周期':'未命中 · 21 周期'}</strong>
          <span>{block===null?'按行填入整块':`块 ${block} · 偏移 ${d.address!%4}`}</span>
          <small>{evicted!==undefined?`换出块 ${evicted}`:d.hit?'复用已有副本':block===null?'最近使用的在上方':'取回 4 B'}</small>
        </div>
        <Choose p={p} field="capacity" start={1} label="块数"/>
      </div>
    </div>
    <div className="agx-totals"><span>命中 {d.hits} 次</span><span>未命中 {d.misses} 次</span><span>{index} / 8</span></div>
  </div>
}

type Location={addr:number;stride:number;offset:number;n:number}
function Subscript(p:Props) {
  const {w,h,active,visited,labels,caption,footer}=p.fig
  const {n,offset,stride}=at<Location>(p,p.frames.length-1)
  const i=Math.floor(offset/w),j=offset%w,k=p.index
  function choose(t:number) {
    const col=t%w
    // The lab uses named final columns to keep j valid as row width changes.
    p.tune?.({i:String(Math.floor(t/w)),j:col<=3?String(col):col===w-1?'末列':'倒数第二列'})
    p.jump(4)
  }
  const note=[
    `首地址 0x1000 · 每格 ${n} B`,
    `跨 ${i} 行 × ${stride} B = ${i*stride} B`,
    `${i} × ${w} + ${j} = ${offset} 个元素`,
    `${offset} × ${n} B = ${n*offset} B`,
    footer,
  ][k]
  return <div className="agx-array" style={style({'--agx-cols':w})}>
    <div className="agx-top">
      <code>{p.values.mode} A[3][{w}]</code>
      <Choose p={p} field="cols" start={4} label="列数"/>
    </div>
    <div className="agx-grid" role="group" aria-label={p.fig.title}>
      <span aria-hidden="true">i / j</span>
      {seq(w).map(c=><span key={'c'+c} data-mark={j===c||undefined}>{c}</span>)}
      {seq(h).map(r=><span key={'r'+r} data-mark={i===r||undefined} style={{gridColumn:1,gridRow:r+2}}>{r}</span>)}
      {labels!.map((text,b)=>{
        const r=Math.floor(b/w),c=b%w
        return <button type="button" key={b} data-byte={b} data-past={visited?.includes(b)||undefined}
          style={{gridColumn:c+2,gridRow:r+2}} data-active={active.includes(b)||undefined}
          aria-pressed={b===offset} tabIndex={b===offset?0:-1} disabled={!p.tune}
          aria-label={`A[${r}][${c}]，${k<3?'线性序号':'字节偏移'} ${text}`}
          onKeyDown={e=>arrows(e,b,w,h,choose)} onClick={()=>choose(b)}>
          <span key={text}>{text}</span>
        </button>
      })}
    </div>
    <div className="agx-array-note"><strong>A[{i}][{j}]</strong><span>{caption}</span></div>
    <div className="agx-strip" aria-hidden="true" style={{gridTemplateColumns:`repeat(${w*h},1fr)`}}>
      {labels!.map((_,b)=><i key={b} data-past={visited?.includes(b)||undefined} data-row={b%w===0||undefined}/>)}
      <b style={{width:active.length/(w*h)*100+'%',left:active[0]/(w*h)*100+'%'}}/>
    </div>
    <div key={note} className="agx-formula">{note}</div>
    <div className="agx-tip">{p.tune?'点击格子或用方向键定位元素':'按行连续存放'}</div>
  </div>
}

type BufferState={length:number;capacity:number;remaining:number;limit:number;phase:string;accepted:boolean|null}
function Boundary(p:Props) {
  const [probe,setProbe]=useState<number|null>(null)
  const {length,capacity,remaining,limit,phase,accepted}=at<BufferState>(p)
  const count=+p.values.count, target=probe??length, labels=p.fig.labels!
  const info:Record<string,string>={原:'原串中的字符',新:'追加的字符',NUL:'结尾空字符 · 0x00',空:'已分配，未使用','—':'未分配的空间'}
  const note:Record<string,string>={
    start:`总容量上限 ${limit} B`, check:`最多可加 ${limit} − 4 − 1 = ${limit-5} B`,
    need:`需要 4 + ${count} + 1 = ${5+count} B`,
    grow:`扩容成功 · ${capacity} B`, limit:`${count} > ${limit-5}，超过上限`,
    reject:count>limit-5?'容量不足，保留原串':'扩容失败，保留原串',
    commit:`写入 ${count} B · NUL 在下标 ${length}`,
  }
  function inspect(j:number) {
    p.pause()
    setProbe(j)
  }
  return <div className="agx-bounds">
    <div className="agx-top"><span>每格 1 B · 按行排列</span><strong>容量 {capacity} B</strong></div>
    <div className="agx-string">
      <div className="agx-bytes" role="group" aria-label="按行从左到右，横线表示未分配">
        {labels.map((name,b)=><button type="button" key={b} data-byte={b}
          data-symbol={name} data-active={p.fig.active.includes(b)||undefined}
          aria-pressed={probe===b} disabled={!p.tune} tabIndex={target===b?0:-1}
          aria-label={`下标 ${b}，${info[name]}`}
          onKeyDown={e=>arrows(e,b,4,4,inspect)} onClick={()=>{p.pause();setProbe(probe===b?null:b)}}>
          <small>{b}</small><b key={name}>{name}</b>
        </button>)}
        <i aria-hidden="true" style={{transform:`translate(${length%4*100}%,${Math.floor(length/4)*100}%)`}}/>
      </div>
      <div className="agx-audit">
        <div className="agx-count"><span>长度 <b>{length}</b></span><span>可追加 <b>{remaining} B</b></span></div>
        <div className="agx-inspect" aria-live="polite">
          <span>下标 {target}</span>
          <b>{info[labels[target]]}</b>
        </div>
        <div className="agx-outcome" data-ok={accepted??undefined} key={phase}>{note[phase]}</div>
        {p.tune&&<button type="button" className="agx-test" onClick={()=>{
          setProbe(null)
          p.jump(accepted===null?p.frames.length-1:0)
        }}>{accepted===null?'验证追加结果':'回到原串'}</button>}
      </div>
    </div>
    <label className="agx-range" data-pan="">
      计划追加
      <RangeInput min={1} max={16} value={count} disabled={!p.tune} aria-label="追加的单字节字符数"
        onPointerDown={p.pause} onChange={e=>{
          setProbe(null)
          p.tune?.({count:e.currentTarget.value})
          p.jump(2)
        }}/>
      <output>{count} B</output>
    </label>
    <div className="agx-tip">{p.fig.footer}</div>
  </div>
}

export default function ArrayGrid(p:VisualProps) {
  if(p.fig.kind!=='matrix')return <>{p.fallback}</>
  const View=p.id==='1.5'?Cache:p.id==='3.8'?Subscript:p.id==='9.11'?Boundary:undefined
  if(!View)return <>{p.fallback}</>
  return <div className="agx" data-reduced={p.reduced||undefined} style={style({'--agx-time':.45/p.speed+'s'})}>
    <View {...p} fig={p.fig}/>
  </div>
}

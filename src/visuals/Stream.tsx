import {RangeInput} from '@/components/ui/dial'
import {useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
import {ArrowDown, ChevronDown, FileText, MousePointer2} from 'lucide-react'
import type {VisualProps} from './types'
import './Stream.css'

type P = VisualProps
const vars=(v:Record<string,string|number>)=>v as CSSProperties
const at=<T,>(p:P,index=p.index)=>p.frames[index].data as T
const slots=(n:number)=>Array.from({length:n},(_,i)=>i)
const source=(p:P,row=0)=>{
  const first=p.frames[0].fig
  return first.kind==='trace'?first.rows[row].cells:[]
}

function Adjust({p,label,field,min,max}:{p:P;label:string;field:string;min:number;max:number}){
  const value=p.values[field]
  return <label className="sio-axis">
    <span>{label}</span>
    {p.tune && <RangeInput min={min} max={max} value={value} aria-label={label} aria-valuetext={value+' 字节'}
      onChange={e=>p.tune?.({[field]:e.currentTarget.value})}/>}
    <b>{value} B</b>
  </label>
}

type Seek={pos:number|null;result:string;closed:boolean}

function FileTape({p}:{p:P}){
  const root=useRef<HTMLDivElement>(null)
  const {pos,closed}=at<Seek>(p)
  const bytes=source(p,1).slice(0,-1)
  const firstCount=+p.values.n
  const start=p.index===1?0:p.index===3?at<Seek>(p,2).pos!:-1
  const fileLength=bytes.length
  const head=(pos??at<Seek>(p,Math.max(0,p.index-1)).pos??0)/fileLength*100
  // A read makes copies. Leave the file's bytes in place while each copy
  // crosses from its measured source cell to its own destination cell.
  useLayoutEffect(()=>{
    if(!root.current || start<0 || p.reduced || p.index<=p.previous ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const original=root.current.querySelectorAll<HTMLElement>('.sio-drum .sio-key')
    const copies=root.current.querySelectorAll<HTMLElement>('[data-current=true] .sio-copies i')
    const moves=Array.from(copies,(el,k)=>{
      const from=original[start+k].getBoundingClientRect(), to=el.getBoundingClientRect()
      const dx=from.left-to.left+(from.width-to.width)/2, dy=from.top-to.top+(from.height-to.height)/2
      return el.animate([
        {transform:`translate(${dx}px,${dy}px) scale(1.15)`,opacity:.15},
        {transform:'translate(0,0)',opacity:1}
      ],{duration:470/p.speed,delay:k*48/p.speed,easing:'cubic-bezier(.22,.68,.25,1)',fill:'backwards'})
    })
    return ()=>moves.forEach(move=>move.cancel())
  },[start,p.index,p.previous,p.speed,p.reduced,p.values.n])
  return <div ref={root} className="sio-layout">
    <div className="sio-line">
      <span><FileText size={17} aria-hidden/> <b>fd 3</b> {closed?'已关闭':'普通文件'}</span>
      <span>当前偏移 <b>{closed?'—':pos+' B'}</b></span>
    </div>
    <div className="sio-tape">
      <div className="sio-offset">
        {slots(fileLength+1).map(i=><span key={i} data-lit={i===pos}>{i}</span>)}
      </div>
      <div className="sio-drum">
        {bytes.map((byte,i)=><span key={i} data-read={i>=start && start>=0 && i<pos!}
          data-next={pos===i} className="sio-key">{byte}</span>)}
        <span className="sio-head" style={{left:head+'%',opacity:closed?0:1}}/>
      </div>
      <div className="sio-ends"><span>起点</span><span data-lit={pos===fileLength}>EOF</span></div>
    </div>
    <div className="sio-reads">
      {[1,3].map((step,i)=>{
        const read=p.index>=step, count=i===0?firstCount:2
        const text=read?at<Seek>(p,step).result:''
        return <button key={step} type="button" disabled={!p.tune} onClick={()=>p.jump(step)}
          data-current={p.index===step} aria-label={`第 ${i+1} 次 read，申请 ${count} 字节，${read?'实际读出 '+text.length+' 字节':'尚未执行'}`}>
          <b>{i?'②':'①'} 读 {count} B</b>
          <span className="sio-copies">{slots(count).map(k=>
            <span key={k}>{text[k] && <i key={text[k]}>{text[k]}</i>}</span>
          )}</span>
          <span>返回 <b>{read?text.length:'—'}</b></span>
        </button>
      })}
    </div>
    <div className="sio-tools">
      <Adjust p={p} label="首次读取" field="n" min={1} max={4}/>
      <span>{p.tune?'点按读取记录定位到该步':p.values.mode}</span>
    </div>
  </div>
}

type Allocation={slots:string[];hot:number;permissions:string|null}
const masks=['0022','0027','0077','0000'], modes=['0666','0777','0600']

function Permission({p,field,bits}:{p:P;field:'bits'|'mask'|'actual';bits:string|null}){
  const mask=field==='mask', actual=field==='actual'
  const meaning=mask?'屏蔽位':actual?'实际权限':'请求权限'
  return <div className="sio-bits" data-kind={field}>
    <span className="sio-bit-label">
      <span>{mask?'umask':actual?'实际':'mode'}</span>
      {actual||!p.tune?<b>{bits??'----'}</b>:<span className="sio-select">
        <select aria-label={meaning} value={bits!} onChange={e=>p.tune?.({[field]:e.currentTarget.value})}>
          {(mask?masks:modes).map(m=><option key={m}>{m}</option>)}
        </select><ChevronDown size={13} aria-hidden/>
      </span>}
    </span>
    {['所有者','组','其他'].map((who,i)=>{
      const group=bits?Number(bits[i+1]):0
      return <span className="sio-triple" key={who} aria-label={who+meaning+(bits?group:'待计算')}>
        {['r','w','x'].map((letter,k)=>{
          const on=Boolean(group & (4>>k))
          return <i key={letter} data-on={on}>{bits?on?mask?'×':letter:'–':'·'}</i>
        })}
      </span>
    })}
  </div>
}

function FileSlots({p}:{p:P}){
  const {slots:entries,hot,permissions}=at<Allocation>(p)
  return <>
    <div className="sio-line">
      <span>进程描述符表</span>
      <span>{p.index===0?'从低编号查找':p.index===1?p.values.mode:p.index===2?'最低空位':p.index===3?'已分配':'已释放'}
        {p.index>=2 && <b>fd {hot}</b>}</span>
    </div>
    <div className="sio-bank">
      {entries.map((entry,i)=>{
        const change=p.tune && (i===1||i===3), mode='关闭 '+i
        const marked=p.values.mode===mode
        const content=<><b>fd {i}</b><span className="sio-plug" data-empty={entry==='空'} data-new={entry==='新文件'}>
          <i key={entry}>{entry}</i></span></>
        return change?<button type="button" key={i} aria-pressed={marked} aria-label={`选择先关闭描述符 ${i}，当前为${entry}`}
          data-lit={i===hot} onClick={()=>p.tune?.({mode:marked?'保留全部':mode})}>{content}</button>
          :<div key={i} data-lit={i===hot}>{content}</div>
      })}
    </div>
    <div className="sio-permissions">
      <div className="sio-bits sio-groups"><span>八进制</span><span>所有者</span><span>组</span><span>其他</span></div>
      <Permission p={p} bits={p.values.bits} field="bits"/>
      <Permission p={p} bits={p.values.mask} field="mask"/>
      <Permission p={p} bits={permissions} field="actual"/>
    </div>
    <div className="sio-tools">
      <span>× 清除对应位</span><span>{p.tune?'点按 1 或 3 切换关闭对象':'实际权限 = mode & ~umask'}</span>
    </div>
  </>
}

type Counter={calls:number;done:number;rc:number|null}
type Rio={calls:number;pos:number;delivered:string;terminated:boolean;rc:number|null}
type Buffered={calls:number;sent:number;kernel:string}

function state(p:P,index:number){
  if(p.id==='10.4'){
    const {done,calls,rc}=at<Counter>(p,index)
    return {taken:done,out:done,calls,rc,nul:false}
  }
  if(p.id==='10.5'){
    const {pos,delivered,calls,terminated,rc}=at<Rio>(p,index)
    return {taken:pos,out:delivered.length,calls,rc,nul:terminated}
  }
  const {sent,kernel,calls}=at<Buffered>(p,index)
  return {taken:sent,out:kernel.length,calls,rc:null,nul:false}
}

function Transfer({p}:{p:P}){
  const [pin,setPin]=useState<number|null>(null)
  const plain=p.id==='10.4', rio=p.id==='10.5', std=p.id==='10.10'
  const mode=p.values.mode, line=rio && mode==='按行读'
  const write=std || mode==='write' || mode==='定长写'
  const buffered=line || (std && mode!=='无缓冲')
  const operation=write?'write':'read'
  const api=std?'fputc':line?'rio_readlineb':rio?write?'rio_writen':'rio_readn':operation
  const chars=source(p)
  const n=std?chars.length:+p.values.n, cap=+p.values.cap
  const now=state(p,p.index), prior=state(p,Math.max(0,p.index-1))
  const {out,taken,calls,nul,rc}=now
  const items=nul?[...chars,'\\0']:chars
  const last=buffered?2:1
  const lanes=[
    {name:write?'待写入':'未读取',count:chars.length-taken,size:chars.length},
    ...(buffered?[{name:line?'RIO 暂存':'流缓冲',count:taken-out,size:cap}]:[]),
    {name:write?'已写入':'已交付',count:out,size:n},
  ]
  const cols=Math.max(4,...lanes.map(l=>l.size))
  // Byte identity follows its original index. The nul byte is supplied by the
  // library and has no input position, even when more data remains unread.
  const tokens=items.map((ch,i)=>{
    const terminator=i===chars.length
    const level=terminator || i<out?last:i<taken?1:0
    const x=terminator?out:level===1 && buffered?i-out:i
    const hex=terminator?'00':ch==='↵'?'0A':ch.charCodeAt(0).toString(16).toUpperCase()
    return {ch,level,x,hex,terminator}
  })
  const selected=pin===null?null:tokens[pin]
  const added=write?out-prior.out:taken-prior.taken
  const interrupted=rio && p.values.interrupt==='首轮 EINTR' && calls===1 && !taken
  const call=calls!==prior.calls
  const detail=p.index===0?std?'准备写入':line?'RIO 缓冲区为空':`目标 ${n} B`
    :interrupted?'EINTR · 重试':call?`${operation} → ${added}${added===0?' · EOF':' B'}`
    :rio && rc!==null?`返回 ${rc}${nul?' · 不计 \\0':''}`
    :plain && calls?`累计 ${out} B · 还差 ${n-out} B`
    :std?p.index===p.frames.length-1?'fflush · 缓冲已空':'等待提交'
    :line?p.index===1?`最多交付 ${n-1} B`:`暂存 ${taken-out} B`:`请求 ${n} B`
  return <>
    <div className="sio-line">
      <span><b>{std && p.index===p.frames.length-1?'fflush':api}</b></span>
      <span>底层 {operation} <b>{calls} 次</b></span>
    </div>
    <div className="sio-bed" data-buffered={buffered} style={vars({'--cols':cols,'--last':last})}>
      {lanes.map((lane,level)=><div key={lane.name} className="sio-lane" data-level={level===last?'end':level}
        style={vars({'--level':level})}>
        <div className="sio-label">
          <span>{lane.name}</span><b>{lane.count} B</b>
        </div>
        <div className="sio-wells" aria-hidden>
          {slots(cols).map(i=><i key={i} data-spare={i>=lane.size}>{i<lane.size?'·':''}</i>)}
        </div>
      </div>)}
      <div className="sio-rails" aria-hidden>
        {slots(cols).map(i=><i key={i} data-active={i>=prior.out && i<out}/>)}
        {!buffered && <span>{std?'无缓冲':`n = ${n} · 剩余 ${n-out} B`}</span>}
      </div>
      <div className="sio-track">
        {tokens.map(({ch,x,level,hex,terminator},i)=>
          <button key={i} type="button" aria-pressed={i===pin}
            aria-label={`${terminator?'末尾空字符':'第 '+(i+1)+' 个字节 '+(ch==='↵'?'换行':ch)}，0x${hex}，${lanes[level].name}`}
            className="sio-byte sio-key" data-level={level===last?'end':level} data-nul={terminator}
            style={vars({'--level':level,'--x':x})} onClick={()=>{p.pause();setPin(pin===i?null:i)}}>
            <b>{ch}</b>
          </button>)}
      </div>
    </div>
    <div className="sio-line sio-readout">
      <span data-alert={interrupted} key={detail}><ArrowDown size={14} aria-hidden/>{detail}</span>
      {selected?<button type="button" onClick={()=>setPin(null)} aria-label="取消字节追踪">
        <b>{selected.ch} · 0x{selected.hex}</b> {selected.terminator?'结束符':lanes[selected.level].name} ×
      </button>:<span><MousePointer2 size={13} aria-hidden/> 点按字节追踪</span>}
    </div>
    <div className="sio-tools" data-adjust={!!p.tune}>
      {!std && <Adjust p={p} field="n" label={line?'maxlen':'目标'} min={rio?2:1} max={6}/>}
      {std && <span>↵ 代表换行</span>}
      {std && !buffered?<span>每个字符直接提交</span>:
        <Adjust p={p} field="cap" label={std?'缓冲容量':'单次上限'} min={std?2:1} max={std?6:rio?5:4}/>}
    </div>
  </>
}

export default function Stream(p:P){
  const body=p.id==='10.1'?<FileTape p={p}/>:p.id==='10.3'?<FileSlots p={p}/>:
    ['10.4','10.5','10.10'].includes(p.id)?<Transfer key={p.id} p={p}/>:null
  if(!body || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <div className="sio" data-reduced={p.reduced} style={vars({'--sio-time':(p.reduced?0:500/p.speed)+'ms'})}>
    {p.id==='10.1'?body:<div className="sio-layout">{body}</div>}
  </div>
}

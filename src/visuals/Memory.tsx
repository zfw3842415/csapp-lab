import {RangeInput} from '@/components/ui/dial'
import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import type { VisualProps } from './types'
import './Memory.css'

type Mem = VisualProps<'memory'>
type Fig = Mem['fig']
const seq = (n:number)=> Array.from({length:n},(_,i)=>i)
const vars = (custom:Record<string,number|string>)=>custom as CSSProperties
const hex = (v:number)=>v.toString(16).toUpperCase().padStart(2,'0')

function useProbe(p:Mem,automatic:number,length=p.fig.slots.length) {
  const [pin,setPin]=useState<number>()
  const pick=pin===undefined||pin>=length?automatic:pin
  return {pick,choose:(j:number)=>{p.pause();setPin(pin===j?undefined:j)}}
}

type Probe = ReturnType<typeof useProbe>

function navigate(e:KeyboardEvent<HTMLButtonElement>) {
  const root=e.currentTarget.closest('[data-mby-bank]')
  if(!root) return
  const list=Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const j=list.indexOf(e.currentTarget)
  const keys:Record<string,number>={ArrowRight:j+1,ArrowLeft:j-1,Home:0,End:list.length-1}
  if(!(e.key in keys)) return
  e.preventDefault()
  list[Math.max(0,Math.min(list.length-1,keys[e.key]))]?.focus()
}

function Bank({fig,pick,choose}:{fig:Fig}&Probe) {
  const count=fig.slots.length
  return <div className="mby-bank" role="group" aria-label="按偏移选择字节" data-mby-bank=""
    data-long={count>8||undefined} style={vars({'--mb-n':count,'--mb-wrap':Math.ceil(count/2)})}>
    {fig.slots.map(({label,tone,hot},j)=><button key={j} type="button" aria-pressed={pick===j}
      aria-label={'偏移 '+j+'，'+(label==='·'?'未写入':label)} onClick={()=>choose(j)}
      onKeyDown={navigate} data-tone={tone} data-fresh={hot||undefined}>
      <small>+{j}</small>
      <span data-null={label==='NUL'||undefined}><b key={label}>{label}</b></span>
    </button>)}
  </div>
}

function Side({fig}:{fig:Fig}) {
  return <>
    <div className="mby-side">{fig.side?.map(r=><div key={r.label} data-tone={r.tone}>
      <span>{r.label}</span>
      {r.cells.map((s,j)=><code data-mark={r.mark?.includes(j)||undefined} key={j}><b key={s}>{s}</b></code>)}
      {r.note&&<small>{r.note}</small>}
    </div>)}</div>
    {fig.footer&&<div className="mby-foot">{fig.footer}</div>}
  </>
}

function Endian(p:Mem) {
  const {fig,index:i,tune}=p
  const n=parseInt(fig.side![0].cells[0])/8
  const probe=useProbe(p,Math.min(n-1,1)), j=probe.pick
  const byte=fig.slots[j].label, value=parseInt(byte,16)
  const path=(b:number)=>{
    const x=100*b+50, dest=400+(n-1-2*b)*50
    return 'M'+x+' 0 C'+x+' 28 '+dest+' 32 '+dest+' 60'
  }
  return <>
    <Bank fig={fig} {...probe}/>
    <svg className="mby-wires" viewBox="0 0 800 60" preserveAspectRatio="none" aria-hidden="true">
      {seq(n).map(b=><path key={b} d={path(b)}/>)}
      {j<n&&<g key={j+'-'+(i>0)}>
        <path className="mby-mask" d={path(j)}/>
        <path className="mby-wire" d={path(j)} pathLength={1}/>
      </g>}
    </svg>
    <div className="mby-out" role="group" aria-label="数值按高位在左排列" data-mby-bank="">
      {seq(n).reverse().map(b=><button type="button" key={b} aria-pressed={b===j} onClick={()=>probe.choose(b)}
        onKeyDown={navigate} aria-label={'第 '+(8*b+7)+' 到 '+(8*b)+' 位，来自偏移 '+b}>
        <b key={i>=2?fig.slots[b].label:'·'}>{i>=2?fig.slots[b].label:'·'}</b>
      </button>)}
    </div>
    <div className="mby-out-caption">数值 · 高位在左</div>
    <div className="mby-probe" role="status">
      <code>0x{hex(0x1000+j)} → 0x{byte}</code>
      <span>{j<n?'位 '+(8*j+7)+'–'+8*j:'读取范围外'}</span>
    </div>
    <div className="mby-edit">
      <div className="mby-bits" data-mby-bank="" role="group" aria-label="检查字节中的位">
        {seq(8).reverse().map(b=><button key={b} type="button" aria-label={'位 '+b+'，权重 '+2**b}
          aria-pressed={!!((value>>b)&1)} disabled={!tune||j!==1} onKeyDown={navigate}
          onClick={()=>tune?.({x:String(value^(1<<b))})}>{(value>>b)&1}</button>)}
      </div>
      {tune&&<button type="button" className="mby-link" disabled={j===1} onClick={()=>probe.choose(1)}>
        {j===1?'点按位编辑 +1':'编辑字节 +1'}
      </button>}
    </div>
  </>
}

// A field in this layout never straddles an alignment unit. Narrow panels
// wrap whole alignment units, preserving the width of each individual byte.
function Struct(p:Mem) {
  const {fig,values:v}=p
  const size=Number(p.frames.at(-1)!.data?.size)
  const align=p.values.type==='short'?2:p.values.type==='int'?4:8
  let used=0
  const blocks=fig.slots.map(s=>{
    const len=s.length??1, start=used
    used+=len
    const field=s.label[0], pad=s.tone==='amber'
    const name=pad?field==='尾'?'尾部填充':'内部填充':(field==='b'?v.type:'char')+' '+field
    return {len,start,end:used,field,pad,name,tone:s.tone,hot:s.hot}
  })
  const {pick,choose}=useProbe(p,blocks.find(s=>s.hot)?.start??used-1,used)
  const selected=blocks.find(s=>s.start<=pick&&pick<s.end)!
  return <>
    <div className="mby-axis">
      <span>刻度 1 B · 对齐 {align} B</span>
      {p.tune&&<label>b 的类型
        <select value={v.type} onChange={e=>p.tune?.({type:e.target.value})}>
          {['short','int','long'].map(t=><option key={t}>{t}</option>)}
        </select>
      </label>}
    </div>
    <div className="mby-struct" data-mby-bank="" data-size={size} role="group"
      aria-label="结构体各字节，斜线表示填充" style={vars({'--mb-size':size,'--mb-align':align})}>
      {blocks.map(s=><div className="mby-block" key={s.field} data-tone={s.tone} data-fresh={s.hot||undefined}
        data-pad={s.pad||undefined} style={vars({'--mb-span':s.len})}>
        <div className="mby-part" aria-hidden="true">{s.len>=3?s.field+(s.pad?' ':' · ')+s.len:s.field}</div>
        {seq(s.len).map(b=>{
          const at=s.start+b
          return <button type="button" key={at} data-line={at%align===0||undefined}
            aria-label={'偏移 '+at+'，'+s.name+' 的第 '+(b+1)+' 字节'} aria-pressed={at===pick}
            onClick={()=>choose(at)} onKeyDown={navigate}><small>{at}</small><i/></button>
        })}
      </div>)}
      {seq(size-used).map(b=><div key={b} className="mby-empty" aria-hidden="true"/>)}
    </div>
    <div className="mby-probe" role="status">
      <code>+{pick} · {selected.name}</code>
      <span>第 {pick-selected.start+1} / {selected.len} 字节</span>
    </div>
    <div className="mby-key">
      <span>实色为成员</span><span>斜线为填充</span>
      {used<size&&<span>虚线为尚未放置</span>}
    </div>
  </>
}

function Bounds(p:Mem) {
  const {fig,values:v,index:i}=p
  const n=+v.n, cap=+v.capacity
  const stop=fig.slots.findIndex(s=>s.tone==='amber')
  const probe=useProbe(p,stop>=0?stop:i===1?cap-1:0)
  const {pick}=probe, label=fig.slots[pick].label
  const state=label==='NUL'?'结束符 · 0x00':label!=='·'?label+' · 0x'+hex(label.charCodeAt(0)):
    pick===stop?'计划写入 NUL':i===1&&pick===cap-1?'预留结束位置':'尚未写入'
  const plan=i<2?'待检查':stop<0?'拒绝写入':stop<n?'保留前 '+stop+' 字节':'完整接收'
  return <>
    <div className="mby-axis">
      <span>输入 · ASCII</span>
      <b data-tone={stop<0&&i>=2?'rose':'teal'}>{plan}</b>
    </div>
    <div className="mby-source" role="group" aria-label="源字符串">
      {seq(n).map(j=><code key={j} data-cut={i>=2&&j>=stop||undefined}>{String.fromCharCode(65+j)}</code>)}
      {!n&&<span>空串</span>}
    </div>
    <div className="mby-gate" data-closed={i>=2&&stop<0||undefined}>
      {i<2?'检查容量':stop<0?'不复制':stop+' B + 1 B'}
    </div>
    <Bank fig={fig} {...probe}/>
    <div className="mby-probe" role="status"><code>dst[{pick}]</code><span>{state}</span></div>
    {p.tune&&<div className="mby-slides">
      <label>容量 <b>{cap}</b><RangeInput min={2} max={8} value={cap} onChange={e=>p.tune?.({capacity:e.target.value})}/></label>
      <label>输入 <b>{n}</b><RangeInput min={0} max={9} value={n} onChange={e=>p.tune?.({n:e.target.value})}/></label>
    </div>}
  </>
}

type ReadState={used:number; calls:number; ret:number|null; status:string}
function Reads(p:Mem) {
  const {fig,index,values:v}=p
  const {used,ret}=p.frames[index].data as ReadState
  const count=fig.slots.length
  const start=used-Math.max(ret??0,0)
  const probe=useProbe(p,Math.max(0,used-1))
  const label=fig.slots[probe.pick].label
  const finished=index===p.frames.length-1
  // Only already executed calls can be inspected in the prediction view.
  const history=p.frames.slice(1,index+1).flatMap((f,j)=>{
    const state=f.data as ReadState
    return state.ret===null?[]:[{...state,index:j+1}]
  })
  const writer=history.find(s=>s.used>probe.pick)
  return <>
    <div className="mby-axis">
      <code>{finished?'有效区间 [0, '+used+')':'read(fd, buf + '+start+', '+(count-start)+')'}</code>
      {p.tune?<label>上限
        <select value={v.chunk} onChange={e=>p.change({...v,chunk:e.target.value})} aria-label="修改单次读取上限并从头运行">
          {[1,2,3].map(chunk=><option value={chunk} key={chunk}>{chunk} B</option>)}
        </select>
      </label>:<span>每次最多 {v.chunk} B</span>}
    </div>
    <div className="mby-progress" role="progressbar" aria-label="有效字节数" aria-valuenow={used} aria-valuemin={0} aria-valuemax={count}>
      <i style={{width:used/count*100+'%'}}/>
      <span style={{left:start/count*100+'%',width:(used-start)/count*100+'%'}}/>
    </div>
    <Bank fig={fig} {...probe}/>
    <div className="mby-probe" role="status">
      <code>buf[{probe.pick}]</code>
      {writer?<button type="button" className="mby-link" onClick={()=>p.jump(writer.index)}>
        {label} · 0x{hex(label.charCodeAt(0))} · 第 {writer.calls} 次读入
      </button>:<span>尚未读入</span>}
    </div>
    <div className="mby-calls" role="group" aria-label="各次 read 的返回值，点按回看">
      <span>调用记录</span>
      {history.map(call=><button key={call.index} type="button" onClick={()=>p.jump(call.index)}
        aria-current={index===call.index?'step':undefined} aria-label={'第 '+call.calls+' 次返回 '+call.ret}
        data-tone={call.ret===-1?'rose':call.ret===0?'amber':'teal'}>{call.ret}</button>)}
      {!history.length&&<span>尚未调用</span>}
    </div>
  </>
}

const views:Record<string,(p:Mem)=>React.JSX.Element>={'3.3':Endian,'3.9':Struct,'3.10':Bounds,'8.3':Reads}
export default function Memory(p:VisualProps) {
  if(p.id==='3.9'&&p.fig.kind==='trace'){
    const [names,sizes,align]=p.fig.rows.map(r=>r.cells)
    const bytes=sizes.reduce((n,s)=>n+Number(s),0)
    return <div className="mby" data-still={p.reduced||undefined} style={vars({'--mb-t':480/p.speed+'ms'})}>
      <div className="mby-inner">
        <div className="mby-axis"><span>字段大小 · 每格 1 B</span>
          {p.tune&&<label>b 的类型<select value={p.values.type} onChange={e=>p.tune?.({type:e.currentTarget.value})}>
            {['short','int','long'].map(t=><option key={t}>{t}</option>)}
          </select></label>}
        </div>
        <div className="mby-plan">
          {names.map((name,i)=><button key={name} type="button" disabled={!p.tune} onClick={()=>{p.pause();p.jump(i+1)}}
            aria-label={'放置字段 '+name+'，长度 '+sizes[i]+' 字节，对齐 '+align[i]+' 字节'}>
            <code>{name==='b'?p.values.type:'char'} <b>{name}</b></code>
            <div aria-hidden="true">{seq(Number(sizes[i])).map(j=><i key={j} style={{animationDelay:j*32+'ms'}}/>)}</div>
            <small>{sizes[i]} B · 对齐 {align[i]} B</small>
          </button>)}
        </div>
        <div className="mby-probe">
          <span>共 {bytes} B，未计填充</span><span>整体对齐 {Math.max(...align.map(Number))} B</span>
        </div>
        {p.tune&&<div className="mby-hint">点选字段查看它在结构体中的位置</div>}
      </div>
    </div>
  }
  const View=views[p.id]
  if(!View||p.fig.kind!=='memory'||!p.fig.slots.length) return <>{p.fallback}</>
  return <div className="mby" data-still={p.reduced||undefined} style={vars({'--mb-t':480/p.speed+'ms'})}>
    <div className="mby-inner">
      <div className="mby-title">{p.fig.title}</div>
      <View key={p.id} {...p} fig={p.fig}/>
      <Side fig={p.fig}/>
    </div>
  </div>
}

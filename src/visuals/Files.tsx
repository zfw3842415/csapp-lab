import {RangeInput} from '@/components/ui/dial'
import type {CSSProperties} from 'react'
import {Check, ChevronRight, FileText, FolderOpen, Terminal, X} from 'lucide-react'
import type {VisualProps} from './types'
import './Files.css'

type P=VisualProps
const data=<T,>(p:P,i=p.index)=>p.frames[i].data as T
const cells=(p:P,i:number,r:number)=>{
  const f=p.frames[i].fig
  return f.kind==='trace'?f.rows[r].cells:[]
}
const point=(x:number,y:number)=>({left:x+'%',top:y+'%'})
const wires={viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':true} as const

function Range({p,name,k,max}:{p:P;name:string;k:string;max:number}){
  return <label className="f10-range">
    {name}
    {p.tune && <RangeInput min={1} max={max} aria-label={name}
      value={p.values[k]} onChange={e=>p.tune?.({[k]:e.currentTarget.value})}/>}
    <b>{p.values[k]} B</b>
  </label>
}

type Location={current:string;kind:string;index:number;tried:string}
const tree:[string,number,number,number][]=[
  ['/',9,48,-1],['/home',29,32,0],['/dev',29,81,0],['/dev/tty',50,81,2],
  ['/home/li',50,14,1],['/home/li/src',71,14,4],['/home/li/src/a.c',91,14,5],
  ['/home/wu',50,48,1],['/home/wu/src',71,48,7],['/home/wu/src/a.c',91,48,8],
]
function Path({p}:{p:P}){
  const d=data<Location>(p)
  const trail=p.frames.slice(0,p.index+1).map(f=>(f.data as Location).current)
  const here=tree.find(([name])=>name===d.current)
  const cwd=p.values.cwd
  return <>
    <div className="f10-bar">
      <span>工作目录 <b>{cwd}</b></span>
      <div className="f10-parts">
        {p.values.mode.startsWith('/') && <b>/</b>}
        {cells(p,0,1).map((name,i)=>{
          const step=p.frames.findIndex(f=>(f.data as Location).index===i)
          return <span key={i}>
            {i>0 && <ChevronRight size={13}/>}
            <button type="button" disabled={!p.tune || step<0} onClick={()=>p.jump(step)}
              aria-label={'定位到路径分量 '+name} data-on={i===d.index} data-error={i===d.index && !!d.tried}>
              {name}
            </button>
          </span>
        })}
      </div>
    </div>
    <div className="f10-tree">
      <svg {...wires} className="f10-wires">
        {tree.slice(1).map(([path,x,y,parent])=>{
          const [other,a,b]=tree[parent]
          const traced=trail.some((loc,i)=>(loc===path && trail[i-1]===other)||(loc===other && trail[i-1]===path))
          return <path key={path} d={`M${a},${b} C${a+13},${b} ${x-13},${y} ${x},${y}`} data-on={traced}/>
        })}
      </svg>
      {here && <i className="f10-reticle" style={point(here[1],here[2])} data-error={!!d.tried}/>}
      {tree.map(([path,x,y])=>{
        const editable=p.tune && ['/','/home/li','/home/wu'].includes(path)
        const icon=path.endsWith('a.c')?<FileText/>:path.endsWith('tty')?<Terminal/>:<i className="f10-folder"/>
        const label=<>{icon}<b>{path.split('/').at(-1)||'/'}</b></>
        const props={className:'f10-node',style:point(x,y),'data-on':path===d.current,'data-cwd':path===cwd}
        return editable?<button type="button" key={path} {...props} aria-label={'切换工作目录到 '+path}
          aria-pressed={path===cwd} onClick={()=>p.tune?.({cwd:path})}>{label}</button>
          :<div key={path} {...props} title={path}>{label}</div>
      })}
    </div>
    <div className="f10-bar f10-foot">
      {d.tried?<b data-error>ENOENT · {d.tried}</b>:<span><b>{d.current||'选择起点'}</b> {d.kind}</span>}
      {p.tune && <small>点按 /、li 或 wu 切换工作目录</small>}
    </div>
  </>
}

type Meta={path:number|null;fd:number;chosen:{ino:number;bytes:number;bits:number}|null;ownerRead:boolean|null}
function Inodes({p}:{p:P}){
  const d=data<Meta>(p), split=d.path!==null && d.path!==d.fd
  const path=p.values.api==='stat', missing=d.path===null
  const documents=split?[d.fd,d.path!]:[d.fd]
  const fileY=split?75:50
  return <>
    <div className="f10-bar">
      <span><b>{path?'stat("report", &s)':'fstat(3, &s)'}</b></span>
      {p.tune && <small>点按左侧切换查询方式</small>}
    </div>
    <div className="f10-links">
      <svg {...wires} className="f10-wires">
        <path data-on={path} data-error={missing} d={`M30,25 C51,25 48,${split||missing?25:50} ${missing?60:76},${split||missing?25:50}`}/>
        <path data-on={!path} d={`M30,75 C51,75 48,${fileY} 76,${fileY}`}/>
      </svg>
      {missing && <div className="f10-broken"><X size={16}/> 已移除</div>}
      {['stat','fstat'].map((api,i)=>
        <button type="button" key={api} className="f10-source" disabled={!p.tune}
          style={{top:(25+i*50)+'%'}} aria-pressed={p.values.api===api} onClick={()=>p.tune?.({api})}>
          <b>{api}</b><span>{i?'fd 3':'report'}</span>
        </button>)}
      {documents.map(ino=>{
        const chosen=d.chosen?.ino===ino
        return <div className="f10-doc" key={ino} style={{top:(ino===d.fd?fileY:25)+'%'}} data-on={chosen}>
          <b>#{ino}</b><small>{ino===d.fd?'原文件':'新文件'}</small>
          <span>{chosen?d.chosen!.bytes+' B':ino===d.fd?p.values.size+' B':'未查询'}</span>
        </div>
      })}
    </div>
    <div className="f10-bar f10-answer">
      {d.chosen?<><span><b>#{d.chosen.ino}</b> {d.chosen.bytes} B · 0{d.chosen.bits.toString(8).padStart(3,'0')}</span>
        <span>所有者读位 <b>{d.ownerRead===null?'—':Number(d.ownerRead)}</b></span></>:
        <span data-error={p.index>=2}>{p.index>=2?'查询失败 · ENOENT':'等待查询'}</span>}
    </div>
    <div className="f10-foot"><Range p={p} name="原文件大小" k="size" max={32}/></div>
  </>
}

type Reader={i:number;errno:string;out:string[];closed:boolean}
function Directory({p}:{p:P}){
  const d=data<Reader>(p), entries=cells(p,0,0)
  const valid=d.i>=0 && !d.closed && cells(p,p.index,1)[0]!=='NULL'
  const failed=d.errno!=='0'
  const result=d.closed?'已关闭':d.i<0?'等待首次调用':valid?cells(p,p.index,1).join(' · '):'NULL'
  const current=Math.min(d.i,entries.length-1)
  return <>
    <div className="f10-bar">
      <span><FolderOpen size={17} aria-hidden/><b>{d.closed?'closedir':d.i<0?'opendir':'readdir'}</b> {result}</span>
      <span data-error={failed}>errno <b>{d.closed?'—':d.errno}</b></span>
    </div>
    <div className="f10-reel" data-closed={d.closed}>
      <div className="f10-runner" data-error={failed} style={{left:(d.closed?100:valid?current*20+10:failed?60:d.i<0?0:100)+'%'}}/>
      {entries.map((name,i)=>{
        const target=i+1, item=target<p.frames.length?cells(p,target,1):[]
        const seen=target<=p.index && item[0]===name
        const copied=d.out.includes(name)
        return <button type="button" className="f10-entry" key={name}
          aria-label={'读取目录项 '+name} disabled={!p.tune || item[0]!==name}
          onClick={()=>p.jump(target)} data-on={valid && i===current} data-seen={seen}>
          <span>{seen?item[1]:'·'}</span>
          <b>{name}</b>
          <i>{seen?copied?<Check size={16} aria-label="保留"/>:<X size={16} aria-label="跳过"/>:null}</i>
        </button>
      })}
    </div>
    <div className="f10-copies">
      <span>已复制 {d.out.length} 项</span>
      <div>{d.out.length?d.out.map(name=><b key={name}>{name}</b>):'∅'}</div>
    </div>
    <div className="f10-bar f10-foot">
      <span data-error={failed}>{d.closed?failed?'出错后关闭':'目录流已关闭':failed?'中途出错':!valid && d.i>=0?'正常读完':valid?d.out.includes(entries[current])?'保留名称':'跳过名称':'目录流就绪'}</span>
      {p.tune && <div className="f10-toggle">{['正常结束','中途出错'].map(io=>
        <button type="button" key={io} aria-pressed={p.values.io===io} onClick={()=>p.tune?.({io})}>{io}</button>)}</div>}
    </div>
  </>
}

type Stream={pos:number;buf:string;header:string;output:string;calls:number}
const line=(s:Stream)=>s.header+s.output
function Channels({p}:{p:P}){
  const d=data<Stream>(p), bytes=cells(p,0,0)
  const single=p.values.mode==='逐字节读'
  const direct=single || (p.values.mode==='混用 read' && p.index>0 && data<Stream>(p,p.index-1).header.endsWith('\n'))
  const held=direct && !!d.buf
  const previous=line(data<Stream>(p,Math.max(0,p.index-1))).length
  const end=p.index===p.frames.length-1
  const headline=d.header.endsWith('\n')?'首行完整':d.header?'读首行':'首行待取'
  return <>
    <div className="f10-bar">
      <span>{headline} · 目标正文 {p.values.n} B</span><b>read × {d.calls}</b>
    </div>
    <div className="f10-pipes" data-direct={direct}>
      <svg {...wires} className="f10-wires">
        <path d="M46,12 V88" data-on={!direct}/>
        <path d="M65,12 H83 Q91,12 91,22 V78 Q91,88 83,88 H65" data-on={direct}/>
      </svg>
      <span className="f10-bypass">read</span>
      <div className="f10-bays" style={{'--cols':bytes.length} as CSSProperties}>
        {['内核','RIO','应用'].map((name,i)=><div className="f10-bay" key={name} data-held={i===1 && held}>
          <span>{name}<b>{i===1?single?'未使用':d.buf.length+' B':(i?line(d).length:bytes.length-d.pos)+' B'}</b></span>
          <div aria-hidden="true">{bytes.map((_,j)=><i key={j}/>)}</div>
        </div>)}
        {bytes.map((label,i)=>{
          const ch=label==='↵'?'\n':label
          const pending=d.buf.indexOf(ch), delivered=line(d).indexOf(ch)
          const level=delivered>=0?2:pending>=0?1:0
          const col=level===2?delivered:level===1?pending:i
          const step=p.tune?p.frames.findIndex(f=>line(f.data as Stream).includes(ch)):-1
          return <button key={ch} type="button" disabled={!p.tune || step<0}
            className="f10-byte" aria-label={`${label==='↵'?'换行':label} 位于${['内核','RIO','应用'][level]}`}
            data-lane={level} data-held={held && level===1}
            data-bypass={direct && p.previous===p.index-1 && delivered>=previous}
            style={{'--x':col,'--y':level,'--origin':i,'--delay':Math.max(0,delivered-previous)} as CSSProperties}
            onClick={()=>p.jump(step)}>{label}</button>
        })}
      </div>
    </div>
    <div className="f10-bar f10-answer">
      <span data-error={held}>{held?'留在 RIO · '+d.buf:direct?'直接调用 read':'使用同一 rio_t'}</span>
      <span data-error={end && d.output.length<+p.values.n}>正文 <b>{d.output||'∅'}</b></span>
    </div>
    <div className="f10-foot"><Range p={p} name="单次读取上限" k="cap" max={6}/></div>
  </>
}

export default function Files(p:VisualProps){
  const View=({'10.2':Path,'10.6':Inodes,'10.7':Directory,'10.11':Channels} as Record<string,typeof Path>)[p.id]
  if(!View || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <div className="f10" data-static={p.reduced} style={{'--f10-ms':(p.reduced?0:500/p.speed)+'ms'} as CSSProperties}>
    <div className="f10-view"><View p={p}/></div>
  </div>
}

import { useState, type CSSProperties, type PointerEvent } from 'react'
import {
  ArrowLeft, ArrowRight, ArrowUp, ChevronDown, CircleAlert, FileText,
  Folder, Globe2, LockKeyhole, Mail, Minus, Monitor, Plus, Repeat2, Server, Terminal, Unplug,
} from 'lucide-react'
import type { VisualProps } from './types'
import './Web.css'

type Props = VisualProps
const hex = (n:number) => n.toString(16).toUpperCase().padStart(2,'0')
const raw = (s:string) => new TextEncoder().encode(s)

function Target({p, choices}:{p:Props, choices:string[]}) {
  const field = p.id === '11.6' ? 'uri' : 'path'
  return <div className="webx-target">
    <strong>{p.values.mode}</strong>
    {p.tune ? <label>
      <select aria-label="请求目标" value={p.values[field]} onFocus={p.pause} onChange={e => {
        const patch = {[field]:e.target.value}
        if (field === 'uri') p.change({...p.values, ...patch})
        else p.tune?.(patch)
      }}>
        {choices.map(x => <option key={x}>{x}</option>)}
      </select>
      <ChevronDown size={15}/>
    </label> : <code>{p.values[field]}</code>}
  </div>
}

type Pair = [string,string,string,string]
function Endpoint(p:Props) {
  const [focus, setFocus] = useState({step:-1, byte:0})
  const [base, setBase] = useState<boolean>()
  const decimal = base ?? p.index===0
  const [original, setOriginal] = useState(false)
  const hosts = p.frames[0].data!.hosts as string[]
  const {first, other, changed, distinct} = p.frames[4].data as {
    first:Pair, other:Pair, changed:number[], distinct:boolean
  }
  const resolving = p.index < 2, compare = p.index === 4
  const candidate = compare && !original
  const fields = candidate ? other : first
  const port = +p.values.port
  const selected = focus.step === p.index ? focus.byte : resolving ? 3 :
    compare && changed[0] === 2 ? 9 : 5
  const groups = resolving ? ['A 记录 1','A 记录 2'] : ['客户','服务端']
  const rows = groups.map((name,i) => {
    const ip = resolving ? hosts[i] : fields[2*i]
    const number = resolving ? first[3] : fields[2*i+1]
    const data = [...ip.split('.').map(Number), +number >> 8, +number & 255]
    return {name, ip, number, data}
  })
  const byte = rows[Math.floor(selected/6)].data[selected%6]
  const binary = byte.toString(2).padStart(8,'0')
  return <div className="webx-ip">
    <div className="webx-between">
      <button type="button" className="webx-name" onClick={() => p.jump(0)} aria-label="查看域名的两条 A 记录">
        <Globe2 size={17}/>lab.example
      </button>
      <div className="webx-switch" role="group" aria-label="字节显示进制">
        {['HEX','DEC'].map((n,i) => <button type="button" key={n} aria-pressed={decimal===!!i}
          aria-label={i ? '十进制' : '十六进制'} onClick={() => {p.pause(); setBase(!!i)}}>{n}</button>)}
      </div>
    </div>
    <div className="webx-fields">
      <button type="button" onClick={() => p.jump(1)} data-current={p.index===1}>IPv4 · 32 位</button>
      <button type="button" onClick={() => p.jump(2)} data-current={p.index===2}>端口 · 16 位</button>
    </div>
    {rows.map(({name, ip, number, data}, i) => <div key={i} className="webx-endpoint">
      <div className="webx-fields"><span>{name} <code>{ip}</code></span><code>{number}</code></div>
      <div className="webx-octets">
        {data.map((b,j) => {
          const k = i*6+j, isPort = j>=4
          const mark = compare && changed.includes(i*2 + Number(isPort))
          return <button type="button" key={j} aria-pressed={selected===k} data-port={isPort} data-diff={mark}
            aria-label={name + (isPort ? '端口' : '地址') + '第'+(isPort ? j-3 : j+1)+'个字节，十六进制 '+hex(b)+'，十进制 '+b}
            onClick={() => {p.pause(); setFocus({step:p.index,byte:k})}}>
            <b key={b}>{decimal ? b : hex(b)}</b>
            <span aria-hidden="true">{Array.from({length:8}, (_,bit) =>
              <i key={bit} data-bit={!!(b & (128>>bit))}/>)}</span>
          </button>
        })}
      </div>
    </div>)}
    {p.index===2 && p.tune && (selected===4 || selected===5) ?
      <div className="webx-between webx-inspect">
        <div className="webx-bits" role="group" aria-label="切换选中字节中的位，改变首个客户端口">
          {[...binary].map((value,k) => {
            const bit = (selected===4 ? 15 : 7)-k
            const next = port ^ (1<<bit)
            return <button type="button" key={k} disabled={next<1024 || next>65534} aria-pressed={value==='1'}
              aria-label={'端口第 '+bit+' 位，权值 '+(1<<bit)} onClick={() => p.tune?.({port:String(next)})}>
              {value}
            </button>
          })}
        </div>
        <code>0x{hex(byte)} = {byte}</code>
      </div> : <div className="webx-between webx-inspect">
      <span>选中字节</span>
      <code>{binary.slice(0,4)} {binary.slice(4)} = 0x{hex(byte)} = {byte}</code>
    </div>}
    {compare ? <div className="webx-between webx-compare">
      <div className="webx-switch" role="group" aria-label="切换四元组">
        {['连接一','候选'].map((n,i) => <button type="button" key={n} aria-pressed={candidate===!!i}
          onClick={() => setOriginal(!i)}>{n}</button>)}
      </div>
      <span>{distinct ? (changed[0]===1 ? '客户端口' : '服务地址')+'不同' : '四项相同'}
        {distinct && <code>　{first[changed[0]]} → {other[changed[0]]}</code>}
      </span>
    </div> : <div className="webx-between webx-compare">
      <span>{resolving ? '高位字节在左' : p.index===2 ? '首个客户端口' : 'TCP · 连接一'}</span>
      {p.index!==2 ? <button type="button" onClick={() => p.jump(p.index+1)}>
        {p.index===0 ? '查看地址' : p.index===1 ? '查看端口' : '比较四元组'} <ArrowRight size={15}/>
      </button> : <div className="webx-stepper">
        {p.tune && <button type="button" aria-label="端口减少 1" disabled={port<=1024}
          onClick={() => p.tune?.({port:String(port-1)})}><Minus size={15}/></button>}
        <code>{port}</code>
        {p.tune && <button type="button" aria-label="端口增加 1" disabled={port>=65534}
          onClick={() => p.tune?.({port:String(port+1)})}><Plus size={15}/></button>}
      </div>}
    </div>}
  </div>
}

// Each mark occupies its actual share of the bytes. The line buttons below
// keep even a two-byte CRLF selectable on a small screen.
type Unit = {text:string, size:number, end:boolean, body:boolean, space?:boolean}
function Http(p:Props) {
  const [focus, setFocus] = useState({step:-1, part:0})
  const i = p.index, local = i===2, reply = i>=3
  const request = String(p.frames[1].data!.request)
  const content = String(p.frames[2].data!.content)
  const headers = String(p.frames[3].data!.headers)
  const d = p.frames[i].data!
  const lines = (reply ? headers : request).split('\r\n').slice(0, i===0 ? 1 : -1)
  const units:Unit[] = i===0
    ? lines[0].split(' ').map((text,k) => ({text, size:raw(text).length+(k===2 ? 2 : 1), end:k===2, body:false, space:k<2}))
    : local ? Array.from(content, text => ({text, size:raw(text).length, end:false, body:true}))
    : lines.map(text => ({text, size:raw(text).length+2, end:true, body:false}))
  if (i===4) units.push({text:String(d.body), size:Number(d.actual), end:false, body:true})
  const total = units.reduce((sum,u) => sum+u.size,0)
  const selected = Math.min(units.length-1, focus.step===i ? focus.part : local || i===0 ? 0 : i===3 ? 2 : units.length-1)
  const part = units[selected], offset = units.slice(0,selected).reduce((sum,u) => sum+u.size,0)
  const select = (part:number) => {p.pause(); setFocus({step:i,part})}
  const scrub = (e:PointerEvent<HTMLDivElement>) => {
    if (!total || e.type==='pointermove' && !e.currentTarget.hasPointerCapture(e.pointerId)) return
    if (e.type==='pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    const box = e.currentTarget.getBoundingClientRect()
    const x = Math.min(total-1,Math.max(0,Math.floor((e.clientX-box.left)*total/box.width)))
    let n = 0
    select(units.findIndex(u => (n+=u.size)>x))
  }
  const caption = ['请求行 · SP 表示空格','请求','本地内容 · UTF-8','响应首部及状态行','完整响应'][i]
  const method = p.values.mode==='GET' ? 'HEAD' : 'GET'
  return <div className="webx-http">
    <div className="webx-between">
      <Target p={p} choices={['/note.txt','/missing.txt']}/>
      {i===4 && p.tune ? <button type="button" className="webx-flip" onClick={() => p.tune?.({mode:method})}>
        <Repeat2 size={16}/>换用 {method}
      </button> : <code>{local ? String(d.status) : 'HTTP/1.1'}</code>}
    </div>
    <div className="webx-wire" data-reply={reply}>
      <button type="button" onClick={() => p.jump(0)} aria-label="回到客户端请求行"><Monitor size={22}/>客户</button>
      <div><span style={{left:[0,52,100,48,0][i]+'%'}}>
        {local ? <FileText size={17}/> : reply ? <ArrowLeft size={18}/> : <ArrowRight size={18}/>}
      </span></div>
      <button type="button" onClick={() => p.jump(2)} aria-label="查看服务端的资源"><Server size={22}/>服务端</button>
    </div>
    <div className="webx-between"><span>{caption}</span><b>{total} B</b></div>
    <div className="webx-scale" aria-hidden="true" data-pan onPointerDown={scrub} onPointerMove={scrub}>
      {units.map((u,j) => <i key={j} data-idx={j%2} data-body={u.body} data-active={j===selected}
        style={{width:(total ? u.size/total*100 : 0)+'%'}}/>)}
    </div>
    {local && p.tune && p.values.path==='/note.txt' && <label className="webx-editor">编辑内容
      <input aria-label="编辑本地文本内容" value={p.values.source} maxLength={20}
        onFocus={p.pause} onChange={e => p.tune?.({source:e.target.value})}/>
    </label>}
    <div className={'webx-units'+(local ? ' webx-characters' : '')}>
      {!units.length && <span>空文件 · 0 B</span>}
      {units.map((u,j) => <button type="button" key={j} onClick={() => select(j)} aria-pressed={j===selected}
        data-body={u.body} aria-label={local ? '第'+(j+1)+'个码点，'+u.text+'，'+u.size+' 字节' : undefined}>
        <code dir="auto">{u.text || (u.end ? '空行' : p.values.mode==='HEAD' ? 'HEAD · 无正文' : '空正文')}</code>
        {(u.end || u.space) && <small>{u.end ? 'CRLF' : 'SP'}</small>}<span>{u.size} B</span>
      </button>)}
    </div>
    <div className="webx-between webx-inspect">
      {part?.size ? <>
        <code>偏移 {offset}{part.size>1 && '–'+(offset+part.size-1)}</code>
        <code>{part.space ? (part.size-1)+' + 1 = '+part.size+' B' :
          part.end ? (part.size-2)+' + 2 = '+part.size+' B' :
          local ? Array.from(raw(part.text),hex).join(' ') : '正文 '+part.size+' B'}</code>
      </> : <span>{local ? '没有可编码的字符' : '实际发送的正文为 0 B'}</span>}
    </div>
  </div>
}

const routes = ['/', '/cgi-bin/sum?8&9', '/cgi-bin/sum?120&30', '/missing.txt', '/private.txt']
const stages = [
  ['接收', 12.5, 13, Unplug], ['方法', 37.5, 13, Mail], ['映射', 62.5, 13, Folder],
  ['权限', 87.5, 13, LockKeyhole], ['错误',37.5,50,CircleAlert], ['静态',62.5,50,FileText],
  ['CGI',87.5,50,Terminal], ['响应',62.5,87,ArrowLeft], ['关闭',12.5,87,Unplug],
] as const
const paths:[number,number,string][] = [
  [0,1,'H37.5'], [1,2,'H62.5'], [2,3,'H87.5'], [1,4,'V50'],
  [2,4,'C62.5 34 37.5 27 37.5 50'], [3,4,'C87.5 35 37.5 25 37.5 50'],
  [3,5,'C87.5 34 62.5 27 62.5 50'], [3,6,'V50'],
  [4,7,'C37.5 79 62.5 63 62.5 87'], [5,7,'V87'], [6,7,'C87.5 79 62.5 63 62.5 87'],
  [7,8,'H12.5'], [8,0,'V13'],
]

function Tiny(p:Props) {
  const current = p.frames[p.index], d = current.data!
  const log = p.fig.kind === 'table' ? p.fig.data : []
  const route:number[] = [0,1]
  if (p.frames.some(f => f.label==='资源映射')) route.push(2)
  if (p.frames.some(f => f.label==='权限检查')) route.push(3)
  const branch = p.frames.find(f => f.label==='静态路径') ? 5 : p.frames.find(f => f.label==='CGI 参数') ? 6 : 4
  if (branch!==4) route.push(branch)
  route.push(7,8)
  const active = route[p.index], visited = route.slice(0,p.index+1)
  if (branch===4 && visited.includes(7)) visited.splice(visited.indexOf(7),0,4)
  if (active===8) visited.push(0)
  const reached = (a:number,b:number) => visited.some((s,j) => s===a && visited[j+1]===b)
  const event = (j:number) => j===4 && branch===4 ? route.indexOf(7) : route.indexOf(j)
  const go = (j:number) => {
    if (event(j)>=0) p.jump(event(j))
    else p.change({...p.values, mode:'GET', uri:routes[j===4 ? 3 : j===6 ? 1 : 0]})
  }
  const detail = active===7 && d.payload!==undefined ? String(d.payload)+' · '+d.length+' B' :
    active===8 ? 'fd 4 已关闭' : log.at(-1)?.[1]
  return <div className="webx-tiny">
    <div className="webx-between">
      <Target p={p} choices={routes}/>
      <span className="webx-listen">fd 3 监听中</span>
    </div>
    <div className="webx-path" role="group" aria-label="TINY 处理路径。点选节点可回放，点选其他分支可换一份请求。">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {paths.map(([from,to,line]) => {
          const path = 'M'+stages[from][1]+' '+stages[from][2]+line
          return <g key={path}>
            <path d={path} vectorEffect="non-scaling-stroke"/>
            <path d={path} vectorEffect="non-scaling-stroke" pathLength="1" data-lit={reached(from,to)}/>
          </g>
        })}
      </svg>
      <ArrowUp className="webx-back" size={16} aria-hidden="true"/>
      {stages.map(([title,x,y,Icon],j) => {
        const switchable = j>=4 && j<=6 && !!p.tune
        const state = active===j ? 'current' : visited.includes(j) ? 'past' : 'idle'
        return <button type="button" key={title} style={{left:x+'%', top:y+'%'}}
          data-state={state} data-branch={j} disabled={event(j)<0 && !switchable}
          aria-current={active===j ? 'step' : undefined} onClick={() => go(j)}
          aria-label={event(j)<0 && switchable ? '切换到'+title+'请求' : title}>
          <Icon size={16}/>{j===4 && visited.includes(4) ? String(d.status) : title}
        </button>
      })}
    </div>
    <div className="webx-between webx-inspect">
      <strong>{active===7 ? String(d.status)+' · '+d.owner : current.label}</strong>
      <code>{detail}</code>
    </div>
    <div className="webx-tip">{active===8 ? '主进程回到 accept，等待下一位客户' :
      active===6 ? '父进程发送状态行，子进程接管标准输出' :
      active===7 ? '正文写入已连接的 fd 4' :
      p.tune ? '点选错误、静态或 CGI，比较三条处理路径' : '沿着高亮线路查看请求去向'}</div>
  </div>
}

export default function Web(p:Props) {
  const Lab = p.id==='11.3' ? Endpoint : p.id==='11.5' ? Http : p.id==='11.6' ? Tiny : null
  if (!Lab || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <div className="webx" data-reduced={p.reduced}
    style={{'--wx-time':(460/p.speed)+'ms'} as CSSProperties}>
    <Lab {...p}/>
  </div>
}

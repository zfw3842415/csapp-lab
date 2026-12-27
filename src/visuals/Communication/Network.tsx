import { useId } from 'react'
import { ArrowRight, ChevronsRight, CornerDownLeft, Server } from 'lucide-react'
import type { VisualProps } from '../types'
import { Dial, Options, follow, frame, ink } from './common'

type NetworkState = {
  routers: number, payload: number, tcpBytes: number, ipBytes: number, frameBytes: number,
  phase: 'app' | 'tcp' | 'ip' | 'link' | 'router' | 'receive' | 'deliver',
  hop: number, ttl: number, sent: number, srcMac: string, dstMac: string, dstIp: string
}

type SocketState = {
  phase: 'socket' | 'bind' | 'listen' | 'connect' | 'accept' | 'echo' | 'close',
  socket: number, port: number, n: number, current: number, pending: number[],
  open: {client: number, fd: number}[], closed: number[]
}

// The same endpoint appears at both ends of a route and in the socket rack.
// Inline IDs are local to one illustration, including when the dialog is open.
function Device({router = false}: {router?: boolean}) {
  const id = useId()
  return <svg className="cmx-device" viewBox="0 0 80 66" aria-hidden="true">
    <defs>
      <linearGradient id={id} x1="0" x2=".26" y1="0" y2="1">
        <stop stopColor="var(--cmx-alum)"/>
        <stop offset=".96" stopColor="var(--cmx-metal)"/>
      </linearGradient>
    </defs>
    {router ? <>
      <path d="M7 24V43a33 13 0 0 0 66 0V24" fill={'url(#'+id+')'} stroke="var(--cmx-frame)"/>
      <ellipse cx="40" cy="24" rx="33" ry="13" fill="var(--cmx-paper)" stroke="var(--cmx-frame)"/>
      <path d="m20 16 15 6m-5-5 5 5-10 1m35-7-15 6m5-5-5 5 10 1M35 26l-15 5m4-4-4 4h9m16-5 15 5m-4-4 4 4h-9"
        fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
      {[25,32,39,46,53].map(x => <rect x={x-2} y={43-Math.abs(39-x)*.11} key={x} width="4" height="3" rx=".9" fill="currentColor"/>)}
    </> : <>
      <path d="M34 47H46L48 59H32Z" fill={'url(#'+id+')'} stroke="var(--cmx-frame)"/>
      <rect x="6" y="5" width="68" height="45" rx="5" fill={'url(#'+id+')'} stroke="var(--cmx-frame)"/>
      <rect x="9" y="8" width="62" height="36" rx="2.4" fill="currentColor"/>
      <path d="M17 18l5 5-5 5m10 0h10" stroke="var(--cmx-paper)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
      <path d="M26 60h28" stroke="var(--cmx-frame)" strokeWidth="2.8" strokeLinecap="round"/>
    </>}
  </svg>
}

function Route({p, d}: {p: VisualProps, d: NetworkState}) {
  const hops = d.routers + 1
  const point = d.phase === 'link' ? d.hop + .5 :
    d.phase === 'router' ? d.hop : d.phase === 'receive' || d.phase === 'deliver' ? hops : 0
  const seek = (phase: NetworkState['phase'], hop?: number) => follow(p,i => {
    const step = frame<NetworkState>(p,i)
    return step.phase === phase && (hop == null || step.hop === hop)
  })
  return <div className="cmx-route" role="group" aria-label="选择主机、路由器或链路，查看该处的数据">
    <div className="cmx-track">
      {Array.from({length: hops}, (_,i) =>
        <button type="button" key={i} className="cmx-link" aria-label={'查看第'+(i+1)+'段链路的帧'}
          aria-current={point===i+.5 ? 'step' : undefined} onClick={() => seek('link',i)}
          style={{left:i/hops*100+'%', width:100/hops+'%'}} data-past={point>i+.5}/>
      )}
      {Array.from({length: hops + 1}, (_,i) => {
        const router = i!==0 && i!==hops
        const label = router ? 'R'+i : i===0 ? '主机 A' : '主机 B'
        return <button type="button" className="cmx-router" aria-label={'查看'+label+'处的数据'}
          aria-current={point===i ? 'step' : undefined} style={{left:i/hops*100+'%'}} key={i}
          onClick={() => router ? seek('router',i) : seek(i===0 ? 'app' : 'receive')}>
          <Device router={router}/><span>{label}</span>
        </button>
      })}
      <span className="cmx-envelope" style={{left: point/hops*100+'%',opacity: d.phase==='link' ? 1 : 0}} aria-hidden="true">
        <ChevronsRight size={16}/>
      </span>
    </div>
  </div>
}

const parts = [
  ['帧头','link','amber'], ['IP','ip','jade'], ['TCP','tcp','violet'],
  ['数据','app','sky'], ['帧尾','link','amber']
] as const

export function Network(p: VisualProps) {
  const d = frame<NetworkState>(p)
  const {phase, hop, payload, tcpBytes, ipBytes, frameBytes} = d
  const link = phase === 'link', ip = phase === 'ip' || phase === 'router'
  const tcp = phase === 'tcp' || phase === 'receive'
  const bytes = [14, ipBytes-tcpBytes, tcpBytes-payload, payload, frameBytes-ipBytes-14]
  const total = link ? frameBytes : ip ? ipBytes : tcp ? tcpBytes : payload
  const label = link ? '以太网帧' : ip ? 'IP 数据报' : tcp ? 'TCP 段' : '应用数据'
  return <div className="cmx-net">
    <div className="cmx-between cmx-address">
      <span className="cmx-num">192.0.2.1 <ArrowRight size={15}/>{d.dstIp}</span>
      <span className="cmx-num">TTL {phase==='app'||phase==='tcp' ? '—' : d.ttl}</span>
    </div>
    <Route p={p} d={d}/>
    <div className="cmx-between cmx-net-head">
      <span><strong>{label}</strong> <b className="cmx-num">{total} B</b></span>
      {link || phase==='router' ? <span>{link ? 'MAC' : '下一跳'}　{d.srcMac} → {d.dstMac}</span>
        : <span>点选各层查看封装</span>}
    </div>
    <div className="cmx-parts" role="group" aria-label="封装结构，示意宽度不按字节数缩放">
      {parts.map(([name, layer, hue], i) => {
        const on = layer==='app' || link || (layer==='ip' && ip) || (layer==='tcp' && (tcp || ip))
        return <button type="button" key={name} data-on={on} style={ink(hue)}
          aria-label={name + (on ? '，'+bytes[i]+' 字节' : '，当前未封装') + '。跳到添加这一层时'}
          onClick={() => follow(p, j => {
            const s = frame<NetworkState>(p,j)
            return s.phase===layer && (layer!=='link'||s.hop===hop)
          })}>
          <span>{name}</span><b className="cmx-num">{on ? bytes[i] : '—'}</b>
        </button>
      })}
    </div>
    <div className="cmx-between cmx-sum">
      <span>单位 B · 宽度仅示意</span>
      <span>累计发送　<b className="cmx-num">{d.sent} B</b></span>
    </div>
    <Dial p={p} field="bytes" min={16} max={1460} label="应用数据" unit=" B"/>
  </div>
}

function Listener({p, d}: {p: VisualProps, d: SocketState}) {
  const state = d.phase==='socket' ? '未绑定' : d.phase==='bind' ? '已绑定' : '监听中'
  return <div className="cmx-listener">
    <div className="cmx-server" data-on={state==='监听中'}>
      <Server size={28} aria-hidden="true"/>
      <span>服务端 <b className="cmx-num">fd {d.socket}</b></span>
      <span>{state} {d.phase!=='socket' && <b className="cmx-num">:{d.port}</b>}</span>
    </div>
    <div className="cmx-fifo">
      <span>等待 accept</span>
      <div className="cmx-queue" role="group" aria-label="已连接队列，左侧为队首">
        <CornerDownLeft size={15} aria-hidden="true"/>
        <div style={{maxWidth:d.n * 44}}>
          {d.pending.map((client,i) =>
            <button type="button" className="cmx-num" key={client}
              aria-label={'队列第'+(i+1)+'位，查看服务端接收 C'+client} style={{left:i*100/d.n+'%',width:100/d.n+'%'}}
              onClick={() => follow(p,j => {
                const step = frame<SocketState>(p,j)
                return step.phase==='accept' && step.current===client
              })}>C{client}</button>)}
          {!d.pending.length && <span>空</span>}
        </div>
      </div>
    </div>
  </div>
}

export function Sockets(p: VisualProps) {
  const d = frame<SocketState>(p)
  return <div className="cmx-sockets">
    <Listener p={p} d={d}/>
    <div className="cmx-between cmx-socket-head">
      <span>待接收 <b>{d.pending.length}</b></span>
      <span>已接收且打开 <b>{d.open.length}</b></span>
      <span>已关闭 <b>{d.closed.length}</b></span>
    </div>
    <div className="cmx-clients" role="group" aria-label="点击客户，逐次跟踪连接事件">
      {Array.from({length: d.n},(_,i) => {
        const client = i+1
        const open = d.open.find(c => c.client===client), current = d.current===client
        const echo = current && d.phase==='echo'
        const status = open ? 'fd '+open.fd : d.closed.includes(client) ? '已关闭' :
          d.pending.includes(client) ? '排队中' : '待连接'
        const tone = echo ? 'jade' : open ? 'sky' : d.pending.includes(client) ? 'amber' : 'slate'
        return <button type="button" key={client} data-open={!!open} data-pending={d.pending.includes(client)} data-current={current}
          style={ink(tone)} onClick={() => follow(p,j => frame<SocketState>(p,j).current===client)}
          aria-label={'C'+client+'，客户源端口 '+(50000+client)+'，'+status+(echo?'，回送中':'')+'。跟踪下一次事件'}>
          <span className="cmx-jack"><b className={open ? 'cmx-num' : ''}>{status}</b></span>
          <span className="cmx-cable">{echo && <span className="cmx-num">3 B</span>}</span>
          <Device/>
          <b className="cmx-num">C{client}</b>
          <span className="cmx-num">:{50000+client}</span>
        </button>
      })}
    </div>
    <div className="cmx-between cmx-socket-foot">
      <span>点选客户跟踪连接</span>
      <Options name="客户数" p={p} field="n" choices={['2','3','4']}/>
    </div>
  </div>
}

import { ArrowRight, Check, LockKeyhole, LockKeyholeOpen } from 'lucide-react'
import type { VisualProps } from '../types'
import { Dial, Options, follow, frame, ink } from './common'

const threads = ['A','B'] as const
const locks = ['X','Y'] as const
const axes = [0,1,2,3]
const progress = ['起点','读','加','写']
type Thread = (typeof threads)[number]
type Lock = (typeof locks)[number]
type CountState = {
  actor: Thread | '', owner: Thread | '', counter: number, initial: number,
  regs: [number|null,number|null], pc: [number,number],
  op: 'start' | 'read' | 'add' | 'write' | 'lock' | 'wait' | 'unlock'
}
type LockState = {
  actor: Thread | '', op: 'start' | 'lock' | 'wait' | 'unlock',
  owners: (Thread|'')[], waiting: (Lock|'')[], orders: ('XY'|'YX')[],
  done: boolean[], deadlock: boolean
}
const coord = (n: number) => n/3*100+'%'

function Progress({p,d}: {p: VisualProps, d: CountState}) {
  const hits = new Map<number,number[]>()
  // Synchronization can move time forward without moving either coordinate.
  // Keep all visits so clicking the same dot can revisit an earlier lock event.
  for (let i=0; i<=p.index; i++) {
    const [x,y] = frame<CountState>(p,i).pc
    const key = x+4*y
    hits.set(key,[...(hits.get(key)??[]),i])
  }
  const point = d.pc[0] + 4*d.pc[1]
  const danger = d.pc.every(v => v===1 || v===2)
  return <div className="cmx-progress">
    <div className="cmx-plane" role="group" aria-label={'线程进度，A 已执行 '+d.pc[0]+' 步，B 已执行 '+d.pc[1]+' 步。点选走过的位置回看。'}>
      <span className="cmx-ax-x">A →</span><span className="cmx-ax-y">B ↑</span>
      <span className="cmx-zone" data-danger={danger}/>
      {axes.map(i => <div key={i} className="cmx-guides" aria-hidden="true">
        <span className="cmx-line-x" style={{bottom:coord(i)}}/>
        <span className="cmx-line-y" style={{left:coord(i)}}/>
        <span className="cmx-tick-x" style={{left:coord(i)}}>{progress[i]}</span>
        {i>0 && <span className="cmx-tick-y" style={{bottom:coord(i)}}>{progress[i]}</span>}
      </div>)}
      {p.frames.slice(1,p.tune ? undefined : p.index+1).map((_,i) => {
        const [x,y] = frame<CountState>(p,i).pc
        const [tx,ty] = frame<CountState>(p,i+1).pc
        if (tx===x && ty===y) return null
        const horizontal = tx!==x
        return <span key={i} aria-hidden="true" className="cmx-stride" data-x={horizontal}
          style={{left:coord(x),bottom:coord(y),
            width:horizontal ? coord(i<p.index ? 1 : 0) : 3,
            height:horizontal ? 3 : coord(i<p.index ? 1 : 0)}}/>
      })}
      {axes.flatMap(x => axes.map(y => {
        const key = x + 4*y, visits = hits.get(key)
        const style = {left:coord(x),bottom:coord(y)}
        if (!visits) return <span className="cmx-dot" key={key} style={style}/>
        const to = visits[visits.length-1]===p.index ? visits[0] : visits[visits.length-1]
        return <button type="button" key={key} style={style} className="cmx-dot"
          aria-current={key===point?'step':undefined} onClick={() => p.jump(to)}
          aria-label={'A '+progress[x]+'，B '+progress[y]+'。回看第 '+(to+1)+' 步'}/>
      }))}
      <span className="cmx-cursor" aria-hidden="true" style={{left:coord(d.pc[0]),bottom:coord(d.pc[1])}} data-danger={danger}/>
    </div>
    <div className="cmx-zone-label"><i/> 危险区内，两个线程都已读且未写回</div>
  </div>
}

function Register({p, d, i}: {p: VisualProps, d: CountState, i: number}) {
  const actor = threads[i]
  const recent = p.frames.slice(0,p.index+1).reverse().find(f => f.data?.actor===actor)
  const action = (recent?.data as CountState|undefined)?.op ?? 'start'
  const label = {start:'就绪',read:'已读',add:'已加 1',write:'已写回',lock:'获许可',wait:d.owner ? '等待' : '可申请',unlock:'已归还'}[action]
  return <button type="button" className="cmx-register" title={'前往线程 '+actor+' 的下一次操作'} onClick={() => follow(p,j => frame<CountState>(p,j).actor===actor)}
    aria-label={'线程 '+actor+'，'+label+'，寄存器 '+(d.regs[i]??'空')+'。前往下一次操作'}
    style={ink(i ? 'jade' : 'sky')} data-active={actor===d.actor}>
    <b className="cmx-num">{actor}</b><span>{label}</span>
    <b className="cmx-num">r = {d.regs[i] ?? '—'}</b>
  </button>
}

export function Counter(p: VisualProps) {
  const d = frame<CountState>(p)
  const guarded = p.values.mode==='互斥保护'
  return <div className="cmx-counter">
    <Progress p={p} d={d}/>
    <div className="cmx-counter-body">
      <div className="cmx-between cmx-shared">
        <span>共享计数器</span>
        <b className="cmx-num" key={d.op==='write' ? p.index : 'read'} data-write={d.op==='write'}>{d.counter}</b>
      </div>
      <div className="cmx-permit" data-locked={!!d.owner}>
        {d.owner ? <LockKeyhole size={15}/> : <LockKeyholeOpen size={15}/>}
        {guarded ? <><b className="cmx-num">s = {d.owner ? 0 : 1}</b><span>{d.owner ? d.owner+' 持有' : '可进入'}</span></> : <span>未启用信号量</span>}
      </div>
      <div className="cmx-registers" role="group" aria-label="点选线程，前往它的下一次操作">
        <Register p={p} d={d} i={0}/><Register p={p} d={d} i={1}/>
      </div>
      <Dial p={p} field="n" min={0} max={20} label="初值"/>
    </div>
  </div>
}

const positions = {A:[200,42], B:[200,208], X:[48,125], Y:[352,125]}
function position(id: Thread|Lock) {
  const [x,y] = positions[id]
  return {left:x/4+'%',top:y/2.5+'%'}
}

// An allocation edge points to the holder. A request points the other way.
// Place the arrow in the middle so its tip stays clear of both nodes.
function Edge({from,to,cycle}: {from: Thread|Lock, to: Thread|Lock, cycle: boolean}) {
  const [x,y] = positions[from], [u,v] = positions[to]
  const dx = u-x, dy = v-y, degrees = Math.atan2(dy,dx)*180/Math.PI
  const request = from==='A' || from==='B'
  const transform = 'translate('+(x+dx*.55)+' '+(y+dy*.55)+') rotate('+degrees+')'
  return <g data-wait={request} style={ink(cycle ? 'rose' : request ? 'amber' : 'sky')}>
    <path d={'M'+x+' '+y+'L'+u+' '+v} vectorEffect="non-scaling-stroke"/>
    <path d="M-8 -7L8 0 -8 7Z" transform={transform}/>
  </g>
}

function LockMap({p,d}: {p: VisualProps, d: LockState}) {
  const last = frame<LockState>(p, Math.max(p.index-1,0))
  const changed = locks.find((_,i) => d.owners[i]!==last.owners[i])
  const status = d.deadlock ? '死锁' : d.done.every(Boolean) ? '已完成' :
    d.op==='wait' ? d.actor+' 等 '+d.waiting[d.actor==='A' ? 0 : 1] :
    changed ? d.actor+(d.op==='lock' ? ' 取 ' : ' 还 ')+changed : '点选线程或锁'
  function next(lock: Lock, idx: number) {
    follow(p,i => {
      if (!i) return false
      const here = frame<LockState>(p,i), prev = frame<LockState>(p,i-1)
      return here.owners[idx]!==prev.owners[idx] || here.waiting.includes(lock)!==prev.waiting.includes(lock)
    })
  }
  return <div className="cmx-resource" role="group" aria-label="资源分配图，点选线程或锁查看下一次变化">
    <svg viewBox="0 0 400 250" className="cmx-arcs" aria-hidden="true">
      {locks.map((lock,i) => {
        const owner = d.owners[i]
        return owner && <Edge key={lock+owner} from={lock} to={owner} cycle={d.deadlock}/>
      })}
      {threads.map((thread,i) => {
        const wait = d.waiting[i]
        return wait && <Edge key={thread+wait} from={thread} to={wait} cycle={d.deadlock}/>
      })}
    </svg>
    {threads.map((thread,i) => {
      const label = d.done[i] ? '完成' : d.waiting[i] ? '等 '+d.waiting[i] : d.actor===thread ? '执行' : '就绪'
      return <button type="button" key={thread} className="cmx-thread" data-active={d.actor===thread}
        style={{...position(thread),...ink(d.done[i] ? 'jade' : d.waiting[i] ? d.deadlock ? 'rose' : 'amber' : 'sky')}}
        onClick={() => follow(p,j => frame<LockState>(p,j).actor===thread)}
        aria-label={'线程 '+thread+'，'+label+'。查看它的下一次操作'}>
        <b className="cmx-num">{thread}</b><span>{label}</span>
      </button>
    })}
    {locks.map((key,i) => {
      const owner = d.owners[i]
      const label = owner ? owner+' 持有' : '空闲'
      return <button type="button" className="cmx-lock" key={key} onClick={() => next(key,i)}
        style={{...position(key),...ink(d.deadlock ? 'rose' : owner ? 'sky':'slate')}}
        aria-label={'锁 '+key+'，'+label+'。查看下一次变化'}>
        <b className="cmx-num">{owner ? <LockKeyhole size={15}/> : <LockKeyholeOpen size={15}/>}{key}</b><span>{label}</span>
      </button>
    })}
    <b className="cmx-lock-status" data-deadlock={d.deadlock}>{status}</b>
  </div>
}

export function LockGraph(p: VisualProps) {
  const d = frame<LockState>(p)
  return <div className="cmx-locks">
    <LockMap p={p} d={d}/>
    <div className="cmx-schedule">
      <div className="cmx-orders">
        <span>申请顺序</span>
        {threads.map((thread,i) =>
          <div key={thread} className="cmx-order">
            <b className="cmx-num">{thread}</b>
            {Array.from(d.orders[i]).map((symbol,j) => {
              const held = d.owners[symbol==='X' ? 0 : 1]===thread
              const waiting = d.waiting[i]===symbol
              return <span key={symbol}>
                {j>0 && <ArrowRight size={17}/>}
                <b className="cmx-num" data-held={held} data-wait={waiting}>{symbol}</b>
              </span>
            })}
            {d.done[i] && <Check size={16}/>}
          </div>
        )}
      </div>
      <div className="cmx-key">
        <span><i/>指向持有者</span>
        <span><i/>指向等待的锁</span>
      </div>
      <Options p={p} field="first" choices={['A','B']} name="先运行"/>
    </div>
  </div>
}

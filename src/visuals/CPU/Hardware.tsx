import { useState, type ReactNode } from 'react'
import {
  ArrowDown, ArrowDownToLine, ArrowUp, ArrowUpToLine, BookOpenText, ChevronDown,
  ChevronLeft, ChevronRight, CircuitBoard, Database, Pause, RefreshCw, Sigma, X,
} from 'lucide-react'
import type { VisualProps } from '../types'
import { current, Dial, Meter, style, Value, Wire } from './parts'

type SeqData = {
  push: boolean; rsp: boolean; sp: number; pc: number; valP: number
  valA: number; valB: number; valE: number; valM: number | null; addr: number
  nextSp: number; oldRax: number; oldMem: number; nextRax: number; nextMem: number
}

const stageNames = ['取指', '译码', '执行', '访存', '写回', '更新 PC']
const initials = ['F', 'D', 'E', 'M', 'W']
const icons = [BookOpenText, CircuitBoard, Sigma, Database, ArrowDownToLine, RefreshCw]

function Tracks({ p, push }: { p: VisualProps; push: boolean }) {
  const i = p.index
  function line(stage: number, d: string, tone = 'blue') {
    return <Wire d={d} on={i >= stage} pulse={i === stage} reverse={p.previous > i} color={`var(--cpv-${tone})`}/>
  }
  const tag = (x: number, y: number, label: string, n: number, arrow?: ReactNode) =>
    <span className="cpv-path-tag" style={{left: x / 10 + '%', top: y}} data-on={i >= n || undefined}>
      <span>{label}</span>{arrow}
    </span>
  // Each trace runs between the corresponding data ports. The ALU result and
  // A-port wire cross with a bridge, not a junction. No M-to-W value on pushq.
  return <div className="cpv-tracks" aria-hidden="true">
    <svg viewBox="0 0 1000 246" preserveAspectRatio="none">
      {line(1, 'M303 52 H367')}
      {line(2, 'M633 52 H697')}
      {line(3, 'M468 97 V121 Q468 132 481 132 H560 Q570 119 580 132 H742 Q755 132 755 144 V149', 'violet')}
      {push && line(3, 'M899 97 V149')}
      {line(4, 'M769 97 V100 Q769 112 756 112 H584 Q570 112 570 124 V149')}
      {!push && line(4, 'M697 194 H633', 'green')}
      {line(5, 'M407 149 V97', 'green')}
      {line(5, 'M170 97 V149', 'amber')}
      {line(5, 'M37 194 H27 Q7 194 7 177 V69 Q7 52 27 52 H37', 'amber')}
    </svg>
    {tag(335, 52, 'rA', 1, <ChevronRight />)}
    {tag(665, 52, 'valB', 2, <ChevronRight />)}
    {tag(170, 122, 'valP', 5, <ArrowDown />)}
    {tag(407, 122, '写入', 5, <ArrowUp />)}
    {tag(668, 112, 'valE', 4, <ChevronLeft />)}
    {tag(668, 132, 'valA', 3, <ChevronRight />)}
    {push && tag(899, 122, 'valE', 3, <ArrowDown />)}
    {!push && tag(665, 194, 'valM', 4, <ChevronLeft />)}
  </div>
}

export function Seq(p: VisualProps) {
  const { push, rsp, sp, pc, valP, valA, valB, valE, valM, addr, nextSp, oldRax, oldMem, nextRax, nextMem } = current<SeqData>(p)
  const i = p.index
  const commit = i === 5
  const blocks = [
    [(push ? 'A0' : 'B0') + (rsp ? ' 4F' : ' 0F'), 'valP ' + valP],
    ['valA ' + valA, 'valB ' + valB],
    [valB + (push ? ' − 8' : ' + 8'), 'valE ' + valE],
    ['M₈[' + addr + ']', push ? '写 ' + valA : 'valM ' + valM],
    ['%rsp ' + nextSp, push ? 'M 口关' : rsp ? 'M 优先' : '%rax ' + nextRax],
    ['PC ←', String(valP)],
  ]
  const placeholders = [['', ''], ['valA', 'valB'], ['ALU', 'valE'], [push ? '写内存' : '读内存', push ? 'valA' : 'valM'], ['寄存器', 'E / M'], ['下一条', '地址']]
  return <div className="cpv-seq">
    <div className="cpv-head">
      <code>{p.values.mode}</code><span>初始 %rsp <Dial p={p} field="sp" name="初始栈顶" min={64} max={240} step={8}/></span>
    </div>
    <div className="cpv-board" role="group" aria-label="选择阶段查看同一个周期中的信号">
      <Tracks p={p} push={push}/>
      {blocks.map((lines, j) => {
        const Icon = icons[j]
        return <button type="button" className="cpv-unit" data-step={j} key={j} aria-current={i === j ? 'step' : undefined}
          onClick={() => p.jump(j)} data-ready={i >= j || undefined}>
          <span><Icon size={16}/>{initials[j] && <b>{initials[j]}</b>}{stageNames[j]}</span>
          {(i >= j ? lines : placeholders[j]).map((line, k) => <code key={k}><Value>{line}</Value></code>)}
        </button>
      })}
    </div>
    <div className="cpv-readout" aria-label={commit ? '时钟沿后' : '时钟沿前'}>
      <Meter name="PC" value={commit ? valP : pc} active={commit} color="var(--cpv-amber)"/>
      <Meter name="%rsp" value={commit ? nextSp : sp} active={commit}/>
      <Meter name="%rax" value={commit ? nextRax : oldRax} active={commit && !push && !rsp}/>
      <Meter name={i >= 3 ? 'M₈[' + addr + ']' : 'M₈[·]'} value={commit ? nextMem : oldMem} active={commit && push} color="var(--cpv-green)"/>
    </div>
  </div>
}

type TimingData = {
  phase: 'setup' | 'ready' | 'run' | 'summary'
  cycle: number; slots: number[]; delays: number[]
  n: number; h: number; period: number; elapsed: number; latency: number; done: number; baseline: number
}

// Keep a token bound to its task / instruction throughout a move. Inactive
// tokens wait just before the input or beyond the output, clipped by the rail.
function Token({ pos, count, id, focus, hidden, color }: {
  pos: number; count: number; id: string; focus?: boolean; hidden?: boolean; color: string
}) {
  return <div className="cpv-token" style={style({
    width: 100 / count + '%', transform: 'translateX(' + pos * 100 + '%)', '--cpv-tint': color,
  })} data-focus={focus || undefined} data-hidden={hidden || undefined} aria-hidden="true">
    <b>{id}</b>
  </div>
}

const tints = ['blue', 'violet', 'green', 'amber', 'blue', 'green', 'violet', 'amber']
const paint = (i: number) => 'var(--cpv-' + tints[i] + ')'

export function Timing(p: VisualProps) {
  const { phase, delays, period, slots, h, cycle, elapsed, done, n, baseline, latency } = current<TimingData>(p)
  const tasks = Array.from({length: n}, (_, i) => i + 1)
  const k = delays.length
  const setup = phase === 'setup'
  const slow = Math.max(...delays)
  // Following a task repeatedly seeks its *actual* positions in the trace.
  const visit = (task: number) => {
    const at = p.frames.flatMap(({data}, i) =>
      data?.phase === 'run' && (data.slots as number[]).includes(task) ? [i] : [])
    p.jump(at.find(j => j > p.index) ?? at[0])
  }
  return <div className="cpv-timing">
    <div className="cpv-head">
      {cycle ? <span>第 <b><Value>{cycle}</Value></b> 拍</span> : <span>{setup ? '切分电路' : '时钟就绪'}</span>}
      <span>开销 <Dial p={p} field="h" name="寄存器开销" min={0} max={60} step={5}/> ps</span>
    </div>
    <div className="cpv-rail" style={style({'--cpv-count': k})} aria-label="各流水段的任务">
      {slots.map((task, j) => <div className="cpv-bay" key={j}>
        <b>S{j + 1}</b><span>{!task && '—'}</span>
        <span className="sr-only">{task ? '任务' + task : '空'}</span>
      </div>)}
      {tasks.map(task => {
        const pos = slots.indexOf(task)
        return <Token key={task} id={'#' + task} color={paint(task - 1)} count={k}
          pos={pos !== -1 ? pos : task <= done ? k : -1} hidden={pos < 0}/>
      })}
    </div>
    <div className="cpv-duration-key">
      <span>组合逻辑</span><span>寄存器</span>
      {delays.some(d => d < slow) && <span>等待</span>}
      <b>{setup ? '单位 ps' : '周期 ' + period + ' ps'}</b>
    </div>
    <div className="cpv-delays" style={style({'--cpv-count': k})}>
      {delays.map((delay, j) => {
        const idle = period - delay - h
        return <div className="cpv-delay" key={j} data-limit={!setup && delay === slow || undefined}
          aria-label={`S${j+1} 逻辑 ${delay} 皮秒，寄存器 ${h} 皮秒` + (setup ? '' : `，等待 ${idle} 皮秒`)}>
          <code>S{j + 1}</code>
          <div>
            <b style={{width: delay * 100 / period + '%'}}>{delay}</b>
            <span style={{width: h * 100 / period + '%'}}>{h / period > .14 && h}</span>
            {idle > 0 && <i style={{width: idle * 100 / period + '%'}}>{!setup && idle / period > .12 && idle}</i>}
          </div>
        </div>
      })}
    </div>
    <div className="cpv-follow" role="group" aria-label="点选任务可逐段跟随">
      <span>跟随任务</span>
      {tasks.map(task => {
        const stage = slots.indexOf(task)
        const status = stage<0 ? (task<=done ? '已完成' : '尚未进入流水线') :
          '第 '+(stage+1)+' 段'+(task<=done?'，本拍末完成':'')
        return <button key={task} type="button" onClick={() => visit(task)}
          aria-label={'跟随任务 ' + task} aria-description={status} title={status}
          data-busy={stage>=0 || undefined} data-finished={task<=done || undefined}
          style={style({'--cpv-tint': paint(task - 1)})}>{task}</button>
      })}
    </div>
    <div className="cpv-readout">
      <Meter name="拍末完成" value={done + '/' + n} active={done > 0} color="var(--cpv-green)"/>
      <Meter name="用时" value={elapsed + ' ps'} active={!!cycle}/>
      {phase === 'summary'
        ? <Meter name="加速比" value={(baseline / elapsed).toFixed(2) + '×'} active color="var(--cpv-violet)"/>
        : <Meter name="首项延迟" value={setup ? null : latency + ' ps'} active={!setup} color="var(--cpv-violet)"/>}
    </div>
  </div>
}

type PipeData = {
  cycle: number; slots: string[]; program: Record<string, string>
  stall: number[]; bubble: number[]; forward: number[]; value: number | null; done: number; rbx: number
}

const pipeTints: Record<string, string> = { A: paint(0), B: paint(1), C: paint(2), X: 'var(--cpv-red)', Y: 'var(--cpv-red)' }
const dot = '○'

export function Pipe(p: VisualProps) {
  const [focus, setFocus] = useState('')
  const { slots, cycle, program, stall, bubble, forward, value, done, rbx } = current<PipeData>(p)
  const history = p.frames.slice(0, p.index + 1).map(f => f.data as PipeData)
  const previous = p.frames[p.previous]?.data as PipeData | undefined
  const path = (id: string) => history.map(d => d.slots.indexOf(id))
  const saved = (id: string) => path(id).includes(4)
  const seen = (id: string) => path(id).some(s => s !== -1)
  const ids = Object.keys(program).filter(id => p.tune || seen(id))
  const label = focus || slots.find(id => id && id !== dot) || ids[0]
  const miss = bubble.length > 1
  const [from, to] = forward
  const showForward = forward.length > 0
  const x1 = 100 + 200 * (from ?? 0), x2 = 100 + 200 * (to ?? 0)
  const pick = (id: string) => setFocus(current => id === current ? '' : id)
  const message = stall.length ? '冻结 F、D，下一拍向 E 注入气泡'
    : miss ? '取消 X、Y，下一拍向 D、E 注入气泡'
    : showForward ? initials[from] + ' → ' + initials[to] + ' 转发 ' + value
    : slots.includes(dot) ? '○ 气泡随流水线移动' : '点选指令，追踪它经过的阶段'
  return <div className="cpv-pipe">
    <div className="cpv-head">
      <span>第 <b><Value>{cycle}</Value></b> 拍</span>
      <Meter name="%rbx" value={rbx} active={rbx !== (p.frames[0].data as PipeData).rbx} color="var(--cpv-green)"/>
      <Meter name="完成" value={done + '/3'} active={!!done}/>
    </div>
    <div className="cpv-pipe-head" data-bypass={showForward || undefined} data-hazard={bubble.length > 0 || undefined}>
      <span key={message} className="cpv-value">{message}</span>
      {showForward && <>
        <svg viewBox="0 0 1000 29" preserveAspectRatio="none" aria-hidden="true">
          <Wire d={`M${x1} 29 V16 Q${x1} 5 ${x1-15} 5 H${x2+15} Q${x2} 5 ${x2} 16 V29`}
            on pulse color="var(--cpv-green)"/>
        </svg>
        <ChevronDown style={{left: x2 / 10 + '%'}} size={16}/>
      </>}
    </div>
    <div className="cpv-rail cpv-pipe-rail" role="group" aria-label="本拍的流水级">
      {slots.map((id, j) => {
        const control = stall.includes(j) ? '冻结' : bubble.includes(j) ? '下拍空' : ''
        const isOp = id !== '' && id !== dot
        return <button key={j} type="button" className="cpv-bay" disabled={!isOp}
          aria-label={stageNames[j] + (isOp ? ' 指令 ' + id : id === dot ? ' 气泡' : ' 空') + ' ' + control}
          aria-pressed={isOp && focus === id} data-bypass={forward.includes(j) || undefined}
          data-stall={stall.includes(j) || undefined} data-insert={bubble.includes(j) || undefined}
          onClick={() => pick(id)}>
          <b>{initials[j]}<small>{stageNames[j]}</small></b>
          <span>{id === dot ? <i key={cycle} className="cpv-bubble"
            data-arrived={p.previous === p.index - 1 && previous?.slots[j - 1] === dot || undefined}/> : !id ? '—' : ''}</span>
          <span>{stall.includes(j) ? <><Pause size={12}/>冻结</> : bubble.includes(j) ?
            <><ArrowUpToLine size={12}/>气泡</> : miss && j < 2 ? <><X size={13}/>取消</> : ''}</span>
        </button>
      })}
      {ids.map(id => {
        const pos = slots.indexOf(id)
        return <Token key={id} id={id} color={pipeTints[id]} count={5} focus={focus === id}
          pos={pos >= 0 ? pos : saved(id) ? 5 : seen(id) ? path(id).at(-2) ?? -1 : -1} hidden={pos < 0}/>
      })}
    </div>
    <div className="cpv-ledger" role="group" aria-label="按拍查看指令的位置">
      <div className="cpv-program">
        <span>指令</span>
        {ids.map(id => <button key={id} type="button" aria-label={'追踪 ' + id + ' ' + program[id]}
          aria-pressed={focus === id} onClick={() => pick(id)}
          style={style({'--cpv-tint': pipeTints[id]})}
          data-cancelled={seen(id) && !saved(id) && (!slots.includes(id) || miss && slots.indexOf(id) < 2) || undefined}>
          <b>{id}</b><code>{program[id]}</code>
        </button>)}
      </div>
      <div className="cpv-history">
        {Array.from({length: p.tune ? p.frames.length : 9}, (_, j) => {
          const d = history[j]
          return <button key={j} type="button" aria-current={j === p.index ? 'step' : undefined}
            disabled={!d && !p.tune} onClick={() => p.jump(j)} aria-label={'查看第 ' + (j + 1) + ' 拍'}>
            <span>{j + 1}</span>
            {ids.map(id => {
              const at = d?.slots.indexOf(id) ?? -1
              return <span key={id} data-focused={focus === id || undefined}
                data-paused={d?.stall.includes(at) || undefined} style={style({'--cpv-tint': pipeTints[id]})}>
                {at === -1 ? '·' : <b className="cpv-value">{initials[at]}</b>}
              </span>
            })}
          </button>
        })}
      </div>
    </div>
    <div className="cpv-hint cpv-op" data-picked={!!focus || undefined}><code>{label} · {program[label]}</code></div>
  </div>
}

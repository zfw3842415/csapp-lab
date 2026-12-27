import { useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { Check, ChevronRight, Minus, Plus } from 'lucide-react'
import { demos } from '../lab/c12'
import type { VisualProps } from './types'
import './Threads.css'

type P = VisualProps
type Tint = 'blue' | 'jade' | 'gold' | 'purple' | 'gray'
const colors: Tint[] = ['blue', 'jade', 'purple', 'gold']
const tint = (name: Tint) => ({'--th-c': 'var(--th-' + name + ')'} as CSSProperties)
const part = (n: number, total: number) => n * 100 / total + '%'
const series = <T,>(p: P) => p.frames.map(f => f.data as T)
const seen = <T,>(p: P, states: T[]) => p.tune ? states : states.slice(0, p.index + 1)

// Distinct snapshots at the same time need separate controls, but never
// consume visual time. The scale snaps to events, including sparse I/O arrivals.
function Board({p, times, span, right, children, events = false}: {
  p: P; times: number[]; span: number; right: string; children: ReactNode; events?: boolean
}) {
  const now = times[p.index]
  const unit = events ? '事件' : '时刻'
  function seek(e: PointerEvent<HTMLDivElement>, cycle: boolean) {
    const r = e.currentTarget.getBoundingClientRect()
    const t = (e.clientX - r.left) * span / r.width
    const closest = times.reduce((best, n) => Math.abs(n - t) < Math.abs(best - t) ? n : best)
    if (closest !== now) p.jump(times.lastIndexOf(closest))
    else if (cycle) p.jump(times[p.index + 1] === now ? p.index + 1 : times.indexOf(now))
  }
  return <div className="th-board">
    <div className="th-axis">
      <span>{unit} <b>{now}</b></span><span>{right}</span>
    </div>
    <div className="th-plot" aria-hidden="true">
      {Array.from({length: span + 1}, (_, t) =>
        <div key={t} className="th-tick" data-edge={!t || t === span}
          data-mid={t === Math.floor(span / 2)}
          data-minor={span > 8 && (t % 2 !== 0 || span - t === 1)}
          style={{left: part(t, span)}}><span>{t}</span></div>)}
      <div className="th-needle" style={{left: part(now, span)}}/>
    </div>
    {children}
    {p.tune && <div className="th-scrub" data-pan="" role="slider" tabIndex={0}
      aria-label={unit + '，左右键逐步查看，拖动到指定位置'}
      aria-valuemin={0} aria-valuemax={times.length - 1} aria-valuenow={p.index}
      aria-valuetext={unit + ' ' + now + '，' + p.frames[p.index].title}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        p.pause()
        e.currentTarget.setPointerCapture(e.pointerId)
        seek(e, true)
      }}
      onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e, false)}}
      onKeyDown={e => {
        const next: Record<string, number> = {Home: 0, End: times.length - 1, ArrowLeft: p.index - 1,
          ArrowRight: p.index + 1, ArrowUp: p.index + 1, ArrowDown: p.index - 1}
        if (e.key in next) {
          e.preventDefault()
          p.jump(Math.max(0, Math.min(times.length - 1, next[e.key])))
        }
      }}/>}
  </div>
}

function Lane({p, name, detail, value, color, changes, children}: {
  p: P; name: string; detail?: string; value: ReactNode; color: Tint
  changes: (index: number) => boolean; children: ReactNode
}) {
  function next() {
    for (let j = 1; j <= p.frames.length; j++) {
      const i = (p.index + j) % p.frames.length
      if (i && changes(i)) {p.jump(i); return}
    }
  }
  return <div className="th-lane" data-ref={name === '串行'} style={tint(color)}>
    <button type="button" className="th-name" disabled={!p.tune} onClick={next}
      aria-label={name + (detail ? '，' + detail : '') + (p.tune ? '，转到下一次变化' : '')}>
      <b>{name}</b>{detail && <small>{detail}</small>}
    </button>
    <div className="th-track">{children}</div>
    <div className="th-read">{value}</div>
  </div>
}

function Strip({a, b, now, span, color, hatch, children}: {
  a: number; b: number; now: number; span: number; color?: Tint; hatch?: boolean; children?: ReactNode
}) {
  if (b <= a) return null
  const progress = Math.min(1, Math.max(0, (now - a) / (b - a)))
  return <span className="th-strip" data-hatch={hatch} data-ahead={!progress}
    style={{...(color ? tint(color) : {}), left: part(a, span), width: part(b - a, span)}}>
    <i style={{transform: 'scaleX(' + progress + ')'}}/>
    {children}
  </span>
}

function Stepper({p, label, field = 'n', min, max}: {
  p: P; label: string; field?: string; min: number; max: number
}) {
  const n = +p.values[field]
  const step = (d: number) => p.tune?.({[field]: String(n + d)})
  return <span className="th-stepper">
    {label}
    {p.tune && <button type="button" onClick={() => step(-1)} disabled={n <= min}
      aria-label={'减少' + label}><Minus size={15}/></button>}
    <b>{n}</b>
    {p.tune && <button type="button" onClick={() => step(1)} disabled={n >= max}
      aria-label={'增加' + label}><Plus size={15}/></button>}
  </span>
}

function Key({color, children, hatch}: {color: Tint; children: ReactNode; hatch?: boolean}) {
  return <span className="th-key" style={tint(color)}><i data-hatch={hatch}/>{children}</span>
}

// Span boundaries come from recorded state changes, not estimates of how
// long a syscall or a join "usually" takes.
function intervals<T>(rows: T[], holds: (x: T) => boolean, axis: number[]) {
  const result: [number, number][] = []
  let start: number | undefined
  rows.forEach((row, i) => {
    if (holds(row)) start ??= axis[i]
    else if (start !== undefined) {result.push([start, axis[i]]); start = undefined}
  })
  if (start !== undefined) result.push([start, axis[rows.length - 1]])
  return result
}

type ForkState = {counts: number[]; listening: boolean[]; copies: number[][]; states: string[]}

function Fork(p: P) {
  const [selection, select] = useState<number | null>(null)
  const all = series<ForkState>(p)
  const state = all[p.index]
  const times = all.map((_, i) => i)
  const span = all.length - 1
  const ids = ['监听', ...state.counts.map((_, i) => 'ABC'[i])]
  const refs = [state.listening.filter(Boolean).length, ...state.counts]
  const fd = (f: ForkState, j: number, k: number) =>
    k === 0 ? f.listening[j] ? 3 : 0 : f.copies[j]?.[k - 1] || 0
  const selected = selection !== null && selection < ids.length ? selection : null
  const others = (k: number) => selected !== null && selected !== k
  const holders = selected === null ? [] : ids.flatMap((label, j) => {
    const number = fd(state, j, selected)
    return number ? [(j ? '子 ' + label : '父进程') + ' 的 fd ' + number] : []
  })
  return <div className="th-fork">
    <div className="th-top"><strong>描述符的持有区间</strong><Stepper p={p} label="客户" min={1} max={3}/></div>
    <Board p={p} times={times} span={span} right="当前编号" events>
      {ids.map((name, j) => <Lane key={j} p={p} name={j ? '子 ' + name : '父进程'}
        detail={state.states[j] || '未创建'} color={colors[j]}
        changes={i => all[i].states[j] !== all[i-1].states[j] ||
          ids.some((_, k) => fd(all[i], j, k) !== fd(all[i-1], j, k))}
        value={<div className="th-fds">{ids.map((label, k) => {
          const n = fd(state, j, k)
          return <span key={k} style={tint(colors[k])} data-set={!!n} data-dim={others(k)}
            aria-label={label + (n ? ' 描述符 ' + n : ' 无引用')}>{n || '·'}</span>
        })}</div>}>
        {ids.map((_, k) => <div className="th-stream" key={k} data-dim={others(k)} style={tint(colors[k])}>
          {intervals(seen(p, all), f => !!fd(f, j, k), times).map(([a,b]) =>
            <Strip key={a} a={a} b={b} span={span} now={p.index}/>)}
          {!!fd(state, j, k) && <i className="th-head" style={{left: part(p.index, span)}}/>}
        </div>)}
      </Lane>)}
    </Board>
    <div className="th-bottom">
      <span>引用数</span>
      {ids.map((name, k) => <button type="button" key={k} className="th-filter"
        aria-label={'追踪' + (k ? '客户 ' + name : '监听套接字') + '，' + refs[k] + ' 份引用'}
        aria-pressed={selected === k} onClick={() => select(selected === k ? null : k)}>
        <Key color={colors[k]}>{name} <b>{refs[k]}</b></Key>
      </button>)}
    </div>
    <div className="th-note">{selected === null ? '每格代表一次事件。点引用数追踪同一个套接字。'
      : (selected ? '客户 ' + ids[selected] : '监听套接字') + (holders.length ? '  ·  ' + holders.join('、') : ' 当前没有本地引用。')}</div>
  </div>
}

type SelectState = {
  time: number; monitored: number[]; ready: number[]; incoming: string[]
  buffer: string[]; replies: (number | null)[]
}
function Packet({x, span, label, arrived}: {x: number; span: number; label: string; arrived: boolean}) {
  return <span className="th-packet" data-arrived={arrived} style={{left: part(x, span)}}>
    <i/>{label}
  </span>
}
function Poll(p: P) {
  const all = series<SelectState>(p)
  const d = all[p.index], span = +p.values.n
  const times = all.map(q => q.time)
  const show = (s: string) => s.replace('\n', '↵')
  const arrival = (i: number) => all.findIndex(q => q.incoming[i])
  const last = seen(p, all).at(-1)!
  const blocked = p.values.mode === '阻塞读整行'
  const waiting = d.replies[1] === null && !!d.incoming[1]
  const set = (v: number[]) => v.length ? '{' + v.join(', ') + '}' : '—'
  const demo = demos['12.2']
  const alternatives = demo.controls![0].values!.filter(mode => mode !== p.values.mode)
  return <div className="th-poll">
    <div className="th-top"><strong>到达和回复</strong><Stepper p={p} label="换行时刻" min={2} max={6}/></div>
    <Board p={p} times={times} span={span} right="当前状态">
      {[0, 1].map(i => {
        const arrived = p.index >= arrival(i)
        const reply = d.replies[i]
        const color = colors[i]
        const ready = d.ready.includes(i + 4)
        return <Lane key={i} p={p} name={'fd ' + (4 + i)} color={color}
          detail={ready ? '上次就绪' : d.monitored.includes(i + 4) ? '在集合中' : '未监听'}
          changes={t => {
            const prev = all[t - 1], curr = all[t]
            return prev.incoming[i] !== curr.incoming[i] || prev.replies[i] !== curr.replies[i]
          }}
          value={reply !== null ? <b className="th-ok"><Check size={14}/> t={reply}</b>
            : !arrived ? '未到达' : d.incoming[i] ? '待读 ' + show(d.incoming[i]) : '暂存 ' + d.buffer[i]}>
          <Strip a={i} b={last.replies[i] ?? last.time} span={span} now={d.time}
            color={i === 1 && waiting ? 'gold' : color} hatch={i === 1}/>
          {(arrived || p.tune) && <Packet x={i} span={span}
            label={show(all[arrival(i)].incoming[i])} arrived={arrived}/>}
          {!i && (p.tune || d.time === span) &&
            <Packet x={span} span={span} label="i↵" arrived={d.time === span}/>}
        </Lane>
      })}
      <Lane p={p} name="循环" color={blocked ? 'gold' : 'purple'}
        changes={i => all[i].time !== all[i-1].time || set(all[i].ready) !== set(all[i-1].ready)}
        value={d.replies[0] !== null && d.replies[1] !== null ? '已回复' :
          blocked && d.buffer[0] ? '读整行' : !d.ready.length && d.time ? '等就绪' : 'select'}>
        <Strip a={0} b={span} span={span} now={d.time} hatch={blocked}>
          <b>{blocked ? '阻塞读' : 'select'}</b>
        </Strip>
      </Lane>
    </Board>
    <div className="th-bottom">
      <span>传入 <b>{set(d.monitored)}</b></span>
      <span>返回 <b>{set(d.ready)}</b></span>
      <span>5 号等待 <b>{d.time < 1 ? '—' : ((d.replies[1] ?? d.time) - 1) + ' 拍'}</b></span>
    </div>
    {p.tune ? <div className="th-compare"><span>5 号等待对比</span>{alternatives.map(mode => {
      const alt = demo.build({...p.values, mode}).at(-1)!.data as SelectState
      const reply = alt.replies[1]
      return <button key={mode} type="button" onClick={() => p.change({...p.values, mode})}>
        {mode}<b>{reply === null ? '未回复' : (reply - all[arrival(1)].time) + ' 拍'}</b><ChevronRight size={13}/>
      </button>
    })}</div> : <div className="th-note">圆点标记分段到达，↵ 表示换行。{waiting ? '5 号已发来完整一行。' : '横条长度对应等待时间。'}</div>}
  </div>
}

type JoinState = {time: number; main: string; states: string[]; results: number[]}

function Join(p: P) {
  const all = series<JoinState>(p)
  const d = all[p.index], times = all.map(q => q.time)
  const past = seen(p, all)
  const span = Math.max(...times)
  const names = ['A', 'B']
  return <div className="th-join">
    <div className="th-top"><strong>运行和回收</strong><Stepper p={p} label="B 用时" min={1} max={5}/></div>
    <Board p={p} times={times} span={span} right="线程状态">
      {names.map((name, i) => {
        const state = d.states[i]
        const end = past.find(f => f.states[i].includes('回收') && f.states[i] !== '待回收')
        return <Lane key={i} p={p} name={'线程 ' + name} color={colors[i]}
          detail={i && p.values.mode === '分离 B' ? '分离' : '可连接'}
          value={<b data-wait={state === '待回收'}>{state}</b>}
          changes={k => all[k].states[i] !== all[k-1].states[i]}>
          {['运行', '待回收'].map((s, j) =>
            intervals(past, f => f.states[i] === s, times).map(([a, b]) =>
              <Strip key={s + a} a={a} b={b} span={span} now={d.time}
                hatch={!!j} color={j ? 'gold' : colors[i]}/>))}
          {end && state !== '未创建' && state.includes('回收') && state !== '待回收' &&
            <i className="th-complete" style={{left: part(end.time, span)}}><Check size={14}/></i>}
        </Lane>
      })}
      <Lane p={p} name="主线程" color="gray"
        value={d.main.startsWith('已创建') ? '已创建' : d.main.replace(' 的结果', '')}
        changes={k => all[k].main !== all[k-1].main}>
        {names.map((name, i) => intervals(past, f => f.main === '等待 ' + name, times).map(([a, b]) =>
          <Strip key={name + a} color={colors[i]} a={a} b={b} span={span} now={d.time} hatch>
            <b>{name}</b>
          </Strip>))}
      </Lane>
    </Board>
    <div className="th-bottom">
      <Key color="gold" hatch>待回收</Key>
      <span className="th-ok"><Check size={15}/> 已回收</span>
      <span>返回值 <b>{d.results.join(' · ') || '—'}</b></span>
    </div>
    <div className="th-note">主线程斜纹表示等待 A 或 B。{p.tune ? '点线程名跳到下一次状态变化。' : '同一拍内也可能发生多次回收。'}</div>
  </div>
}

type SumState = {
  ticks: number; sum: number; merged: number; start: number[]
  size: number[]; partials: number[]; consumed: number[]
}

function Sum(p: P) {
  const all = series<SumState>(p)
  const d = all[p.index], n = +p.values.n
  const times = all.map(q => q.ticks)
  const past = seen(p, all)
  const local = p.values.mode === '分段归并'
  const span = Math.max(n, past.at(-1)!.ticks)
  const done = p.index === all.length - 1
  const speed = n / all.at(-1)!.ticks
  return <div className="th-sum">
    <div className="th-top">
      <Stepper p={p} label="项数" min={4} max={16}/>
      <Stepper p={p} field="p" label="线程" min={2} max={4}/>
    </div>
    <Board p={p} span={span} times={times} right={local ? '局部和' : '已加项数'}>
      {d.start.map((first, i) => {
        const change = (k: number) => all[k].consumed[i] > all[k - 1].consumed[i]
        return <Lane key={i} name={'T' + i} p={p} color={colors[i]} changes={change}
          detail={first + '–' + (first + d.size[i] - 1)}
          value={<b>{local ? d.partials[i] : d.consumed[i]}</b>}>
          {past.map((f, k) => k && change(k) ?
            <Strip key={k} a={f.ticks - 1} b={f.ticks} now={d.ticks} span={span}>
              <b>{first + f.consumed[i] - 1}</b>
            </Strip> : null)}
        </Lane>
      })}
      {local && <Lane name="归并" color="gray" p={p} changes={k => all[k].merged > all[k-1].merged}
        value={<b>{d.sum}</b>}>
        {past.map((f, k) => k && f.merged > past[k-1].merged ?
          <Strip key={k} a={f.ticks - 1} b={f.ticks} now={d.ticks} span={span}
            color={colors[f.merged - 1]} hatch><b>{f.partials[f.merged - 1]}</b></Strip> : null)}
      </Lane>}
      <Lane name="串行" color="gray" p={p} changes={k => k === all.length - 1}
        value={n + ' 拍'}>
        <Strip a={0} b={n} now={n} span={span}/>
      </Lane>
    </Board>
    <div className="th-bottom">
      <span>总和 <b>{d.sum}</b></span>
      <span>已用 <b>{d.ticks} 拍</b></span>
      {done ? <><span>加速比 <b>{speed.toFixed(2)}×</b></span>
        <span>效率 <b>{(100 * speed / d.size.length).toFixed(1)}%</b></span></> :
        <span>{local ? '斜纹表示主线程归并' : '每拍仅一个线程持锁'}</span>}
      {p.tune && !done && <button type="button" className="th-result" onClick={() => p.jump(all.length - 1)}>
        看加速比<ChevronRight size={14}/>
      </button>}
    </div>
  </div>
}

export default function Threads(p: P) {
  const view: Record<string, (props: P) => ReactNode> = {
    '12.1': Fork, '12.2': Poll, '12.3': Join, '12.6': Sum,
  }
  const View = view[p.id]
  if (!View || !p.frames[p.index].data) return <>{p.fallback}</>
  const style = {'--th-speed': (p.reduced ? 0 : 380 / p.speed) + 'ms'} as CSSProperties
  return <div className="th-lab" data-reduced={p.reduced} style={style}><View {...p}/></div>
}

import {RangeInput} from '@/components/ui/dial'
import {ChevronDown} from 'lucide-react'
import {useState, type CSSProperties, type PointerEvent} from 'react'
import {range} from '../lab/model'
import type {VisualProps as Props} from './types'
import './Locality.css'

const at = <T,>(p: Props, i = p.index) => p.frames[i].data as T
const pct = (x: number, n = 16) => x * 100 / n + '%'
const palette = ['var(--blue)', 'var(--green)', 'var(--purple)']
const tint = (color: string) => ({'--lc-color': color} as CSSProperties)

function Choices({p, name, label, items}: {p: Props; name: string; label: string; items: number[]}) {
  return <div className="lc-choice" role="group" aria-label={label}>
    {label}
    {items.map(x => <button key={x} type="button" disabled={!p.tune}
      aria-pressed={+p.values[name] === x} onClick={() => p.tune?.({[name]: String(x)})}>{x}</button>)}
  </div>
}

function Adjust({p, name, label, min, max}: {p: Props; name: string; label: string; min: number; max: number}) {
  return <label className="lc-adjust">{label}
    {p.tune && <RangeInput min={min} max={max} value={p.values[name]} aria-label={label}
      onChange={e => p.tune?.({[name]: e.target.value})}/>}
    <b>{p.values[name]}</b>
  </label>
}

type Local = {
  word: number; block: number; refs: number[]; recent: number[]; same: boolean; near: boolean
  repeats: number; neighbors: number; distance: number | null
}

function References(p: Props) {
  const d = at<Local>(p), i = p.index, words = +p.values.words
  const col = i - 1, start = col - d.recent.length
  const points = d.refs.map((x,j) => [j + .5, x + .5].join(','))
  const result = !i ? '等待访问' : d.same ? '重读' : d.near ? '邻近' : '窗口内未见'
  const coordinate = i ? '第 ' + i + ' 次 · 项 ' + d.word + ' · 块 ' + d.block : '沿横轴拖动，逐次查看'
  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    const next = Math.max(1, Math.min(16, Math.floor((e.clientX - r.left) * 16 / r.width) + 1))
    if (next !== i) p.jump(next)
  }
  return <>
    <div className="lc-row"><b>{coordinate}</b><span>{result} · 重用距离 {d.distance ?? '—'}</span></div>
    <div className="lc-plot" data-pan="" role="slider" tabIndex={0} aria-label="引用次序"
      aria-valuemin={0} aria-valuemax={16} aria-valuenow={i} aria-valuetext={coordinate}
      onPointerDown={e => {
        if (!e.isPrimary || e.button !== 0) return
        p.pause()
        e.currentTarget.setPointerCapture(e.pointerId)
        follow(e)
      }}
      onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId)) follow(e)}}
      onKeyDown={e => {
        const target: Record<string, number> = {ArrowLeft:i-1,ArrowDown:i-1,ArrowUp:i+1,ArrowRight:i+1,Home:0,End:16}
        if (Object.hasOwn(target,e.key)) {
          e.preventDefault()
          p.jump(Math.max(0,Math.min(16,target[e.key])))
        }
      }}>
      <span className="lc-y">项</span>
      <span className="lc-x">次</span>
      {range(16 / words).map(b => <div className="lc-band" key={b} data-odd={b%2}
        style={{top:pct(b*words),height:pct(words)}}/>)}
      {[0,4,8,12,15].map(y => <span className="lc-tick" key={y} style={{top:pct(y+.5)}}>{y}</span>)}
      <div className="lc-block" style={{top:pct(Math.max(0,d.block)*words),height:pct(words),opacity:+!!i}}/>
      <div className="lc-window" style={{left:pct(Math.max(0,start)),width:pct(d.recent.length),opacity:+!!d.recent.length}}/>
      <svg viewBox="0 0 16 16" preserveAspectRatio="none" aria-hidden="true">
        <polyline points={points.join(' ')} strokeDasharray="3 4" stroke="var(--edge)"/>
        <polyline points={points.join(' ')} stroke="var(--blue)" style={{clipPath:'inset(0 '+pct(i ? 16.5-i : 16)+' 0 0) view-box'}}/>
      </svg>
      {d.refs.map((word,j) => {
        const relevant = j >= start && j < col
        const match = relevant && (d.same ? word === d.word : Math.floor(word / words) === d.block)
        return <div key={j} className="lc-column" data-now={j === col} data-past={j < i}
          style={{left:pct(j)}} title={'第 '+(j+1)+' 次 · 项 '+word+' · 块 '+Math.floor(word/words)}>
          <i style={{top:pct(word+.5)}} data-match={match}/>
          <span data-major={j === 0 || (j+1)%2 === 0}>{j+1}</span>
        </div>
      })}
      <i className="lc-probe" style={{top:pct(Math.max(0,d.word)+.5),left:pct(Math.max(0,col)+.5),opacity:+!!i}}/>
    </div>
    <div className="lc-row lc-caption">
      <span>回看窗口 <b>{d.recent.join(' · ') || '—'}</b></span>
      <span>同块范围 <b>{i ? (d.block*words)+'–'+(d.block*words+words-1) : '—'}</b></span>
      <span>重读 <b>{d.repeats}</b>　邻近 <b>{d.neighbors}</b>　其余 <b>{i-d.repeats-d.neighbors}</b></span>
    </div>
    <div className="lc-row lc-bottom">
      <Choices p={p} name="words" items={[2,4,8]} label="每块项数"/>
      <Adjust p={p} name="window" label="回看次数" min={1} max={6}/>
    </div>
  </>
}

type Request = {
  block: number; level: string; l1: number[]; l2: number[]; cycles: number; total: number
  l1Hits: number; l2Hits: number; memoryReads: number; invalidated?: number
}

function Hierarchy(p: Props) {
  const d = at<Request>(p), penalty = +p.values.penalty
  const trace = p.frames.slice(1).map(f => f.data as Request)
  const levels = ['L1', 'L2', '主存'], depth = levels.indexOf(d.level)
  const before = trace.slice(0,p.index)
  return <>
    <div className="lc-row">
      <b>{p.index ? '块 ' + d.block + ' · ' + d.level + ' 返回' : '从 L1 开始查找'}</b>
      <span>本次 <b>+{d.cycles}</b>　累计 <b>{d.total}</b> 周期</span>
    </div>
    <div className="lc-pair lc-hierarchy">
      <div>
        <div className="lc-row"><span>最近使用在左</span><span>返回次数</span></div>
        <div className="lc-levels">
          <i className="lc-wire" style={{height:pct(Math.max(0,depth+.5),3)}}/>
          {depth>=0 && <i className="lc-flight" key={p.index} aria-hidden="true"
            style={{height:pct(depth+.5,3),color:palette[depth]}}/>}
          {levels.map((level,k) => {
            const list = k === 0 ? d.l1 : d.l2
            const count = k === 0 ? parseInt(p.values.mode,10) : 4
            const cost = [1,4,penalty][k]
            return <div className="lc-layer" key={level} data-source={depth===k} style={tint(palette[k])}>
              <i data-active={k <= depth}/>
              <span><b>{level}</b><small>+{cost}</small></span>
              {k < 2 ? <div className="lc-slots">
                {range(count).map(x => <i key={x}/>)}
                {list.map((x,j) => {
                  const last = before.map(r => k && r.level==='L1' ? -1 : r.block).lastIndexOf(x) + 1
                  return <button type="button" key={'b'+x}
                    title={'块 '+x+' · 跳到第 '+last+' 次请求'} aria-label={level+' 块 '+x+'，跳到第 '+last+' 次请求'}
                    data-new={x===d.block && k <= depth} onClick={() => p.jump(last)}
                    style={{left:pct(j,count),width:pct(1,count)}}>{x}</button>
                })}
              </div> : <div className="lc-bank" aria-label="主存块 0 至 63">
                {range(64).map(x => <i key={x} title={'主存块 '+x} data-current={x===d.block && k===depth}
                  data-read={before.some(r => r.level==='主存' && r.block===x)}/>)}
              </div>}
              <b>{[d.l1Hits,d.l2Hits,d.memoryReads][k]}</b>
            </div>
          })}
        </div>
      </div>
      <div>
        <div className="lc-row"><span>按块号查看延迟</span><b>上限 {5+penalty} 周期</b></div>
        <div className="lc-latency">
          {trace.map((r,j) => {
            const past = j < p.index
            const title = '第 '+(j+1)+' 次读取块 '+r.block+(past?' · '+r.level+' · '+r.cycles+' 周期':'')
            return <button type="button" key={j} aria-label={title} title={title} aria-current={j+1===p.index?'step':undefined}
              style={tint(past ? palette[levels.indexOf(r.level)] : 'var(--edge)')} onClick={() => p.jump(j+1)}>
              {p.tune && <i className="lc-future" style={{height:pct(r.cycles,5+penalty)}}/>}
              <i style={{height:pct(past?r.cycles:0,5+penalty)}}/>
              <span>{r.block}</span>
            </button>
          })}
        </div>
        <div className="lc-row"><span>{p.tune?'浅色预览 · 点选回放':'横轴为请求块号'}</span><span>平均 <b>{p.index?(d.total/p.index).toFixed(2):'—'}</b></span></div>
      </div>
    </div>
    <div className="lc-row lc-bottom">
      <span>{d.invalidated == null ? 'L2 包含 L1 · 各自按 LRU 排序' : 'L2 淘汰块 '+d.invalidated+'，L1 同步失效'}</span>
      <Adjust p={p} name="penalty" label="主存额外周期" min={10} max={200}/>
    </div>
  </>
}

type Product = {
  rows: {mode:string; counts:number[]; misses:number}[]; focus:number
  work:number; delta:number; operations:number
}

// Locate just the displayed inner loop. The simulation supplies all miss totals.
function sweep(mode: string, n: number, ops: number) {
  const t = Math.max(0,ops-1), plane = Math.floor(t/(n*n)), end = ops ? n-1 : 0
  let i = plane, k = end, j = 0, size = n
  if (mode === '分块') {
    const tile = Math.floor(t/64), side = n/4
    i = Math.floor(tile/(side*side))*4 + Math.floor(t/16)%4
    k = Math.floor(tile/side)%side*4 + Math.floor(t/4)%4
    j = tile%side*4
    size = 4
  }
  if (mode === 'ijk') return [[plane,0,0,n-1],[0,end,n-1,0],[plane,end,0,0]]
  if (mode === 'kji') return [[0,plane,n-1,0],[plane,end,0,0],[0,end,n-1,0]]
  return [[i,k,0,0],[k,j,0,size-1],[i,j,0,size-1]]
}

function Planes(p: Props) {
  const d = at<Product>(p), n = +p.values.n, mode = p.values.mode
  const routes = sweep(mode,n,d.operations), row = d.rows[d.focus]
  const grid = range(n-1).map(j => 'M0 '+(j+1)+'h'+n+'M'+(j+1)+' 0v'+n).join('')
  const last = mode === '分块' ? 3 : n-1
  const [position, setPosition] = useState(last)
  const cells = routes.map(([y,x,dy,dx]) => [y+(dy?position:0),x+(dx?position:0)])
  const cursor = 'i = '+cells[0][0]+'  k = '+cells[0][1]+'  j = '+cells[1][1]
  return <>
    <div className="lc-row"><b>{mode}</b><span>{p.index ? '本轮最后一次内层遍历' : '首次内层遍历预览'}</span></div>
    <div className="lc-planes">
      {routes.map(([y,x,dy,dx],j) => {
        const name = 'ABC'[j], step = dy ? n : dx ? 1 : 0
        const label = name+'['+y+']['+x+']'+(step?' → '+name+'['+(y+dy)+']['+(x+dx)+']':' 固定')
        return <div key={j} style={tint(palette[j])} title={label}>
          <svg role="img" aria-label={label} viewBox={'0 0 '+n+' '+n}>
            <path d={grid} stroke="var(--strong-line)" strokeWidth=".75" vectorEffect="non-scaling-stroke"/>
            {mode==='分块' && <rect x={x-x%4} y={y-y%4} width="4" height="4" fill="currentColor" opacity=".14"/>}
            <rect x={x} y={y} width={dx+1} height={dy+1} fill="currentColor" opacity=".24"/>
            <g key={p.index+mode}>
              <path d={'M'+(x+.5)+' '+(y+.5)+'l'+dx+' '+dy} pathLength="1"
                className="lc-sweep" strokeWidth=".32" stroke="currentColor" strokeLinecap="round"/>
              <circle cx={cells[j][1]+.5} cy={cells[j][0]+.5} r=".48" fill="currentColor"
                style={{'--lc-from':'translate('+(-dx)+'px,'+(-dy)+'px)'} as CSSProperties}/>
            </g>
          </svg>
          <b>{name} · {step ? (dy?'↓ ':'→ ')+step*4+' B' : '固定'}</b>
          <span>累计 {row.counts[j]} 次</span>
        </div>
      })}
    </div>
    <label className="lc-inner">
      <b>{cursor}</b>
      {p.tune && <RangeInput min={0} max={last} value={position}
        aria-label="定位内层循环中的乘加" aria-valuetext={cursor}
        onChange={e => {p.pause(); setPosition(+e.target.value)}}/>}
    </label>
  </>
}

function ProductView(p: Props) {
  const [compare,setCompare]=useState(false)
  const d = at<Product>(p), n = +p.values.n, mode = p.values.mode
  const ends = p.tune ? at<Product>(p,p.frames.length-1).rows : d.rows
  const max = Math.max(1,...ends.map(r => r.misses))
  return <>
    <div className="lc-row">
      <b>{n}×{n} · 第 {p.index} / {n} 轮</b>
      <span>本轮触及 <b>{d.work}</b> 块　读入 <b>{d.delta}</b> 块</span>
    </div>
    <div className="lc-pair lc-product">
      <section>
        <Planes key={p.index+mode+n} {...p}/>
      </section>
      <section className="lc-comparison">
        {p.tune&&<button type="button" className="lc-disclosure" aria-expanded={compare}
          onClick={()=>setCompare(show=>!show)}>
          <span>对比循环次序</span>
          <b>{mode} · 未命中 {d.rows[d.focus].misses} 次</b>
          <ChevronDown size={16} aria-hidden="true"/>
        </button>}
        <div className="lc-results">
        <div className="lc-row"><b>累计读不命中</b><span>{p.tune?'浅色为最终总数':'单位为次'}</span></div>
        {d.rows.map((r,k) => {
          const title = r.mode+' · A、B、C 各 '+r.counts.join('、')+' 次，共 '+r.misses+' 次'
          return <button className="lc-bar" type="button" key={k} aria-pressed={d.focus===k}
            disabled={!p.tune} aria-label={title} title={title} onClick={() => p.tune?.({mode:r.mode})}>
            <b>{r.mode}</b>
            <span>
              <i style={{width:pct(ends[k].misses,max)}}/>
              {r.counts.map((x,m) => <i key={m} style={{width:pct(x,max),background:palette[m]}}/>)}
            </span>
            <b>{r.misses}</b>
          </button>
        })}
        <div className="lc-row lc-compare">
          <span>每轮 <b>{n*n}</b> 次乘加</span>
          <span>{mode} 读入 <b>{d.rows[d.focus].misses*16} B</b></span>
        </div>
        </div>
      </section>
    </div>
    <div className="lc-row lc-bottom">
      <span>已完成 <b>{d.operations}</b> 次乘加</span>
      <Choices p={p} name="lines" label="缓存块数" items={[4,8,12,16,32]}/>
    </div>
  </>
}

export default function Locality(p: Props) {
  const View = p.id==='6.2' ? References : p.id==='6.3' ? Hierarchy : p.id==='6.6' ? ProductView : null
  if (!View || !p.frames[p.index]?.data) return <>{p.fallback}</>
  const style = {'--lc-time': p.reduced ? '0s' : .48 / p.speed + 's'} as CSSProperties
  return <div className="lc-shell" style={style}><div><View {...p}/></div></div>
}

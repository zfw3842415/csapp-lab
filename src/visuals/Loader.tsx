import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { MotionConfig, motion } from 'motion/react'
import type { VisualProps } from './types'
import './Loader.css'

type View = VisualProps & { w: number }
type Child = { children: ReactNode }
const blue = 'var(--blue)', green = 'var(--green)', amber = 'var(--orange)', purple = 'var(--purple)'
const line = 'var(--edge)', ink = 'var(--ink)', grey = 'var(--sub)', paper = 'var(--paper)'
const pale = (c: string, a = 12) => `color-mix(in srgb, ${c} ${a}%, var(--paper))`
const seq = (n: number) => Array.from({length:n}, (_, i) => i)
const hex = (v: number) => '0x' + v.toString(16)
const details = <T,>(p: View) => p.frames[p.index].data as T

function Canvas({w,h,label,children}:Child & {w:number,h:number,label:string}) {
  return <svg className="ld7-plot" width="100%" height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{children}</svg>
}
function At({x = 0,y = 0,a = 1,children}:Child & {x?:number,y?:number,a?:number}) {
  return <motion.g initial={false} animate={{x,y,opacity:a}}>{children}</motion.g>
}
function Word({x,y,c = ink,big,side = 'middle',children}:Child & {
  x:number,y:number,c?:string,big?:boolean,side?:'start'|'end'|'middle'
}) {
  return <text x={x} y={y} fill={c} textAnchor={side} dominantBaseline="central"
    className={big ? 'ld7-bold' : undefined}>{children}</text>
}
function Rail({d,c,show = true}: {d:string,c:string,show?:boolean}) {
  return <motion.path d={d} stroke={c} fill="none" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round"
    initial={false} animate={{pathLength:show ? 1 : 0, opacity:show ? 1 : 0}}/>
}
function Adjust({p,min = 1,max,label,suffix = ''}: {p:View,min?:number,max:number,label:string,suffix?:string}) {
  if (!p.tune) return null
  const v = p.values.n
  return <label className="ld7-adjust">{label}
    <input type="range" min={min} max={max} value={v} aria-label={label} aria-valuetext={v + suffix}
      onChange={e => p.tune?.({n:e.currentTarget.value})}
      style={{'--ld7-t': (Number(v) - min) * 100 / (max - min) + '%'} as CSSProperties}/>
    <b>{v}{suffix}</b>
  </label>
}
function Head({children}:Child) { return <div className="ld7-head">{children}</div> }
function Caption({children}:Child) { return <div className="ld7-caption">{children}</div> }
function Seek({p,n,x,y,w,h,label}: {p:View,n:number,x:number,y:number,w:number,h:number,label:string}) {
  if (!p.tune) return null
  return <button className="ld7-seek" type="button" aria-label={label} title={label}
    style={{left:x,top:y,width:w,height:h}} onClick={() => p.jump(n)} aria-current={p.index === n ? 'step' : undefined}/>
}

function Compiler(p: View) {
  const {w,fig,index:i} = p
  const start = p.frames[0].fig
  if (fig.kind !== 'table' || start.kind !== 'table') return <>{p.fallback}</>
  const d = details<{rebuilt:number,linked:number}>(p)
  const files = fig.data, stages = ['源码','预处理','编译','汇编','链接']
  const pitch = Math.min(68, 205 / files.length)
  const pos = (k:number) => (w / 5) * (k + .5)
  const x0 = pos(0), x3 = pos(3), out = pos(4)
  const width = Math.min(78,w / 5 - 2)
  return <>
    <Head><span>gcc · <b>{p.values.n} 个源文件</b></span><span>{p.values.mode}</span></Head>
    <div className="ld7-stages">{stages.map((s,k) =>
      <button key={s} type="button" disabled={!p.tune} onClick={() => p.jump(k)} aria-current={k === i ? 'step' : undefined}>
        {s}<small>{['.c','.i','.s','.o','sketch'][k]}</small>
      </button>)}</div>
    <Canvas w={w} h={218} label={stages[i] + '阶段。' + files.map(r => r[1] + ' ' + r[2]).join('，')}>
      {stages.map((_,k) => <path key={k} d={`M${pos(k)},5v207`} stroke={line} strokeDasharray="2 6" opacity=".46"/>)}
      <At x={pos(i)}>
        <path d="M-5 2H5L0 9Z" fill={blue}/>
        <rect x={-width / 2} y={12} width={width} height={197} rx={9} fill={blue} opacity=".055"/>
      </At>
      {files.map((r,k) => {
        const y = 110 + (k - (files.length - 1) / 2) * pitch
        const reused = start.data[k][2] === '沿用', c = reused ? green : blue
        const x = pos(reused ? 3 : Math.min(3,i))
        const link = `M${x3},${y}C${x3 + w * .13},${y} ${out - w * .13},110 ${out},110`
        return <g key={r[0]}>
          <path d={`M${x0},${y}H${x3}`} stroke={line} strokeDasharray={reused ? '4 5' : undefined} opacity=".6"/>
          {!reused && <motion.path initial={false} animate={{d:`M${x0},${y}H${x}`}} stroke={blue} strokeWidth={2.1}/>}
          <Rail d={link} c={c} show={i === 4}/>
          {(i > 0 || reused) && <>
            <Word x={x0} y={y - 11} c={grey}>{r[0]}</Word>
            <circle cx={x0} cy={y} r={3.3} fill={paper} stroke={c} strokeWidth={1.8}/>
          </>}
          {reused ? <Word x={pos(1)} y={y - 11} c={green}>沿用</Word> :
            [1,2].filter(a => a < i).map(a => <circle key={a} cx={pos(a)} cy={y} r={3.3} fill={paper} stroke={c} strokeWidth={1.8}/>)}
          <At x={x} y={y}>
            <path d={`M${-width/2 + 4},-15h${width-14}l10,10V11q0,4 -4,4h${8-width}q-4,0 -4,-4V-11q0,-4 4,-4Z`}
              stroke={c} fill={pale(c,9)}/>
            <path d={`M${width/2-10},-15v10h10`} fill={pale(c,28)} stroke={c}/>
            <Word x={0} y={2} c={c}>{r[1]}</Word>
          </At>
        </g>
      })}
      <At x={out} y={110}>
        <circle r={width * .44} fill={i === 4 ? pale(purple) : paper} stroke={i === 4 ? purple : line} strokeDasharray={i === 4 ? undefined : '3 4'}/>
        <Word x={0} y={0} c={i === 4 ? purple : grey}>{i === 4 ? '程序' : '待链'}</Word>
      </At>
    </Canvas>
    <Caption>{i < 3 ? ['蓝色路径跟随本轮构建','预处理 · 展开头文件和宏','编译 · 生成汇编代码'][i] : <>本轮生成 <b>{d.rebuilt} 份 .o</b></>}
      {i === 4 && <> · 链接 <b>{d.linked} 份 .o</b></>}</Caption>
    <Adjust p={p} label="源文件" min={2} max={5} suffix=" 份"/>
  </>
}

type Plugin = { refs:number, found:boolean, result?:number, error:string, action:string }
const verbs: Record<string,string> = {
  '请求':'请求',dlopen:'打开',dlsym:'查找',square:'调用',dlclose:'关闭','跳过查找':'跳过','跳过调用':'跳过','结束':'结束',
}
function Handles(p: View) {
  const { w,index:i,frames } = p
  const events = frames.map(f => f.data as Plugin)
  const d = events[i], pitch = (w - 31) / frames.length
  const x = (k:number) => 31 + (k + .5) * pitch, y = (refs:number) => 126 - 43 * refs
  const err = d.error !== '无', c = err ? amber : d.found ? green : blue
  const row = events.slice(0,i + 1)
  const stair = row.map((entry,k) => k ? `H${x(k)}V${y(entry.refs)}` : `M${x(0)},126`).join('')
  const center = w/2, bw = Math.min(105,w*.32)
  return <>
    <Head><span>持有引用 <b>{d.refs}</b></span><span><b>{d.action}</b></span></Head>
    <div className="ld7-space">
      <Canvas w={w} h={252} label={`当前操作 ${d.action}，持有 ${d.refs} 个引用，${d.found ? '接口可用' : '接口不可用'}。`}>
        <Word x={7} y={13} c={grey} side="start">引用数</Word>
        {seq(3).map(k => <g key={k}>
          <Word x={13} y={y(k)} c={grey}>{k}</Word>
          <path d={`M31,${y(k)}H${w - 5}`} stroke={line} strokeDasharray="3 4" opacity={.55}/>
        </g>)}
        <path d={stair + 'V126Z'} fill={blue} opacity=".07"/>
        {events.map((ev,k) => {
          const px = x(k), py = y(ev.refs), prev = k ? y(events[k - 1].refs) : py
          return <g key={k}>
            {k > 0 && <Rail d={`M${x(k-1)},${prev}H${px}V${py}`} show={k <= i} c={blue}/>}
            {k <= i && <circle cx={px} cy={py} r={4.6} fill={paper} stroke={ev.error === '无' ? blue : amber} strokeWidth={1.9}/>}
            <Word x={px} y={151} c={k === i ? c : grey}>{p.tune || k <= i ? verbs[ev.action] : '·'}</Word>
          </g>
        })}
        <At x={x(i)} y={y(d.refs)}><circle r={7} fill={c} stroke={paper} strokeWidth={2}/></At>
        <path d={`M8,174H${w-8}`} stroke="var(--strong-line)"/>
        <Word x={bw/2} y={195} c={grey}>插件入口</Word>
        <Word x={w - bw/2} y={195} c={grey}>主程序</Word>
        <Word x={bw/2} y={224} c={c}>square</Word>
        <Word x={w-bw/2} y={224} c={d.result === undefined ? grey : green} big>{d.result ?? '—'}</Word>
        <path d={`M${bw},224H${w-bw}`} stroke={line} strokeDasharray="3 4"/>
        <Rail d={`M${bw},224H${w-bw}`} c={green} show={d.found}/>
        <At x={center} y={224}>
          <circle r={13} fill={paper} stroke={c}/>
          <path d={err ? 'M-4 -4L4 4 M-4 4L4 -4' : d.found ? 'M-6 0H6L1 -5M6 0L1 5' : 'M-6 4L6 -4'}
            stroke={c} strokeWidth={2} fill="none" strokeLinecap="round"/>
        </At>
      </Canvas>
      {events.map((ev,k) => <Seek key={k} p={p} n={k} x={31 + pitch*k} w={pitch} y={25} h={142} label={`第 ${k+1} 步，${ev.action}`}/>)}
    </div>
    <Caption>{err ? <span>{d.error} · 不执行运算</span> : d.result !== undefined ?
      <>主程序保留结果 <b>{d.result}</b> · {d.found ? '仍可调用' : '引用已释放'}</> :
      <>请求 <b>square({p.values.n})</b> · {d.found ? '可调用' : d.action === 'dlclose' ? '未求值，已关闭' : '尚未取得入口'}</>}</Caption>
    <Adjust p={p} label="输入整数" max={20}/>
  </>
}

// The parent SVG outlives each call. Start the new marker at the current
// document time, even after the user has paused or scrubbed backwards.
function beginCall(node:SVGAnimateMotionElement|null) {
  node?.beginElement?.()
}
export function CallMarker({path,c,speed}:{path:string,c:string,speed:number}) {
  return <circle r="4" fill={c} stroke={paper}>
    <animateMotion ref={beginCall} begin="indefinite" path={path} dur={.5 / Math.sqrt(speed) + 's'} fill="freeze"/>
  </circle>
}
function Wrapped(p:View) {
  const {fig,w,index:i} = p
  if (fig.kind !== 'table') return <>{p.fallback}</>
  const {sum,total,count} = details<{sum:number,total:number,count:number}>(p)
  const left = Math.min(118, w * .29), gate = w * .54, fn = w - Math.min(63,w * .16)
  const r = Math.min(37,w * .12), n = +p.values.n
  const selected = fig.row, done = i === p.frames.length - 1
  const added = sum - Number(p.frames[i - 1]?.data?.sum ?? 0)
  const meters = [{x:gate,y:73,c:purple,v:count},{x:fn,y:131,c:blue,v:total}]
  const arc = `M${gate},73C${gate+(fn-gate)*.64},73 ${gate+(fn-gate)*.38},131 ${fn},131`
  return <>
    <Head><span>每处 <b>{n} 次</b></span><span>twice(x) = 2x</span></Head>
    <div className="ld7-space">
      <Canvas w={w} h={235} label={`截至本步，原函数执行 ${total} 次，包装器记录 ${count} 次，返回值之和 ${sum}。`}>
        <Word x={gate} y={17} c={purple}>包装计数</Word>
        <Word x={fn} y={68} c={blue}>原函数</Word>
        <path d={arc} stroke={line} strokeDasharray="3 4" fill="none"/>
        <Rail d={arc} c={purple} show={count > 0}/>
        {fig.data.map(([name,argument,calls,recorded],k) => {
          const y = 37 + 73 * k, visited = calls !== '—', hot = selected === k
          const through = visited && Number(recorded) > 0
          const c = through ? purple : blue
          const lane = k === 1 ? 165 : 194
          const path = through ?
            `M${left},${y} C${left + (gate-left)*.48},${y} ${left+(gate-left)*.44},73 ${gate},73` :
            `M${left},${y} C${(left+gate)/2},${y} ${gate-28},${lane} ${gate},${lane} C${(gate+fn)/2},${lane} ${fn},${lane} ${fn},131`
          return <g key={name}>
            <At x={left/2} y={y}>
              <rect x={-left/2+2} y={-27} width={left-9} height={54} rx={10} fill={hot ? pale(c,10) : 'none'}
                stroke={hot ? pale(c,50) : 'none'}/>
              <Word x={-2} y={-11} c={hot ? c : ink}>{name}</Word>
              <Word x={-2} y={7} c={grey}>x = {argument}</Word>
              {seq(n).map(j => <circle key={j} cx={-2 + (j-(n-1)/2)*9} cy={20} r={2.6} fill={visited ? c : line}/>)}
            </At>
            <circle cx={left} cy={y} r={3.5} fill={visited ? c : line}/>
            {!visited && <path d={`M${left},${y}h${(gate-left-r)*.65}`} stroke={line} strokeDasharray="3 4"/>}
            {visited && <Rail d={path} c={c}/>}
            {hot && !p.reduced && p.previous !== i && <CallMarker key={i} path={path} c={c} speed={p.speed}/>}
          </g>
        })}
        {meters.map(({x,y,c,v}) =>
          <At key={c} x={x} y={y}>
            <circle r={r} fill={pale(c,10)} stroke={pale(c,46)} strokeWidth={1.5}/>
            <circle r={r-4} stroke={c} strokeWidth={3} fill="none" pathLength="1"
              strokeDasharray={`${v/(3*n)} 1`} transform="rotate(-90)" strokeLinecap="round"/>
            <Word x={0} y={0} c={c} big>{v}</Word>
          </At>)}
        <Word x={w/2} y={221} c={grey}>{done ? '所有调用已返回' : selected === undefined ?
          (p.tune ? '点按左侧来源，追踪调用路径' : '等待第一次调用') :
          (Number(fig.data[selected][3]) ? '经包装器转发' : '直接调用') + ' · 本轮返回值之和 ' + added}</Word>
      </Canvas>
      {fig.data.map(([name],k) => <Seek p={p} key={k} n={k+1} x={0} w={left} y={9+k*73} h={56} label={`查看${name}的调用路径`}/>)}
    </div>
    <Caption>记录 <b>{count}</b> · 执行 <b>{total}</b> · 结果之和 <b>{sum}</b></Caption>
    <Adjust p={p} label="每处调用" max={5} suffix=" 次"/>
  </>
}

type ObjectCode = {offsets:number[],fields:number[],symbol:string,ok:boolean}
function Inspect(p:View) {
  const {w,index:i} = p
  const {offsets,fields,symbol,ok} = details<ObjectCode>(p)
  const [chosen,choose] = useState<number>()
  const n = offsets.length, idx = Math.min(chosen ?? n-1,n-1)
  const pitch = (w - 14) / n, unit = pitch / 8
  const width = Math.min(415,w - 14), zoom = (w - width) / 2
  const anchor = 7 + pitch * idx
  const c = i < 4 ? grey : ok ? green : amber
  const tools = ['nm -u','objdump -dr','readelf -r','nm -A','链接检查']
  const highlight = i >= 2
  return <>
    <Head><span><b>{tools[i]}</b></span><span>main.o · <b>U tone</b></span></Head>
    <div className="ld7-space">
      <Canvas w={w} h={245} label={i === 0 ? 'main.o 引用一个未定义名字 tone。' :
        `选中调用点 ${hex(offsets[idx])}。` + (highlight ? '重定位字段从 ' + hex(fields[idx]) + ' 开始。' : '')}>
        {offsets.map((v,k) => <At x={7+pitch*k} key={k}>
          <Word x={pitch/2} y={20} c={i && idx === k ? blue : grey}>{i ? hex(v) : '·'}</Word>
          {seq(8).map(j => {
            const active = i && j < 5
            const color = active ? j === 0 ? blue : highlight ? purple : line : line
            return <rect key={j} x={j*unit+.7} y={38} width={Math.max(1,unit-1.4)} height={27}
              rx={Math.min(3,unit/4)} fill={pale(color,active && idx === k ? 32 : 7)}
              stroke={pale(color,active ? 75 : 36)} />
          })}
        </At>)}
        <motion.path initial={false} animate={{
          d:`M${anchor},67h${5*unit}L${zoom+width},112H${zoom}Z`,
          opacity:i ? .12 : 0,
        }} fill={blue} stroke={blue}/>
        <At a={i ? 1 : 0}>
          <Word x={zoom} y={91} c={blue} side="start">call</Word>
          <Word x={zoom + width} y={91} c={grey} side="end">5 B</Word>
        </At>
        {seq(5).map(j => {
          const color = i === 0 ? line : j === 0 ? blue : highlight ? purple : grey
          return <At key={j} x={zoom + width * j / 5}>
            <rect x={1.5} y={112} rx={7} width={width/5 - 3} height={53} fill={pale(color,i ? 10 : 4)} stroke={pale(color,46)}/>
            <Word x={width/10} y={130} c={i ? color : grey}>{i ? j ? '··' : 'e8' : '?'}</Word>
            <Word x={width/10} y={150} c={i ? color : grey}>{!i || j && !highlight ? '—' : hex(offsets[idx] + j)}</Word>
          </At>
        })}
        <At a={highlight ? 1 : 0}>
          <path d={`M${zoom+width/5+2},169v6h${width*.8-4}v-6`} fill="none" stroke={purple} strokeWidth={1.7}/>
          <Word x={zoom+width*.6} y={191} c={purple}>位移字段 · 4 B</Word>
        </At>
        <path d={`M7,209H${w-7}`} stroke="var(--strong-line)"/>
        <Word x={8} y={230} side="start" c={grey}>libink.a · ink.o</Word>
        <Word x={w-8} y={230} side="end" c={c}>{i >= 3 ? symbol : '待查'}</Word>
      </Canvas>
      {p.tune && offsets.map((a,k) => <button key={a} type="button" className="ld7-seek"
        aria-label={'放大第 ' + (k+1) + ' 条 call'} aria-pressed={i > 0 && idx === k} title={'放大第 ' + (k+1) + ' 条 call'}
        style={{top:2,left:7+k*pitch,width:pitch,height:69}}
        onClick={() => { choose(k); if (!i) p.jump(1); else p.pause() }}/>)}
    </div>
    <Caption>{i === 0 ? (p.tune ? '点选上方字节带，放大一条调用' : '从未定义名字定位调用点') :
      i === 1 ? <>指令起点 <b>{hex(offsets[idx])}</b></> :
      i < 4 ? <>字段起点 <b>{hex(offsets[idx])} + 1 = {hex(fields[idx])}</b></> :
      ok ? <>一份定义解决 <b>{n} 处</b> 引用</> : <>待解引用 <b>{n} 处</b></>}</Caption>
    <Adjust p={p} label="调用点" max={4} suffix=" 处"/>
  </>
}

const views:Record<string,(p:View)=>React.JSX.Element> = {
  '7.1':Compiler, '7.11':Handles, '7.13':Wrapped, '7.14':Inspect,
}
function Display(p:VisualProps) {
  const wrap = useRef<HTMLDivElement>(null)
  const [w,setW] = useState(640)
  useLayoutEffect(() => {
    const el = wrap.current!
    const measure = () => { if (el.clientWidth) setW(el.clientWidth) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  },[])
  const Art = views[p.id]
  return <div className="ld7" ref={wrap} data-still={p.reduced || undefined}>
    <MotionConfig reducedMotion={p.reduced ? 'always' : 'never'}
      transition={{duration:p.reduced ? 0 : .4 / Math.sqrt(p.speed),ease:[.19,.72,.28,1]}}>
      <Art {...p} w={w}/>
    </MotionConfig>
  </div>
}
export default function Loader(p:VisualProps) {
  if (!views[p.id] || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <Display {...p}/>
}

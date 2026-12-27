import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { motion, MotionConfig } from 'motion/react'
import type { VisualProps } from './types'
import './Linking.css'

type Scene = VisualProps & { w: number }
type Content = { children?: ReactNode }
const seq = (n: number) => Array.from({ length: n }, (_, i) => i)
const hex = (n: number) => '0x' + n.toString(16)
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))
const blue = 'var(--blue)', green = 'var(--green)', gold = 'var(--orange)'
const ink = 'var(--ink)', grey = 'var(--sub)', line = 'var(--edge)', violet = 'var(--purple)'
const mix = (c: string, n: number) => `color-mix(in srgb, ${c} ${n}%, var(--paper))`
const data = <T,>(p: Scene) => p.frames[p.index].data as T

function Plot({ w, h, label, children }: Content & { w: number, h: number, label: string }) {
  return <svg className="elx-plot" width="100%" height={h} viewBox={`0 0 ${w} ${h}`}
    role="img" aria-label={label}>{children}</svg>
}
function At({ x = 0, y = 0, a = 1, children }: Content & { x?: number, y?: number, a?: number }) {
  return <motion.g initial={false} animate={{ x, y, opacity: a }}>{children}</motion.g>
}
function Text({ x, y, c = ink, side = 'middle', strong, children }: Content & {
  x: number, y: number, c?: string, strong?: boolean, side?: 'start' | 'middle' | 'end'
}) {
  return <text x={x} y={y} fill={c} textAnchor={side} dominantBaseline="central" className={strong ? 'elx-strong' : ''}>{children}</text>
}
function Slab({ x, y, w, h, c = line, filled = false, dotted = false, r = 6 }: {
  x: number, y: number, w: number, h: number, c?: string, filled?: boolean, dotted?: boolean, r?: number
}) {
  return <At x={x} y={y}><motion.rect initial={false} animate={{ width: Math.max(0, w) }}
    height={h} rx={r} fill={dotted ? 'none' : mix(c, filled ? 17 : 6)} stroke={mix(c, filled ? 74 : 49)}
    strokeDasharray={dotted ? '4 4' : undefined} /></At>
}
function Wire({ d, c = line, dashed = false, a = 1, wide = false, fill = 'none' }: {
  d: string, c?: string, dashed?: boolean, a?: number, wide?: boolean, fill?: string
}) {
  return <motion.path initial={false} animate={{ d, opacity: a }} stroke={c} strokeWidth={wide ? 2 : 1.2}
    strokeLinecap="round" strokeDasharray={dashed ? '4 4' : undefined} fill={fill} />
}
function pin(x: number, y: number, end: number, c: string) {
  return <At x={x}><path d={`M0 ${y} V${end}`} strokeWidth={2} stroke={c}/>
    <circle cy={y} r="4.3" stroke="var(--paper)" strokeWidth={1.5} fill={c}/></At>
}
function ticks(x: number, y: number, pitch: number, count: number, major = 4) {
  return <path d={seq(count + 1).map(i => `M${x + pitch * i},${y}v${i % major ? 4 : 9}`).join(' ')} stroke={line} />
}
function hatching(x: number, y: number, w: number, h: number, color: string) {
  const marks = seq(Math.ceil((w + h) / 7)).map(k => {
    const start = k * 7, first = clamp(start - h, 0, w), last = clamp(start, 0, w)
    return `M${x + first},${y + start - first}L${x + last},${y + start - last}`
  })
  return <path d={marks.join(' ')} stroke={color} opacity={.38}/>
}
// Lightly ruled bands use the same coordinate system on both sides of a move.
function ribbon(x: number, y: number, to: number, end: number, width: number, c: string, on: boolean) {
  const mid = (end + y) / 2
  const d = `M${x},${y} C${x},${mid} ${to},${mid} ${to},${end} h${width} C${to + width},${mid} ${x + width},${mid} ${x + width},${y}Z`
  return <Wire d={d} c={c} a={on ? .16 : 0} fill={c}/>
}

function Meter({ p, label, min, max, name = 'n', suffix = ' B' }: {
  p: Scene, label: string, min: number, max: number, name?: string, suffix?: string
}) {
  const value = p.values[name]
  if (!p.tune) return null
  return <label className="elx-meter">
    <span>{label}</span>
    <input type="range" min={min} max={max} value={value} aria-label={label}
      aria-valuetext={value + suffix} onChange={e => p.tune?.({ [name]: e.currentTarget.value })}
      style={{'--elx-progress': (Number(value) - min) * 100 / (max - min) + '%'} as CSSProperties}/>
    <b>{value}{suffix}</b>
  </label>
}
function Flip({ p, name, choices, label }: { p: Scene, name: string, choices: string[], label: string }) {
  const value = p.values[name]
  if (!p.tune) return <span>{label} {value}</span>
  return <button className="elx-flip" type="button" aria-label={`切换${label}，当前${value}`}
    onClick={() => p.tune?.({ [name]: choices[(choices.indexOf(value) + 1) % choices.length] })}>
    {label} <b>{value}</b> <span aria-hidden>⇄</span>
  </button>
}
function Strip({ children }: Content) {
  return <div className="elx-strip">{children}</div>
}
function Caption({ children }: Content) {
  return <div className="elx-caption">{children}</div>
}

function Merge(p: Scene) {
  const { w, index: i } = p
  const b = data<{ pad: number, offset: number, target: number, patched: boolean }>(p)
  const n = +p.values.n, align = parseInt(p.values.mode, 10)
  const units = Math.max(48, Math.ceil((n + 24) / 16) * 16, b.offset + 16)
  const k = (w - 20) / units, x = (v: number) => 10 + k * v
  const dst = x(b.offset), src = x(units - 16), target = x(b.offset + 4)
  const out = i >= 2, cell = Math.min((w - 8) / 8, 58), left = w / 2 - cell * 4
  return <>
    <Strip><span>输入节 <b>.text</b></span><span>对齐 <b>{p.values.mode}</b></span></Strip>
    <div className="elx-network">
    <Plot w={w} h={219} label={`合并两个代码节。a.o 长 ${n} 字节，b.o 长 16 字节。` + (out ? `填充 ${b.pad} 字节。` : '') + (b.patched ? `指针指向 ${hex(b.target)}。` : '')}>
      {ribbon(10, 56, 10, 112, k * n, blue, out)}
      {ribbon(src, 56, dst, 112, k * 16, green, out)}
      <Text x={10} y={13} side="start" c={blue} strong>a.o · {n} B</Text>
      <Text x={w - 10} y={13} side="end" c={green} strong>b.o · 16 B</Text>
      <Slab x={10} y={29} w={n * k} h={27} c={blue} filled/>
      <Slab x={src} y={29} w={16 * k} h={27} c={green} filled/>
      {ticks(10, 29, k, n)}
      {ticks(src, 29, k, 16)}
      <At a={i > 0 ? 1 : 0}>
        {pin(src + 4 * k, 55, 72, green)}
        <Text x={w - 10} side="end" y={83} c={green}>tone +4</Text>
      </At>
      <Text x={10} y={83} side="start" c={out ? gold : grey}>{out ? `填充 ${b.pad} B` : '输出布局'}</Text>
      <Slab x={10} y={112} w={w - 20} h={34} dotted/>
      <At a={out ? 1 : 0}>
        <Slab x={10} y={112} w={n * k} h={34} c={blue} filled r={3}/>
        {b.pad > 0 && <>
          <Slab x={x(n)} y={112} w={k * b.pad} h={34} c={gold} filled r={1}/>
          {out && hatching(x(n), 112, k * b.pad, 34, gold)}
        </>}
        <Slab x={dst} y={112} w={16 * k} h={34} c={green} filled r={3}/>
      </At>
      {ticks(10, 112, k, units, align)}
      {seq(Math.floor(units / align) + 1).map(j => <path key={j} d={`M${x(j * align)},101v9`} stroke={grey}/>)}
      <Text x={10} y={168} side="start" c={grey}>0x4000</Text>
      {out && <Text x={w - 10} y={168} side="end" c={green}>b.o @ {hex(b.target - 4)}</Text>}
      <At a={i >= 3 ? 1 : 0}>
        {pin(target, 142, 151, green)}
        <Wire d={`M${target},151 C${target},160 ${w / 2 - 12},149 ${w / 2 - 12},163V181`} c={green} dashed={!b.patched}/>
        <path d={`M${w / 2 - 16},177l4,5 4,-5`} stroke={green} fill="none"/>
      </At>
      {seq(8).map(j => <At key={j} x={left + j * cell} y={185}>
        <Slab x={1} y={0} w={cell - 2} h={31} c={b.patched ? green : line} filled={b.patched}/>
        <Text x={cell / 2} y={15} c={b.patched ? green : grey} strong>{b.patched ?
          (Math.floor(b.target / 256 ** j) % 256).toString(16).padStart(2, '0') : '··'}</Text>
      </At>)}
    </Plot>
    {p.tune && <>
      <button type="button" style={{ left: 8, width: w - 16, top: 108, height: 42 }}
        onClick={() => p.jump(2)} aria-label="查看对齐后的布局" title="查看对齐后的布局"/>
      <button type="button" style={{ left, width: cell * 8, top: 181, height: 38 }}
        onClick={() => p.jump(4)} aria-label="查看指针写回后的八个字节" title="查看指针写回"/>
    </>}
    </div>
    <Caption>.data · 64 位指针 <b>{i >= 3 ? hex(b.target) : '等待布局'}</b>{b.patched && ' · 小端序'}</Caption>
    <Meter p={p} label="a.o 长度" min={4} max={64}/>
  </>
}

function SymbolValue(p: Scene) {
  const { w, index: i } = p
  const d = data<{ id: string, value: number, adjustment: number, address: number }>(p)
  const n = +p.values.n, x = 11 + (w - 22) * n / 128
  const values = [n, d.value, d.address], colors = [blue, violet, green]
  const labels = ['节内偏移', '符号值', '运行时地址']
  return <>
    <Strip><span>ELF · <b>{d.id}</b></span><span>.text · <b>tone</b></span></Strip>
    <div className="elx-network">
    <Plot w={w} h={212} label={`对照节内位置、符号值和运行时地址。tone 在节首后 ${n} 字节处。`}>
      {values.map((v, j) => {
        const y = j * 72, active = j === 0 || i > j, c = colors[j]
        return <g key={j}>
          <Text x={10} y={y + 13} side="start" c={active ? c : grey} strong>{labels[j]}</Text>
          <Text x={w - 10} y={y + 13} side="end" c={active ? c : grey} strong>{active ? hex(v) : '？'}</Text>
          <Slab x={11} y={y + 30} w={w - 22} h={24} c={active ? c : line} dotted={!active}/>
          {active && <Slab x={11} y={y + 30} w={x - 11} h={24} c={c} filled={i > j}/>}
          {ticks(11, y + 30, (w - 22) / 64, 64, 8)}
          <At a={active ? 1 : 0}>
            {pin(x, y + 52, y + 29, c)}
            <At x={x}><path d={`M-6,${y + 21}h12l-6,7Z`} fill={c}/></At>
          </At>
        </g>
      })}
    </Plot>
    {p.tune && <input className="elx-ruler" type="range" min={0} max={96} value={n}
      onChange={e => p.tune?.({ n: e.currentTarget.value })} aria-label="在标尺上移动 tone"
      aria-valuetext={n + ' 字节'} style={{ width: (w - 22) * .75 + 20 }}/>}
    </div>
    <Caption>{i < 2 ? '每行从同一段代码的开头量出 128 B' :
      i === 2 ? <>节首值 <b>{hex(d.value - n)}</b> + <b>{hex(n)}</b> = <b>{hex(d.value)}</b></> :
        <><b>{hex(d.value)}</b> + <b>{hex(d.adjustment)}</b> = <b>{hex(d.address)}</b></>}</Caption>
    <Meter p={p} label="节内位置" min={0} max={96}/>
  </>
}

function Storage(p: Scene) {
  const { w, index: i } = p
  const { values, section, size, payload } = data<{ values: string[], section: string, size: number, payload: number }>(p)
  const n = values.length, col = (w - 8) / n
  const layer = (file: boolean, top: number) => {
    const visible = file ? i >= 2 : i >= 3
    const empty = file && !payload
    const c = file ? violet : green
    return <g>
      <Text x={5} y={top - 14} side="start" c={c} strong>{file ? '文件初值' : '内存内容'}</Text>
      <Text x={w - 5} y={top - 14} side="end" c={visible ? c : grey}>{visible ? (file ? payload : size) + ' B' : '？'}</Text>
      {empty && visible ? <>
        <Slab x={5} y={top} w={w - 10} h={77} dotted c={violet}/>
        <Text x={w / 2} y={top + 38} c={violet}>NOBITS · 只记录所需空间</Text>
      </> : values.map((v, k) => <At key={k} x={4 + col * k} y={top}>
        <Slab x={2} y={0} w={col - 4} h={77} c={visible ? c : line} dotted={!visible}/>
        {seq(4).map(j => {
          const nz = j === 0 && v !== '0'
          return <At key={j} a={visible ? 1 : .25} y={visible ? 0 : -4}>
            {j > 0 && <path d={`M5,${j * 19}h${col - 10}`} stroke="var(--strong-line)"/>}
            <Text x={col / 2} y={10 + j * 19} c={nz && visible ? c : grey} strong={nz && visible}>{visible ? (nz ? '07' : '00') : '·'}</Text>
          </At>
        })}
      </At>)}
    </g>
  }
  return <>
    <Strip><span>{i ? section : '可写数组'} · <b>{size} B</b></span><span>每列 4 B · 小端序</span></Strip>
    <Plot w={w} h={251} label="每列是一个整数，最低地址在上。对比目标文件的初值字节与装入后的四字节整数。">
      {values.map((v, k) => <At key={k} x={4 + col * (k + .5)}>
        <Text x={0} y={13} c={blue} strong>{v}</Text>
        <path d={`M${-col * .32},26h${col * .64}`} stroke={blue} strokeWidth={2}/>
      </At>)}
      {layer(true, 53)}
      <At a={i >= 3 ? 1 : 0}>
        {payload === 0 ? <Text x={w / 2} y={143} c={green} strong>系统补零</Text> : values.map((_, j) => <At key={j} x={4 + col * (j + .5)}>
          <path d="M0,133v9m-4,-4l4,4 4,-4" stroke={green} strokeWidth={1.6} fill="none"/>
        </At>)}
      </At>
      {layer(false, 170)}
    </Plot>
    <Caption>{i < 2 ? '竖向读取每列的四个字节' : payload ? '初值随文件保存，零字节也占空间' : '装入时提供全零空间'}</Caption>
    <Meter p={p} label="整数个数" min={2} max={6} suffix=" 项"/>
  </>
}

function Bindings(p: Scene) {
  const { w, index: i } = p
  const d = data<{ bind: string, section: string, unresolved: number, pending: number }>(p)
  const refs = d.pending, box = Math.min(221, Math.round(w * .42)), port = box + 12
  const source = w - Math.min(w * .32, 114), end = i === 3, linked = end && d.unresolved === 0
  const color = end ? (linked ? green : gold) : grey
  const local = d.bind === 'LOCAL', undef = d.section === 'UND'
  const origin = (undef ? 'extern ' : local ? 'static ' : '') + 'int tint'
  return <>
    <Strip><span>palette.o · <b>.symtab</b></span><span>{origin}</span></Strip>
    <Plot w={w} h={219} label="检查 tint 的符号表条目，跟踪每个外部引用能否连到唯一的定义。">
      <Text x={10} y={15} side="start" c={grey}>符号表</Text>
      <Text x={w - 8} y={15} side="end" c={grey}>外部引用</Text>
      <Slab x={4} y={37} w={box} h={158} c={linked ? green : blue} r={11}/>
      {['名字', '绑定', '节'].map((label, k) => <At key={label} x={4} y={37 + 53 * k}>
        {k > 0 && <path d={`M6,0h${box - 12}`} stroke="var(--strong-line)"/>}
        <Text x={10} y={14} side="start" c={grey}>{label}</Text>
        <At a={i >= k ? 1 : .4} y={i >= k ? 0 : 5}>
          <Text x={box / 2} y={34} c={[blue, violet, green][k]} strong>{i >= k ? ['tint', d.bind, d.section][k] : '?'}</Text>
        </At>
      </At>)}
      {seq(refs).map(k => {
        const y = 116 + (k - (refs - 1) / 2) * Math.min(57, 180 / refs)
        const right = source - 7, stop = linked ? box + 4 : port + 7
        const center = (right + stop) / 2
        const finish = linked ? 116 : y
        return <g key={k}>
          <Wire d={`M${right},${y}C${center},${y} ${center},${finish} ${stop},${finish}`} c={color} dashed={!linked} wide={end}/>
          <At x={stop} y={finish}>
            {end && !linked ? <path d="M-4 -4L4 4M4 -4L-4 4" strokeWidth={2} stroke={gold}/> :
              <circle r={linked ? 5 : 3} fill={color}/>}
          </At>
          <At y={y}>
            <circle cx={right} r={3.5} fill={color}/>
            <Text x={w - 8} y={0} side="end" c={color} strong>{undef && k === refs - 1 ? '本模块' : 'm' + (k + 1) + '.o'} · U</Text>
          </At>
        </g>
      })}
      <At a={i > 0 && !linked ? 1 : 0}>
        <path d={`M${port},40V192`} stroke={local ? gold : line} strokeWidth={local ? 3 : 1.25} strokeDasharray={local ? 'none' : '3 6'}/>
      </At>
    </Plot>
    <Caption>{!end ? (i === 0 ? '先查绑定属性，再读节索引' : local ? 'LOCAL · 仅本模块可使用' :
      i === 1 ? 'GLOBAL · 参与跨模块解析' : undef ? 'UND · 本模块也在寻找定义' :
        d.section === 'COM' ? 'COM · 由链接器分配存储' : '.data · 可写的非零初值') :
      linked ? <><b>{refs} 处</b> 引用共用 <b>1 个</b> 对象</> : <><b>{d.unresolved} 处</b> 仍未匹配 · 只缺 tint</>}</Caption>
    <Meter p={p} label="其他模块" min={1} max={4} suffix=" 份"/>
  </>
}

type Scan = { included: string[], defs: string[], missing: string[], done: boolean }
const archives = ['clip.o', 'draw.o', 'ink.o', 'mix.o']
function Library(p: Scene) {
  const { w, index: i, fig, values } = p
  if (fig.kind !== 'trace') return <>{p.fallback}</>
  const d = data<Scan>(p)
  const commands = fig.rows[0], active = commands.mark?.[0]
  const cursor = active === undefined ? '结束' : commands.cells[active]
  const pitch = (w - 8) / 4, top = 47, bottom = 158
  const cx = (k: number) => 4 + pitch * (k + .5)
  const latest = d.included.length > ((p.frames[i - 1]?.data as Scan | undefined)?.included.length ?? 0)
  const selected = (k: number) => {
    const source = k < 2 ? 'A' : 'B'
    return cursor === source
  }
  const links = ['单向依赖', '回到 A', '只用 A']
  return <>
    <Strip><span>从左到右扫描</span>
      {p.tune ? <button className="elx-flip" type="button" aria-label={'切换依赖关系，当前' + values.link}
        onClick={() => p.change({ ...values, link: links[(links.indexOf(values.link) + 1) % links.length] })}>{values.link} <span aria-hidden>⇄</span></button> :
        <span>{values.link}</span>}
    </Strip>
    <div className="elx-line" aria-label="链接器命令行">
      {[...commands.cells, '结束'].map((cmd, k) => {
        const step = cmd === '结束' ? p.frames.length - 1 : p.frames.findIndex(f => f.fig.kind === 'trace' && f.fig.rows[0].mark?.[0] === k)
        const on = active === k || d.done && cmd === '结束'
        return <button type="button" key={k} disabled={!p.tune} onClick={() => p.jump(step)}
          aria-label={`转到第 ${k + 1} 个扫描位置 ${cmd}`} aria-current={on ? 'step' : undefined}>{cmd}</button>
      })}
    </div>
    <Plot w={w} h={215} label="A 和 B 的成员沿扫描次序移入已选模块区，留在原位的成员不会链接到输出。">
      {['A', 'B'].map((name, j) => <g key={j}>
        <Text x={cx(j * 2) + pitch / 2} y={18} c={cursor === name ? blue : grey} strong>库 {name}</Text>
        <Slab x={4 + j * pitch * 2} y={34} w={2 * pitch - 1} h={66} c={cursor === name ? blue : line} filled={cursor === name} r={10}/>
      </g>)}
      {archives.map((name, k) => <At key={name} x={cx(k)} y={top}>
        <Slab x={-pitch / 2 + 5} y={0} w={pitch - 10} h={40} dotted/>
      </At>)}
      <Text x={5} y={134} side="start" c={violet} strong>已选 E</Text>
      <Text x={w - 6} y={134} side="end" c={d.missing.length ? gold : green} strong>待解 U = {d.missing.join(' · ') || '∅'}</Text>
      {seq(4).map(k => <Slab key={k} x={cx(k) - pitch / 2 + 5} y={bottom} w={pitch - 10} h={40} dotted/>)}
      {['main.o', ...archives].map((name, k) => {
        const slot = d.included.indexOf(name), accepted = slot !== -1, hot = accepted && latest && slot === d.included.length - 1
        const c = accepted ? hot ? green : violet : selected(k - 1) ? blue : grey
        return <At key={name} x={cx(accepted ? slot : k - 1)} y={accepted ? bottom : top}>
          <Slab x={-pitch / 2 + 5} y={0} w={pitch - 10} h={40} filled={hot || !accepted && selected(k - 1)} c={c}/>
          <Text x={0} y={20} c={c} strong>{name}</Text>
        </At>
      })}
    </Plot>
    <Caption>已有定义 D <b>{d.defs.join(' · ')}</b></Caption>
  </>
}

function Segment(p: Scene) {
  const { w, index: i } = p
  const d = data<{ file: number, addr: number, ok: boolean, fileSize: number, memSize: number, end: number }>(p)
  const start = 12, extra = d.memSize - d.fileSize
  const scale = (w - 24) / Math.max(112, d.memSize + 8)
  const memory = start + (d.addr % 4096 - d.file % 4096) * scale
  const initial = d.fileSize * scale, zero = initial + memory
  const show = i >= 2, loaded = i >= 3 && d.ok
  const boundary = (4096 - d.file % 4096) * scale + start
  const c = d.ok ? green : gold
  return <>
    <Strip><span>PT_LOAD · RW</span><Flip p={p} name="offset" label="偏移" choices={['0x2080', '0x2ff0']}/></Strip>
    <Plot w={w} h={223} label="文件中的字节和映射后的段共用比例尺，阴影带显示初值的对应关系，尾部由系统补零。">
      <Text x={start} y={15} side="start" strong c={blue}>文件 {hex(d.file)}</Text>
      <Text x={w - start} y={15} side="end" c={grey}>{show ? '48 B' : 'p_filesz'}</Text>
      <Slab x={start} y={32} w={w - start * 2} h={33} dotted/>
      <Slab x={start} y={32} w={initial} h={33} filled c={blue}/>
      {ticks(start, 32, 4 * scale, d.fileSize / 4)}
      {ribbon(start, 65, memory, 143, initial, c, i > 0)}
      <Wire d={`M${start},65L${memory},143`} c={c} a={i ? 1 : 0} wide={i === 1}/>
      <Wire d={`M${start + initial},65L${zero},143`} c={c} a={i ? 1 : 0} dashed/>
      {i > 0 && <>
        <Text x={w - start} y={97} side="end" c={grey}>模 4096</Text>
        <Text x={w - start} y={118} side="end" c={c} strong>
          {hex(d.file % 4096)} {d.ok ? '=' : '≠'} {hex(d.addr % 4096)}
        </Text>
      </>}
      <Slab x={start} y={143} w={w - 2 * start} h={33} dotted/>
      <Slab x={memory} y={143} w={initial} h={33} c={i ? c : line} filled={loaded}/>
      {show && extra > 0 && <Slab x={zero} y={143} w={extra * scale} h={33} c={d.ok ? violet : line} filled={loaded} dotted={!loaded}/>}
      {loaded && extra > 0 && hatching(zero, 143, extra * scale, 33, violet)}
      {i >= 1 && boundary < w - start && <g>
        <path d={`M${boundary},23V181`} stroke={grey} strokeDasharray="3 4"/>
        <Text x={boundary + 6} y={82} side="start" c={grey}>页界</Text>
      </g>}
      <Text x={start} y={201} side="start" strong c={i ? c : grey}>内存 {hex(d.addr)}</Text>
      <Text x={w - start} y={201} side="end" c={grey}>{show ? d.memSize + ' B' : 'p_memsz'}</Text>
    </Plot>
    <Caption>{i < 3 ? (i < 2 ? '比较起点在各自页内的位置' : `文件 ${d.fileSize} B + 补零 ${extra} B`) :
      loaded ? extra ? <>补零 <b>[{hex(d.addr + d.fileSize)}, {hex(d.end)})</b></> : '文件内容恰好填满内存段' : '页内偏移不同 · 无法按要求映射'}</Caption>
    <Meter p={p} label="补零长度" min={0} max={256}/>
  </>
}

function Startup(p: Scene) {
  const { index: i, w, frames } = p
  const d = data<{ owner: string, address?: number, pages: number[] }>(p)
  const stages = [...new Set(frames.map(f => String(f.data?.owner)))]
  const main = stages.length - 1, addr = d.address
  const left = 11, step = (w - left * 2) / 3
  const x = (a: number) => left + step * ((a - 0x8000) / 4096)
  const active = addr === undefined ? -1 : Math.floor((addr - 0x8000) / 4096)
  return <>
    <Strip><span>启动顺序</span><Flip p={p} name="stride" label="步长" choices={['8 B', '4096 B']}/></Strip>
    <div className="elx-line" aria-label="启动阶段">
      {stages.map((s, k) => <button type="button" key={s} onClick={() => p.jump(k)} disabled={!p.tune}
        aria-current={s === d.owner ? 'step' : undefined}>{s}</button>)}
    </div>
    <Plot w={w} h={170} label="每个长刻度间隔代表四分之一页，三个数据页从 0x8000 开始，指针指示本次读取的位置。">
      <Text x={left} y={22} side="start" c={grey}>数据页 · 4 KiB</Text>
      <Text x={w - left} y={22} side="end" c={green} strong>触及 {d.pages.length} 页</Text>
      {seq(3).map(k => {
        const c = active === k ? blue : d.pages.includes(k) ? green : line
        return <At key={k} x={left + step * k}>
          <Text x={step / 2} y={53} c={d.pages.includes(k) ? c : grey} strong>{hex(0x8000 + k * 4096)}</Text>
          <Slab x={1} y={69} w={step - 2} h={49} c={c} filled={d.pages.includes(k)}/>
          {ticks(2, 69, (step - 4) / 16, 16)}
          <Text x={step / 2} y={98} c={d.pages.includes(k) ? c : grey}>{d.pages.includes(k) ? '已读' : '未读'}</Text>
        </At>
      })}
      <At a={addr !== undefined ? 1 : 0} x={x(addr ?? 0x8000)}>
        <path d="M0,67V129" stroke={blue} strokeWidth={2.4}/>
        <path d="M0,122L-7,133H7Z" fill={blue}/>
      </At>
      <Text x={w / 2} y={151} c={addr === undefined ? grey : blue} strong>
        {addr === undefined ? '程序尚未读取数据' : `第 ${active + 1} 页 · 页内偏移 ${addr % 4096} B`}
      </Text>
    </Plot>
    <div className="elx-reads">
      {seq(3).map(k => {
        const j = main + k + 1
        return <button key={k} type="button" disabled={!p.tune} aria-current={i === j ? 'step' : undefined}
          onClick={() => p.jump(j)} aria-label={'查看第 ' + (k + 1) + ' 次读取'}>
          <span>{k + 1}</span>{i >= j ? hex(Number(frames[j].data?.address)) : '—'}
        </button>
      })}
    </div>
    <Meter p={p} label="首读偏移" min={0} max={4095}/>
  </>
}

function Resident(p: Scene) {
  const { w, index: i } = p
  const d = data<{ active: number, textPages: number, pages: number, copies: number }>(p)
  const n = +p.values.n, code = +p.values.code, shared = p.values.mode === '共享库'
  const pitch = (w - 4) / n, done = i > n
  const bw = Math.min(124, pitch - 8)
  const pos = (k: number) => 2 + (k + .5) * pitch
  const center = (k: number) => shared ? w / 2 : pos(k)
  const targets = shared ? [0] : seq(n)
  return <>
    <Strip><span>代码 · <b>{code} 页 / 份</b></span><span>每页 <b>4 KiB</b></span></Strip>
    <div className="elx-network">
    <Plot w={w} h={216} label="进程向上连接只读代码副本，向下各有一个私有可写数据页。共用同一副本的线汇合到相同位置。">
      {seq(n).map(k => {
        const active = k < d.active, newest = i === k + 1
        const x = pos(k), c = newest ? blue : violet
        return <g key={k}>
          <Wire d={`M${x},112 C${x},83 ${center(k)},87 ${center(k)},56`} wide c={c} a={active ? 1 : 0}/>
          <Wire d={`M${x},139V176`} c={green} wide a={active ? 1 : 0}/>
          <At x={x} a={active ? 1 : .48}>
            <circle cy={124} r={17} fill={mix(active ? blue : line, 12)} stroke={active ? blue : line}/>
            <Text x={0} y={124} c={active ? blue : grey} strong>P{k + 1}</Text>
            <Slab x={-bw / 2} y={176} w={bw} h={35} c={green} dotted={!active} filled={active}/>
            <Text x={0} y={194} c={active ? green : grey} strong>{active ? 'D' + (k + 1) : '·'}</Text>
          </At>
        </g>
      })}
      {targets.map(k => {
        const active = k < d.copies
        return <At key={k} x={center(k)} y={active ? 0 : -3}>
          <Text x={0} y={14} c={active ? violet : grey} strong>{shared ? '共享 C1' : 'C' + (k + 1)}</Text>
          {seq(code).map(j => <Slab key={j} x={-bw / 2 + j * bw / code} y={29} w={bw / code - 1.5}
            h={30} r={Math.min(5, bw / (3 * code))} c={violet} filled={active} dotted={!active}/>)}
        </At>
      })}
    </Plot>
    {p.tune && seq(n).map(k => <button key={k} type="button"
      style={{left:2 + k * pitch, width:pitch}}
      title={'查看 P' + (k + 1) + ' 启动时的映射'}
      aria-label={'查看 P' + (k + 1) + ' 启动时的映射'}
      onClick={() => p.jump(k + 1)} aria-pressed={i === k + 1}/>)}
    </div>
    <Caption>代码 <b>{d.textPages}</b> + 私有数据 <b>{d.active}</b> = <b>{d.pages} 页</b>{done && <b> · {4 * d.pages} KiB</b>}</Caption>
    <Meter p={p} label="代码页数" min={1} max={8} name="code" suffix=" 页"/>
  </>
}

const illustrations: Record<string, (p: Scene) => React.JSX.Element> = {
  '7.2': Merge, '7.3': SymbolValue, '7.4': Storage, '7.5': Bindings,
  '7.6': Library, '7.8': Segment, '7.9': Startup, '7.10': Resident,
}

function Drawing(p: VisualProps) {
  const holder = useRef<HTMLDivElement>(null)
  const [w, setWidth] = useState(680)
  useLayoutEffect(() => {
    const el = holder.current!
    const measure = () => { if (el.clientWidth) setWidth(el.clientWidth) }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const Art = illustrations[p.id]
  const duration = p.reduced ? 0 : .41 / Math.sqrt(p.speed)
  return <div ref={holder} className="elx" data-static={p.reduced || undefined}>
    <MotionConfig reducedMotion={p.reduced ? 'always' : 'never'} transition={{ duration, ease: [.2, .74, .27, 1] }}>
      <Art {...p} w={w}/>
    </MotionConfig>
  </div>
}

export default function Linking(p: VisualProps) {
  if (!illustrations[p.id] || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <Drawing {...p}/>
}

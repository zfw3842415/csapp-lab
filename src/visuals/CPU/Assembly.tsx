import { useState } from 'react'
import { ArrowDown, ArrowRight, CornerDownRight, MousePointerClick } from 'lucide-react'
import type { VisualProps } from '../types'
import { bits, current, Dial, hex, Meter, style, Value, Wire } from './parts'

type RegisterData = {
  reg: string; width: 8 | 16 | 32 | 64; x: number
  bytes: string[]; incoming: string[]; written: boolean
}

const octet = [7, 6, 5, 4, 3, 2, 1, 0]

export function Registers(p: VisualProps) {
  const { reg, width, x, bytes, incoming, written } = current<RegisterData>(p)
  const [inspect, setInspect] = useState(0)
  const count = width / 8
  const suffix = ({ 8: 'b', 16: 'w', 32: 'l', 64: 'q' })[width]
  const part = (j: number) => p.index && j < count ? 'dest' : written && width === 32 ? 'clear' : 'hold'
  return <div className="cpv-registers">
    <div className="cpv-head">
      <code>mov{suffix} <em>${x}</em>, {reg}</code>
      <span>{p.tune && <><MousePointerClick size={15}/>切换位</>}<code>{hex(x)}</code></span>
    </div>
    <div className="cpv-bits" role="group" aria-label="立即数的八个二进制位">
      {octet.map(j => {
        const b = (x >> j) & 1
        return <button key={j} type="button" aria-label={'立即数第 ' + j + ' 位，权重 ' + 2**j}
          aria-pressed={!!b} disabled={!p.tune} onClick={() => p.tune?.({x: String(x ^ (1 << j))})}>
          <small>{2**j}</small><b><Value>{b}</Value></b>
        </button>
      })}
    </div>
    <div className="cpv-bounds">
      <strong>%rax</strong><span>{reg} · {width} 位</span>
    </div>
    <div className="cpv-bank" style={style({'--cpv-span': count * 12.5 + '%'})}>
      <div className="cpv-mask" data-active={p.index > 0 || undefined} aria-hidden="true"/>
      <div className="cpv-bytes" role="group" aria-label="查看寄存器中各字节，高位在左">
        {octet.map(j => {
          const role = part(j)
          const next = p.index === 2 && j < count
          const drop = p.index === 3 && p.previous === 2 && role === 'dest'
          return <button key={j} type="button" data-role={role} data-written={written || undefined}
            data-drop={drop || undefined}
            aria-pressed={inspect === j} aria-label={'第 ' + (j * 8 + 7) + ' 到 ' + (j * 8) + ' 位，十六进制 ' + bytes[j]}
            onClick={() => setInspect(j)}>
            <span className="cpv-incoming">
              {next ? <><Value>{incoming[j]}</Value><ArrowDown size={12}/></> :
                role === 'clear' ? '清零' : role === 'dest' ? (written ? '写入' : '目标') : ''}
            </span>
            <b><Value key={String(written)}>{bytes[j]}</Value></b>
            <small>#{j}<span> · {j * 8 + 7}–{j * 8}</span></small>
          </button>
        })}
      </div>
    </div>
    <div className="cpv-byte-inspect">
      <span>位 {inspect * 8 + 7}–{inspect * 8}</span>
      <code>0x{bytes[inspect]}</code><span>=</span>
      <code><Value>{bits(parseInt(bytes[inspect], 16))}</Value>₂</code>
    </div>
  </div>
}

type BranchData = {
  a: number; b: number; signed: boolean; op: string; diff: number | null
  zf: number | null; sf: number | null; of: number | null; cf: number | null
  taken: boolean | null; result: number | null
}

const flags = [
  ['sf', '符号', '差的最高位为 1 时，SF 置 1。'],
  ['of', '溢出', '有符号差超出 −128 到 127 时，OF 置 1。'],
  ['cf', '借位', '无符号减法需要借位时，CF 置 1。'],
  ['zf', '零', '差的低 8 位全为 0 时，ZF 置 1。'],
] as const

export function Branches(p: VisualProps) {
  const data = current<BranchData>(p)
  const { signed, diff, op, taken, result } = data
  const [inspect, setInspect] = useState<number | null>(null)
  const operand = (key: 'a' | 'b') => <div className="cpv-operand">
    <span>{key} · {key === 'a' ? '%dil' : '%sil'}</span>
    <Dial p={p} field={key} name={key} min={signed ? -128 : 0} max={signed ? 127 : 255} asByte={!signed}/>
    <code>{bits(data[key])}</code>
  </div>
  const hot = p.index >= 2
  const entry = signed ? [0, 1] : [2]
  const resultStage = result !== null
  return <div className="cpv-branch">
    <div className="cpv-equation" aria-label="cmpb %sil, %dil">
      {operand('a')}<span>−</span>{operand('b')}<span>=</span>
      <div className="cpv-operand">
        <span>差 · 低 8 位</span>
        <b className="cpv-diff"><Value>{diff === null ? '—' : hex(diff)}</Value></b>
        <code>{diff === null ? '········' : bits(diff)}</code>
      </div>
    </div>
    <div className="cpv-conditions" role="group" aria-label="选择标志查看含义">
      {flags.map(([key, label], i) => <button key={key} type="button" data-used={hot && entry.includes(i) || undefined}
        aria-pressed={inspect === i} onClick={() => setInspect(inspect === i ? null : i)}>
        <span>{key.toUpperCase()} <small>{label}</small></span><b><Value>{data[key] ?? '·'}</Value></b>
      </button>)}
    </div>
    <svg className="cpv-flag-wires" viewBox="0 0 800 34" preserveAspectRatio="none" aria-hidden="true">
      {entry.map((j, i) => {
        const x = 100 + 200 * j
        const to = signed ? 366 + i * 68 : 400
        const shift = 10 * Math.sign(to - x)
        const y = i === 0 && signed ? 25 : 12
        return <Wire key={j} d={`M${x} 0 V${y-8} Q${x} ${y} ${x+shift} ${y} H${to-shift} Q${to} ${y} ${to} ${y+8} V34`}
          on={hot} pulse={p.index === 2} color="var(--cpv-violet)" reverse={p.previous > p.index}/>
      })}
    </svg>
    <button type="button" className="cpv-gate" data-active={hot || undefined} onClick={() => p.jump(2)}>
      <b>{op}</b> {signed ? 'SF ≠ OF' : 'CF = 1'}
    </button>
    <svg className="cpv-fork" viewBox="0 0 800 32" preserveAspectRatio="none" aria-hidden="true">
      {[false, true].map(right => <Wire key={String(right)}
        d={right ? 'M400 0 V6 Q400 15 410 15 H588 Q600 15 600 26 V32' : 'M400 0 V6 Q400 15 390 15 H212 Q200 15 200 26 V32'}
        on={taken === right} pulse={p.index === 3 && taken === right}
        color="var(--cpv-green)" reverse={p.previous > p.index}/>)}
    </svg>
    <div className="cpv-branches">
      {[false, true].map(right => <div key={String(right)} data-chosen={taken === right || undefined}>
        <span>{right ? '跳至 .Less' : '顺序执行'}</span>
        {resultStage && taken === right && <code className="cpv-value">%eax = {result}</code>}
      </div>)}
    </div>
    <div className="cpv-hint" aria-live="polite">
      {inspect !== null ? flags[inspect][2] : <>点选条件码查看含义。{signed ? 'jl 同时读 SF 和 OF。' : 'jb 只读 CF。'}</>}
    </div>
  </div>
}

type StackData = {
  proc: 'main' | 'f' | 'g'; rsp: number; n: number; rax: number | null; rbx: number
  slots: { addr: number; value: string; kind: 'saved' | 'ret' }[]
}

const callLabels = ['准备调用', 'call f', 'pushq %rbx', '保存 n', 'call g', '写 %rax', 'ret → f', 'addq', 'popq %rbx', 'ret → main']
const procNames = ['main', 'f', 'g'] as const

export function CallStack(p: VisualProps) {
  const { proc, rsp, slots, rax, rbx } = current<StackData>(p)
  const base = (p.frames[0].data as StackData).rsp
  const prior = (p.frames[p.previous]?.data as StackData | undefined)?.slots ?? slots
  const depth = procNames.indexOf(proc)
  const start = (j: number) => [0, 1, 4][j]
  const returnTo = (j: number) => [9, 6, 5][j]
  return <div className="cpv-stack-scene">
    <div className="cpv-head">
      <code>f(n) = g(n) + n</code><span>n <Dial p={p} field="n" name="参数 n" min={1} max={12}/></span>
    </div>
    <div className="cpv-stack-layout">
      <div className="cpv-calls" role="group" aria-label="按过程查看调用位置">
        <div className="cpv-call-status"><span>执行</span><code><Value>{callLabels[p.index]}</Value></code></div>
        <div className="cpv-tree">
          {procNames.map((name, j) => {
            const reached = j <= depth
            const target = depth === j && p.index !== returnTo(j) ? returnTo(j) : start(j)
            return <div key={name} data-active={j === depth || undefined} data-reached={reached || undefined}>
              {j > 0 && <CornerDownRight size={22}/>}
              <button type="button" aria-current={j === depth ? 'step' : undefined} onClick={() => p.jump(target)}
                aria-label={'跳到 ' + name + ' 的' + (target === start(j) ? '入口' : '返回处')}>
                {name}{j > 0 && '(n)'}
              </button>
            </div>
          })}
        </div>
      </div>
      <div className="cpv-stack" role="group" aria-label="每个栈槽 8 字节，高地址在上。点栈槽回到入栈时。">
        <span className="cpv-sp" style={{transform: 'translateY(' + 100 * slots.length + '%)'}}>
          %rsp<ArrowRight size={20}/>
        </span>
        {[0, 1, 2, 3].map(j => {
          const addr = base - j * 8
          const slot = slots[j - 1]
          const old = prior[j - 1]
          const frame = [0, 1, 2, 4][j]
          return <button key={addr} type="button" className="cpv-stack-row" onClick={() => p.jump(frame)}
            title={j ? '回到此槽入栈时' : '回到调用前'}
            aria-current={rsp === addr ? 'step' : undefined} data-kind={slot?.kind ?? (j ? 'free' : 'base')}>
            <code>{hex(addr)}</code>
            <span>{!j ? '调用前栈顶' : !slot ? <>未占用{old && <span aria-hidden="true" className="cpv-out">
              {old.kind === 'saved' ? '%rbx = ' + old.value : old.value}
            </span>}</> : <span className="cpv-slot cpv-value" data-new={!old || undefined}>
              {slot.kind === 'saved' ? <><code>%rbx</code> = {slot.value}</> : slot.value}
            </span>}</span>
          </button>
        })}
      </div>
    </div>
    <div className="cpv-readout">
      <Meter name="%rsp" value={hex(rsp)} active={[1, 2, 4, 6, 8, 9].includes(p.index)}/>
      <Meter name="%rbx" value={rbx} active={[2, 3, 7, 8].includes(p.index)} color="var(--cpv-amber)"/>
      <Meter name="%rax" value={rax} active={rax !== null} color="var(--cpv-green)"/>
    </div>
    <div className="cpv-hint"><ArrowDown size={14}/> 每格 8 字节，点栈槽回看入栈</div>
  </div>
}

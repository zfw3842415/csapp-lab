import { Choice } from '@/components/Choice'
import { useLayoutEffect, useState, type CSSProperties } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import type { VisualProps } from './types'
import './Logic.css'

const hex = (n: number, len = 2) => n.toString(16).toUpperCase().padStart(len, '0')
const times = (n: number) => Array.from({length: n}, (_, i) => i)
const css = (v: CSSProperties & Record<`--yl-${string}`, string | number>): CSSProperties => v
const colors = ['var(--blue)', 'var(--purple)', 'var(--yl-green)']
const hue = (i: number) => colors[Math.min(i, 2)]
const address = (i: number) => '0x' + hex(32 + i)

function Probe({ offset }: { offset: number }) {
  const x = 5 + 10 * offset
  return <svg className="yl-probe-wire" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true">
    <path d="M5 0V6 M15 0V6 M25 0V6 M35 0V6 M45 0V6 M55 0V6 M65 0V6 M75 0V6 M85 0V6 M95 0V6"/>
    <path key={offset} pathLength="1" d={`M${x} 0V5C${x} 20 50 5 50 21V24`}/>
  </svg>
}

function Bit({ bit, name, set }: { bit: number; name: string; set?: () => void }) {
  const digit = <b key={bit} className="yl-digit">{bit}</b>
  return set
    ? <button type="button" className="yl-bit" data-bit={bit} aria-pressed={!!bit}
        onClick={set} aria-label={name + '，当前为 ' + bit + '，点按翻转'}>{digit}</button>
    : <span className="yl-bit" data-bit={bit}>{digit}</span>
}

type CodeData = { bytes: number[]; pc: number; result: string | null }
function Encoding(p: VisualProps) {
  const [inspection, inspect] = useState({ step: -1, offset: 0 })
  const { bytes, pc, result } = p.frames[p.index].data as CodeData
  const { reg, n, mode } = p.values
  const asm = p.fig.kind === 'trace' ? p.fig.caption ?? '' : ''
  const [before, after] = asm.split(reg)
  const i = p.index
  const focus = i === inspection.step ? inspection.offset : [0, 0, 1, 2, 4, 2][i]
  // At layout time the first byte is on the input pins, not yet on the tape.
  const preview = i === 0
  const value = preview ? (p.frames[1].data as CodeData).bytes[0] : bytes[focus]
  const bitStart = Math.max(0, focus - 2) * 8
  const field = mode === 'irmovq' ? '立即数' : '位移'
  const label = focus === 0 ? '操作码' : focus === 1 ? '寄存器编号' : field + ' · 位 ' + (bitStart + 7) + '–' + bitStart
  const edit = p.tune && (focus === 2 || focus === 3)
  const visit = (offset: number) => {
    const target = offset < bytes.length ? i : [1, 2, 3, 3][offset] ?? 4
    if (target !== i) p.jump(target)
    else p.pause()
    inspect({step: target, offset})
  }
  return <div className="yl-code" style={css({'--yl-c': hue(focus)})}>
    <div className="yl-head">
      <code>{before}{p.tune
        ? <Choice label="指令中的数据寄存器" value={reg}
            options={['%rax', '%rcx', '%r10', '%r14']} onChange={reg => p.tune?.({reg})}/>
        : <b>{reg}</b>}{after}</code>
      <span>PC <b className="yl-digit" key={pc}>0x{hex(pc)}</b></span>
    </div>
    <div className="yl-fields">
      <span>操作码 1 B</span><span>寄存器 1 B</span><span>{field} 8 B</span>
    </div>
    <div className="yl-strip" role="group" aria-label="按地址排列的字节，点按查看每一位">
      {times(10).map(j => {
        const byte = bytes[j], known = byte !== undefined
        return <button key={j} type="button" style={css({'--yl-c': hue(j)})}
          onClick={() => visit(j)} data-known={known || undefined} aria-pressed={j === focus}
          disabled={!p.tune && !known}
          aria-label={address(j) + (known ? '，十六进制 ' + hex(byte) : '，尚未填入')}>
          <span>{address(j)}</span>
          <b><span className="yl-digit" key={byte ?? 'empty'}
            style={{animationDelay: known && j > 3 ? (j - 4) * 52 / p.speed + 'ms' : '0ms'}}>{known ? hex(byte) : '··'}</span></b>
        </button>
      })}
    </div>
    <Probe offset={focus}/>
    <div className="yl-probe">
      <div className="yl-head">
        <span><b>{preview && '待写 '}{address(focus)}</b>　{label}</span>
        <code>0x{hex(value)}</code>
      </div>
      <div className="yl-split" role="group" aria-label={label + '，高位在左'}>
        {[0, 1].map(side => <div key={side}>
          <div className="yl-switches">
            {times(4).map(j => {
              const shift = 7 - side * 4 - j
              const pos = bitStart + shift
              const toggle = () => p.tune?.({n: String(((+n ^ (1 << pos)) << 16) >> 16)})
              return <Bit key={j} bit={value >> shift & 1} name={field + '的第 ' + pos + ' 位'} set={edit ? toggle : undefined}/>
            })}
          </div>
          <span>{[['icode', 'ifun'], ['rA', 'rB'], ['高 4 位', '低 4 位']][Math.min(2, focus)][side]}
            <b>{hex(side ? value & 15 : value >> 4, 1)}</b></span>
        </div>)}
      </div>
    </div>
    <div className="yl-note">
      {result && <strong>{result}</strong>}
      {edit ? '点按位开关，改写' + field : preview ? '点按地址，查看编码' : focus >= 4
        ? (value ? '负数的高位补 1' : '非负数的高位补 0')
        : focus >= 2 ? '低字节在低地址' : focus === 1 && mode === 'irmovq' ? 'F 表示无源寄存器' : '每个十六进制数位占 4 位'}
    </div>
  </div>
}

type LogicData = { op: number; x: number; q: number; d: number | null; pick: number | null; matches: boolean[] }
const modes = ['累加', '装载', '保持', '清零']
// Measure the cursor in waveform units, not CSS pixels. The coloured trace
// and the marker share the same trajectory even when the plot is stretched.
const rising = (n: number) => Math.max(0, Math.min(8, n - 70))
const clockX = (n: number) => n - rising(n)
const clockY = (n: number) => 23 - rising(n) * 18 / 8
function Clock({index, speed, reduced, jump}: VisualProps) {
  const target = 10 + 20 * index + (index >= 3 ? 8 : 0)
  const position = useMotionValue(target)
  const left = useTransform(position, n => clockX(n) + '%')
  const top = useTransform(position, clockY)
  const trace = useTransform(position, n => 'M0 23H' + Math.min(70, n) + 'V' + clockY(n) + 'H' + clockX(n))
  useLayoutEffect(() => {
    if (reduced) {
      position.jump(target)
      return
    }
    if (target === position.get()) return
    const movement = animate(position, target, {
      duration: .52 / speed,
      ease: [.24, .6, .33, 1],
    })
    return () => movement.stop()
  }, [position, target, reduced, speed])
  return <div className="yl-clock" role="group" aria-label="点按时钟波形查看相应时刻">
    <svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 23H70V5H100" className="yl-wire"/>
      <motion.path d={trace} className="yl-wire" data-hot/>
    </svg>
    <motion.i aria-hidden style={{left, top}}/>
    {['输入', '比较', '选择', '↑ 采样', '反馈'].map((title, j) =>
      <button key={j} type="button" onClick={() => jump(j)} aria-current={index === j ? 'step' : undefined}>{title}</button>)}
  </div>
}

function MuxTrace({row, p}: {row:number; p:VisualProps}) {
  const y = 20 + 40 * row
  const full = 'M0 ' + y + 'H38L81 80H136'
  const live = !p.reduced && p.index !== 3
  return <motion.path className="yl-wire yl-pulse"
    initial={live ? {d:'M0 ' + y + 'H0L0 ' + y + 'H0'} : false}
    animate={{d: live ? [
      'M0 '+y+'H0L0 '+y+'H0',
      'M0 '+y+'H38L38 '+y+'H38',
      'M0 '+y+'H38L81 80H81',
      full,
    ] : full}}
    transition={{duration:live ? .5 / p.speed : 0, delay:live && p.index===4 ? .4 / p.speed : 0, ease:'linear'}}/>
}

function Mux(p: VisualProps) {
  const { op, x, q, d, pick, matches } = p.frames[p.index].data as LogicData
  const branches = p.fig.kind === 'table' ? p.fig.data : []
  const pins: [string, string, number, number][] = [
    ['op', 'mode', op, 2], ['Q₀', 'q', +p.values.q, 4], ['X', 'x', x, 4],
  ]
  const i = p.index
  const selectSource = (row:number) => {
    if (!p.tune) return
    p.tune({mode:modes[3-row]})
    p.jump(2)
  }
  const selection = i > 0 ? matches.filter(Boolean).length : 0
  return <div className="yl-logic">
    <div className="yl-pins">
      {pins.map(([label, key, val, width], j) => <div key={key} style={css({'--yl-c': colors[j]})}>
        <span>{label} <b>{key === 'mode' ? modes[val] : val}</b></span>
        <div className="yl-switches">
          {times(width).map(k => {
            const pos = width - k - 1, next = val ^ (1 << pos)
            return <Bit key={k} bit={val >> pos & 1} name={label + ' 的第 ' + pos + ' 位'}
              set={p.tune && (() => p.tune?.({[key]: key === 'mode' ? modes[next] : String(next)}))}/>
          })}
        </div>
      </div>)}
    </div>
    <div className="yl-path">
      <div className="yl-lanes">
        <div className="yl-key"><span>条件</span><span>真</span><span>源</span><span>低4位</span></div>
        {branches.map(([guard, truth, src, word], j) => <button key={j} type="button" disabled={!p.tune}
          className="yl-candidate" onClick={() => selectSource(j)}
          aria-label={guard + '，' + (i ? '真值 ' + truth + '，' : '') + '来源 ' + src + '，' + word +
            (p.tune ? '，试用' + modes[3-j] : '')}
          aria-pressed={pick === j} data-match={matches[j] || undefined} data-selected={pick === j || undefined}>
          <code title={guard}><span>{guard}</span><span>{['op=3', 'op∈{2,3}', 'op=1', '1'][j]}</span></code>
          <b>{truth}</b><span>{src.replaceAll(' ', '')}</span>
          <strong key={word} className="yl-digit">{word}</strong>
        </button>)}
      </div>
      <div className="yl-routing">
        <svg viewBox="0 0 200 160" preserveAspectRatio="none" aria-hidden="true">
          <path className="yl-outline" d="M38 4 81 30V130L38 156Z"/>
          {times(4).map(j => <path key={j} className="yl-wire" data-hot={j === pick || undefined}
            d={`M0 ${20 + 40 * j}H38`}/>)}
          <path className="yl-wire" d="M81 80H136"/>
          {pick !== null && <MuxTrace key={pick + ':' + i + ':' + d} row={pick} p={p}/>}
          <path className="yl-wire" data-hot={i === 3 || undefined} d="M168 156V116"/>
          <path className="yl-wire" data-hot={i === 3 || undefined} d="M162 123 168 116 174 123"/>
        </svg>
        <span className="yl-mux">MUX</span>
        <span className="yl-d">D<b key={d} className="yl-digit">{d ?? '·'}</b></span>
        <div className="yl-q" data-clock={i === 3 || undefined}>Q<b key={q} className="yl-digit">{q}</b></div>
        <span className="yl-clk">CLK</span>
      </div>
      <svg className="yl-return" viewBox="0 0 1000 184" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1000 80H1014V180H80" className="yl-wire"/>
        {i === 4 && <motion.path key={q} className="yl-wire yl-pulse"
          initial={p.reduced ? false : {d:'M1000 80H1014V80H1014'}}
          animate={{d:p.reduced ? 'M1000 80H1014V180H80' : [
            'M1000 80H1014V80H1014', 'M1000 80H1014V180H1014', 'M1000 80H1014V180H80',
          ]}} transition={{duration:p.reduced ? 0 : .48/p.speed, times:[0,.2,1], ease:'linear'}}/>}
      </svg>
      <span className="yl-feedback" data-live={i === 4 || undefined}>反馈 Q = <b key={i} className="yl-digit">{i === 4 ? q : +p.values.q}</b></span>
    </div>
    <div className="yl-note">{[
      p.tune ? '翻转输入位，或点选条件行试用对应操作' : '输入保持稳定',
      '有 ' + selection + ' 项为真，按顺序选择',
      '取第 ' + ((pick ?? 0) + 1) + ' 项，等待上升沿',
      'Q 已采样，左侧保留采样前的输入',
      '新 Q 参与计算，D 已更新',
    ][i]}</div>
    <Clock {...p}/>
  </div>
}

export default function Logic(p: VisualProps) {
  if ((p.id !== '4.1' && p.id !== '4.2') || !p.frames[p.index].data) return <>{p.fallback}</>
  return <div className="yl-stage" data-static={p.reduced || undefined} style={css({'--yl-t': 450 / p.speed + 'ms'})}>
    {p.id === '4.1' ? <Encoding {...p}/> : <Mux {...p}/>}
  </div>
}

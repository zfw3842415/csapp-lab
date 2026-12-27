import type { VisualProps } from '../types'
import { cols, Digit, flip, minus, model, vars } from './controls'

type EncodingData = {
  x: number
  signed: boolean
  bits: string
  value: number
  topWeight: number
  low: number
  wide: string
  narrowValue: number
}

function Line({ p, d }: { p: VisualProps, d: EncodingData }) {
  const short = p.index === 4
  const width = short ? 4 : 8
  const count = 2 ** width
  const lo = d.signed ? -(count / 2) : 0
  const hi = lo + count - 1
  const origin = d.bits[0] === '1' ? d.topWeight : 0
  const shown = p.index >= 1
  const n = short ? d.narrowValue : p.index >= 2 ? d.value : shown ? origin : 0
  const fraction = (value: number) => (value - lo) / (hi - lo) * 100
  const start = fraction(!shown || short ? 0 : origin), end = fraction(n)
  const edit = p.tune && p.index >= 2
  return <div className="bl-axis-wrap">
    <div className="bl-axis" style={vars({ start: Math.min(start, end) + '%', end: end + '%', span: Math.abs(end - start) + '%' })}>
      {cols(short ? 16 : 17).map(i => {
        const tick = short ? lo + i : Math.min(hi, lo + i * 16)
        return <span className="bl-tick" key={i} data-long={tick === lo || tick === 0 || tick === hi}
          style={{ left: fraction(tick) + '%' }}/>
      })}
      <div className="bl-axis-highlight"/>
      <span className="bl-axis-mark" data-visible={shown}>{minus(n)}</span>
      <span className="bl-axis-dot" data-visible={shown}/>
      {[lo, d.signed ? 0 : count / 2, hi].map(tick =>
        <span key={tick} className="bl-axis-value" style={{ left: fraction(tick) + '%' }}>{minus(tick)}</span>)}
      {edit && <input type="range" min={lo} max={hi} step="1" value={n} aria-label={'调整' + width + '位' + p.values.mode + '的值'}
        onChange={ev => {
          const next = ev.currentTarget.valueAsNumber
          const x = short ? (d.x & 240) | (next & 15) : next & 255
          p.tune?.({ x: String(x) })
        }}/>}
    </div>
    <div className="bl-detail">
      {p.index === 3 ? '原八位范围' : (short ? '四位' : '八位') + p.values.mode + '范围'}
      {edit && (short ? ' · 拖动只改低四位' : ' · 拖动数轴调整')}
    </div>
  </div>
}

export function Encoding(p: VisualProps) {
  const d = model<EncodingData>(p)
  const upper = d.bits[0] === '1' ? d.topWeight : 0
  return <div className="bl-encoding" data-step={p.index}>
    <div className="bl-original">
      <div className="bl-field-name">最高位</div><div className="bl-field-name">低七位</div>
      {cols(8).map(i => <div key={i}>
        <Digit name={'第 ' + (7 - i) + ' 位'} bit={d.bits[i]} group="x" color={i === 0 ? 'var(--purple)' : undefined}
          toggle={p.tune ? () => flip(p, 'x', 7 - i) : undefined}/>
        <span data-active={d.bits[i] === '1'}>{i ? 2 ** (7 - i) : p.index ? minus(d.topWeight) : '?'}</span>
      </div>)}
    </div>
    <div className="bl-expansion">
      {p.index < 3 ? <div className="bl-equation" key={p.index}>
        {p.index === 2 ? <>
          <span style={{ color: 'var(--purple)' }}>{minus(upper)}</span> +
          <span style={{ color: 'var(--blue)' }}>{d.low}</span> = <strong>{minus(d.value)}</strong>
        </> : <>
          <small>最高位贡献</small>{d.bits[0]} × {p.index ? (d.signed ? '(' + minus(d.topWeight) + ')' : d.topWeight) : '?'} =
          <strong>{p.index ? minus(upper) : '?'}</strong>
        </>}
      </div> : <>
        <div className="bl-strip" data-cut={p.index === 4}>
          {Array.from(d.wide).map((bit, i) => <div key={i}
            data-new={i < 8} data-drop={p.index === 4 && i < 12} style={vars({ order: Math.max(0, 7 - i) })}>{bit}</div>)}
        </div>
        <div key={p.index} className="bl-detail">{p.index === 3 ?
          (d.signed ? '复制最高位' : '左侧补零') + ' · 仍为 ' + minus(d.value)
          : '保留低四位 · ' + minus(d.value) + ' → ' + minus(d.narrowValue)}</div>
      </>}
    </div>
    <Line d={d} p={p}/>
  </div>
}

type FloatData = {
  sign: 0 | 1
  e: number
  f: number
  bits: string
  bias: number
  E: number | null
  M: number | null
  kind: string
  value: string
}

function FloatMath({ d, step }: { d: FloatData, step: number }) {
  const special = d.E === null
  const frac = d.bits.slice(4)
  if (!step) return <><small>教学格式</small><strong>1 + 3 + 4</strong><small>偏置 {d.bias}</small></>
  if (step === 1) return <>e = {d.e}<small>且</small>f = {d.f}<span>→</span><strong>{d.kind}</strong></>
  if (step === 2) return special ? <><strong>111</strong><small>为保留阶码，无有限指数</small></> :
    <>E = {d.e || 1} − {d.bias} = <strong>{minus(d.E!)}</strong></>
  if (step === 3) return special ? <><span>f = {frac}</span> → <strong>{d.kind}</strong></> :
    <>M = <span><strong>{d.e ? 1 : 0}</strong>.{frac}<sub>2</sub></span> = <strong>{d.M}</strong></>
  return <>{special ? <>{d.sign} 111 {frac} →</> : <>
    <span>{d.sign ? '−' : ''}{d.M}</span> × <span>2<sup>{minus(d.E!)}</sup></span> =
  </>}<strong>{minus(d.value)}</strong></>
}

const fields = [
  { name: '符号', k: 'sign', color: 'var(--purple)', start: 0, length: 1 },
  { name: '阶码', k: 'e', color: 'var(--blue)', start: 1, length: 3 },
  { name: '小数', k: 'f', color: 'var(--green)', start: 4, length: 4 },
] as const

export function Float(p: VisualProps) {
  const d = model<FloatData>(p)
  const special = d.E === null
  const active = p.index === 1 || p.index === 2 ? 'e' : p.index === 3 ? 'f' : ''
  return <div className="bl-float">
    <div className="bl-fields">
      {fields.map(field => <div className="bl-field" key={field.k} style={vars({ tone: field.color })} data-hot={active === field.k}>
        <div className="bl-field-name">{field.name}</div>
        <div className="bl-field-bits">
          {cols(field.length).map(j => {
            const place = field.length - j - 1
            return <Digit key={j} group="float" name={field.name + (field.k === 'sign' ? '位' : '的第 ' + place + ' 位')}
              bit={d.bits[field.start + j]} color={field.color}
              toggle={p.tune ? () => {
                if (field.k === 'sign') p.tune?.({ mode: d.sign ? '正号' : '负号' })
                else flip(p, field.k, place)
              } : undefined}/>
          })}
        </div>
        <div className="bl-field-reading" key={d[field.k]}>
          {field.k === 'sign' ? (d.sign ? '−' : '+') : field.k + ' = ' + d[field.k]}
        </div>
      </div>)}
    </div>
    <div className="bl-exp-scale">
      <div className="bl-exp-caption">
        <span>阶码 e</span>
        {p.index ? <strong key={d.kind}>{d.kind}</strong> : <span>{p.tune ? '点按切换阶码' : '检查两端的编码'}</span>}
      </div>
      <div className="bl-exponents" style={vars({ exp: d.e })}>
        {cols(8).map(e => <button key={e} type="button" aria-pressed={e === d.e}
          onClick={() => p.tune?.({ e: String(e) })} disabled={!p.tune}
          aria-label={'阶码 ' + e + '，二进制 ' + e.toString(2).padStart(3, '0')}>
          {e.toString(2).padStart(3, '0')}
        </button>)}
      </div>
    </div>
    <div className="bl-float-math">
      <div className="bl-equation" key={p.index}><FloatMath d={d} step={p.index}/></div>
      <div className="bl-detail">{[
        '先看符号、阶码和小数字段各占几位',
        special ? '阶码全为 1' : d.e ? '阶码既非全 0，也非全 1' : '阶码全为 0',
        special ? '跳过指数计算' : d.e ? '阶码减去偏置' : '采用与最小规格化数相同的指数',
        special ? d.f ? '小数字段非零' : '小数字段全零' : '隐藏位为 ' + (d.e ? 1 : 0) + '，小数部分为 ' + d.f + '/16',
        special ? d.f ? '符号位不改变 NaN 类别' : '由符号位决定无穷大的方向' : '符号因子 × 有效数 × 2 的 E 次幂',
      ][p.index]}</div>
    </div>
  </div>
}

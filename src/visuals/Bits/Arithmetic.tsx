import type { VisualProps } from '../types'
import { cols, Digit, flip, hex, minus, model, vars } from './controls'

type GateData = {
  a: number
  b: number
  aBits: string
  bBits: string
  outBits: string
  result: number
  op: '&' | '|' | '^'
  shown: number
}

function Gate({ op, a, b, bit }: { op: GateData['op'], a: string, b: string, bit?: string }) {
  const curve = op === '&' ? 'M22 30H88V47A33 33 0 0 1 22 47Z' : 'M22 27Q55 47 88 27Q86 64 55 83Q24 64 22 27Z'
  return <svg className="bl-gate" viewBox="0 0 100 104" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" preserveAspectRatio="none">
    <path d="M7 0V7Q7 12 12 12H35Q40 12 40 17V37" stroke={a === '1' ? 'var(--blue)' : 'var(--edge)'}/>
    <path d="M55 0V7Q55 12 60 12H65Q70 12 70 17V37" stroke={b === '1' ? 'var(--orange)' : 'var(--edge)'}/>
    <path d="M55 74V104" stroke={bit === '1' ? 'var(--green)' : 'var(--edge)'}/>
    <path className="bl-gate-body" d={curve}/>
    {op === '^' && <path d="M22 19Q55 39 88 19"/>}
  </svg>
}

function bitButton(p: VisualProps, d: GateData | AdderData, key: 'a' | 'b', i: number) {
  const bits = key === 'a' ? d.aBits : d.bBits
  const place = bits.length - 1 - i
  return <Digit key={key} group={key} name={key.toUpperCase() + ' 的第 ' + place + ' 位'}
    color={key === 'a' ? 'var(--blue)' : 'var(--orange)'} bit={bits[i]}
    toggle={p.tune ? () => flip(p, key, place) : undefined}/>
}

export function Gates(p: VisualProps) {
  const d = model<GateData>(p)
  // String indices start on the left, bit numbers on the right.
  const start = 8 - d.shown
  const pair = (bits: string) => bits.slice(start, start + 2)
  return <div className="bl-gates">
    <div className="bl-equation">
      <b style={{ color: 'var(--blue)' }}>{hex(d.a)}</b> {d.op}
      <b style={{ color: 'var(--orange)' }}>{hex(d.b)}</b> =
      {start ? <span>{'·'.repeat(start) + d.outBits.slice(start)}</span> :
        <strong style={{ color: 'var(--green)' }}>{hex(d.result)} ({d.result})</strong>}
    </div>
    <div className="bl-gates-grid">
      <div className="bl-gates-labels">
        <span>位号</span><b>A</b><b>B</b><span>{d.op}</span><b>输出</b>
      </div>
      {cols(8).map(i => {
        const seen = i >= start
        const active = seen && i < start + 2
        return <div className="bl-gates-bit" key={i} data-seen={seen} data-hot={active} data-signal={d.aBits[i]}>
          <span>{7 - i}</span>
          {bitButton(p, d, 'a', i)}
          {bitButton(p, d, 'b', i)}
          <button className="bl-gate-trigger" type="button" disabled={!p.tune} aria-label={'演算第 ' + (7 - i) + ' 位'}
            onClick={() => p.jump(Math.ceil((8 - i) / 2))}>
            <Gate op={d.op} a={d.aBits[i]} b={d.bBits[i]} bit={seen ? d.outBits[i] : undefined}/>
          </button>
          <div className="bl-out" data-bit={seen ? d.outBits[i] : undefined}>
            {seen && <span>{d.outBits[i]}</span>}
          </div>
        </div>
      })}
    </div>
    <div className="bl-detail" key={d.shown}>
      {d.shown ? <>第 {d.shown - 1}、{d.shown - 2} 位<span className="bl-gates-pair">{pair(d.aBits)} {d.op} {pair(d.bBits)} = {pair(d.outBits)}</span></>
        : p.tune ? '点按 A 或 B 改变输入，也可点按逻辑门查看这一组' : '从最低两位开始计算'}
    </div>
  </div>
}

type AdderData = {
  a: number
  b: number
  aBits: string
  bBits: string
  outBits: string
  carries: number[]
  signed: boolean
  valueA: number
  valueB: number
  exact: number
  result: number
  overflow: boolean
  shown: number
}

function point(tick: number, radius: number): [number, number] {
  const angle = tick * Math.PI / 8
  return [116 + radius * Math.sin(angle), 116 - radius * Math.cos(angle)]
}

function Dial({ d, done }: { d: AdderData, done: boolean }) {
  const [x, y] = point(d.a, 80)
  const [tx, ty] = point(done ? parseInt(d.outBits, 2) : d.a, 80)
  const edge = d.signed ? 7.5 : 15.5
  const sum = d.valueB < 0 ? minus(d.valueB) : '+' + d.valueB
  const color = done && d.overflow ? 'var(--red)' : 'var(--green)'
  return <svg className="bl-dial" viewBox="0 0 232 232" role="img"
    aria-label={'十六格数环，起点 ' + d.valueA + (done ? '，终点 ' + d.result : '')}>
    <circle cx="116" cy="116" r="80" stroke="var(--bl-recess)" strokeWidth="11" fill="none"/>
    {cols(16).map(i => {
      const [lx, ly] = point(i, 104), [px, py] = point(i, 80)
      const value = d.signed && i >= 8 ? i - 16 : i
      return <g key={i}>
        <circle cx={px} cy={py} r="2.5" fill="var(--edge)"/>
        <text x={lx} y={ly} fontSize="13.5" fill={i === d.a ? 'var(--blue)' : done && value === d.result ? color : 'var(--sub)'}>{minus(value)}</text>
      </g>
    })}
    <path d={'M' + point(edge, 69) + 'L' + point(edge, 90)} stroke="var(--red)" strokeWidth="2.6" strokeLinecap="round"/>
    {done && d.valueB !== 0 && <path className="bl-wrap-arc" key={d.a + '-' + d.b}
      d={'M' + x + ',' + y + 'A80 80 0 ' + (Math.abs(d.valueB) > 8 ? 1 : 0) + ' ' + (d.valueB > 0 ? 1 : 0) + ' ' + tx + ',' + ty}
      pathLength="1" stroke={color} strokeWidth="7" strokeLinecap="round" fill="none"/>}
    <circle cx={x} cy={y} r="7" fill="var(--blue)" stroke="var(--paper)" strokeWidth="2"/>
    {done && <circle className="bl-wrap-end" cx={tx} cy={ty} r="7" fill={color} stroke="var(--paper)" strokeWidth="2"/>}
    <text x="116" y="89" fontSize="13" fill="var(--sub)">{done ? '四位结果' : '从 ' + minus(d.valueA) + ' 出发'}</text>
    <text x="116" y="119" fontSize="27" fill={done ? color : 'var(--orange)'}>{done ? minus(d.result) : sum}</text>
    <text x="116" y="145" fontSize="13" fill="var(--sub)">{done ? d.overflow ? '溢出' : '未溢出' : d.valueB < 0 ? '逆时针' : d.valueB ? '顺时针' : '保持原位'}</text>
  </svg>
}

export function Adder(p: VisualProps) {
  const d = model<AdderData>(p)
  const done = p.index === 5
  return <div className="bl-adder">
    <div className="bl-sum">
      <div className="bl-equation">
        <span style={{color: 'var(--blue)'}}>{minus(d.valueA)}</span> +
        <span style={{color: 'var(--orange)'}}>{d.valueB < 0 ? '(' + minus(d.valueB) + ')' : d.valueB}</span>
        {done && <> = {minus(d.exact)} <small>数学和</small></>}
      </div>
      <div className="bl-add-grid">
        <div className="bl-add-key"><span>A</span><span>B</span><span>进位</span><span>和</span></div>
        {cols(4).map(i => {
          const place = 3 - i
          const known = place < d.shown
          const hot = !done && place === d.shown - 1
          return <div className="bl-add-cell" data-hot={hot} data-done={known} key={i}>
            {bitButton(p, d, 'a', i)}
            {bitButton(p, d, 'b', i)}
            <div className="bl-add-unit">
              <span className="bl-carry" style={vars({ tone: done && (place === 3 || (d.signed && place === 2)) ? d.overflow ? 'var(--red)' : 'var(--green)' : 'var(--purple)' })}>
                {known ? <span>{d.carries[place + 1]}</span> : '·'}
              </span>
              <button type="button" onClick={() => p.jump(place + 1)} disabled={!p.tune} aria-label={'计算第 ' + place + ' 位'}>+</button>
              {i === 3 && <span className="bl-carry bl-carry-in">0</span>}
            </div>
            <div className="bl-out" data-bit={known ? d.outBits[i] : undefined}>
              {known && <span>{d.outBits[i]}</span>}
            </div>
          </div>
        })}
      </div>
      <div className="bl-detail">
        {!p.index ? '初始进位为 0，从右向左相加' :
          done ? d.signed ? '最高位进位入 ' + d.carries[3] + '，进位出 ' + d.carries[4] :
            '最高位进位出 ' + d.carries[4] :
            '第 ' + (p.index - 1) + ' 位写入 ' + d.outBits[4 - p.index] + '，进位 ' + d.carries[p.index]}
      </div>
    </div>
    <div className="bl-dial-wrap">
      <Dial d={d} done={done}/>
      <div className="bl-detail"><i/>越过红线即溢出</div>
    </div>
  </div>
}

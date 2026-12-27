import { useRef, useState, type PointerEvent } from 'react'
import { ArrowDownUp, FlipVertical2, RotateCcw } from 'lucide-react'
import type { VisualProps } from '../types'
import { bitKeys, flip, minus, model, vars } from './controls'

type ByteData = {
  byte: number
  bits: number[]
  hex: string
  unsigned: number
  signed: number
  ascii: string
  weights: number[]
  mode: string
}
type RockerProps = {
  bit: number
  place: number
  weight: number
  toggle?: () => void
  pause: () => void
  inspect: (place: number | null) => void
}

// Track the cap under a finger in pixels. On release CSS takes it to its detent.
function Rocker({ bit, place, weight, toggle, pause, inspect }: RockerProps) {
  const track = useRef<HTMLSpanElement>(null)
  const cap = useRef<HTMLSpanElement>(null)
  const drag = useRef<{ id: number, start: number, travel: number } | null>(null)
  const moved = useRef(false)
  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (!toggle || !e.isPrimary || e.button !== 0 || !track.current || !cap.current) return
    pause()
    moved.current = false
    inspect(place)
    const travel = track.current.clientHeight - cap.current.offsetHeight - 2 * cap.current.offsetTop
    drag.current = { id: e.pointerId, start: e.clientY, travel: Math.max(travel, 1) }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (d?.id !== e.pointerId || !cap.current) return
    const dy = e.clientY - d.start
    if (Math.abs(dy) < 4 && !moved.current) return
    moved.current = true
    const y = Math.min(d.travel, Math.max(0, (bit ? 0 : d.travel) + dy))
    cap.current.style.transition = 'none'
    cap.current.style.transform = 'translateY(' + y + 'px)'
  }
  const end = (e: PointerEvent<HTMLButtonElement>, commit: boolean) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    drag.current = null
    cap.current?.style.removeProperty('transition')
    cap.current?.style.removeProperty('transform')
    const delta = e.clientY - d.start
    if (commit && moved.current && (bit ? delta : -delta) > Math.min(12, d.travel / 2)) toggle?.()
    if (e.pointerType !== 'mouse' || !e.currentTarget.matches(':hover')) inspect(null)
  }
  return <button type="button" className="bl-rocker" role="switch" aria-label={'第 ' + place + ' 位，位权 ' + weight}
    aria-checked={!!bit} disabled={!toggle} data-digit-group="byte" data-pan=""
    onClick={e => { if (!moved.current || !e.detail) toggle?.() }}
    onPointerDown={down} onPointerMove={move} onPointerUp={e => end(e, true)}
    onPointerCancel={e => end(e, false)} onLostPointerCapture={e => end(e, false)}
    onKeyDown={e => toggle && bitKeys(e, String(bit), toggle)}
    onPointerEnter={e => e.pointerType === 'mouse' && inspect(place)}
    onPointerLeave={() => { if (!drag.current) inspect(null) }}
    onFocus={e => { if (e.currentTarget.matches(':focus-visible')) inspect(place) }} onBlur={() => inspect(null)}>
    <span className="bl-place" aria-hidden="true">{place}</span>
    <span className="bl-track" ref={track} aria-hidden="true">
      <span className="bl-cap" ref={cap}>{bit}</span>
    </span>
    <span className="bl-weight" aria-hidden="true">{minus(weight)}</span>
  </button>
}

export function Byte(p: VisualProps) {
  const d = model<ByteData>(p)
  const [target, inspect] = useState<number | null>(null)
  const editable = !!p.tune
  const views = [
    ['十六进制', '0x' + d.hex], ['ASCII', d.ascii], ['无符号', String(d.unsigned)], ['补码', String(d.signed)],
  ]
  const selected = p.index === 1 ? 0 : p.index === 2 && d.mode !== '补码' ? 2 : views.findIndex(([label]) => label === d.mode)
  const select = (i: number) => {
    if (!editable) return
    if (i && d.mode !== views[i][0]) p.tune?.({ mode: views[i][0] })
    p.jump(i === 0 ? 1 : 3)
  }
  const head = target === null
    ? <><ArrowDownUp size={15}/>点按或上下拨动</>
    : <>第 {target} 位<span>·</span>{d.bits[7 - target]} × {minus(d.weights[7 - target])}</>
  return <div className="bl-byte" data-step={p.index}>
    <div className="bl-byte-top">
      <div>{editable ? head : '1 字节 · 8 位'}</div>
      {editable && <div>
        <button type="button" onClick={() => p.tune?.({ byte: String(255 ^ d.byte) })}>
          <FlipVertical2 size={14}/>取反
        </button>
        <button type="button" disabled={!d.byte} onClick={() => p.tune?.({ byte: '0' })}>
          <RotateCcw size={14}/>清零
        </button>
      </div>}
    </div>
    <div className="bl-bank">
      {[0, 4].map((start, j) => {
        const bits = d.bits.slice(start, start + 4)
        const ones = d.weights.slice(start, start + 4).filter((_, k) => bits[k])
        return <div key={start} className="bl-nibble">
          <div role="group" aria-label={j ? '低四位' : '高四位'} className="bl-switches">
            {bits.map((bit, k) => {
              const place = 7 - start - k
              return <Rocker key={place} bit={bit} place={place} weight={d.weights[start + k]}
                inspect={inspect} pause={p.pause} toggle={editable ? () => flip(p, 'byte', place) : undefined}/>
            })}
          </div>
          <div className="bl-brace" aria-hidden="true"/>
          <div className="bl-nibble-note">
            <span key={p.index}>
              {p.index === 0 ? <>{j ? '低四位' : '高四位'}<b key={bits.join('')}>{bits.join('')}</b></>
                : p.index === 2 ? <b>{ones.map(minus).join(' + ') || '0'}</b>
                : <>{bits.join('')}<span>→</span><b>{d.hex[j]}</b></>}
            </span>
          </div>
        </div>
      })}
    </div>
    <div className="bl-views" role="group" aria-label="同一字节的不同读法" style={vars({ selected })}>
      {views.map(([label, value], i) => {
        const visible = editable || p.index === 3 || (i === 0 && p.index > 0) || (p.index === 2 && selected === i)
        return <button key={label} type="button" onClick={() => select(i)} disabled={!editable}
          aria-pressed={i === selected} className={value.length > 4 && visible ? 'bl-long' : undefined}>
          <span>{label}</span>
          <strong key={visible ? value : 'hidden'}>{!visible ? '?' : i === 3 ? minus(value) : value}</strong>
        </button>
      })}
    </div>
  </div>
}

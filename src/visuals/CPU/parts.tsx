import type { CSSProperties } from 'react'
import { Minus, Plus } from 'lucide-react'
import type { VisualProps } from '../types'

export const style = (props: CSSProperties & Record<`--cpv-${string}`, number | string>): CSSProperties => props
export const bits = (n: number) => (n & 255).toString(2).padStart(8, '0')
export const hex = (n: number, pad = 2) => '0x' + n.toString(16).toUpperCase().padStart(pad, '0')
export const current = <T,>(p: VisualProps) => p.frames[p.index].data as T

export function Value({ children }: { children: string | number }) {
  return <span key={children} className="cpv-value">{children}</span>
}

// The main player supports live tuning. In a challenge the original input stays fixed.
export function Dial({ p, field, name, min, max, step = 1, asByte = false }: {
  p: VisualProps; field: string; name: string; min: number; max: number; step?: number; asByte?: boolean
}) {
  const n = asByte ? Number(p.values[field]) & 255 : Number(p.values[field])
  const button = (up: boolean) => {
    const target = up ? Math.min(n + step, max) : Math.max(n - step, min)
    return p.tune && <button type="button" disabled={target === n} aria-label={(up ? '增大' : '减小') + name}
      aria-description={'当前为 '+n+(step>1?'，每次调整 '+step:'')}
      onClick={() => p.tune?.({[field]: String(asByte && target > 127 ? target - 256 : target)})}>
      {up ? <Plus size={15}/> : <Minus size={15}/>}
    </button>
  }
  return <span className="cpv-dial">
    {button(false)}<b><Value>{n}</Value></b>{button(true)}
  </span>
}

// Draw the same wire for the inactive trace and the new signal. A complete path
// is visible throughout reduced-motion playback. No marker IDs shared across players.
export function Wire({ d, on, pulse, reverse = false, color = 'var(--cpv-blue)' }: {
  d: string; on: boolean; pulse?: boolean; reverse?: boolean; color?: string
}) {
  return <path className={'cpv-wire' + (on ? ' cpv-live' : '') + (pulse ? ' cpv-pulse' : '')}
    pathLength="1" d={d} vectorEffect="non-scaling-stroke"
    style={style({color, '--cpv-dir': reverse ? -1 : 1})}/>
}

export function Meter({ name, value, active, color = 'var(--cpv-blue)' }: {
  name: string; value: number | string | null; active?: boolean; color?: string
}) {
  return <span className="cpv-meter" data-active={active || undefined} style={{color}}>
    <span>{name}</span><b><Value>{value ?? '—'}</Value></b>
  </span>
}

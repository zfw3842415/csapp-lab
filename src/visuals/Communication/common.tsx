import {RangeInput} from '@/components/ui/dial'
import type { VisualProps } from '../types'
import type { CSSProperties } from 'react'

export function frame<T>(p: VisualProps, index = p.index) {
  return p.frames[index].data as T
}

export function ink(hue: string) {
  return { '--cmx-ink': 'var(--cmx-' + hue + ')' } as CSSProperties
}

// Re-enter a thread or a connection at its next event. The challenge player
// checks the allowed window when jump is called. Never render future values.
export function follow(p: VisualProps, match: (i: number) => boolean) {
  for (let step = 1; step <= p.frames.length; step++) {
    const i = (p.index + step) % p.frames.length
    if (match(i)) {
      p.jump(i)
      break
    }
  }
}

export function Dial({p, field, label, min, max, unit = ''}: {
  p: VisualProps, field: string, label: string, min: number, max: number, unit?: string
}) {
  const value = p.values[field]
  return <label className="cmx-dial">
    <span>{label}</span>
    {p.tune && <RangeInput min={min} max={max} value={value} aria-label={label}
      aria-valuetext={value+unit} onChange={e => p.tune?.({[field]: e.currentTarget.value})}/>}
    <b className="cmx-num">{value}{unit}</b>
  </label>
}

export function Options({p, name, field, choices}: {
  p: VisualProps, name: string, field: string, choices: string[]
}) {
  return <div className="cmx-options" role="group" aria-label={name}>
    <span>{name}</span>
    {p.tune ? choices.map(choice =>
      <button key={choice} type="button" aria-pressed={choice===p.values[field]}
        onClick={() => {
          if (choice!==p.values[field]) p.change({...p.values,[field]: choice})
        }}>{choice}</button>
    ) : <b className="cmx-num">{p.values[field]}</b>}
  </div>
}

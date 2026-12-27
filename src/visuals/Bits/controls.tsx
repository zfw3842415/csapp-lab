import type { CSSProperties, KeyboardEvent } from 'react'
import type { VisualProps } from '../types'

export function model<T>(p: VisualProps) {
  return p.frames[p.index].data as T
}

export const cols = (n: number) => Array.from({ length: n }, (_, i) => i)
export const minus = (n: number | string) => String(n).replace(/^-/, '−')
export const hex = (n: number) => '0x' + n.toString(16).toUpperCase().padStart(2, '0')
export function vars(values: Record<string, string | number>): CSSProperties {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => ['--bl-' + k, v]))
}

// Change one input without restarting the current step. A prediction has no tune().
export function flip(p: VisualProps, key: string, place: number) {
  p.tune?.({ [key]: String(Number(p.values[key]) ^ (1 << place)) })
}

export function bitKeys(ev: KeyboardEvent<HTMLButtonElement>, bit: string, toggle: () => void) {
  if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
    ev.preventDefault()
    if (bit !== (ev.key === 'ArrowUp' ? '1' : '0')) toggle()
  } else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    const button = ev.currentTarget, group = button.dataset.digitGroup
    const panel = button.closest('.bits-lab')
    if (!panel || !group) return
    ev.preventDefault()
    const row = Array.from(panel.querySelectorAll<HTMLButtonElement>('button[data-digit-group="' + group + '"]'))
    row[row.indexOf(button) + (ev.key === 'ArrowLeft' ? -1 : 1)]?.focus()
  }
}

type DigitProps = {
  group: string
  name: string
  bit: string
  toggle?: () => void
  color?: string
  className?: string
}

export function Digit({ group, name, bit, toggle, color = 'var(--blue)', className = '' }: DigitProps) {
  return <button type="button" className={'bl-digit ' + className} style={vars({ tone: color })}
    role="switch" aria-checked={bit === '1'} aria-label={name} disabled={!toggle}
    data-digit-group={group} onClick={toggle} onKeyDown={e => toggle && bitKeys(e, bit, toggle)}>
    <span key={bit} aria-hidden="true">{bit}</span>
  </button>
}

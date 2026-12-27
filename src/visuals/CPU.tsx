import type { VisualProps } from './types'
import type { ComponentType } from 'react'
import { Registers, Branches, CallStack } from './CPU/Assembly'
import { Seq, Timing, Pipe } from './CPU/Hardware'
import { style } from './CPU/parts'
import './CPU.css'

const scenes: Record<string, ComponentType<VisualProps>> = {
  '3.4': Registers,
  '3.6': Branches,
  '3.7': CallStack,
  '4.3': Seq,
  '4.4': Timing,
  '4.5': Pipe,
}

export default function CPU(p: VisualProps) {
  const Scene = scenes[p.id]
  if (!Scene || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return (
    <div className="cpv-scene" data-reduced={p.reduced || undefined}
      style={style({'--cpv-time': (440 / p.speed) + 'ms'})}>
      <Scene {...p} />
    </div>
  )
}

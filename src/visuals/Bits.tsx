import type { CSSProperties } from 'react'
import type { VisualProps } from './types'
import { Byte } from './Bits/Byte'
import { Bus } from './Bits/Bus'
import { Adder, Gates } from './Bits/Arithmetic'
import { Encoding, Float } from './Bits/Numbers'
import './Bits.css'

const scenes: Record<string, (p: VisualProps) => React.JSX.Element> = {
  '1.1': Byte,
  '1.4': Bus,
  '2.1': Gates,
  '2.2': Encoding,
  '2.3': Adder,
  '2.4': Float,
}

export default function Bits(p: VisualProps) {
  const Scene = scenes[p.id]
  if (!Scene || !p.frames[p.index]?.data) return <>{p.fallback}</>
  const style = { '--bl-time': 1 / Math.max(.5, p.speed) } as CSSProperties
  return <div className="bits-lab" data-still={p.reduced || undefined} style={style}>
    <Scene {...p}/>
  </div>
}

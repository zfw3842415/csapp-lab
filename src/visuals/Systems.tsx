import {useLayoutEffect, useRef, useState, type CSSProperties} from 'react'
import {MotionConfig} from 'motion/react'
import type {VisualProps} from './types'
import {Binding, Relocation} from './Systems/Relocation'
import {Process, Signals} from './Systems/Processes'
import {Address} from './Systems/Address'
import {Heap} from './Systems/Heap'
import './Systems.css'

export type Plate = VisualProps & {width: number}

const plates: Record<string, (p:Plate) => React.JSX.Element> = {
  '7.7': Relocation, '7.12': Binding, '8.4': Process, '8.5': Signals, '9.6': Address, '9.9': Heap
}

// Measure in CSS pixels so a register, a label and a touch target keep their
// physical sizes when the same diagram opens in the narrow prediction dialog.
function Instrument(p:VisualProps) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(680)
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => {
      const w = el.clientWidth
      if (w) setWidth(w)
    }
    measure()
    const obs = new ResizeObserver(measure)
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  const View = plates[p.id]
  const duration = p.reduced ? 0 : .43 / Math.sqrt(p.speed)
  return <div className="syx" ref={box} data-still={p.reduced || undefined}
    style={{'--syx-time': duration + 's'} as CSSProperties}>
    <MotionConfig reducedMotion={p.reduced ? 'always' : 'never'}
      transition={{duration, ease:[.19,.75,.26,1]}}>
      <View {...p} width={width}/>
    </MotionConfig>
  </div>
}

export default function Systems(p:VisualProps) {
  if (!plates[p.id] || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <Instrument {...p}/>
}

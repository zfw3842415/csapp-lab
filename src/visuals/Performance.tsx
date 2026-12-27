import type {CSSProperties} from 'react'
import {MotionConfig} from 'motion/react'
import type {VisualProps} from './types'
import {CostPlot, LoopGroups, Schedule} from './Performance/Loops'
import {Disk} from './Performance/Disk'
import {Cache, Matrix} from './Performance/Memory'
import './Performance.css'

const views = {
  '5.2': CostPlot,
  '5.7': Schedule,
  '5.8': LoopGroups,
  '5.9': Schedule,
  '6.1': Disk,
  '6.4': Cache,
  '6.5': Matrix,
}

export default function Performance(p:VisualProps) {
  const View = views[p.id as keyof typeof views]
  if (!View || !p.frames[p.index]?.data) return <>{p.fallback}</>
  const duration = p.reduced ? 0 : .46 / Math.max(.75,p.speed)
  return <MotionConfig transition={{duration,ease:[.22,.72,.2,1]}} reducedMotion={p.reduced?'always':'user'}>
    <div className="pm-view" data-still={p.reduced} style={{'--pm-duration':duration+'s'} as CSSProperties}>
      <View {...p}/>
    </div>
  </MotionConfig>
}

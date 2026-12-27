import type { CSSProperties, ReactNode } from 'react'
import type { VisualProps } from './types'
import { Descriptors } from './Communication/Descriptors'
import { Network, Sockets } from './Communication/Network'
import { Counter, LockGraph } from './Communication/Concurrency'
import './Communication.css'
import './Communication/Descriptors.css'
import './Communication/Network.css'
import './Communication/Concurrency.css'

export default function Communication(p: VisualProps) {
  const data = p.frames[p.index]?.data
  if (!data) return <>{p.fallback}</>
  let body: ReactNode
  switch (p.id) {
    case '10.8':
    case '10.9': body = <Descriptors {...p}/>; break
    case '11.2': body = <Network {...p}/>; break
    case '11.4': body = <Sockets {...p}/>; break
    case '12.5': body = <Counter {...p}/>; break
    case '12.7': body = <LockGraph {...p}/>; break
    default: return <>{p.fallback}</>
  }
  const style = { '--cmx-time': (p.reduced ? 0 : 460 / p.speed) + 'ms' } as CSSProperties
  return <div className="cmx-lab" data-reduced={p.reduced} style={style}>{body}</div>
}

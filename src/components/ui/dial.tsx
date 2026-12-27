import type {ComponentPropsWithoutRef,CSSProperties} from 'react'
import './dial.css'

type Props=Omit<ComponentPropsWithoutRef<'input'>,'type'>
/** A native range preserves the browser's touch, keyboard and screen reader behavior. */
export function RangeInput({min=0,max=100,value,style,...props}:Props){
  const span=Number(max)-Number(min)
  const n=span>0?(Number(value)-Number(min))/span:0
  const ratio=Number.isFinite(n)?Math.min(1,Math.max(0,n)):0
  const offset=(.5-ratio)*17
  const vars={...style,'--dial-point':'calc('+ratio*100+'% + '+offset+'px)'} as CSSProperties
  return <input {...props} type="range" data-dial="" min={min} max={max} value={value} style={vars}/>
}

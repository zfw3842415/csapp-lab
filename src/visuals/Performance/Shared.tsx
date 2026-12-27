import {RangeInput} from '@/components/ui/dial'
import type {ReactNode} from 'react'
import type {VisualProps} from '../types'

export function dataAt<T>(p:VisualProps, index=p.index) {
  return p.frames[index].data as T
}

export const pct = (n:number,d:number) => (100*n/d)+'%'

export function Choices({p,label,name,items,reset=false}:{
  p:VisualProps; label:string; name:string; items:readonly (string|number)[]; reset?:boolean
}) {
  if (!p.tune) return <span>{label} <b>{p.values[name]}</b></span>
  return <div className="pm-choice" role="group" aria-label={label}>
    <span>{label}</span>
    {items.map(item=>{
      const value=String(item)
      return <button key={value} type="button" aria-pressed={value===p.values[name]}
        aria-label={label+' '+value}
        onClick={()=>{
          if(value===p.values[name])return
          if(reset)p.change({...p.values,[name]:value})
          else p.tune?.({[name]:value})
        }}>{value}</button>
    })}
  </div>
}

export function Slider({p,label,name,min,max,unit}:{
  p:VisualProps; label:string; name:string; min:number; max:number; unit?:ReactNode
}) {
  return <label className="pm-slider">
    <span>{label}</span>
    {p.tune && <RangeInput aria-label={label} min={min} max={max} value={p.values[name]}
      onChange={e=>p.tune?.({[name]:e.currentTarget.value})}/>}
    <b>{p.values[name]}{unit}</b>
  </label>
}

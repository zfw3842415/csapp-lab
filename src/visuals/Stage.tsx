import type {ComponentType} from 'react'
import type {VisualProps} from './types'
import {Scene} from '@/components/Scenes'

const library=import.meta.glob(['./*.tsx','!./Stage.tsx'],{eager:true,import:'default'}) as Record<string,ComponentType<VisualProps>>
const general:Record<string,string>={matrix:'ArrayGrid',memory:'Memory',flow:'Route'}
const chapter:Record<string,string[]>={
  '1':['Tour','Bits','Ownership'],'2':['Bits'],'3':['Instructions','CPU','Memory'],'4':['Logic','CPU'],
  '5':['Optimize','Performance'],'6':['Locality','Performance'],'7':['Linking','Systems','Loader'],
  '8':['Events','Systems','Ownership'],'9':['Pages','Systems','Ownership'],'10':['Stream','Communication','Files'],
  '11':['Web','Communication','RoundTrip'],'12':['Threads','Communication','Ownership'],'A':['Errors']
}

export function Stage(p:Omit<VisualProps,'fallback'>){
  const {id,fig,jump}=p
  // The typed frame is always usable. A dedicated view may opt into a more
  // physical representation, keeping the same controls, history and timing.
  const layers=new Set([general[fig.kind],...(chapter[id.split('.')[0]]??[])])
  return [...layers].reduce((fallback,name)=>{
    const View=library['./'+name+'.tsx']
    return View?<View {...p} fallback={fallback}/>:fallback
  },<Scene fig={fig} jump={jump}/>)
}

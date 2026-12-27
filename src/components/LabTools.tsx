import {useId} from 'react'
import {ArrowUpRight} from 'lucide-react'
import data from '@/cover/data.json'
import './LabTools.css'

// Orthographic projection of every sample, seen from the same side as the cover.
const top=Math.max(...data.flat())
const ridge=data[0].map((_,y)=>data.map((row,x)=>
  (21+x*5.28+(15-y)*3.4).toFixed(1)+','+(73+x*1.35+y*1.87-66*row[y]/top).toFixed(1)
).join(' L'))
function Ridge(){
  const id=useId()
  return <svg viewBox="0 0 226 154" aria-hidden="true">
    <defs><linearGradient id={id} x2="0" y2="1" gradientUnits="objectBoundingBox"><stop stopColor="#62e0ff"/><stop offset=".42" stopColor="#2165db"/><stop offset="1" stopColor="#09216b"/></linearGradient></defs>
    <g className="lt-ridges">{ridge.map((line,i)=><path key={i} d={'M'+line+' l0 5 L'+(21+(15-i)*3.4)+' 100Z'}
      stroke={i===7?'#fff':'#b8eeff'} strokeOpacity={i===7?1:.7} strokeWidth={i===7?1.2:.48}
      strokeLinecap="round" strokeLinejoin="round" fill={'url(#'+id+')'}/>)}</g>
  </svg>
}

function Registers(){
  return <svg viewBox="0 0 226 154" aria-hidden="true">
    <g fill="none" stroke="var(--lt-stroke)" strokeWidth="1.25">
      <path d="M51 38v15q0 5 5 5h34v12m80-32v15q0 5-5 5h-34v12M110 96v22"/>
      <path className="lt-charge" d="M51 38v15q0 5 5 5h34v12M170 38v15q0 5-5 5h-34v12M110 96v22" stroke="var(--blue)"/>
      <path d="M79 70h62l-11 26H90Z" fill="var(--blue-pale)" stroke="var(--blue)"/>
    </g>
    <g textAnchor="middle" dominantBaseline="central" fill="var(--body)">
      <text x="110" y="82" fontSize="21" fill="var(--blue)">+</text>
      {[[51,24,'%rax','18'],[170,24,'%rbx','24'],[110,130,'%rax','42']].map(([x,y,k,n],i)=><g key={i} transform={'translate('+x+','+y+')'} className={i===2?'lt-result':''}>
        <rect x="-42" y="-14" width="84" height="28" rx="8" fill="var(--paper)" stroke="var(--lt-stroke)"/>
        <text x="-15" y="0" fontSize="14">{k}</text>
        <text x="23" y="0" fontSize="15" fontWeight="650" fill="var(--blue)">{n}</text>
      </g>)}
    </g>
  </svg>
}
export function LabTools(){
  return <div className="lt-tools">
    <a href="#/labs/4.1/workbench" aria-label="打开 Y86-64 工作台">
      <div><small>第 4 章 · 处理器</small><h2>Y86-64 工作台</h2>
        <p>编写汇编、设置断点，逐条查看寄存器与内存的变化。</p>
        <span>打开工作台 <ArrowUpRight/></span>
      </div><Registers/>
    </a>
    <a href="#/mountain" aria-label="打开存储器山实验">
      <div><small>第 6 章 · 存储层次</small><h2>存储器山</h2>
        <p>在本机测量 432 个采样点，比较不同步长下的读速率。</p>
        <span>探索实测数据 <ArrowUpRight/></span>
      </div><Ridge/>
    </a>
  </div>
}

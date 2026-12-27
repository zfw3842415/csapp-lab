import {useId, type CSSProperties} from 'react'
import {range} from '../../lab/model'
import type {VisualProps} from '../types'
import {Choices, Slider, dataAt, pct} from './Shared'

type DiskData = {
  rpm:number; track:number; sector:number; count:number; turns:number; head:number; read:number
  elapsed:number; seekMs:number; waitMs:number; transferMs:number
}
const center=146
const radius=(track:number)=>114-track*10
const xy=(r:number,a:number)=>[
  +(center+r*Math.cos(a*Math.PI/180)).toFixed(3),
  +(center+r*Math.sin(a*Math.PI/180)).toFixed(3),
]
// Sector 0 starts under the reader. Indices increase counterclockwise, so
// clockwise rotation brings each following start boundary under the same head.
const tracks=range(8).map(t=>range(12).map(s=>{
  const outer=radius(t)+5, inner=radius(t)-5, angle=-30*s
  return 'M'+xy(outer,angle)+' A'+outer+' '+outer+' 0 0 0 '+xy(outer,angle-30)+
    ' L'+xy(inner,angle-30)+' A'+inner+' '+inner+' 0 0 1 '+xy(inner,angle)+' Z'
}))
const phaseColors=['var(--purple)','var(--blue)','var(--green)']
const fmt=(value:number)=>Number(value.toFixed(3))

function Platter({p,d}:{p:VisualProps; d:DiskData}) {
  const id=useId().replace(/:/g,'')
  const angle=d.turns*360
  const sectorAt=(track:number,sector:number)=>{
    if(p.tune)p.tune({track:String(track),sector:String(sector)})
  }
  return <svg viewBox="0 0 310 292" className="pm-platter" role="img"
    aria-label={'盘片顺时针转过 '+fmt(d.turns)+' 圈。磁头在磁道 '+d.head+'，已读 '+d.read+' 个扇区。'}>
    <defs>
      <linearGradient id={id+'rim'} x1=".05" y1="0" x2=".85" y2=".95">
        <stop stopColor="#99a6b9"/><stop offset=".3" stopColor="#f2f6ff"/>
        <stop offset=".68" stopColor="#76849b"/><stop offset=".87" stopColor="#f0f3fa"/>
        <stop offset="1" stopColor="#9ba6b6"/>
      </linearGradient>
      <linearGradient id={id+'arm'} x1="0" x2="0" y1="0" y2="1">
        <stop stopColor="#fcfdff"/><stop offset=".49" stopColor="#d2dbe6"/>
        <stop offset=".58" stopColor="#b3bfd1"/><stop offset="1" stopColor="#8796aa"/>
      </linearGradient>
      <radialGradient id={id+'bore'} cx=".52" cy=".62" r=".67">
        <stop stopColor="#656f82"/><stop offset=".67" stopColor="#455467"/><stop offset="1" stopColor="#233044"/>
      </radialGradient>
    </defs>
    <circle cx={146} cy={147.5} r={125} className="pm-disk-shadow"/>
    <circle cx={146} cy={146} r={124} fill={'url(#'+id+'rim)'} stroke="#7c899e" strokeWidth=".75"/>
    <circle cx={146} cy={146} r={120} fill="var(--pm-spindle)"/>
    <g className="pm-rotate" style={{transform:'rotate('+angle+'deg)'}}>
      {tracks.map((track,t)=><g key={t}>
        {track.map((shape,s)=>{
          const relative=(s+12-d.sector)%12
          const state=t!==d.track?'plain':relative<d.read?'read':relative<d.count?'target':'track'
          return <path key={s} d={shape} className="pm-sector" data-state={state}
            data-can-set={!!p.tune} onClick={p.tune?()=>sectorAt(t,s):undefined}>
            <title>{'磁道 '+t+' · 扇区 '+s+(p.tune?'，点选设为起点':'')}</title>
          </path>
        })}
      </g>)}
      <g className="pm-disk-labels" aria-hidden="true">
        {range(12).map(i=><g key={i} transform={'translate('+xy(136,-30*i-15)+')'}>
          <g className="pm-counter" style={{transform:'rotate('+(-angle)+'deg)'}}>
            <text textAnchor="middle" dy=".36em" data-start={d.sector===i}>{i}</text>
          </g>
        </g>)}
      </g>
      <g pointerEvents="none">
        <circle cx={146} cy={146} r={37} fill={'url(#'+id+'rim)'}/>
        <circle cx={146} cy={146} r={25} fill="none" stroke="#657284" strokeWidth="1.4"/>
        <circle cx={146} cy={146} r={17} fill={'url(#'+id+'bore)'}/>
        {range(6).map(i=>{
          const [x,y]=xy(30,60*i)
          return <circle key={i} cx={x} cy={y} r={2.7} fill="#596679" stroke="#e8edf5"/>
        })}
      </g>
    </g>
    <g pointerEvents="none">
      <path d="M182 146H303" stroke="#1e365b" strokeOpacity=".75" strokeWidth={1.3}/>
      <rect x="268" y="137" width="39" height="18" rx="4" fill={'url(#'+id+'bore)'}/>
      <path d="M196 146H299" stroke="#6e829b" strokeWidth="4" strokeLinecap="round"/>
      <path d="M196 145H299" stroke="#c8d2df" strokeWidth="1.2" strokeLinecap="round"/>
      <g className="pm-head-arm" style={{transform:'translateX('+radius(d.head)+'px)'}}>
        <path d="M146 146 L155 139 Q158 137 161 137 H174 Q179 137 179 142 V150 Q179 155 174 155 H161 Q158 155 155 153 Z"
          fill={'url(#'+id+'arm)'} stroke="#52647a" strokeWidth=".9"/>
        <circle cx="166.5" cy="146" r="3.8" fill="#61748c" stroke="white"/>
        <circle cx="146" cy="146" r="4.3" fill="#f96131" stroke="white" strokeWidth="1.8"/>
      </g>
    </g>
  </svg>
}

export function Disk(p:VisualProps) {
  const d=dataAt<DiskData>(p)
  const times=[d.seekMs,d.waitMs,d.transferMs]
  const spent=[p.index?d.seekMs:0,p.index>=2?d.waitMs:0,d.transferMs*d.read/d.count]
  const total=p.tune?times.reduce((a,b)=>a+b,0):d.elapsed||1
  return <div className="pm-disk">
    <div className="pm-disk-art">
      <Platter p={p} d={d}/>
      <div className="pm-note">
        <span><i className="pm-key pm-red"/>磁头 {d.head}</span>
        <span><i className="pm-key pm-blue"/>待读</span>
        <span><i className="pm-key pm-cool"/>已读</span>
      </div>
    </div>
    <div className="pm-disk-panel">
      <div className="pm-head">
        <span>{d.rpm} 转/分</span>
        <b>{fmt(d.turns)} 圈</b>
      </div>
      <div className="pm-disk-controls">
        <Slider p={p} label="目标磁道" name="track" min={0} max={7}/>
        <Slider p={p} label="起始扇区" name="sector" min={0} max={11}/>
        <Choices p={p} label="读取扇区数" name="count" items={[1,2,3,4]}/>
      </div>
      <div className="pm-phases">
        {['寻道','旋转等待','传输'].map((label,i)=>{
          const reached=p.index>i
          const t=i<2?i+1:p.frames.length-1
          return <button type="button" key={label} onClick={()=>p.jump(t)}
            aria-label={'查看'+label+'结束时的盘片'} aria-current={Math.min(3,p.index)===i+1?'step':undefined}
            style={{'--pm-phase':phaseColors[i]} as CSSProperties}>
            <span>{label}</span>
            <span className="pm-phase-line">
              {p.tune&&<i style={{width:pct(times[i],total)}}/>}
              <b style={{width:pct(spent[i],total)}}/>
            </span>
            <span>{reached?fmt(spent[i])+' ms':'—'}</span>
          </button>
        })}
      </div>
      <div className="pm-head pm-total">
        <span>已读 <b>{4*d.read} KiB</b></span>
        <span>累计 <b>{fmt(d.elapsed)} ms</b></span>
      </div>
    </div>
  </div>
}

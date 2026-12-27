import {RangeInput} from '@/components/ui/dial'
import {useLayoutEffect,useRef,useState,type CSSProperties} from 'react'
import {motion, MotionConfig} from 'motion/react'
import {ChevronDown, Monitor, Server} from 'lucide-react'
import type {VisualProps} from './types'
import './Route.css'

type Scene=VisualProps<'flow'> & {w:number}
type Point=[number,number]
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n))
const path=(pts:Point[])=>'M'+pts.map(p=>p.join(' ')).join(' L')
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])

// A jump traverses the same wire as consecutive steps. Rewinding reverses its direction.
function Signal({points,p}:{points:Point[];p:Scene}){
  const end=points.at(-1)!
  const times=[0]
  points.slice(1).forEach((b,i)=>times.push(times[i]+distance(points[i],b)))
  const length=times.at(-1)!
  const animated=length>0&&!p.reduced
  const duration=animated?clamp(.32+length/950,.42,1.25)/Math.sqrt(p.speed):0
  return animated?<motion.circle key={p.index+'-'+p.previous} className="r9-signal" r="5"
    initial={{cx:points[0][0],cy:points[0][1]}}
    animate={{cx:points.map(v=>v[0]),cy:points.map(v=>v[1])}}
    transition={{duration,times:times.map(t=>t/length),ease:'easeInOut'}}/>
    :<circle className="r9-signal" r="5" cx={end[0]} cy={end[1]}/>
}

function journey(legs:Point[][],positions:Point[],from:number,to:number){
  if(from===to||!positions[from])return [positions[to]]
  const pts=[positions[Math.min(from,to)],...legs.slice(Math.min(from,to),Math.max(from,to)).flatMap(l=>l.slice(1))]
  return to<from?pts.reverse():pts
}

function Picker({p,name,items,label}:{p:Scene;name:string;items:string[];label:string}){
  return p.tune?<label className="r9-picker">
    <select value={p.values[name]} aria-label={label} onChange={e=>p.tune?.({[name]:e.currentTarget.value})}>
      {items.map(v=><option key={v} value={v}>{v}</option>)}
    </select><ChevronDown size={14} aria-hidden="true"/>
  </label>:<b>{p.values[name]}</b>
}

function Network(p:Scene){
  const {w,values,fig,index:i}=p
  const x=clamp(w*.19,w<300?84:95,133),r=w-x
  const points:Point[]=[[x,109],[x,28],[r,28],[r,109],[r,190],[x,190]]
  const legs:Point[][]=points.slice(1).map((pt,j)=>[points[j],pt])
  const colors=['blue','blue','purple','orange','green','purple']
  const clock=p.frames[i].data as {elapsed:number;duration:number}
  const forward=i===1||i===2,backward=i===4||i===5
  return <>
    <div className="r9-line">
      <span>单程传播 <b>{values.mode}</b></span>
      <span className="r9-clock" aria-live="polite">累计 <strong>{clock.elapsed}</strong> ms</span>
    </div>
    <div className="r9-network" data-tone={colors[i]} style={{'--r9-x':x+'px'} as CSSProperties}>
      <svg width={w} height="218" className="r9-art" aria-hidden="true" fill="none">
        <path d={`M${x} 109 V28 H${r} V190 H${x} Z`} className="r9-wire"/>
        {legs.map((leg,k)=><motion.path key={k} d={path(leg)} data-tone={colors[k+1]} className="r9-trace"
          initial={false} animate={{pathLength:i>=k+1?1:0,opacity:i>=k+1?1:0}}/>)}
        {[28,190].map((y,k)=><path key={k} d={`M${w/2+(k?4:-4)} ${y-5} l${k?-6:6} 5 ${k?6:-6} 5`}
          stroke={i>=(k?5:2)?'var(--purple)':'var(--sub)'} strokeWidth="1.7" strokeLinecap="round"/>)}
        {points.map(([cx,cy],j)=><g key={j} data-tone={colors[j]}>
          <circle cx={cx} cy={cy} r={i===j?11:6} stroke={i>=j?'currentColor':'var(--edge)'}
            strokeWidth={i===j?2:1.4} fill="var(--paper)"/>
          {i>j&&<circle cx={cx} cy={cy} r={2.5} fill="currentColor"/>}
          {i===j&&<circle cx={cx} cy={cy} r={16} fill="currentColor" opacity=".09"/>}
        </g>)}
        <Signal points={journey(legs,points,p.previous,i)} p={p}/>
      </svg>
      <span className="r9-traffic r9-req" data-tone={forward?'blue':'quiet'}>1 kB</span>
      <span className="r9-track" data-tone={colors[i]}>{['准备','请求发出','请求到达','处理完成','响应发出','响应到达'][i]}</span>
      <span className="r9-traffic r9-reply" data-tone={backward?'green':'quiet'}>{values.reply} kB</span>
      {fig.blocks.map(([label,value],j)=>{
        const left=j===0||j===1||j===5
        return <button key={label} className={'r9-stop '+(left?'r9-left':'r9-right')} type="button"
          style={{top:points[j][1]}} onClick={()=>p.jump(j)} aria-current={j===i?'step':undefined}
          aria-label={`第 ${j+1} 步，${label}，${value}`} data-tone={j>i?'quiet':colors[j]}>
          {j===0?<Monitor aria-hidden="true" size={22}/>:j===3?<Server aria-hidden="true" size={22}/>:null}
          <span>{label}</span><b>{value}</b>
        </button>
      })}
    </div>
    <div className="r9-timebar" aria-hidden="true">
      {p.frames.slice(1,i+1).map((f,k)=>{
        const t=f.data as {duration:number}
        return <motion.i key={k} data-tone={colors[k+1]} initial={{width:0}} animate={{width:100*t.duration/clock.elapsed+'%'}}/>
      })}
    </div>
    <div className="r9-line r9-params">
      <span>速率 <Picker p={p} name="rate" label="链路速率，单位 kB/ms" items={['1','2','4','8']}/> kB/ms</span>
      <label>响应
        {p.tune&&<RangeInput aria-label="响应长度，单位 kB" value={values.reply} min={1} max={64}
          onChange={e=>p.tune?.({reply:e.currentTarget.value})}/>}
        <b>{values.reply} kB</b>
      </label>
    </div>
  </>
}

type Verdict={flag:string;allowed:boolean;verdict:string}
function Permission(p:Scene){
  const {fig,index:i,w}=p
  const {flag,allowed,verdict}=p.frames[i].data as Verdict
  const last=p.frames[4].fig as Scene['fig']
  const stop=last.blocks[1][1]==='无'?1:last.blocks[2][1]==='拒绝'?2:allowed?0:3
  const blocked=stop>0&&i>=stop
  const x=clamp(.33*w,74,235),r=w-x
  const ys=[23,80,137,194,251]
  const contact=(n:number):Point=>[x+22,ys[n]+8]
  const pin=(n:number):Point=>[x,ys[n]+15]
  const points:Point[]=ys.map((y,n)=>{
    if(!n||n===4)return [x,y]
    return stop&&n>=stop?contact(stop):pin(n)
  })
  const fork:Point[]=[contact(stop),[r,ys[stop]+8],[r,ys[4]],points[4]]
  const legs:Point[][]=points.slice(1).map((end,k)=>{
    if(k===3)return stop?fork:[points[3],end]
    if(stop&&k>=stop)return [end]
    return [points[k],[x,ys[k+1]-14],end]
  })
  const tone=(n:number)=>n>i?'quiet':n===0?'blue':blocked&&(n===stop||n===4)?'red':blocked&&n>stop?'quiet':'green'
  const lineColor=blocked?'red':i?'green':'blue'
  return <>
    <div className="r9-line">
      <span>{fig.sub} <b>{flag}</b></span>
      <span>目标 <Picker p={p} name="region" label="目标区域" items={['代码页','数据页','内核页','未映射']}/></span>
    </div>
    <div className="r9-permission" data-tone={lineColor} style={{'--r9-x':x+'px'} as CSSProperties}>
      <svg width={w} height="274" className="r9-art" fill="none" aria-hidden="true">
        <path className="r9-wire" d={`M${x} 23 V66 M${x} 95 V123 M${x} 152 V180 M${x} 209 V251 H${r} V88`}/>
        {blocked&&<path d={path(fork)} stroke="var(--red)" opacity=".6" strokeDasharray="3 5" strokeWidth="1.6"/>}
        {[1,2,3].map(n=>{
          const y=ys[n],passed=n<=i&&(!blocked||n<stop),failed=blocked&&n===stop
          const contactEnd=failed?contact(n):passed?pin(n):[x-13,y+10]
          return <g key={n} data-tone={tone(n)}>
            <path d={`M${x+22} ${y+8} H${r}`} className="r9-wire r9-branch"/>
            {i>=n&&(!blocked||n<=stop)&&<motion.path className="r9-trace"
              initial={{pathLength:0}} animate={{pathLength:1}}
              d={`M${x} ${n===1?23:ys[n-1]+15} V${y-14}`}/>}
            <motion.line x1={x} y1={y-14} stroke="currentColor" strokeWidth="3.4" strokeLinecap="round"
              initial={false} animate={{x2:contactEnd[0],y2:contactEnd[1]}}/>
            <circle cx={x} cy={y-14} r={3.7} className="r9-contact"/>
            <circle cx={x} cy={y+15} r={3.7} className="r9-contact" data-tone={passed?'green':'quiet'}/>
            <circle cx={x+22} cy={y+8} r={3.7} className="r9-contact" data-tone={failed?'red':'quiet'}/>
            <circle cx={r} cy={y+8} r={2.6} fill={failed?'var(--red)':'var(--edge)'}/>
          </g>
        })}
        {i===4&&<motion.path initial={{pathLength:0}} animate={{pathLength:1}} d={path(legs[3])} className="r9-trace"/>}
        {[0,4].map(n=><circle key={n} className="r9-contact" cx={x} cy={ys[n]} r="8" data-tone={tone(n)}/>)}
        <Signal points={journey(legs,points,p.previous,i)} p={p}/>
      </svg>
      {fig.blocks.map(([name,value],n)=><button key={name} className="r9-check" type="button"
        style={{top:ys[n]}} data-tone={tone(n)} onClick={()=>p.jump(n)} aria-current={n===i?'step':undefined}
        aria-label={`第 ${n+1} 步，${name}，${value}`}>
        <span>{name}</span>
        <b>{value}{n===3&&i>=3&&value!=='跳过'&&<em>{value.includes(flag)?' ✓':' ×'}</em>}</b>
      </button>)}
    </div>
    <div className="r9-line r9-summary">
      <span>所需权限 <b>{flag}</b></span>
      <strong aria-live="polite" data-tone={lineColor}>{i===4?verdict:blocked?fig.blocks[stop][0]+'未通过':p.frames[i].title}</strong>
    </div>
  </>
}

function Instrument({p}:{p:VisualProps<'flow'>}){
  const root=useRef<HTMLDivElement>(null)
  const [w,size]=useState(600)
  useLayoutEffect(()=>{
    const node=root.current!
    const read=()=>{if(node.clientWidth>0)size(node.clientWidth)}
    read()
    const observer=new ResizeObserver(read)
    observer.observe(node)
    return ()=>observer.disconnect()
  },[])
  const View=p.id==='1.8'?Network:Permission
  return <div className="r9" ref={root} data-still={p.reduced||undefined}>
    <MotionConfig reducedMotion={p.reduced?'always':'never'} transition={{duration:p.reduced?0:.42/Math.sqrt(p.speed),ease:'easeInOut'}}>
      <View {...p} w={w}/>
    </MotionConfig>
  </div>
}
export default function Route(p:VisualProps){
  if(p.fig.kind!=='flow'||!['1.8','9.5'].includes(p.id)||!p.frames[p.index]?.data)return <>{p.fallback}</>
  return <Instrument p={{...p,fig:p.fig}}/>
}

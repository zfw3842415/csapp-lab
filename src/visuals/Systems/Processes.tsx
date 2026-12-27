import {useId} from 'react'
import {motion} from 'motion/react'
import {Minus, Plus, Repeat2} from 'lucide-react'
import type {Plate} from '../Systems'

interface Job {
  parent:'运行'|'就绪'|'等待'
  child:'未创建'|'就绪'|'运行'|'僵死'|'已回收'
  image:'—'|'shell'|'worker'
  exitCode:number|null
  waitCode:number|null
  phase:'start'|'fork'|'wait'|'exec'|'exit'|'reap'
}

const styleOf = (state:string, parent=false) =>
  state==='等待' || state==='僵死' ? 'var(--orange)' :
    state==='已回收' || state==='未创建' ? 'var(--sub)' :
      parent ? 'var(--blue)' : 'var(--purple)'

export function Process(p:Plate) {
  const stages = p.frames.map(f=>f.data as unknown as Job)
  const w = p.width, i = p.index, j = stages[i]
  const small = w<438
  const margin = small ? 23 : 40
  const gap = (w-2*margin)/(stages.length-1)
  const at = (k:number) => margin+k*gap
  const split = stages.findIndex(s=>s.phase==='fork')
  const parentY = 47, childY = 139
  const childX = (k:number) => k===split ? at(k)+.5*gap : at(k)
  const lane = (phase:Job['phase']) => phase==='exec'||phase==='exit' ? childY : parentY
  const labels = {
    start:'shell',fork:'fork',wait:small?'等待':'waitpid',
    exec:small?'执行':'execve',exit:small?'退出':'exit',reap:'回收'
  }
  const x = at(i)
  const childExists = j.child!=='未创建' && j.child!=='已回收'
  const childStatus = j.child==='僵死' ? '退出码 '+j.exitCode : j.image
  // The two paths are logical control flows. A dashed stretch means the
  // process still exists but is not executing on the single core.
  const line = (k:number, child=false) => {
    const from = stages[k-1]
    const state = child ? from.child : from.parent
    const active = k<=i
    const y = child ? childY : parentY
    const start = child ? childX(k-1) : at(k-1)
    const d = !child ? `M${start},${y} H${at(k)}` :
      k===split ? `M${at(k)},${parentY} C${at(k)+gap*.35},${parentY} ${at(k)},${childY} ${childX(k)},${childY}` :
      stages[k].phase==='reap'
        ? `M${start},${childY} C${start+gap*.69},${childY} ${at(k)-gap*.55},${parentY} ${at(k)},${parentY}`
        : `M${start},${childY} H${childX(k)}`
    const running = state==='运行' || (child && k===split)
    const color = child && k===split ? 'var(--purple)' : styleOf(state,!child)
    return <g>
      <path d={d} stroke="var(--syx-wire)" strokeWidth="3" strokeLinecap="round"/>
      <motion.path d={d} stroke={color} strokeWidth={running?4:3}
        strokeDasharray={running?undefined:'4 6'} strokeLinecap="round"
        initial={false} animate={{opacity:active?1:0}}/>
    </g>
  }
  return <div className="syx-job">
    <div className="syx-line syx-pids">
      <div><span style={{color:styleOf(j.parent,true)}}>父 40</span><b>{j.parent}</b></div>
      <div><span style={{color:styleOf(j.child)}}>{i?'子 41':'子进程'}</span><b>{j.child}</b></div>
    </div>
    <div className="syx-tracks">
      <svg width="100%" height={186} viewBox={`0 0 ${w} 186`} role="img"
        aria-label={i>=split?'fork 在父进程返回 41，在子进程返回 0。':'仅有父进程在运行。'}>
        <g fill="none">
          {stages.map((s,k)=>k>0 && (!!p.tune || k<=i) && <g key={s.phase}>
            {line(k)}
            {k>=split && line(k,true)}
          </g>)}
          {i>=split && <>
            <text x={at(split)-6} y={77} fill="var(--blue)" textAnchor="end">返回 41</text>
            <text x={childX(split)-10} y={118} fill="var(--purple)" textAnchor="end">返回 0</text>
          </>}
          {stages.map((s,k)=>(!!p.tune || k<=i) && <circle key={k} cx={at(k)} cy={lane(s.phase)} r={5}
            fill="var(--paper)" strokeWidth={2} stroke={k>i?'var(--edge)':lane(s.phase)===parentY?'var(--blue)':'var(--purple)'}/>)}
        </g>
        {(['parent','child'] as const).map((key,idx)=>{
          const y = idx?childY:parentY
          const gone = idx===1&&!childExists
          const px = idx ? i<split ? at(split) : childX(i) : x
          const py = idx && (i<split || j.child==='已回收') ? parentY : y
          const color = styleOf(j[key],!idx)
          return <motion.g key={key} initial={false} animate={{x:px,y:py,opacity:gone?0:1}}>
            <circle r={16} fill={color} opacity={.14}/>
            <circle r={9} stroke={color} fill="var(--paper)" strokeWidth={2.5}/>
            {j[key]==='运行' ? <path d="M-2.5 -4.5 L4.5 0 L-2.5 4.5 Z" fill={color}/> :
              j[key]==='僵死' ? <path d="M-3 -3 L3 3 M-3 3 L3 -3" stroke={color} strokeWidth="2"/> :
              <path d="M-2 -3.5 V3.5 M2 -3.5 V3.5" stroke={color} strokeWidth="2"/>}
          </motion.g>
        })}
      </svg>
      {stages.map((s,k)=> (!!p.tune || k<=i) && <button type="button" key={k}
        className="syx-stop" data-child={lane(s.phase)===childY || undefined}
        style={{left:at(k),width:Math.min(gap,k===0||k===stages.length-1?2*margin:100)}}
        aria-current={i===k?'step':undefined} onClick={()=>p.jump(k)}
        aria-label={'前往第 '+(k+1)+' 步，'+labels[s.phase]}>{labels[s.phase]}</button>)}
    </div>
    <div className="syx-line syx-exec">
      {p.tune ? <button type="button" className="syx-action"
        onClick={()=>p.tune?.({exec:p.values.exec==='成功'?'失败':'成功'})}
        aria-label={'切换 execve 结果，当前'+p.values.exec}><Repeat2 size={16}/>execve {p.values.exec}</button>
        : <span>子进程</span>}
      <span>{j.child==='僵死' ? '保留' : j.child==='已回收'?'父进程读到':'子进程映像'} <motion.b
        key={childStatus} initial={p.reduced?false:{y:6,opacity:.2}} animate={{y:0,opacity:1}}>
        {j.waitCode!==null?j.waitCode:childStatus}
      </motion.b></span>
    </div>
    <div className="syx-legend">{j.waitCode!==null
      ? <b className="syx-mono syx-blue">waitpid → 41 · WEXITSTATUS = {j.waitCode}</b>
      : <span>实线为执行或创建，虚线为暂停或保留状态</span>}</div>
  </div>
}

interface Signal {
  phase:'start'|'block'|'send'|'unblock'|'enter'|'return'
  sent:number
  pending:boolean
  blocked:boolean
  handling:boolean
  handled:number
  merged:number
}

export function Signals(p:Plate) {
  const d = p.frames[p.index].data as unknown as Signal
  const prior = p.frames[p.previous]?.data as unknown as Signal|undefined
  const id = 'sig'+useId().replace(/[^a-zA-Z0-9]/g,'')
  const w = p.width, y = 95, r = Math.min(34,w*.084)
  const source = w*.115, bit = w*.365, gate = w*.62, fn = w*.875
  const n = Number(p.values.n)
  const back = p.previous===p.index+1
  const event = back ? prior : d
  const transfer = !p.reduced && Math.abs(p.previous-p.index)===1 &&
    (event?.phase==='send'||event?.phase==='enter')
  const enter = event?.phase==='enter'
  const a = enter ? bit : source, b = enter ? fn : bit
  const flight = .5/Math.sqrt(p.speed)
  const gateClosed = d.blocked
  const arm = 1.62*r
  const led = gateClosed ? 'var(--orange)' : 'var(--green)'
  const count = (next:number) => {
    // The new run may have a different number and order of delivery checks.
    if (d.sent < Math.min(n,next)) p.tune?.({n:String(next)})
    else p.change({...p.values,n:String(next)})
  }
  const lastSend = p.frames.findIndex(f=>f.data?.phase==='send'&&f.data?.sent===d.sent+1)
  return <div className="syx-signal">
    <div className="syx-line">
      <b className="syx-mono">SIGUSR1</b>
      <div className="syx-count">
        {p.tune && <button type="button" disabled={n<=2} onClick={()=>count(n-1)} aria-label="减少一次发送"><Minus size={16}/></button>}
        <span>计划发送 {n} 次</span>
        {p.tune && <button type="button" disabled={n>=6} onClick={()=>count(n+1)} aria-label="增加一次发送"><Plus size={16}/></button>}
      </div>
    </div>
    <div className="syx-machine">
      <svg width="100%" viewBox={`0 0 ${w} 179`} height={179} role="img"
        aria-label={`待处理位 ${Number(d.pending)}，阻塞位 ${Number(d.blocked)}，处理程序${d.handling?'执行中':'空闲'}。`}>
        <defs>
          <radialGradient id={id} cx=".32" cy=".23" r=".84">
            <stop stopColor="#bbddff"/><stop offset=".25" stopColor="#419ff6"/>
            <stop offset=".9" stopColor="#0759bd"/><stop offset="1" stopColor="#193a8a"/>
          </radialGradient>
        </defs>
        <g textAnchor="middle" fill="var(--body)" fontWeight={550}>
          <text x={source} y="25">发送</text><text x={bit} y="25">待处理</text>
          <text x={gate} y="25">阻塞</text><text x={fn} y="25">处理程序</text>
        </g>
        <path d={`M${source} ${y} H${fn}`} stroke="var(--syx-wire)" strokeWidth={26} />
        <path d={`M${source} ${y} H${fn}`} stroke="var(--syx-metal)" strokeWidth={23}/>
        {[source+(bit-source)/2, bit+(gate-bit)*.55, gate+(fn-gate)*.48].map((pos,i)=>
          <path key={i} d={`M${pos-3} ${y-4} l5 4 -5 4`} fill="none" stroke="var(--edge)" strokeWidth="2"/>)}
        <g transform={`translate(${source},${y})`}>
          <circle r={r} fill="var(--paper)" stroke="var(--syx-wire)" strokeWidth={2}/>
          <path d={`M${-r*.42} 0 h${r*.8} m${-r*.28} ${-r*.28} l${r*.28} ${r*.28} l${-r*.28} ${r*.28}`}
            fill="none" stroke="var(--blue)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"/>
        </g>
        <circle cx={bit} cy={y} r={r+4} fill="var(--paper)" stroke="var(--syx-wire)" strokeWidth={2}/>
        <circle cx={bit} cy={y} r={r-2} fill="var(--syx-metal)"/>
        <g transform={`translate(${bit},${y})`}>
          <motion.circle initial={false} animate={{r:d.pending?r-2:0}}
            transition={{duration:p.reduced?0:flight*.44,delay:transfer && d.pending?flight*.66:0}}
            fill={`url(#${id})`}/>
          <text className="syx-wheel" y="1" fill={d.pending?'white':'var(--sub)'}>{Number(d.pending)}</text>
        </g>
        <g transform={`translate(${gate},${y-arm/2})`}>
          <circle cy={arm} r="5" fill="var(--edge)"/>
          <motion.g initial={false} animate={{rotate:gateClosed?0:-88}} style={{transformOrigin:'0px 0px'}}
            transition={{duration:p.reduced?0:flight*.64,delay:transfer && enter && !back?flight*.53:0}}>
            <line x1="0" y1="0" x2="0" y2={arm} stroke={led} strokeWidth="8" strokeLinecap="round"/>
          </motion.g>
          <circle r={7} fill="var(--paper)" stroke={led} strokeWidth="3"/>
        </g>
        <g transform={`translate(${fn},${y})`}>
          <circle r={r+3} fill="var(--paper)" stroke="var(--syx-wire)" strokeWidth="2"/>
          <motion.circle initial={false} animate={{pathLength:d.handled/n}} transform="rotate(-90)"
            r={r-2} strokeWidth={4} stroke="var(--green)" strokeLinecap="round" fill="none"/>
          <circle r={r-8} fill={d.handling?'var(--syx-mint)':'var(--syx-metal)'}/>
          <text className="syx-wheel" y="1" fill={d.handling?'var(--green)':'var(--body)'}>{d.handled}</text>
        </g>
        {transfer && <motion.circle key={p.index} cy={y} r={9} fill={`url(#${id})`}
          initial={{cx:back?b:a,opacity:0}} animate={{cx:back?a:b,opacity:[0,1,1,0]}}
          transition={{duration:flight,ease:[.27,.06,.35,1]}}/>}
        <g textAnchor="middle" fill="var(--sub)">
          <text x={source} y={161}>{d.sent} 次</text>
          <text x={bit} y={161} fill={d.pending?'var(--blue)':'var(--sub)'}>{d.pending?'已置位':'空'}</text>
          <text x={gate} y={161} fill={led}>{d.handling?'自动阻塞':gateClosed?'已阻塞':'可通过'}</text>
          <text x={fn} y={161} fill={d.handling?'var(--green)':'var(--sub)'}>{d.handling?'执行中':'空闲'}</text>
        </g>
      </svg>
      {p.tune && lastSend>=0 && <button type="button" className="syx-emitter" onClick={()=>p.jump(lastSend)}
        style={{left:source,top:y,width:r*2+6,height:r*2+6}} aria-label="前往下一次发送" title="前往下一次发送"/>}
    </div>
    <div className="syx-budget" aria-label="标准信号的发送次数分解">
      <span>已发送 <b>{d.sent}</b></span><i>=</i><span>合并 <b>{d.merged}</b></span>
      <i>+</i><span>待处理 <b>{Number(d.pending)}</b></span><i>+</i><span>进入 <b>{d.handled}</b></span>
    </div>
  </div>
}

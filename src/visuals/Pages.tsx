import {RangeInput} from '@/components/ui/dial'
import {useId, type CSSProperties, type PointerEvent} from 'react'
import {MotionConfig, motion} from 'motion/react'
import type {VisualProps as Props} from './types'
import './Pages.css'

type Tone='blue'|'green'|'orange'|'purple'|'quiet'
type Wire={id:number; from:number; to:number; tone:Tone}
const at=<T,>(p:Props,i=p.index)=>p.frames[i].data as T
const hex=(n:number,k=4)=>'0x'+n.toString(16).toUpperCase().padStart(k,'0')
const seq=(n:number)=>Array.from({length:n},(_,i)=>i)
const center=(i:number,n:number)=>(i+.5)/n
const pct=(n:number)=>100*n+'%'

function Dial({p,name,label,min=0,max}:{p:Props;name:string;label:string;min?:number;max:number}){
  return <label className="pg9-dial">
    <span>{label}</span>
    {p.tune&&<RangeInput min={min} max={max} value={p.values[name]} aria-label={label}
      onChange={e=>p.tune?.({[name]:e.currentTarget.value})}/>}
    <b>{p.values[name]}</b>
  </label>
}

type Transfer={id:number;reverse?:boolean;step:number}
function Bus({lines,height=44,transfer}:{lines:Wire[];height?:number;transfer?:Transfer}){
  return <svg viewBox="0 0 1000 60" width="100%" height={height} preserveAspectRatio="none"
    className="pg9-bus" fill="none" aria-hidden="true">
    {lines.map(({id,from,to,tone})=>{
      const x=from*1000,y=to*1000
      const d=`M${x} 0 C${x} 35 ${y} 25 ${y} 60`
      const active=transfer?.id===id
      return <g key={id} data-c={tone} stroke="currentColor">
        <motion.path strokeWidth={tone==='quiet'?1.4:2.4} opacity={active?.57:1}
          vectorEffect="non-scaling-stroke" initial={{d,pathLength:0}} animate={{d,pathLength:1}}/>
        {active&&<motion.path key={transfer.step} vectorEffect="non-scaling-stroke" strokeWidth={4.5}
          strokeLinecap="round" initial={{d,pathOffset:transfer.reverse?.84:0,pathLength:.16}}
          animate={{d,pathOffset:transfer.reverse?0:.84,pathLength:.16,opacity:[0,1,1,0]}}/>}
      </g>
    })}
  </svg>
}

function BytePlane({value,rowOnly=false,select}:{value?:number;rowOnly?:boolean;select?:(v:number)=>void}){
  const dots=useId().replace(/:/g,'')
  const target=value??0,x=(target%16)*16,y=Math.floor(target/16)*16
  const move=(e:PointerEvent<SVGSVGElement>)=>{
    if(!select||!e.isPrimary)return
    const r=e.currentTarget.getBoundingClientRect()
    const cell=(n:number)=>Math.min(15,Math.max(0,Math.floor(n*16)))
    const pos=cell((e.clientX-r.left)/r.width)+cell((e.clientY-r.top)/r.height)*16
    if(pos!==value)select(pos)
  }
  return <svg viewBox="0 0 256 256" width="100%" className="pg9-plane" aria-hidden="true"
    data-pan={select?'true':undefined} onPointerDown={e=>{
      if(select&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);move(e)}
    }} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)}}>
    <defs>
      <pattern id={dots} width="16" height="16" patternUnits="userSpaceOnUse">
        <rect x="1.1" y="1.1" width="13.8" height="13.8" rx="3.2" fill="var(--pg9-tile)"/>
      </pattern>
    </defs>
    <rect width="256" height="256" fill={`url(#${dots})`}/>
    {value!=null&&<g fill="currentColor">
      <motion.rect width={256} height={16} rx={3} opacity={.23} initial={false} animate={{y}}/>
      {!rowOnly&&<>
        <motion.rect width={16} height={256} rx={3} opacity={.23} initial={false} animate={{x}}/>
        <motion.rect width={16} height={16} rx={4} initial={false} animate={{x,y}}/>
        <motion.circle r={3.25} fill="var(--paper)" initial={false} animate={{cx:x+8,cy:y+8}}/>
      </>}
    </g>}
  </svg>
}

type Read={pa:number|null;byte:number|null}
function Address(p:Props){
  const n=+p.values.address,virtual=p.values.mode==='虚拟寻址'
  const {pa,byte}=at<Read>(p)
  // Step one identifies the destination row. The next frame supplies its numeric address.
  const row=p.index>0?at<Read>(p,2).pa!:undefined
  const first=Math.floor(n/16),target=Math.floor((row??0)/16)
  const y=center(first,16)*256,z=center(target,16)*256
  const d=`M0 ${y} C42 ${y} 58 ${z} 100 ${z}`
  return <div className="pg9-address">
    <div className="pg9-h">
      <Dial p={p} label="CPU 地址" name="address" max={255}/>
      <span>{p.tune?'拖动左图选字节':'每格 1 B'}</span>
    </div>
    <div className="pg9-pair">
      <div data-c="blue">
        <strong>CPU · {hex(n,2)}</strong>
        <BytePlane value={n} select={p.tune?value=>p.tune!({address:String(value)}):undefined}/>
        <span>行 {first} · 列 {n%16}</span>
      </div>
      <div data-c="purple">
        <strong>{virtual?'MMU':'直通'}</strong>
        <svg width="100%" height="100%" viewBox="0 0 100 256" preserveAspectRatio="none" fill="none" aria-hidden="true">
          <path d={`M0 ${y} H100`} stroke="var(--edge)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>
          {row!=null&&<motion.path stroke="currentColor" strokeWidth={2.8} vectorEffect="non-scaling-stroke"
            initial={p.reduced?false:{d,opacity:.3}} animate={{d,opacity:1}}/>}
        </svg>
        <span>{row==null?'…':virtual?first+'→'+target:'='}</span>
      </div>
      <div data-c="green">
        <strong>PA · {pa==null?'—':hex(pa,2)}</strong>
        <BytePlane value={row} rowOnly={pa==null}/>
        <span>{row==null?'等待寻址':`行 ${target} · 列 ${pa==null?'—':pa%16}`}</span>
      </div>
    </div>
    <div className="pg9-foot"><span>物理地址 <b>{pa??'—'}</b></span>
      <span data-c="green">返回 1 B <b>{byte==null?'—':hex(byte,2)+' · '+byte}</b></span></div>
  </div>
}

type Capacity={virtual:number;physical:number;resident:number;absent:number}
function Space(p:Props){
  const {virtual,physical,resident,absent}=at<Capacity>(p)
  const n=+p.values.pages,width=parseInt(p.values.mode),done=p.index>=3
  return <div>
    <div className="pg9-h"><Dial p={p} name="pages" label="已分配页数" min={1} max={12}/>
      <span>1 页 = 16 B</span></div>
    {[virtual,physical].map((capacity,i)=>{
      const reveal=p.index>i
      return <div className="pg9-scale" key={i} data-c={i?'purple':'blue'}>
        <div className="pg9-h"><b>{i?'物理':'虚拟'} · {width-2*i} 位</b>
          <span>{reveal?`${capacity} B · ${capacity/16} ${i?'个页框':'页'}`:'待计算'}</span></div>
        <div className="pg9-ruler">
          <motion.div initial={false} animate={{width:reveal?pct(capacity/virtual):'0%'}}/>
          <i/>
        </div>
      </div>
    })}
    <div className="pg9-h pg9-split"><span>{p.index>0?`每大格 ${virtual/256} 页`:'两条刻度相同'}</span>
      <span>{p.tune?'点选下方页数':'已分配区域'}</span></div>
    <div className="pg9-demand">
      {seq(12).map(i=><button type="button" key={i} className="pg9-leaf" disabled={!p.tune}
        aria-label={`分配 ${i+1} 页`} aria-pressed={i+1===n} data-active={i+1===n||undefined}
        onClick={()=>p.tune?.({pages:String(i+1)})}
        data-c={i>=n?'quiet':!done?'blue':i<resident?'green':'orange'}>{i+1}</button>)}
    </div>
    <div className="pg9-foot">
      <span data-c="green">最多驻留 <b>{done?resident:'—'}</b> 页</span>
      <span data-c="orange">未驻留 <b>{done?absent:'—'}</b> 页</span>
    </div>
  </div>
}

type Memory={memory:number[];lru:number[];dirty:number[];faults:number;writes:number;evicted:number;hits:number}
function Lru(p:Props){
  const d=at<Memory>(p),prev=at<Memory>(p,Math.max(0,p.index-1))
  const {memory,lru,dirty,hits,writes,faults,evicted}=d
  const n=memory.length,current=lru.at(-1),pos=current==null?-1:memory.indexOf(current)
  const refs=p.fig.kind==='trace'?p.fig.rows[0].cells:[]
  const outcome=pos<0?'待访问':hits>prev.hits?'命中':'缺页'
  const tone=outcome==='命中'?'green':'blue'
  return <div>
    <div className="pg9-h">
      <span>{p.tune?'点选请求回放':'访问顺序'}</span>
      <div className="pg9-slots">页框 {p.tune?[2,3,4].map(k=><button type="button" key={k}
        onClick={()=>p.tune?.({slots:String(k)})} aria-pressed={n===k} aria-label={k+' 个页框'}>{k}</button>):n}</div>
    </div>
    <div className="pg9-lane">{refs.map((r,i)=><button type="button" key={i} disabled={!p.tune}
      aria-label={`第 ${i+1} 次请求，${r}`} aria-current={p.index===i+1?'step':undefined}
      className="pg9-leaf" data-active={p.index===i+1||undefined}
      data-c={p.index===i+1?tone:p.index>i?'blue':'quiet'} onClick={()=>p.jump(i+1)}>{r}</button>)}</div>
    <Bus height={35} transfer={p.reduced?undefined:{id:1,step:p.index}}
      lines={pos<0?[]:[{id:1,from:center(p.index-1,6),to:center(pos,n),tone}]}/>
    <div className="pg9-lane">
      {memory.map((v,i)=><div key={i} data-c={v<0?'quiet':i===pos?tone:'purple'}
        data-active={i===pos||undefined} className="pg9-leaf pg9-frame">
        <small>页框 {i}</small>
        <motion.strong key={v} initial={{y:-7,opacity:0}} animate={{y:0,opacity:1}}>
          {v<0?'空':'V'+v+(dirty.includes(v)?'*':'')}
        </motion.strong>
      </div>)}
    </div>
    <Bus lines={lru.map((v,i)=>({id:v,from:center(memory.indexOf(v),n),to:center(i,n),tone:v===current?tone:'quiet'}))}/>
    <div className="pg9-ranks">
      {seq(n).map(i=><i key={i}/>)}
      {lru.map((v,i)=><motion.b key={v} data-c={v===current?tone:'purple'}
        initial={{opacity:0,left:pct(i/n)}} animate={{opacity:1,left:pct(i/n)}} style={{width:pct(1/n)}}>
        V{v}
      </motion.b>)}
    </div>
    <div className="pg9-h pg9-lru"><span>最久未用</span><i/>
      {!!dirty.length&&<span data-c="orange">* 已修改</span>}<span>最近访问</span></div>
    <div className="pg9-foot">
      <span data-c={p.index?tone:'quiet'}>{outcome}{evicted>=0?' · 换出 V'+evicted:''}{writes>prev.writes?' 并写回':''}</span>
      <span>命中 <b>{hits}</b>　缺页 <b>{faults}</b>　写回 <b>{writes}</b></span>
    </div>
  </div>
}

type Shared={va:number;pa:number;pb:number;av:number;bv:number}
function Process(p:Props){
  const {va,pa,pb,av,bv}=at<Shared>(p)
  const a=p.index>=1,b=p.index>=3,common=b&&pa===pb
  const offset=+p.values.offset
  const lines:Wire[]=[]
  if(a)lines.push({id:0,from:.25,to:common?.5:.25,tone:'blue'})
  if(b)lines.push({id:1,from:.75,to:common?.5:.75,tone:'purple'})
  return <div>
    <div className="pg9-tools">
      <Dial p={p} name="offset" label="页内偏移" max={63}/>
      <Dial p={p} name="value" label="A 写入" max={255}/>
    </div>
    <div className="pg9-lane">
      {['A','B'].map((name,i)=><button type="button" className="pg9-leaf pg9-process" key={name}
        data-c={i?'purple':'blue'} data-active={(i?b:!b)||undefined} disabled={!p.tune}
        aria-label={i?'跳至 B 读取':'跳至 A 写入'} onClick={()=>p.jump(i?4:2)}>
        <b>进程 {name} · V3</b>
        <span>VA {va}</span>
        <small>{i?`读取 ${p.index>=4?bv:'—'}`:`写入 ${p.index>=2?av:'—'}`}</small>
      </button>)}
    </div>
    <Bus height={51} lines={lines} transfer={p.reduced?undefined:{id:b?1:0,step:p.index,reverse:p.index===4}}/>
    <div className="pg9-store">
      {(common?[pa]:[pa,pb]).map((addr,i)=>{
        const ready=i?b:a,shown=i?p.index>=4:a
        return <motion.div key={i} className="pg9-leaf pg9-ram"
          initial={false} animate={{left:common?'25%':pct(i/2)}}
          data-active={ready||undefined} data-c={!ready?'quiet':common?'green':i?'purple':'blue'}>
          <div className="pg9-h">
            <b>{ready?'P'+Math.floor(addr/64):'页框'}</b>
            <span>PA {ready?addr:'—'}</span>
          </div>
          <div className="pg9-pagebar">{ready&&<motion.i initial={false}
            animate={{left:pct(center(offset,64))}}/>}</div>
          <span>值 <b>{shown?i?bv:av:'—'}</b></span>
        </motion.div>
      })}
    </div>
    <div className="pg9-foot"><span>64 B / 页</span>
      <span data-c={b?'green':'quiet'}>{b?(common?'两个进程共用 P'+Math.floor(pa/64):`两处相距 ${Math.abs(pb-pa)} B`):p.tune?'点击进程查看读写':'等待另一次翻译'}</span>
    </div>
  </div>
}

type Walk={va:number;indices:number[];entries:number[];valid:boolean;pa:number|null;phase:string}
function Tables(p:Props){
  const {va,indices,entries,valid,pa,phase}=at<Walk>(p)
  const offset=+p.values.offset,level=Math.min(p.index,4)-1
  const rows=p.fig.kind==='table'?p.fig.data:[]
  const fault=level===3&&!valid
  const stage=phase==='region'?p.values.mode==='文件缺页'?'查文件页':'准备零页':phase==='fill'?'更新映射':fault?'未驻留':phase==='pa'?'物理地址':'表项地址'
  const formula=pa!=null?hex(pa-offset)+' + '+hex(offset,3)+' = '+hex(pa):
    level<0?'每级 512 项 · 每项 8 B':
    `${rows[level][2]} + ${indices[level]} × 8 = ${hex(entries[level])}`
  return <div>
    <div className="pg9-h">
      <b>VA {hex(va,12)}</b>
      <span>{p.tune?'点击地址段查表':'4 KiB 页'}</span>
    </div>
    <div className="pg9-field">
      {[...indices,offset].map((v,i)=><button key={i} className="pg9-leaf" type="button"
        aria-label={i===4?'12 位页内偏移 '+v:'L'+(4-i)+' 的 9 位索引 '+v} disabled={!p.tune}
        data-c={i===4?'green':i===level&&fault?'orange':i<level?'purple':'blue'}
        data-active={i===(pa==null?level:4)||undefined}
        onClick={()=>p.jump(i===4?p.frames.length-1:i+1)}>
        <small>{i===4?'偏移':'L'+(4-i)}<span> · {i===4?12:9} 位</span></small>
        <b>{v}</b>
      </button>)}
    </div>
    <div className="pg9-walk">
      <div className="pg9-line">
        <span>层</span><span>基址</span><span>索引位置</span><span>指向</span>
      </div>
      {rows.map(([layer,,base,,destination],i)=>{
        const seen=level>=i,active=level===i
        return <button type="button" key={layer} className="pg9-line" disabled={!p.tune}
          onClick={()=>p.jump(i+1)} aria-label={`查看 ${layer} 的第 ${indices[i]} 项`}
          data-c={active?fault?'orange':'blue':seen?'purple':'quiet'}
          aria-current={active?'step':undefined}>
          <b>{layer}</b><b>{seen?base:'—'}</b>
          <div className="pg9-pagebar">
            <motion.i initial={false} animate={{left:pct(center(indices[i],512)),opacity:seen?1:0}}/>
          </div>
          <b>{seen?destination:'—'}</b>
        </button>
      })}
    </div>
    <div className="pg9-foot" data-c={fault?'orange':pa!=null?'green':'blue'}>
      <span>{stage}</span><b>{formula}</b>
    </div>
    <div className="pg9-tools">
      <Dial p={p} name="index" label="L1 索引" max={511}/>
      <Dial p={p} name="offset" label="页内偏移" max={4095}/>
    </div>
  </div>
}

type Family={parent:number[];child:number[];physical:number[];mapped:number;pv:number;cv:number|null}
function Copy(p:Props){
  const {parent,child,mapped,physical,pv,cv}=at<Family>(p)
  const page=+p.values.page,live=child.length>0
  const target=child[page]
  const reading=p.index===4,writing=p.index===3
  const wires=(pages:number[],kid=false)=>pages.map((addr,i):Wire=>{
    const v=center(i,4),x=center(addr,mapped)
    return {id:i,from:kid?x:v,to:kid?v:x,tone:i===page?kid?'purple':'blue':'quiet'}
  })
  function ports(kid=false){
    const pages=kid?child:parent
    return <div className="pg9-lane">
      {parent.map((_,i)=><button type="button" key={i} disabled={!p.tune||!pages.length}
        className="pg9-leaf pg9-port" data-c={pages.length?kid?'purple':'blue':'quiet'}
        data-active={pages.length>0&&i===page||undefined} aria-pressed={pages.length>0&&i===page}
        aria-label={`${kid?'子':'父'}进程的虚拟页 ${i}，设为子进程写入页`}
        onClick={()=>p.tune?.({page:String(i)})}>
        {pages.length?(kid?'子':'父')+' V'+i:'—'}
        {i===page&&(kid?writing:reading)&&<span className="pg9-op">{kid?'写':'读'}</span>}
      </button>)}
    </div>
  }
  return <div>
    <div className="pg9-h">
      <span>{reading?'父进程读 V'+page:writing?'子进程写 V'+page:p.tune?'点选要改写的页':'改写 V'+page}</span>
      <Dial p={p} name="value" label="写入值" max={255}/>
    </div>
    {ports()}
    <Bus lines={wires(parent)} transfer={!p.reduced&&reading?{id:page,step:p.index,reverse:true}:undefined}/>
    <div className="pg9-physical">
      {physical.slice(0,mapped).map((value,i)=>{
        const selected=parent[page]===i||target===i
        const color=!selected?'quiet':i===target&&i===parent[page]?'green':i===target?'purple':'blue'
        return <motion.div key={i} className="pg9-leaf pg9-frame" data-c={color} data-active={selected||undefined}
          initial={i===4?{left:pct(page/4),width:'25%',opacity:0}:false}
          animate={{left:pct(i/mapped),width:pct(1/mapped),opacity:1}}>
          <small>P{i}</small>
          <motion.strong key={value} initial={{y:7,opacity:0}} animate={{y:0,opacity:1}}>{value}</motion.strong>
        </motion.div>
      })}
    </div>
    <div className="pg9-child">
      <Bus lines={wires(child,true)} transfer={!p.reduced&&writing?{id:page,step:p.index,reverse:true}:undefined}/>
      {!live&&<span>{p.index?'子进程已解除映射':'尚未 fork'}</span>}
    </div>
    {ports(true)}
    <div className="pg9-foot">
      <span data-c="blue">父 V{page} · <b>{pv}</b></span>
      <span><b>{mapped}</b> 个页框</span>
      <span data-c="purple">子 V{page} · <b>{cv??'—'}</b></span>
    </div>
  </div>
}

const views:Record<string,(p:Props)=>React.JSX.Element>={
  '9.1':Address,'9.2':Space,'9.3':Lru,'9.4':Process,'9.7':Tables,'9.8':Copy,
}
export default function Pages(p:Props){
  const View=views[p.id]
  if(!View||!p.frames[p.index]?.data)return <>{p.fallback}</>
  const seconds=p.reduced?0:.38/Math.sqrt(p.speed)
  return <div className="pg9" data-still={p.reduced||undefined} style={{'--pg9-time':seconds+'s'} as CSSProperties}>
    <MotionConfig reducedMotion={p.reduced?'always':'never'} transition={{duration:seconds,ease:[.24,.78,.22,1]}}>
      <View {...p}/>
    </MotionConfig>
  </div>
}

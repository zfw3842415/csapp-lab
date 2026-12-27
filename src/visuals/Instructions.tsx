import {RangeInput} from '@/components/ui/dial'
import { useState, type CSSProperties, type ReactNode } from 'react'
import type { VisualProps } from './types'
import './Instructions.css'

const seq = (n:number) => Array.from({length:n}, (_,i)=>i)
const pct = (x:number) => x*100+'%'
const style = (vars:Record<string,string|number>) => vars as CSSProperties
const binary = (n:number,bits:number) => n.toString(2).padStart(bits,'0')
const current = (p:VisualProps) => p.frames[p.index].data
function NumberText({v}:{v:string|number}) {
  return <b className="ix3-pop" key={v}>{v}</b>
}

function Carry({p,v,hot}:{p:VisualProps;v:string;hot:boolean}) {
  const end=p.frames.length-1
  return <button type="button" className="ix3-cf" disabled={!p.tune}
    aria-label={'CF '+v+(!p.tune?'':p.index===end?'，回看输入':'，跳到最后一步查看 CF')} data-hot={hot||undefined}
    onClick={()=>p.jump(p.index===end?0:end)}>
    CF <NumberText v={v}/>
  </button>
}

function Slide({p,name,label,min,max,children}:{
  p:VisualProps; name:string; label:string; min:number; max:number; children?:ReactNode
}) {
  const v=p.values[name]
  return <div className="ix3-slide">
    <label>{label}<b>{v}</b>
      {p.tune && <RangeInput min={min} max={max} value={v} aria-label={label}
        onChange={e=>p.tune?.({[name]:e.target.value})}/>}
    </label>{children}
  </div>
}

// One horizontal unit per calendar year. Each word occupies 16 bit positions.
const cpus = [[1978,'8086',16], [1985,'i386',32], [2003,'Opteron',64]] as const
function History(p:VisualProps) {
  const {index:i,values:v,tune}=p
  if(p.fig.kind!=='trace') return <>{p.fallback}</>
  const [raw,reg,delta,flag]=p.fig.rows
  const width=parseInt(v.mode), first=4-width/16
  const year=cpus.find(cpu=>cpu[2]===width)![0]
  const words=(name:string,cells:string[],kind:string)=>
    <div className={'ix3-word '+kind}>
      <span>{name}</span>
      {seq(4).map(j=><code key={j} data-off={j<first||undefined}>
        <NumberText v={cells[j+cells.length-4]??(kind==='ix3-raw'?'0000':'')}/>
      </code>)}
    </div>
  return <div>
    <div className="ix3-years" role="group" aria-label="处理器面世年份和运算宽度">
      <div className="ix3-track" aria-hidden="true">
        {seq(26).map(j=><i key={j} style={{left:pct(j/25)}}/>)}
        <b style={{width:pct((year-1978)/25)}}/><em style={{left:pct((year-1978)/25)}}/>
      </div>
      {cpus.map(([y,name,w])=><button type="button" key={y} style={{left:pct((y-1978)/25)}}
        aria-pressed={y===year} disabled={!tune} onClick={()=>tune?.({mode:w+' 位'})}>
        <b>{y}</b><span>{name}</span><small>{w} 位</small>
      </button>)}
    </div>
    <div className="ix3-caption">
      <span>初值 <code>2<sup>{v.ones}</sup> − 1</code></span>
      <span>十六进制 · 每组 16 位</span>
    </div>
    {words('原数',raw.cells,'ix3-raw')}
    <div className="ix3-rack">
      <div className="ix3-span" aria-hidden="true" style={{width:pct(width/64)}}/>
      {words(reg.label,reg.cells,'ix3-reg')}
    </div>
    <div className="ix3-flow" aria-hidden="true">
      <div className="ix3-carry-out" data-active={i===3&&flag.cells[0]==='1'||undefined}
        style={{width:'calc('+pct(first/4)+' + 9px)'}}/>
    </div>
    <div className="ix3-caption">
      <Carry p={p} v={flag.cells[0]} hot={i===3&&flag.cells[0]==='1'}/>
      <span>{i===3?'写回 '+reg.label:i===2?'加数已对齐':i===1?'已装入 '+reg.label:'选择年份切换宽度'}</span>
      <code className="ix3-add">+ <NumberText v={i>=2?'0x'+delta.cells[0]:'…'}/></code>
    </div>
    <div className="ix3-pair">
      <Slide p={p} name="ones" label="连续的 1" min={1} max={64}/>
      <Slide p={p} name="delta" label="加数" min={1} max={31}/>
    </div>
  </div>
}

function ToggleBits({p,count,selected=-1}:{p:VisualProps;count:8|16;selected?:number}) {
  const x=Number(p.values.x), bits=binary(x&((1<<count)-1),count)
  function flip(bit:number) {
    const changed=x^(1<<bit)
    p.tune?.({x:String(count===8?(changed<<24)>>24:changed)})
  }
  return <div className="ix3-bits" data-count={count} role="group" aria-label={count===8?'起始字节':'源常量的二进制表示'}>
    {seq(count).map(j=>{
      const bit=count-1-j
      return <button key={bit} type="button" disabled={!p.tune} aria-label={'第 '+bit+' 位，权重 '+(count===8&&bit===7?'−128':2**bit)}
        aria-pressed={bits[j]==='1'} data-flag={selected===j||undefined} onClick={()=>flip(bit)}>
        <small>{bit}</small><b>{bits[j]}</b>
      </button>
    })}
  </div>
}

function Encoding(p:VisualProps) {
  const [pick,setPick]=useState(1)
  if(p.fig.kind!=='trace') return <>{p.fallback}</>
  const {index:i,values:v}=p
  const [,code,folded,ret]=p.fig.rows
  const byte=code.cells[pick], imm=pick>0&&pick<5
  const bits=(j:number)=>(j*8-1)+'–'+((j-1)*8)
  const inspect=(j:number)=>{
    p.pause()
    setPick(j)
    const target=(j===0||j===5)?2:3
    if(p.tune&&i<target) p.jump(target)
  }
  const expr=v.mode==='相反数'?'−'+v.x:v.mode==='加一'?v.x+' + 1':v.x
  const detail=imm?'位 '+bits(pick)+' → 偏移 +'+pick:pick===0?'操作码 · movl 到 %eax':'操作码 · ret'
  const wire=(j:number)=>{
    const from=550-100*j, to=50+100*j
    return 'M'+from+' 0 C'+from+' 35 '+to+' 33 '+to+' 68'
  }
  return <div>
    <div className="ix3-caption">
      <code>return {expr};</code>
      <span>{p.tune?'点按位修改常量':'源常量'} · <code>{v.x}</code></span>
    </div>
    <ToggleBits p={p} count={16}/>
    <div className="ix3-caption ix3-fold">
      <code>movl $<NumberText v={folded.cells[0]}/>, %eax</code>
      <span>返回值 <NumberText v={ret.cells[0]}/></span>
    </div>
    <div className="ix3-disasm" data-filled={i>=3||undefined}>
      <div className="ix3-six ix3-order">
        <span>高位</span>
        {[4,3,2,1].map(j=><button key={j} type="button" aria-pressed={pick===j}
          aria-label={'立即数第 '+bits(j)+' 位'} onClick={()=>inspect(j)}>
          <small>{bits(j)}</small><b>{code.cells[j]}</b>
        </button>)}
        <span>低位</span>
      </div>
      <svg className="ix3-wires" viewBox="0 0 600 68" preserveAspectRatio="none" aria-hidden="true">
        {[1,2,3,4].map(j=><path key={j} d={wire(j)} pathLength={1}/>)}
        {imm&&<g key={pick+'-'+(i>=3)}>
          <path d={wire(pick)} className="ix3-under"/>
          <path d={wire(pick)} className="ix3-path" pathLength={1}/>
        </g>}
      </svg>
      <div className="ix3-six ix3-mem">
        {code.cells.map((b,j)=><button type="button" key={j}
          aria-label={'偏移 +'+j+(b==='·'?'，尚未编码':'，字节 '+b)}
          aria-pressed={pick===j} onClick={()=>inspect(j)}>
          <b><NumberText v={b}/></b><small>+{j}</small>
        </button>)}
      </div>
      <div className="ix3-six ix3-brace"><span>movl · 5 B</span><span>ret</span></div>
    </div>
    <div className="ix3-tip" role="status">{i<2&&p.tune?'点选字节，查看它在指令中的位置':detail}
      {byte!=='·' && <code>0x{byte} · {binary(parseInt(byte,16),8)}</code>}
    </div>
  </div>
}

function Shifter(p:VisualProps) {
  if(p.fig.kind!=='trace') return <>{p.fallback}</>
  const {index:i,values:v}=p
  const left=v.mode==='左移', sar=v.mode==='算术右移'
  const k=+v.k, slide=left?-k:k, finalSrc=left?k-1:8-k
  const [input,dropped,out,cf]=p.fig.rows
  const dest=out.cells.join(''), src=input.cells.join('')
  const x=(j:number)=>50+100*j
  const hole=(j:number)=>j-slide<0||j-slide>7
  const gone=(j:number)=>j+slide<0||j+slide>7
  const srcCell=(j:number)=>i===0?'':gone(j)?'out':'kept'
  return <div>
    <div className="ix3-caption">
      <code>{p.fig.caption}</code>
      <span>{p.tune?'点按位切换':'输入'} · <code>{v.x}</code></span>
    </div>
    <div className="ix3-shift">
      <ToggleBits p={p} count={8} selected={i===4?finalSrc:-1}/>
      <svg className="ix3-router" viewBox="0 0 800 92" aria-hidden="true" preserveAspectRatio="none">
        {seq(8).map(j=><path key={j} data-state={srcCell(j)} d={gone(j)?
          'M'+x(j)+' 1 v29':'M'+x(j)+' 1 C'+x(j)+' 42 '+x(j+slide)+' 50 '+x(j+slide)+' 91'}/>)}
        {i>=2&&seq(8).filter(hole).map(j=><path key={'f'+j} className="ix3-insert" data-new={i>=3||undefined}
          d={sar?'M50 1 C50 48 '+x(j)+' 55 '+x(j)+' 91':'M'+x(j)+' 62 v29'}/>)}
      </svg>
      <div className="ix3-movers" aria-hidden="true">
        {seq(8).map(j=><b key={j} data-state={srcCell(j)}
          style={{left:pct(j/8),transform:i>0&&gone(j)?'translateY(33px)':i>=2?'translate('+slide*100+'%, var(--ix3-hop))':'none',
            opacity:i>0&&(gone(j)||i>=2)?1:0}}><NumberText v={src[j]}/></b>)}
      </div>
      <div className="ix3-byte" role="img" aria-label={'结果位 '+dest}>
        {seq(8).map(j=><b key={j} data-fill={i>=2&&hole(j)||undefined}>
          {i<2||hole(j)?<NumberText v={dest[j]}/>:null}
        </b>)}
      </div>
    </div>
    <div className="ix3-caption ix3-status">
      <span>移出 <code>{dropped.cells[0]}</code></span>
      <Carry p={p} v={cf.cells[0]} hot={i===4}/>
      {i===4?<span>补码 <NumberText v={Number(current(p)?.signed)}/> · 无符号 <NumberText v={Number(current(p)?.unsigned)}/></span>
        :<span>{sar?'复制符号位':'补零'}</span>}
    </div>
    <Slide p={p} name="k" label="移动位数" min={1} max={7}>
      <code>{left?'←':'→'} {k} 位</code>
    </Slide>
  </div>
}

// When one unit spans billions of representable values, zoom to the two
// intervals around the exact sum. Otherwise retain the true distance to x.
function Rounding(p:VisualProps) {
  const {values:v,index:i}=p
  const single=v.mode==='单精度', suf=single?'ss':'sd'
  const {gapExponent:g,exact,stored}=p.frames[3].data as {gapExponent:number;exact:string;stored:string}
  const close=g<=0, ideal=close ? .5 : 2**(-g)
  const middle=single?24:53
  const labels=g<0?['x+1−Δ','x+1','x+1+Δ']:g===0?['x','x + 1','x + 2']:['x','中点','x + Δ']
  const landed=stored===exact
  const readouts=[i>=2?exact:'·', i>=3?stored:'·', i===4?Number(current(p)?.diff):'?']
  const hint=i<1?'比较 x 附近的间距':close?'放大精确和周围的两个间隔':g===1?'精确和在两个可表示数正中':'左端到右端恰好相差一个间隔'
  return <div>
    <div className="ix3-caption">
      <code>x = 2<sup>{v.e}</sup> = <NumberText v={String(BigInt(exact)-1n)}/></code>
      <span>{v.mode} · {middle} 位有效精度</span>
    </div>
    <Slide p={p} name="e" label="指数" min={20} max={55}>
      {p.tune&&<button type="button" className="ix3-tie" onClick={()=>p.tune?.({e:String(middle)})}>定位中点</button>}
    </Slide>
    <div className="ix3-caption ix3-gap">
      <span>向上间隔 <code>Δ = {i>0?<span>2<sup>{g}</sup></span>:'?'}</code></span>
      <span>{hint}</span>
    </div>
    <div className="ix3-scale" data-faint={i===0||undefined}>
      <div className="ix3-line" aria-hidden="true">
        {seq(3).map(j=><i key={j} style={{left:pct(j/2)}} data-hollow={!close&&j===1||undefined}/>)}
        <b className="ix3-exact" style={{left:pct(ideal),opacity:i>=2?1:0}}/>
        <b className="ix3-rounded" style={{left:pct(i>=3&&!landed?0:ideal),opacity:i>=3?1:0}}/>
      </div>
      <div className="ix3-legend">{labels.map((s,j)=><code key={j}>{s}</code>)}</div>
    </div>
    <div className="ix3-math">
      {['精确和','vadd'+suf,'vsub'+suf].map((name,j)=>
        <button key={name} type="button" onClick={()=>p.jump(j+2)} disabled={!p.tune}
          aria-current={i===j+2?'step':undefined}>
          <span>{name}</span>
          <code>{j===2?'(x + 1) − x = ':''}
            <NumberText v={readouts[j]}/>
          </code>
        </button>
      )}
    </div>
  </div>
}

const views:Record<string,(p:VisualProps)=>ReactNode> = {
  '3.1':History, '3.2':Encoding, '3.5':Shifter, '3.11':Rounding,
}
export default function Instructions(p:VisualProps) {
  const View=views[p.id]
  if(!View) return <>{p.fallback}</>
  return <div className="ix3" data-still={p.reduced||undefined} style={style({'--ix3-ms':540/p.speed+'ms'})}>
    <View key={p.id} {...p}/>
  </div>
}

import {useMemo, useState, type CSSProperties} from 'react'
import {Binary, FileCode2, FileText, GripVertical, Minus, PackageCheck, PackageX, Plus, ScrollText} from 'lucide-react'
import {demos} from '../lab/c1'
import type {Frame} from '../lab/model'
import type {VisualProps as Props} from './types'
import './Tour.css'

const css = (v:Record<string, string | number>) => v as CSSProperties
const data = <T,>(p:Props) => p.frames[p.index].data as T

function Dial({p, field, label, min, max, reveal}:{
  p:Props; field:string; label:string; min:number; max:number; reveal?:number
}) {
  const n = +p.values[field]
  return <label className="t1-dial" data-pan="">
    <span>{label}</span>
    <input type="range" min={min} max={max} value={n} aria-label={label} disabled={!p.tune}
      onPointerDown={p.pause} onChange={e=>{
        p.tune?.({[field]:e.currentTarget.value})
        if (reveal !== undefined && reveal !== p.index) p.jump(reveal)
      }}/>
    <output>{n}</output>
  </label>
}

type Artifact = {product:string; call:string[]; argument:string[]; bound:boolean; displacement:number|null}
function Build(p:Props) {
  const [picked, pick] = useState(6)
  const i = p.index, d = data<Artifact>(p)
  const {mode, arg, target} = p.values
  const link = mode === '完整链接', stop = mode === '只生成 .o'
  const labels = ['源码','预处理','编译','汇编',stop?'停止':'链接']
  const icons = [FileCode2, FileText, ScrollText, Binary, stop ? Binary : link ? PackageCheck : PackageX]
  const files = ['main.c','main.i','main.s','main.o',stop ? 'main.o' : link ? 'app' : '失败']
  const codes = i === 0
    ? [<>#define LEVEL <b>{arg}</b></>, <>int adjust(int);</>, <>return adjust(<b>LEVEL</b>);</>]
    : i === 1
      ? [<>int adjust(int);</>, <>return adjust(<b>{arg}</b>);</>]
      : [<>movl <b>{'$'+arg}</b>, %edi</>, <>call <b>adjust</b></>]
  const probe = picked === 0 ? 'BF · 把四字节立即数装入 %edi'
    : picked < 5 ? '参数 · 低字节在前，数值为 ' + arg
    : picked === 5 ? 'E8 · 相对调用，随后四字节存位移'
    : d.bound ? target + ' − 105 = ' + d.displacement + ' · 低字节在前'
    : i === 4 && !stop ? '链接失败 · 找不到 adjust 的定义'
    : '位移待填 · 重定位记录指向 adjust'
  return <div className="t1-files">
    <div className="t1-steps" style={css({'--t1-step':i})}>
      <div aria-hidden="true"><i/></div>
      {icons.map((Icon,j)=><button key={j} type="button" aria-current={i===j?'step':undefined}
        data-past={j<i||undefined} data-error={j===4 && !link && !stop||undefined}
        disabled={!p.tune} onClick={()=>p.jump(j)}>
        <span><Icon size={19}/></span>
        <b>{labels[j]}</b><code>{files[j]}</code>
      </button>)}
    </div>
    <div className="t1-paper">
      <div className="t1-header"><strong>{d.product}</strong><span>{['C 源码节选','预处理结果节选','x86-64 汇编节选','目标文件 · 十六进制',d.bound?'重定位完成':stop?'保留目标文件':'符号未解析'][i]}</span></div>
      {i < 3 ? <div key={i} className="t1-source">
        {codes.map((line,j)=><code key={j}><span>0{j+1}</span>{line}</code>)}
      </div> : <div className="t1-object">
        {[d.argument,d.call].map((bytes,r)=><div key={r}>
          <span>{r ? '调用':'传参'}</span>
          {bytes.map((b,j)=>{
            const id = r*5+j
            return <button type="button" key={j} className={r&&j?'t1-reloc':''}
              data-bound={d.bound||undefined} disabled={!p.tune}
              aria-label={`${r?'调用':'传参'}第 ${j+1} 字节，${b}`}
              aria-pressed={picked===id} onClick={()=>{p.pause();pick(id)}}>
              <span key={b}>{b}</span>
            </button>
          })}
        </div>)}
        <p key={probe}>{probe}</p>
      </div>}
    </div>
    {link && i>=3 ? <Dial p={p} field="target" label="函数入口地址" min={110} max={360} reveal={4}/>
      : <Dial p={p} field="arg" label="宏 LEVEL" min={0} max={255}/>}
  </div>
}

type Round = {sum:number; cost:number; adds:number; muls:number}
const round = (frames:Frame[],i:number) => frames[i].data as Round
const modes = ['逐项乘','求和后乘']
function Arithmetic(p:Props) {
  const {values:v,index:i,frames} = p
  const n = +v.n, before = v.mode === modes[0]
  const other = useMemo(()=>demos['1.3'].build({...v,mode:modes[before?1:0]}),[v,before])
  const runs = before ? [frames,other] : [other,frames]
  const maxCost = round(runs[0],n+1).cost
  const now = round(frames,i), prev = round(frames,Math.max(i-1,0))
  const term = i===0 ? '累加器' : i>n ? (before ? '乘积之和' : `${prev.sum} × ${v.factor}`)
    : `${prev.sum} + ${i}${before ? ' × '+v.factor : ''}`
  function resize(delta:number) {
    if (i>n+delta+1) p.jump(n+delta+1)
    p.tune?.({n:String(n+delta)})
  }
  return <div className="t1-arithmetic">
    <div className="t1-array">
      <button type="button" disabled={!p.tune||n<=2} onClick={()=>resize(-1)} aria-label="减少一个元素"><Minus size={16}/></button>
      {Array.from({length:n},(_,j)=><button key={j} type="button" aria-label={`处理第 ${j+1} 项`}
        onClick={()=>p.jump(j+1)} disabled={!p.tune} data-past={j<i || undefined}
        aria-current={j+1===i?'step':undefined}>{j+1}</button>)}
      <button type="button" disabled={!p.tune||n>=6} onClick={()=>resize(1)} aria-label="增加一个元素"><Plus size={16}/></button>
    </div>
    <div className="t1-equation" key={term}>{term} = <b>{now.sum}</b></div>
    <div className="t1-legend">
      <span>加一次 · 1</span><span>乘一次 · 3</span><em>累计成本</em>
    </div>
    {runs.map((run,r)=>{
      const selected = v.mode === modes[r], score = round(run,i).cost
      return <button type="button" key={r} className="t1-run" disabled={!p.tune} aria-pressed={selected}
        onClick={()=>selected ? p.jump(i===n+1?0:i+1) : p.tune?.({mode:modes[r]})}
        aria-label={modes[r]+'，累计成本 '+score+(!p.tune?'':selected ? (i===n+1?'，回到开头':'，计算下一步') : '，切换到此写法')}>
        <strong>{modes[r]}</strong>
        <span className="t1-meter" style={{gridTemplateColumns:`repeat(${maxCost},minmax(0,1fr))`}}>
          {run.slice(1).map((_,j)=>{
            const cur = round(run,j+1), prior = round(run,j)
            if(!p.tune && j>=i) return null
            return <span key={j} className="t1-ops" data-on={j<i || undefined}>
              {cur.muls>prior.muls && <i className="t1-mul"/>}
              {cur.adds>prior.adds && <i/>}
            </span>
          })}
        </span>
        <b>{score}</b>
      </button>
    })}
    <Dial p={p} field="factor" label="公共因子" min={2} max={9}/>
  </div>
}
type Lookup = {ns:number; count:number}
function Hierarchy(p:Props) {
  const d = data<Lookup>(p), table = p.fig
  if(table.kind!=='table') return <>{p.fallback}</>
  const active = table.row, source = p.values.mode
  return <div className="t1-memory">
    <div className="t1-header">
      <span>已读 {d.count} / {p.values.reads} 次</span>
      <strong key={d.ns}>{d.ns.toLocaleString('en-US')} ns</strong>
    </div>
    <div className="t1-levels">
      <div className="t1-level t1-units"><span>{p.tune?'点选起始层':'存储层次'}</span><span>状态</span><span>单次 ns</span><span>累计 ns</span></div>
      <div className="t1-stack">
        <i aria-hidden="true" style={{top:`${12.5+25*(active??0)}%`,opacity:active===undefined?0:1}}/>
        {table.data.map(([name,state,cost,work],j)=>{
          const has = ['有副本','找到','已回填','重复命中'].includes(state)
          const w = 60+j*41, x = 111-w/2, right = x+w
          return <button key={name} type="button" className="t1-level" data-copy={has||undefined}
            disabled={!p.tune} aria-current={active===j?'step':undefined} aria-pressed={source===name}
            aria-label={`${name}，${state}，单次 ${cost} 纳秒，累计 ${work} 纳秒`}
            onClick={()=>source===name ? p.jump(j+1) : p.change({...p.values,mode:name})}>
            <span>
              <svg viewBox="0 0 222 48" preserveAspectRatio="none" aria-hidden="true">
                <path className="t1-face" d={`M${x-10} 27h${w}v14h-${w}Z`}/>
                <path className="t1-end" d={`M${right-10} 27l20 -18v14l-20 18Z`}/>
                <path className="t1-top" d={`M${x-10} 27l20 -18h${w}l-20 18Z`}/>
                <path className="t1-chip" d="M91 24l14 -12h26l-14 12Z"/>
              </svg>
              <b>{name}</b>
            </span>
            <span key={state}>{state}</span><code>{cost}</code><code key={'work'+work}>{work}</code>
          </button>
        })}
      </div>
    </div>
    <Dial p={p} field="reads" label="总读取次数" min={2} max={16} reveal={p.frames.length-1}/>
  </div>
}

type Timing = {fixed:number; old:number; improved:number|null; total:number|null; speed:number|null; ceiling:number|null}
const ratio = (r:number|null)=>r===null ? '∞' : Number(r.toFixed(3))+'×'
function Amdahl(p:Props) {
  const {fixed,old,improved,total,speed,ceiling} = data<Timing>(p)
  const x = improved ?? old, y = fixed+x
  const complete = p.index===4, ready = p.index>=2
  // Both edges are measured on the same 100-second time axis.
  const bridge = (a:number,b:number,c:number,d:number)=>
    `M${a} 0 H${b} C${b} 52 ${d} 48 ${d} 100 H${c} C${c} 48 ${a} 52 ${a} 0 Z`
  return <div className="t1-amdahl" data-stage={p.index}>
    <div className="t1-header">
      <span>原用时 <b>100 s</b></span>
      <strong>{complete ? '整体 ' + ratio(speed) : '局部 ' + p.values.mode}</strong>
    </div>
    <div className="t1-stripes">
      <div className="t1-key">
        <span>可提速 <b>{old} s</b></span><span>不变 <b>{fixed} s</b></span>
      </div>
      <div className="t1-original">
        <span style={{width:old+'%'}}/><span style={{width:fixed+'%'}}/>
        {p.tune && <label className="t1-drag" data-pan="">
          <input type="range" min={0} max={100} value={old} aria-label="可提速时间占比" aria-valuetext={old+'%'}
            onPointerDown={p.pause} onChange={e=>{
              p.tune?.({part:e.currentTarget.value})
              if(!complete) p.jump(4)
            }}/>
          <i style={{left:old+'%'}}><GripVertical size={16}/></i>
        </label>}
      </div>
      <div className="t1-bridge">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={bridge(0,old,0,x)}/><path d={bridge(old,100,x,y)}/>
      </svg>
      <div className="t1-scale" aria-hidden="true">{[0,25,50,75,100].map(t=><i key={t} style={{left:t+'%'}}/> )}</div>
      {p.index===0 && <div className="t1-axis"><span>0 s</span><span>50 s</span><span>100 s</span></div>}
      </div>
      <div className="t1-after">
        <span style={{width:x+'%'}}/><span style={{width:fixed+'%'}}/><span style={{width:(100-y)+'%'}}/>
      </div>
      <div className="t1-key">
        <span>{ready?'提速后':'待提速'} <b>{ready?x+' s':old+' s'}</b></span>
        <span>不变 <b>{fixed} s</b></span>
        <span>节省 <b>{total===null?'—':(100-total)+' s'}</b></span>
      </div>
    </div>
    <div className="t1-footer">
      <span>新用时 <b>{total===null?'—':(total===0?'→ 0':total)+' s'}</b></span>
      <span>{complete?'整体上限 '+ratio(ceiling):p.tune?'拖动上方分界线':'按原时间比例绘制'}</span>
    </div>
  </div>
}

const views:Record<string,(p:Props)=>React.JSX.Element> = {
  '1.2':Build,'1.3':Arithmetic,'1.6':Hierarchy,'1.9':Amdahl,
}

export default function Tour(p:Props) {
  const View = views[p.id]
  if(!View || !p.frames[p.index]?.data) return <>{p.fallback}</>
  return <div className="tour1" data-quiet={p.reduced||undefined} style={css({'--t1-time':.42/p.speed+'s'})}>
    <View {...p}/>
  </div>
}

import { useRef, useState } from 'react'
import { motion } from 'motion/react'
import { FileText, Pin, Terminal } from 'lucide-react'
import type { VisualProps } from '../types'
import { frame, ink } from './common'

type FileID = 'A' | 'B' | 'T'
type Target = 'data' | 'log' | 'tty'
type Descriptor = {owner: 'P' | 'C', fd: number, file: FileID}
type OpenFile = {id: FileID, target: Target, offset: number, refs: number}
type State = {
  fds: Descriptor[], files: OpenFile[], content: string, tty: string, active: string, result: string
}

const colors = { A: 'sky', B: 'violet', T: 'jade' }
const fdName = (d: Descriptor) => d.owner + d.fd
const at = (i: number, count: number) => (i + .5) / count * 100

function Lead({p, left, y1, y2, file, lit}: {
  p: VisualProps, left: boolean, y1: number, y2: number, file: FileID, lit: boolean
}) {
  const x = left ? 20 : 66
  const path = 'M'+x+' '+y1+' C'+(x+7)+' '+y1+' '+(x+7)+' '+y2+' '+(x+14)+' '+y2
  return <motion.path d={path} initial={false} animate={{d:path}}
    transition={{duration:p.reduced ? 0 : .46/p.speed, ease:[.24,.75,.22,1]}}
    vectorEffect="non-scaling-stroke" strokeLinecap="round" style={ink(colors[file])}
    data-lit={lit} fill="none"/>
}

function Bytes({p, d}: {p: VisualProps, d: State}) {
  const current = d.fds.find(f => fdName(f)===d.active)
  const active = d.files.find(f => f.id===current?.file)
  const before = frame<State>(p, Math.max(0,p.index-1)).files.find(f => f.id===active?.id)
  const start = before?.offset ?? 0
  const end = active?.offset ?? 0
  return <div className="cmx-tape" role="group" aria-label="文件内容，每个字符占一个字节">
    <div className="cmx-bytes">
      {Array.from(d.content).map((char,i) =>
        <span key={i} className="cmx-num" title={'偏移 '+i} data-read={i>=start && i<end}
          style={ink(colors[active?.id ?? 'A'])}>{char}</span>
      )}
    </div>
    {d.files.map(f =>
      <div key={f.id} className="cmx-needle" data-below={f.id==='B'}
        style={{...ink(colors[f.id]), left:f.offset/d.content.length*100+'%'}}>
        <b className="cmx-num">{f.id}·{f.offset}</b>
      </div>
    )}
  </div>
}

function Output({p, d}: {p: VisualProps, d: State}) {
  const last = frame<State>(p, Math.max(0,p.index-1))
  return <div className="cmx-output">
    {(['tty','content'] as const).map(key => {
      const tty = key==='tty'
      const newBytes = d[key].slice(last[key].length)
      return <div key={key} style={ink(tty ? 'jade' : 'sky')}>
        {tty ? <Terminal size={18}/> : <FileText size={18}/>}
        <span>{tty ? '终端' : '日志'}</span>
        <b className="cmx-num">{!d[key] ? '∅' : <>{last[key]}<em key={p.index}>{newBytes}</em></>}</b>
      </div>
    })}
  </div>
}

export function Descriptors(p: VisualProps) {
  const d = frame<State>(p), redirect = p.id==='10.9'
  const [pin, setPin] = useState('')
  const pinnedButton = useRef<HTMLButtonElement>(null)
  const selected = d.fds.find(f => fdName(f)===pin)
  const active = selected ?? d.fds.find(f => fdName(f)===d.active)
  const file = d.files.find(f => f.id===active?.file)
  // Preserve a closed descriptor's slot, without exposing future descriptors.
  const seen = new Set<string>()
  for (let i=0; i<=p.index; i++) frame<State>(p,i).fds.forEach(f => seen.add(fdName(f)))
  const labels = Array.from(seen)
  const targets: Target[] = redirect ? ['tty','log'] : ['data']
  const yFD = (name: string) => at(labels.indexOf(name), labels.length)
  const yFile = (id: FileID) => at(d.files.findIndex(f=>f.id===id),d.files.length)
  const yTarget = (name: Target) => at(targets.indexOf(name), targets.length)
  return <div className="cmx-fs">
    <div className="cmx-fs-head"><span>描述符</span><span>打开文件表</span><span>对象</span></div>
    <div className="cmx-patchbay">
      <svg className="cmx-leads" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {d.fds.map(f => <Lead key={fdName(f)} p={p} left y1={yFD(fdName(f))}
          y2={yFile(f.file)} file={f.file} lit={f===active}/>)}
        {d.files.map(f => <Lead key={f.id} p={p} left={false} y1={yFile(f.id)}
          y2={yTarget(f.target)} file={f.id} lit={f===file}/>)}
      </svg>
      {labels.map(name => {
        const f = d.fds.find(v => fdName(v)===name)
        const entry = d.files.find(v => v.id===f?.file)
        const hint = redirect ? ({P1:'输出',P2:'错误',P3:'临时'} as Record<string,string>)[name]
          : p.values.mode==='fork' ? name==='P3' ? '父进程' : '子进程' : 'fd '+f?.fd
        return <button type="button" key={name} className="cmx-fd" disabled={!f}
          ref={f && selected===f ? pinnedButton : undefined}
          style={{top:yFD(name)+'%', ...ink(f ? colors[f.file] : 'slate')}}
          data-lit={!!f && active===f} aria-pressed={!!f && selected===f}
          aria-label={name+(entry ? '，'+hint+'，指向表项 '+entry.id+'，对象 '+entry.target+
            (entry.target==='tty' ? '' : '，偏移 '+entry.offset)+'，固定追踪' : '，已关闭')}
          onClick={() => {p.pause(); setPin(pin===name ? '' : name)}}>
          <b className="cmx-num">{name}</b><span>{f ? hint : '已关闭'}</span>
        </button>
      })}
      {d.files.map(f =>
        <div key={f.id} className="cmx-open" data-lit={file===f} style={{top:yFile(f.id)+'%', ...ink(colors[f.id])}}>
          <b className="cmx-num">{f.id}</b>
          <span>引用 <b className="cmx-num" key={f.refs}>{f.refs}</b></span>
          <span>偏移 <b className="cmx-num" key={f.offset}>{f.target==='tty' ? '—' : f.offset}</b></span>
        </div>
      )}
      {targets.map(target =>
        <div key={target} className="cmx-object" data-lit={file?.target===target}
          data-present={d.files.some(f => f.target===target)}
          style={{top:yTarget(target)+'%', ...ink(file?.target===target ? colors[file.id] : 'slate')}}>
          {target==='tty' ? <Terminal size={23}/> : <FileText size={23}/>}
          <b className="cmx-num">{target}</b>
        </div>
      )}
    </div>
    <div className="cmx-between cmx-fs-legend">
      {selected && file ?
        <button type="button" className="cmx-num" onClick={() => {pinnedButton.current?.focus(); setPin('')}}
          aria-label={'取消固定追踪，'+pin+' 通过表项 '+file.id+' 指向 '+file.target} title="取消固定追踪">
          <Pin size={14} aria-hidden="true"/>{pin} → {file.id} → {file.target}
        </button> : <span>点选描述符追踪去向</span>}
      <span>本步　<b className="cmx-num">{d.active} {d.result}</b></span>
    </div>
    {redirect ? <Output p={p} d={d}/> : <Bytes p={p} d={d}/>}
  </div>
}

import { useCallback, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { toast } from 'sonner'
import { DIRECTIVES, EXTENSION_MNEMONICS, MAX_LINES, MAX_SOURCE, MNEMONICS, type Listing, type Program } from '../machine'
import { addr, byte } from './Y86Instruction'

const opcodes = new Set<string>(MNEMONICS)
const extensions = new Set<string>(EXTENSION_MNEMONICS)
const directives = new Set<string>(DIRECTIVES)
const token = /#.*|%[\w]+|\$?(?:[+-]?(?:0x[\da-f]+|0b[01]+|\d+)|[a-z_.][\w.]*(?::)?)/gi

function syntax(source: string) {
  const nodes: ReactNode[] = []
  let start = 0
  for (const match of source.matchAll(token)) {
    const s = match[0]
    const at = match.index!
    const kind = s[0] === '#' ? 'comment' : s[0] === '%' ? 'reg' : s[0] === '$' || /^[+\-\d]/.test(s) ?
      'num' : opcodes.has(s.toLowerCase()) ? 'op' : directives.has(s.toLowerCase()) ? 'dir' : 'name'
    if (start < at) nodes.push(source.slice(start, at))
    const extension = kind === 'op' && extensions.has(s.toLowerCase())
    nodes.push(<span key={at} className={'y86-' + kind + (extension ? ' y86-extension' : '')}>{s}</span>)
    start = at + s.length
  }
  nodes.push(source.slice(start), '\n')
  return nodes
}

type MarkerProps = {
  line: number
  current: boolean
  marked: boolean
  toggle?: () => void
  error?: boolean
  compact?: boolean
}

function Marker({ line, current, marked, toggle, error, compact }: MarkerProps) {
  const content = <>
    <span className="y86-marker-icon" aria-hidden="true">{!marked && current && <ChevronRight size={15}/>}</span>
    {!compact && line}
  </>
  const classes = ['y86-marker', current ? 'y86-current' : '', error ? 'y86-error-line' : ''].join(' ')
  if (!toggle) return <span className={classes} aria-hidden="true">{content}</span>
  const label = (marked ? '移除' : '设置') + '第 ' + line + ' 行断点'
  return <button className={classes} type="button" tabIndex={compact ? 0 : -1} title={label}
    aria-label={label} aria-pressed={marked} onClick={toggle}>{content}</button>
}

type Shared = {
  program?: Program
  active?: Listing
  marks: ReadonlySet<number>
  toggle: (address: number) => void
}
type SourceProps = Shared & {
  source: string
  update: (s: string) => void
  target?: { line: number }
  error?: number
  step: number
}

export function Y86Editor({ source, update, program, marks, toggle, active, target, error, step }: SourceProps) {
  const input = useRef<HTMLTextAreaElement>(null)
  const rail = useRef<HTMLDivElement>(null)
  const paint = useRef<HTMLPreElement>(null)
  const highlight = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => source.split('\n'), [source])
  const byLine = useMemo(() => new Map(program?.listing.filter(row => row.kind === 'instruction')
    .map(row => [row.line, row.address])), [program])
  // Avoid constructing thousands of extra DOM nodes for a pasted, invalid file.
  const code = useMemo(() => lines.length <= MAX_LINES ? syntax(source) : source + '\n', [source, lines.length])
  const position = error || active?.line
  const sync = useCallback(() => {
    const box = input.current
    if (!box || !paint.current || !rail.current || !highlight.current) return
    paint.current.style.transform = 'translate(' + -box.scrollLeft + 'px,' + -box.scrollTop + 'px)'
    rail.current.style.transform = highlight.current.style.transform = 'translateY(' + -box.scrollTop + 'px)'
  }, [])
  useLayoutEffect(() => {
    const box = input.current
    if (!box) return
    if (position) {
      const row = parseFloat(getComputedStyle(box).lineHeight)
      const top = 12 + (position - 1) * row
      if (top < box.scrollTop || top + row > box.scrollTop + box.clientHeight)
        box.scrollTop = Math.max(0, top - box.clientHeight * 0.35)
      box.scrollLeft = 0
    }
    sync()
  }, [position, step, sync])
  useLayoutEffect(() => {
    const box = input.current
    if (!target || !box) return
    const line = Math.min(lines.length, Math.max(target.line, 1))
    const start = lines.slice(0, line - 1).reduce((n, s) => n + s.length + 1, 0)
    box.focus({ preventScroll: true })
    box.setSelectionRange(start, start + lines[line - 1].length)
    const row = parseFloat(getComputedStyle(box).lineHeight)
    box.scrollTop = Math.max(0, 12 + (line - 1) * row - box.clientHeight * 0.35)
    box.scrollLeft = 0
    box.scrollIntoView({ block: 'nearest' })
    sync()
  }, [target, lines, sync])

  return <div className="y86-editor">
    <div className="y86-gutter" ref={rail}>
      {lines.slice(0, MAX_LINES).map((_, i) => {
        const address = byLine.get(i + 1)
        return <Marker key={i} current={position === i + 1} error={!!error} line={i + 1}
          marked={address !== undefined && marks.has(address)}
          toggle={address !== undefined ? () => toggle(address) : undefined}/>
      })}
    </div>
    <div className="y86-canvas">
      <div className={'y86-highlight' + (error ? ' y86-error-line' : '')} ref={highlight}
        hidden={!position} style={{ top: 'calc(12px + '+((position || 1) - 1)+' * var(--y86-row))' }}/>
      <pre ref={paint} aria-hidden="true">{code}</pre>
      <textarea ref={input} wrap="off" spellCheck={false} autoComplete="off" autoCorrect="off"
        autoCapitalize="off" aria-label="编辑 Y86-64 汇编源码" aria-invalid={!!error} aria-keyshortcuts="Control+Enter Meta+Enter F9"
        value={source} onChange={e => update(e.currentTarget.value)} onScroll={sync}
        placeholder="在这里输入 Y86-64 汇编代码" maxLength={MAX_SOURCE}
        onPaste={e => {
          const box = e.currentTarget
          const pasted = e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n')
          if (source.length - (box.selectionEnd - box.selectionStart) + pasted.length > MAX_SOURCE) {
            e.preventDefault()
            toast.error('粘贴后会超过 ' + MAX_SOURCE + ' 个字符，未更改源码。')
          }
        }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || e.key !== 'F9') return
          e.preventDefault()
          const line = source.slice(0, e.currentTarget.selectionStart).split('\n').length
          const address = byLine.get(line)
          if (address !== undefined) toggle(address)
        }}/>
    </div>
  </div>
}

type ListingProps = Shared & {
  locate: (n: number) => void
  inspect: (address: number) => void
}

export function Y86Listing({ program, active, marks, toggle, locate, inspect }: ListingProps) {
  const list = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!row || !box) return
    if (row.offsetTop < box.scrollTop || row.offsetTop + row.clientHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = Math.max(0, row.offsetTop - box.clientHeight * 0.35)
  }, [active])
  return <div className="y86-listing" ref={list} aria-label="汇编生成的字节">
    {program?.listing.map(row => {
      const { address, bytes, text, line } = row
      const data = row.kind === 'data'
      return <div key={address} className="y86-listing-row" aria-current={active === row ? 'step' : undefined}>
        <Marker line={line} compact current={active === row} marked={marks.has(address)}
          toggle={data ? undefined : () => toggle(address)}/>
        <button type="button" onClick={() => locate(line)} title={'定位到源码第 ' + line + ' 行'}>
          <code>{addr(address)}</code>
          <span>
            <code>{text}</code>
            <code>{bytes.slice(0, 32).map(byte).join(' ')}{bytes.length > 32 ? ' …' : ''}</code>
          </span>
        </button>
        {data && <button type="button" onClick={() => inspect(address)} title="在内存中查看当前内容">
          查看 {bytes.length} 字节
        </button>}
      </div>
    })}
    {!program?.listing.length && <p className="y86-empty">没有生成指令或数据。</p>}
  </div>
}

import { Choice } from '@/components/Choice'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { useEffect, useLayoutEffect, useState, type FormEvent } from 'react'
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, CornerDownLeft } from 'lucide-react'
import { MEMORY_SIZE, REGISTERS, type Machine, type Program } from '../machine'
import { addr, byte, signed, word } from './Y86Instruction'
import { Tool } from './Common'

const flags = [['zf', '零'], ['sf', '符号'], ['of', '溢出']] as const
const formats = {
  signed: { label: '有符号', render: signed },
  unsigned: { label: '无符号', render: (n: bigint) => n.toString() },
  hex: { label: '十六进制', render: (n: bigint) => '0x' + n.toString(16) },
}
type Format = keyof typeof formats
type RegistersProps = { machine: Machine, format: Format, inspect: (address: number) => void }

function Registers({ machine, format, inspect }: RegistersProps) {
  const [index, select] = useState(0)
  const { last, cc, regs } = machine
  const changes = last?.registers ?? []
  useLayoutEffect(() => {
    const changed = last?.registers.at(-1)
    if (changed) select(changed.index)
  }, [last])
  const picked = regs[index], change = changes.find(c => c.index === index)
  const show = formats[format].render
  return <div className="y86-registers">
    <div className="y86-flags">
      {flags.map(([flag, label]) => <span key={flag} data-on={cc[flag]} data-hit={!!last && last.beforeCC[flag] !== cc[flag]}>
        <span>{label}</span><code>{flag.toUpperCase()} <b>{Number(cc[flag])}</b></code>
      </span>)}
    </div>
    <div className="y86-cells" aria-label="通用寄存器" role="group">
      {REGISTERS.map((reg, i) => {
        const diff = changes.find(c => c.index === i)
        return <button type="button" key={reg} aria-pressed={index === i} onClick={() => select(i)}
          title={reg + '　' + word(regs[i])} data-hit={!!diff} className="y86-cell">
          <code>{reg}</code>
          <code key={regs[i].toString()}>{show(regs[i])}</code>
        </button>
      })}
      <div className="y86-cell y86-pc">
        <code>PC</code><code>{addr(machine.pc64)}</code>
      </div>
    </div>
    <div className="y86-reg-detail">
      <div><code>{REGISTERS[index]}</code>
        {change && <span>上一步写入</span>}
        {picked < MEMORY_SIZE && <button type="button" onClick={() => inspect(Number(picked))}>
          查看内存<ArrowRight size={13}/>
        </button>}
      </div>
      <div>
        {change && <><code>{show(change.before)}</code><ArrowRight size={14}/></>}
        <code>{show(picked)}</code>
        <code>{format === 'hex' ? signed(picked) : word(picked)}</code>
      </div>
    </div>
  </div>
}

const offsets = Array.from({ length: 8 }, (_, i) => i)
const windowSize = 64
const windowStart = (n: number) => Math.min(MEMORY_SIZE - windowSize, Math.max(0, Math.floor(n / 8) * 8))
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0 && n < MEMORY_SIZE
type Watch = { address: number }
type MemoryProps = {
  machine: Machine
  program: Program
  start: number
  target?: Watch
  follow: boolean
}

function Memory({ machine, program, start, target, follow }: MemoryProps) {
  const [selected, select] = useState(start)
  const [base, shift] = useState(windowStart(start))
  const [query, type] = useState(addr(start))
  const [error, warn] = useState(false)
  const access = machine.last?.access
  const sp = Number(machine.regs[4])
  const value = machine.readWord(selected)
  function jump(to: number, center = false) {
    if (!valid(to)) { warn(true); return }
    warn(false)
    select(to)
    type(addr(to))
    shift(prev => center ? windowStart(to)
      : to >= prev && to + 8 <= prev + windowSize ? prev : windowStart(to - 16))
  }
  useLayoutEffect(() => {
    if (access && follow) jump(access.address)
  }, [access, follow])
  useLayoutEffect(() => {
    if (target) jump(target.address)
  }, [target])
  function submit(event: FormEvent) {
    event.preventDefault()
    const text = query.trim()
    const num = program.labels.get(text) ?? (/^(?:0x[0-9a-f]+|\d+)$/i.test(text) ? Number(text) : NaN)
    jump(num, true)
  }
  return <div className="y86-memory">
    <div className="y86-address">
      <form onSubmit={submit}>
        <input value={query} aria-label="内存地址或标号" aria-invalid={error} autoCorrect="off"
          autoCapitalize="off" spellCheck={false} onChange={e => { type(e.currentTarget.value); warn(false) }}/>
        <button aria-label="跳转到地址" type="submit"><CornerDownLeft size={14}/></button>
      </form>
      <div className="y86-select">
        <DropdownMenu>
          <DropdownMenuTrigger className="choice" aria-label="快速定位内存">
            定位<ChevronDown size={14}/>
          </DropdownMenuTrigger>
          <DropdownMenuContent aria-labelledby={undefined} className="address-menu" aria-label="快速定位内存" align="end">
            <DropdownMenuItem onSelect={() => jump(start, true)}>
              观察区 <code>{addr(start)}</code>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!valid(machine.pc)} onSelect={() => jump(machine.pc, true)}>
              PC <code>{addr(machine.pc64)}</code>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!valid(sp)} onSelect={() => jump(sp, true)}>
              %rsp <code>{addr(machine.regs[4])}</code>
            </DropdownMenuItem>
            {program.labels.size > 0 && <DropdownMenuSeparator/>}
            {Array.from(program.labels, ([label, address]) => (
              <DropdownMenuItem key={label} disabled={!valid(address)} onSelect={() => jump(address, true)}>
                {label} <code>{addr(address)}</code>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Tool label="前 64 字节" disabled={!base} onClick={() => jump(Math.max(0, base - windowSize), true)}><ChevronLeft/></Tool>
      <Tool label="后 64 字节" disabled={base + windowSize >= MEMORY_SIZE}
        onClick={() => jump(base + windowSize, true)}><ChevronRight/></Tool>
    </div>
    {error && <p role="alert" className="y86-warning">请输入程序中的标号，或 0 到 {addr(MEMORY_SIZE - 1)} 之间的地址。</p>}
    <div className="y86-memory-grid">
      <div className="y86-word y86-offsets" aria-hidden="true">
        <span>地址</span>{offsets.map(i => <span key={i}>+{i}</span>)}
      </div>
      {offsets.map(i => {
        const address = base + i * 8
        return <button key={address} className="y86-word" type="button" aria-pressed={selected === address}
          onClick={() => jump(address)} title={'从 ' + addr(address) + ' 读取 8 字节'}>
          <span>{addr(address)}</span>
          {offsets.map(j => {
            const n = address + j
            const touched = access && access.address <= n && n < access.address + 8
            return <span key={j} data-selected={selected <= n && n < selected + 8}
              data-access={touched ? access.kind : undefined}>{byte(machine.memory[n])}</span>
          })}
        </button>
      })}
    </div>
    <div className="y86-mem-detail">
      <div><code>{addr(selected)}</code>
        <span>小端序</span>
        {access && <button onClick={() => jump(access.address)} data-access={access.kind} type="button">
          {access.kind === 'read' ? '读取' : '写入'} {addr(access.address)}
        </button>}
      </div>
      {value !== null ? <div><code>{word(value)}</code><code>{signed(value)}</code></div> :
        <div>剩余空间不足 8 字节，无法读出完整的 64 位字。</div>}
    </div>
  </div>
}

type Props = Omit<MemoryProps, 'follow'>

export function Y86Inspect({ machine, program, start, target }: Props) {
  const [memory, showMemory] = useState(false)
  const [format, setFormat] = useState<Format>('signed')
  const [follow, setFollow] = useState(true)
  const [watch, setWatch] = useState<Watch>()
  function inspect(address: number) {
    showMemory(true)
    setWatch({ address })
  }
  useEffect(() => { if (target) inspect(target.address) }, [target])
  return <section className="y86-inspect" aria-label="处理器状态和内存">
    <div className="y86-strip">
      <div role="group" aria-label="查看机器状态" className="y86-segments">
        <button type="button" aria-pressed={!memory} onClick={() => showMemory(false)}>寄存器</button>
        <button type="button" aria-pressed={memory} onClick={() => showMemory(true)}>
          内存{machine.last?.access && !memory && <i/>}
        </button>
      </div>
      {memory ? <label className="y86-follow">
        <input type="checkbox" checked={follow} onChange={e => setFollow(e.currentTarget.checked)}/>跟随访存
      </label> :
        <label className="y86-select y86-format">
          <Choice label="寄存器显示格式" value={format} align="end"
            options={(Object.keys(formats) as Format[]).map(key => ({value: key, label: formats[key].label}))}
            onChange={value => setFormat(value as Format)}/>
        </label>}
    </div>
    <div hidden={memory}>
      <Registers machine={machine} format={format} inspect={inspect}/>
    </div>
    <div hidden={!memory}>
      <Memory machine={machine} program={program} follow={follow} start={start} target={watch}/>
    </div>
  </section>
}

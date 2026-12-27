import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  ArrowRight, ChevronDown, CircleHelp, CornerDownLeft, Download, FastForward,
  Pause, Play, RotateCcw, StepBack, StepForward, TriangleAlert, Undo2,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  assemble, HISTORY_LIMIT, Machine, MAX_LINES, MAX_RUN, MAX_SOURCE, MEMORY_SIZE,
  BASE_MNEMONICS, SAMPLES, type Sample, type StopReason,
} from '../machine'
import type { Book } from '../lib/useBook'
import { Button } from './ui/button'
import { Pane, Tool } from './Common'
import { Y86Editor, Y86Listing } from './Y86Editor'
import { Y86Instruction } from './Y86Instruction'
import { Y86Inspect } from './Y86Inspect'
import '../styles/workbench.css'

const companions: Record<string, [string, string]> = {
  sum: ['3.8', '数组分配和访问'],
  swap: ['3.7', '过程'],
  branch: ['3.6', '控制'],
  overflow: ['2.3', '整数运算'],
  immediate: ['4.3', 'Y86-64 的顺序实现'],
}
const drafts = new Map<string, string>()

function build(source: string) {
  const result = assemble(source)
  return {
    source,
    machine: result.ok ? new Machine(result.program) : null,
    errors: result.ok ? [] : result.errors,
  }
}

function Help({ close }: { close: () => void }) {
  return <Pane open title="Y86-64 工作台指南" close={close} className="y86-help">
    <section>
      <h3>跟着一条指令走</h3>
      <p>打开“数组求和”，点击 loop 所在行的行号，再点快进。红点标记的指令还没有执行。按一次单步，观察 %rdx 和内存中被读取的 8 个字节。再次快进会停在下一次循环。</p>
      <p>蓝色行对应程序计数器 PC。点开 PC 所在的横栏，可把一条指令拆成操作码、寄存器编号和常数。彩色字节来自当前内存。“机器码”页保存编译时的字节。</p>
    </section>
    <section>
      <h3>写自己的程序</h3>
      <pre>{'irmovq $12, %rax\nirmovq $5, %rbx\nsubq %rbx, %rax   # 12 − 5\nhalt'}</pre>
      <p>第一条指令从地址 0 开始。操作数按源、目的的顺序书写。标号可以和指令写在同一行，且区分大小写。整数可写成十进制、0x 十六进制或 0b 二进制。</p>
      <p>用 .pos 设定地址，.align 按字节数对齐。.quad、.long、.word、.byte 分别写入 8、4、2、1 字节。多个数用英文逗号分隔。调用过程前，先给向低地址增长的栈设置 %rsp。</p>
      <details><summary>{BASE_MNEMONICS.length} 个基础助记符</summary><code>{BASE_MNEMONICS.join('　')}</code></details>
    </section>
    <section>
      <h3>第 4 章练习扩展 · iaddq</h3>
      <p>源码中带点状下划线的 <code>iaddq</code> 把立即数加到目标寄存器。执行 <code>iaddq $-1, %rcx</code> 时，若 %rcx 原来为 1，结果就是 0，条件码变为 ZF = 1、SF = 0、OF = 0。</p>
      <p>这条指令共 10 字节。首字节为 0xc0，第二字节的高 4 位为 F，表示不用 rA，低 4 位指定 rB。最后 8 字节按小端序存放立即数。可选“扩展 · 立即数加法”示例逐步验证。</p>
    </section>
    <section>
      <h3>核对执行结果</h3>
      <p>每次编译都会把寄存器清零，条件码初值为 ZF = 1、SF = 0、OF = 0。点击寄存器可看完整的 64 位值。内存按地址递增排列，输入标号或地址可查看从该字节开始的 8 字节小端整数。</p>
      <p>绿色标记表示读内存，橙色标记表示写内存。HLT 表示停机，ADR 表示地址越界，INS 表示指令编码无效。后退能撤销停机、错误和对内存的写入。</p>
    </section>
    <section>
      <h3>快捷键与本地保存</h3>
      <p><kbd>Ctrl</kbd> 或 <kbd>⌘</kbd> 加 <kbd>Enter</kbd> 编译。编辑时用 <kbd>F9</kbd> 切换当前指令行的断点。<kbd>F7</kbd> 后退，<kbd>F8</kbd> 单步。焦点需在工作台内。</p>
      <p>源码只在当前页面内暂存。切换示例会保留改动，刷新前可下载 .ys 文件。修改源码后重新编译会清除旧断点。</p>
      <p>这是浏览器内的指令级模型，内存为 {MEMORY_SIZE / 1024} KiB，未初始化的字节为零。源码上限为 {MAX_LINES} 行、{MAX_SOURCE} 个字符。每次连续执行最多 {MAX_RUN} 步，可撤销最近 {HISTORY_LIMIT} 步。</p>
    </section>
  </Pane>
}

export default function Workbench({ book }: { book: Book }) {
  const [sample, choose] = useState(() => {
    const id = book.route.id
    const key = Object.keys(companions).find(k => companions[k][0] === id) ?? 'sum'
    return SAMPLES.find(item => item.id === key) ?? SAMPLES[0]
  })
  const [source, edit] = useState(() => drafts.get(sample.id) ?? sample.source)
  const [loaded, load] = useState(() => build(source))
  const [marks, mark] = useState(() => new Set<number>())
  const [tick, redraw] = useState(0)
  const [reason, pauseAt] = useState<StopReason>()
  const [running, play] = useState(false)
  const [speed, pace] = useState(1)
  const [listing, list] = useState(false)
  const [help, explain] = useState(false)
  const [target, focus] = useState<{ line: number }>()
  const [address, watch] = useState<{ address: number }>()
  const start = useRef(0)
  const restored = useRef<object | null>(null)
  const stale = loaded.source !== source
  const machine = stale ? null : loaded.machine
  const program = machine?.program
  const locations = useMemo(() => new Map(program?.listing.map(row => [row.address, row])), [program])
  const active = machine ? locations.get(machine.pc) : undefined
  const errors = stale ? [] : loaded.errors
  const errorLine = errors.length ? target?.line ?? errors[0].line : undefined
  const stopped = !!machine && machine.status !== 'AOK'
  const problem = !!errors.length || !!machine?.error
  const last = machine?.last
  const next = machine?.decode()
  const changed = !!next && !!active && next.bytes.some((b, i) => b !== active.bytes[i])
  const atMark = reason === 'breakpoint' && !!machine && marks.has(machine.pc)
  const status = stale ? '待编译' : errors.length ? '编译出错' : machine?.error ? machine.status + ' 出错'
    : stopped ? 'HLT 已停机' : running ? '运行中' : atMark ? '到达断点' : reason === 'limit' ? '已达步数上限'
    : machine?.steps ? '已暂停' : '编译成功'
  const detail = stale ? '源码已改动，重新编译后可以运行。' : errors.length ? '点击错误信息定位到相应行。'
    : atMark ? '停在这条指令执行之前。再次运行可越过当前断点。'
    : reason === 'limit' ? '本次已执行 ' + MAX_RUN + ' 步。可以继续运行或后退检查循环。'
    : last?.description ?? '点击行号设置断点，展开 PC 一栏查看指令如何编码。'
  const [chapter, title] = companions[sample.id] ?? companions.sum
  const edited = source !== sample.source
  const task = !edited ? sample.description
    : stale ? '正在编辑自编程序。编译后从地址 0 开始执行，也可以随时还原示例源码。'
    : errors.length ? '自编程序还没有通过编译。点击诊断信息选中对应行，修正后再编译。'
    : machine?.error ? '自编程序执行出错。后退一步，检查出错前的 PC、寄存器和访存地址。'
    : '正在查看自编程序。点击行号设置断点，单步核对条件码、寄存器和内存的变化。'

  useEffect(() => () => { restored.current = null }, [])

  function refresh(why?: StopReason) {
    focus(undefined)
    pauseAt(why)
    redraw(n => n + 1)
  }
  function compile(code: string, replace = false) {
    play(false)
    const result = build(code)
    load(result)
    if (replace || code !== loaded.source) mark(new Set())
    if (replace || !result.machine) list(false)
    watch(undefined)
    refresh()
    if (result.errors.length) focus({ line: result.errors[0].line })
    else if (!replace) toast.success('编译成功', { description: '寄存器和内存已回到初始状态。' })
  }
  function editSource(text: string) {
    restored.current = null
    play(false)
    focus(undefined)
    edit(text)
    if (text === sample.source) drafts.delete(sample.id)
    else drafts.set(sample.id, text)
  }
  function open(next: Sample) {
    const code = drafts.get(next.id) ?? next.source
    restored.current = null
    choose(next)
    edit(code)
    compile(code, true)
  }
  function restore() {
    const previous = source
    const token = {}
    editSource(sample.source)
    restored.current = token
    compile(sample.source, true)
    toast('已还原示例', { action: { label: '撤销', onClick: () => {
      if (restored.current !== token) return
      editSource(previous)
      compile(previous, true)
    } } })
  }
  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }))
    link.download = sample.id + '.ys'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000)
  }
  function locate(line: number) {
    play(false)
    list(false)
    focus({ line })
  }
  function toggle(address: number) {
    const next = new Set(marks)
    if (next.has(address)) next.delete(address)
    else next.add(address)
    mark(next)
  }
  function move(direction: 'back' | 'step' | 'reset' | 'fast') {
    if (!machine) return
    play(false)
    if (direction === 'reset') machine.reset()
    if (direction === 'back') machine.undo()
    if (direction === 'step') machine.step()
    refresh(direction === 'fast' ? machine.run(marks, MAX_RUN) : undefined)
  }
  function startOrPause() {
    if (!machine) return
    if (running) { play(false); return }
    if (stopped) machine.reset()
    start.current = machine.steps
    refresh()
    play(true)
  }
  function keyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.nativeEvent.isComposing || event.defaultPrevented || help) return
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault()
      compile(source)
    } else if (event.key === 'F7' || event.key === 'F8') {
      event.preventDefault()
      if (event.key === 'F7' && machine?.canUndo) move('back')
      if (event.key === 'F8' && !stopped) move('step')
    }
  }

  useEffect(() => {
    if (!running || !machine) return
    const stopIfHidden = () => { if (document.hidden) play(false) }
    document.addEventListener('visibilitychange', stopIfHidden)
    const timer = window.setTimeout(() => {
      if (document.hidden || document.querySelector('[role="dialog"]')) { play(false); return }
      const why = machine.run(marks, 1)
      const finished = why !== 'limit' || machine.steps - start.current >= MAX_RUN
      refresh(finished ? why : undefined)
      if (finished) play(false)
    }, 750 / speed)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', stopIfHidden)
    }
  }, [running, machine, tick, marks, speed])

  const playLabel = running ? '暂停' : stopped ? '重新运行' : '运行'
  const shared = { program, active, toggle, marks }
  return <section className="y86" aria-label="Y86-64 工作台" onKeyDown={keyDown} data-reduced={book.reduced}>
    <div className="y86-intro">
      <h1>Y86-64 工作台</h1>
      <Button variant="ghost" size="sm" onClick={() => { play(false); explain(true) }}>
        <CircleHelp/>使用说明
      </Button>
    </div>
    <p className="y86-task">{task}</p>
    <div className="y86-window">
      <div className="y86-toolbar">
        <div className="y86-files">
          <label className="y86-select y86-samples">
            <select aria-label="切换汇编示例" value={sample.id}
              onChange={e => open(SAMPLES.find(s => s.id === e.target.value)!)}>
              {SAMPLES.map(s => <option value={s.id} key={s.id}>{s.title}{drafts.has(s.id) ? ' · 已改动' : ''}</option>)}
            </select>
            <ChevronDown size={15}/>
          </label>
          <Tool label="还原示例源码" disabled={!edited} onClick={restore}><Undo2/></Tool>
          <Tool label="下载 .ys 源码" onClick={download}><Download/></Tool>
          <Button size="sm" variant={stale || errors.length ? 'default' : 'outline'} onClick={() => compile(source)}
            title="Ctrl / ⌘ + Enter" className="y86-compile">编译<CornerDownLeft/></Button>
        </div>
        <div className="y86-controls">
          <Tool label="回到执行起点" disabled={!machine || (!running && !machine.steps && !atMark)}
            onClick={() => move('reset')}><RotateCcw/></Tool>
          <Tool label="后退一条指令" tip="后退一条指令 · F7" disabled={!machine?.canUndo}
            onClick={() => move('back')}><StepBack/></Tool>
          <Button className="y86-play" size="sm" onClick={startOrPause} disabled={!machine} aria-label={playLabel}>
            {running ? <Pause fill="currentColor"/> : <Play fill="currentColor"/>}{stopped ? '重跑' : playLabel}
          </Button>
          <Tool label="单步执行" tip="单步执行 · F8" disabled={!machine || stopped}
            onClick={() => move('step')}><StepForward/></Tool>
          <Tool label={marks.size ? '快进至下一断点或结束' : '快进到结束'} disabled={!machine || stopped}
            onClick={() => move('fast')}><FastForward/></Tool>
          <label className="y86-select y86-speed">
            <select aria-label="执行速度" value={speed} onChange={e => pace(Number(e.target.value))}>
              {[0.5, 1, 2, 4, 8].map(n => <option key={n} value={n}>{n}×</option>)}
            </select>
            <ChevronDown size={14}/>
          </label>
        </div>
      </div>

      {machine && <Y86Instruction pc={machine.pc64} instruction={next ?? null} flags={machine.cc} stopped={stopped} changed={changed}/>}
      <div className="y86-status" role="status" aria-live={running ? 'off' : 'polite'}
        data-kind={problem ? 'error' : atMark || reason === 'limit' ? 'stop' : stale ? 'stale' : running ? 'running' : 'ok'}>
        <strong>{status}</strong>
        {machine && <span>{machine.steps} 步</span>}
        <p>{last && !atMark && reason !== 'limit' && <code>{last.mnemonic}</code>}{detail}</p>
        {machine?.error && active && <button type="button" onClick={() => locate(active.line)}>定位第 {active.line} 行</button>}
      </div>
      <div className="y86-panels">
        <section className="y86-source" aria-label="源程序和机器码">
          <div className="y86-strip">
            <div role="group" className="y86-segments" aria-label="查看程序">
              <button type="button" aria-pressed={!listing} onClick={() => list(false)}>源码</button>
              <button type="button" aria-pressed={listing} disabled={!program} onClick={() => list(true)}>机器码</button>
            </div>
            {program && marks.size ? <button type="button" className="y86-clear" onClick={() => mark(new Set())}>
              清除 {marks.size} 个断点
            </button> : <span>{listing ? '编译时的字节' : source.split('\n').length + ' 行'}</span>}
          </div>
          {listing && program ? <Y86Listing {...shared} locate={locate} inspect={address => watch({ address })}/> :
            <Y86Editor key={sample.id} {...shared} source={source} step={machine?.steps ?? 0}
              error={errorLine} target={target} update={editSource}/>}
        </section>
        {machine ? <Y86Inspect key={sample.id} machine={machine} program={machine.program} target={address} start={sample.watch}/> :
          <div className="y86-diagnostics">
            {errors.length ? <>
              <h2><TriangleAlert size={18}/>编译诊断</h2>
              {errors.map((issue, i) => <button key={i} type="button" onClick={() => locate(issue.line)}>
                <b>第 {issue.line} 行</b><span>{issue.message}</span>
              </button>)}
            </> : <>
              <h2>准备好后，编译这段源码</h2>
              <p>编译会把汇编指令转成机器码，并重置寄存器、内存和断点。</p>
              <p><kbd>Ctrl</kbd> 或 <kbd>⌘</kbd> + <kbd>Enter</kbd></p>
            </>}
          </div>}
      </div>
    </div>
    <div className="y86-related">
      <span>相关小节</span>
      <a href="#/learn/4.1/concept">4.1　Y86-64 指令集体系结构<ArrowRight size={15}/></a>
      <a href={'#/learn/' + chapter + '/concept'}>{chapter}　{title}<ArrowRight size={15}/></a>
    </div>
    {help && <Help close={() => explain(false)}/>}
  </section>
}

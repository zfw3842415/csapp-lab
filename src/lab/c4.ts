import { num, range, row, select, table, trace, type Demo, type Frame } from './model'

const hex = (n: number, len = 2) => n.toString(16).toUpperCase().padStart(len, '0')
const bits = (n: number, len = 4) => n.toString(2).padStart(len, '0')

// The constant is a 64-bit word even for the small, editable values in this lab.
function littleEndian(n: number) {
  const word = BigInt.asUintN(64, BigInt(n))
  return range(8).map(i => Number((word >> BigInt(i * 8)) & 255n))
}

const moves = ['irmovq', 'rmmovq', 'mrmovq']
const registers: Record<string, number> = { '%rax': 0, '%rcx': 1, '%r10': 10, '%r14': 14 }
const encoding: Demo = {
  title: '把一条传送指令装进 10 个字节',
  how: '切换传送方向，改变寄存器和十进制常数。地址从左到右、从上到下递增，字节用十六进制表示。',
  controls: [
    select('指令', moves), select('寄存器', Object.keys(registers), 'reg', '%r10'),
    num('立即数或位移', 4660, -32768, 32767),
  ],
  presets: [
    { label: '拆开 0x1234', params: { mode: 'irmovq', reg: '%r10', n: '4660' } },
    { label: '负位移读数', params: { mode: 'mrmovq', reg: '%rcx', n: '-300' } },
    { label: '写到基址', params: { mode: 'rmmovq', reg: '%r14', n: '0' } },
  ],
  build({ mode, reg, n }) {
    const imm = mode === 'irmovq'
    const store = mode === 'rmmovq'
    const asm = imm ? `irmovq $${n}, ${reg}` : store ? `rmmovq ${reg}, ${n}(%rdi)` : `mrmovq ${n}(%rdi), ${reg}`
    const icode = 3 + moves.indexOf(mode)
    const rA = imm ? 15 : registers[reg], rB = imm ? registers[reg] : 7
    const bytes = [icode << 4, (rA << 4) | rB, ...littleEndian(+n)]
    const word = bytes.slice(2).reduceRight((acc, b) => (acc << 8n) | BigInt(b), 0n)
    const valC = Number(BigInt.asIntN(64, word))
    const addr = 65536 + valC
    const result = imm ? `${reg} ← ${valC}` : store ? `M₈[${addr}] ← 7` : `${reg} ← 42`
    const steps: [string, string, number][] = [
      ['确定字段边界', `从 PC = 0x20 开始。占 1 字节的操作码和 1 字节的寄存器描述符之后，给${imm ? '立即数' : '位移'}留出 8 字节。每两位十六进制数占一格。`, 0],
      ['拼出第一个字节', `高 4 位放指令码 ${icode}，低 4 位放功能码 0。按位拼接得到 ${bits(icode)} 0000，即 0x${hex(bytes[0])}。`, 1],
      ['找准两个寄存器编号', imm
        ? `源操作数来自指令本身，rA 用 F 占位。目的寄存器 ${reg} 的编号 ${hex(rB, 1)} 写在低 4 位。`
        : `高 4 位 rA 指定${store ? '要写出的' : '接收数据的'}寄存器 ${reg}。低 4 位 rB 指定基址寄存器 %rdi，编号为 7。`, 2],
      ['先放最低的 16 位', `把 ${n} 表示成 64 位补码。最低 8 位 ${hex(bytes[2])} 置于 0x22，再把次低 8 位 ${hex(bytes[3])} 置于 0x23。小端序只调整多字节字段内部的次序。`, 4],
      ['补齐整个常数字段', `本例的输入落在有符号 16 位范围内，余下 6 字节都填 ${hex(bytes[4])}。读回 0x22 到 0x29 的 8 字节，按有符号数解释得到 ${valC}。`, 10],
      ['按字节数推进 PC', `${imm ? '把常数直接送入寄存器。' : `设 %rdi = 65536，地址为 65536 + (${valC}) = ${addr}。${store ? `原来 ${reg} = 7。` : '该处原有的 8 字节整数为 42。'}`}${result}。顺序地址是 0x20 + 10 字节 = 0x2A，条件码保持原值。`, 10],
    ]
    return steps.map(([title, text, length], i) => {
      const prev = i ? steps[i - 1][2] : 0
      const cells = bytes.map((b, j) => j < length ? hex(b) : '··')
      const marks = (start: number, end: number) => range(end - start).filter(j => j + start >= prev && j + start < length)
      return {
        title, text, label: ['布局', '操作码', '寄存器', '低位', '高位', '结果'][i],
        fig: trace([
          row('0x20–21', cells.slice(0, 2), marks(0, 2), 'blue', '指令头'),
          row('0x22–25', cells.slice(2, 6), marks(2, 6), 'violet', '低 32 位'),
          row('0x26–29', cells.slice(6), marks(6, 10), 'violet', '高 32 位'),
          row('PC', i === 5 ? ['0x20', '→', '0x2A'] : '0x20', i === 5 ? [2] : [], 'teal'),
        ], asm, i === 5 ? result : '每格 1 字节，地址按十六进制标注'),
        data: { bytes: bytes.slice(0, length), pc: i === 5 ? 42 : 32, valC: length === 10 ? valC : null, result: i === 5 ? result : null },
      }
    })
  },
}

// This four-bit teaching circuit places an ALU beside an HCL priority multiplexer.
const actions = ['累加', '装载', '保持', '清零']
const circuit: Demo = {
  title: '时钟沿到来时，寄存器会收到什么',
  how: '选择操作并设置 4 位寄存器 Q 与输入 X。比较上升沿前后的组合输出 D 和寄存器 Q，输入信号始终保持不变。',
  controls: [select('操作', actions), num('初始 Q', 13, 0, 15, 'q'), num('输入 X', 6, 0, 15, 'x')],
  presets: [
    { label: '丢弃最高进位', params: { mode: '累加', q: '13', x: '6' } },
    { label: '两条条件同时成立', params: { mode: '清零', q: '11', x: '9' } },
    { label: '保持输出', params: { mode: '保持', q: '4', x: '12' } },
    { label: '直接装入', params: { mode: '装载', q: '7', x: '15' } },
  ],
  build({ mode, q, x }) {
    const op = actions.indexOf(mode), start = +q, input = +x
    const guards = ['op == 3', 'op in {2,3}', 'op == 1', '1']
    const matches = [op === 3, [2, 3].includes(op), op === 1, true]
    const pick = matches.indexOf(true)
    const candidates = (v: number) => [0, v, input, (v + input) & 15]
    const next = candidates(start)[pick], after = candidates(next)[pick]
    const descriptions: [string, string][] = [
      ['固定输入引脚', `Q 当前为 ${start}，X 为 ${input}。操作码 op 的两位二进制是 ${bits(op, 2)}，即十进制 ${op}。观察组合电路怎样生成下一次要写入的 D。`],
      ['所有条件并行求值', `加法器算出 ${start} + ${input} = ${start + input}，只保留低 4 位 ${bits(candidates(start)[3])}。比较器同时工作，表中有 ${matches.filter(Boolean).length} 项为真，最后一项恒为真。`],
      ['多路选择器按优先级取值', `HCL 从上到下采用第一条为真的分支。第 ${pick + 1} 项选出 ${next}，送到 D。${op === 3 ? '清零排在保持之前，即使两项都匹配也只采用清零。' : '时钟沿尚未来到，Q 仍保存原值。'}`],
      ['上升沿采样 D', `上升沿把稳定的 D = ${next} 存入寄存器，Q 从 ${start} ${next === start ? '保持为' : '更新到'} ${next}。一个时钟沿只采样一次。`],
      ['反馈后重新求值', `Q = ${next} 反馈到组合电路，X 仍为 ${input}，新的 D 为 ${after}。下一个上升沿到来之前，Q 保持 ${next}，不会跟着 D 连续改变。`],
    ]
    return descriptions.map(([title, text], i) => {
      const qOut = i >= 3 ? next : start
      const d = i < 2 ? null : i === 4 ? after : next
      const data = candidates(i === 4 ? next : start).map((v, j) =>
        [guards[j], i ? (matches[j] ? '1' : '0') : '·', ['0', 'Q', 'X', 'Q + X'][j], i ? bits(v) : '····'])
      return {
        title, text, label: ['输入', '逻辑', '选择', '采样', '反馈'][i],
        fig: table(['条件', '真值', '来源', '低 4 位'], data, i < 2 ? undefined : pick,
          `op = ${bits(op, 2)}₂　X = ${bits(input)}　${i === 3 ? '↑ 边沿采样' : i === 4 ? '边沿后' : '边沿前'}`,
          `D = ${d ?? '？'}　→　Q = ${qOut}　·　${i === 3 ? '表中为采样前的候选值' : '从上往下选第一项真值 1'}`),
        data: { op, x: input, q: qOut, d, pick: i < 2 ? null : pick, matches: i ? matches : [] },
      }
    })
  },
}

const stackOps = ['pushq %rax', 'popq %rax', 'pushq %rsp', 'popq %rsp']
const seq: Demo = {
  title: '跟踪一条栈指令的六个阶段',
  how: '六步都在 SEQ 的一个时钟周期内。数值按十进制显示，假设访存有效。参数 n 给 pushq %rax 提供寄存器初值，其他情况用作所访问栈槽的初值。',
  controls: [select('栈指令', stackOps), num('初始 %rsp', 128, 64, 240, 'sp'), num('初始数据 n', 40, 0, 255)],
  presets: [
    { label: '压入普通数据', params: { mode: 'pushq %rax', sp: '128', n: '40' } },
    { label: '弹出到 %rax', params: { mode: 'popq %rax', sp: '128', n: '40' } },
    { label: '保存原栈顶', params: { mode: 'pushq %rsp', sp: '192', n: '0' } },
    { label: '两个写口同址', params: { mode: 'popq %rsp', sp: '192', n: '88' } },
  ],
  build(v) {
    const push = v.mode.startsWith('pushq'), rsp = v.mode.endsWith('%rsp')
    const sp = +v.sp, n = +v.n, pc = 256, valP = pc + 2
    const oldRax = push && !rsp ? n : 0, oldMem = push && !rsp ? 0 : n
    const valA = push && !rsp ? oldRax : sp, valB = sp
    const valE = valB + (push ? -8 : 8)
    const addr = push ? valE : valA, valM = push ? null : oldMem
    const nextSp = rsp && valM !== null ? valM : valE
    const nextRax = !rsp && valM !== null ? valM : oldRax
    const nextMem = push ? valA : oldMem
    const data = { push, rsp, sp, n, pc, valP, valA, valB, valE, valM, addr, nextSp, oldRax, oldMem, nextRax, nextMem }
    const instructions: [string, string][] = [
      ['取指', `PC = ${pc}，读出 ${push ? 'A0' : 'B0'} ${rsp ? '4F' : '0F'} 两个十六进制字节。没有常数字段，顺序地址 valP = ${pc} + 2 = ${valP}。`],
      ['译码', `A 口读 ${push && !rsp ? '%rax' : '%rsp'}，得到 valA = ${valA}。B 口读 %rsp，得到 valB = ${valB}。${push ? '压栈保存的是这里读到的旧值。' : 'A 给出原栈顶地址，B 供加法器使用。'}`],
      ['执行', `每个栈槽占 8 字节。ALU 算出 valE = ${sp} ${push ? '−' : '+'} 8 = ${valE}。此时 %rsp 仍是 ${sp}，栈指令也不更新条件码。`],
      ['访存', push ? `用新地址 valE = ${addr}，将 valA = ${valA} 写到地址 ${addr} 至 ${addr + 7}。${rsp ? '因此压入的是旧栈顶指针。' : '地址向小的一端移动。'}`
        : `用旧栈顶 valA = ${addr}，从地址 ${addr} 至 ${addr + 7} 读出 valM = ${valM}。读操作不会擦除原来的 8 字节。`],
      ['写回', push ? `E 写口将 valE = ${valE} 写入 %rsp。M 写口不工作，%rax 保持 ${oldRax}。` : rsp
        ? `E、M 两个写口都指向 %rsp。按 Y86-64 的规则，M 口的 valM = ${valM} 优先于 E 口的 valE = ${valE}，所以最终 %rsp = ${nextSp}。`
        : `E 口把 valE = ${valE} 写回 %rsp，M 口把 valM = ${valM} 写回 %rax。两个不同的寄存器在同一时钟沿更新。`],
      ['更新 PC', `下一条指令从 valP = ${valP} 取。这里按数据依赖拆成六步，实际由同一时钟沿提交写入。此时 %rsp = ${nextSp}，%rax = ${nextRax}。`],
    ]
    return instructions.map(([label, text], i) => ({
      label, title: `${label} · ${['Fetch', 'Decode', 'Execute', 'Memory', 'Write back', 'PC update'][i]}`, text, data,
      fig: trace([
        row('PC', [String(i < 5 ? pc : valP), `valP=${valP}`], [i === 5 ? 0 : 1], 'violet'),
        row('读口', i < 1 ? ['A', 'B'] : [`A=${valA}`, `B=${valB}`], i === 1 ? [0, 1] : []),
        row('ALU', i < 2 ? '待计算' : `valE=${valE}`, i === 2 ? [0] : [], 'blue'),
        row(i === 3 && push ? '待写内存' : '内存', [i < 3 ? '地址待定' : `M₈[${addr}]`, String(i === 5 ? nextMem : oldMem), ...(push && i >= 3 && i < 5 ? [`→ ${nextMem}`] : [])], i === 3 ? [0, push ? 2 : 1] : [], 'amber'),
        row(i === 4 ? '写回值' : '寄存器', [`%rsp=${i >= 4 ? nextSp : sp}`, `%rax=${i >= 4 ? nextRax : oldRax}`], i === 4 ? (push || rsp ? [0] : [0, 1]) : [], 'teal'),
      ], `${v.mode}　·　${label}`, '同一周期内展示信号和待写值，时钟沿统一更新状态'),
    }))
  },
}

const layouts: Record<string, number[]> = {
  '单段': [300], '三段均衡': [100, 100, 100], '三段失衡': [50, 150, 100], '六段均衡': [50, 50, 50, 50, 50, 50],
}
const throughput: Demo = {
  title: '同样的 300 ps 电路，分几段更快',
  how: '任务互相独立，每段末尾的寄存器开销相同。比较首个任务的延迟和整批用时。1 ps 是一万亿分之一秒。',
  controls: [
    select('切分方式', Object.keys(layouts), 'mode', '三段均衡'),
    num('任务数', 5, 1, 8), num('寄存器开销（ps）', 20, 0, 60, 'h'),
  ],
  presets: [
    { label: '单段基准', params: { mode: '单段', n: '5', h: '20' } },
    { label: '均匀切分', params: { mode: '三段均衡', n: '5', h: '20' } },
    { label: '一段拖慢全线', params: { mode: '三段失衡', n: '5', h: '20' } },
    { label: '只跑一个任务', params: { mode: '六段均衡', n: '1', h: '20' } },
  ],
  build(v) {
    const delays = layouts[v.mode], n = +v.n, h = +v.h
    const k = delays.length, slow = Math.max(...delays), period = slow + h
    const latency = k * period, cycles = k + n - 1
    const baseline = n * (delays.reduce((a, b) => a + b) + h)
    const frames: Frame[] = []
    function add(phase: string, cycle: number, label: string, title: string, text: string) {
      // A slot is occupied during this cycle. The two counters are sampled at its end.
      const slots = range(k).map(i => cycle - i > 0 && cycle - i <= n ? cycle - i : 0)
      const done = Math.max(0, cycle - k + 1), elapsed = cycle * period
      frames.push({
        title, text, label,
        data: { phase, cycle, delays, period, slots, done, elapsed, n, h, latency, baseline },
        fig: trace([
          row('段号', range(k).map(i => `S${i + 1}`)),
          row('逻辑 / ps', delays.map(String), range(k).filter(i => delays[i] === slow), 'amber'),
          row('本拍任务', slots.map(s => s ? `#${s}` : '—'), range(k).filter(i => slots[i] > 0), 'blue'),
          row('拍末', [`完成 ${done}/${n}`, `${elapsed} ps`], cycle >= k ? [0] : [], 'teal'),
        ], `${v.mode}　·　${cycle === 0 ? '启动前' : `第 ${cycle} 拍`}`, phase === 'setup'
          ? `组合逻辑共 300 ps，每段另有 ${h} ps 寄存器开销`
          : `周期 ${period} ps　·　单个任务延迟 ${latency} ps`),
      })
    }
    add('setup', 0, '切分', '先看每段的组合延迟', `300 ps 的工作分成 ${k} 段，共有 ${n} 个独立任务。各段共用时钟，先找出哪一段需要等得最久。`)
    add('ready', 0, '定周期', '由最慢的一段定时', `最慢的组合逻辑耗时 ${slow} ps，加上寄存器开销 ${h} ps，周期为 ${period} ps。一个任务要走完 ${k} 段，延迟为 ${latency} ps。`)
    for (let t = 1; t <= cycles; t++) {
      const out = t - k + 1
      const feed = t <= n ? `任务 #${t} 进入第 1 段` : '入口已经没有新任务'
      const title = out < 1 ? '首个任务仍在途中' : out === 1 ? '首个结果到达出口' : t === cycles ? '最后一个任务离开' : '每拍再完成一个任务'
      const text = out < 1
        ? `${feed}。第 ${t} 拍里，任务 #1 在第 ${t} 段工作。再过 ${k - t} 拍，才能读到第一个结果。`
        : `${feed}。任务 #${out} 在本拍末完成，从启动到现在用了 ${t} × ${period} = ${t * period} ps。还剩 ${n - out} 个任务。`
      add('run', t, `第 ${t} 拍`, title, text)
    }
    add('summary', cycles, '对比', '首项延迟与整批用时',
      `首项占 ${k} 拍，其余 ${n - 1} 项各多用一拍，整批共 ${cycles * period} ps。单段基准需 ${baseline} ps，加速比为 ${(baseline / (cycles * period)).toFixed(2)}。若持续供给，稳态吞吐量约为每秒 ${(10000 / period).toFixed(2)} 亿个任务。`)
    return frames
  },
}

type Op = {
  id: string
  asm: string
  kind: 'load' | 'imm' | 'add' | 'je'
  dst?: string
  src?: string
  srcB?: string
  constant?: number
  // Values travel with the instruction, including across stalls and bubbles.
  valA?: number
  valB?: number
  address?: number
  output?: number
}
const policies = ['加载后使用', '插入独立指令', '算术转发', '分支误判']
const pipe: Demo = {
  title: '跟着一条依赖穿过 PIPE',
  how: '按拍观察 F 取指、D 译码、E 执行、M 访存和 W 写回。只跟踪三条有效指令，末条之后停止取指。对比调整指令顺序前后的气泡数。',
  controls: [select('指令安排', policies), num('送往 %rax 的数', 12, 1, 30)],
  presets: [
    { label: '读完立刻加', params: { mode: '加载后使用', n: '12' } },
    { label: '穿插无关工作', params: { mode: '插入独立指令', n: '12' } },
    { label: '直接转发', params: { mode: '算术转发', n: '19' } },
    { label: '撤销错路', params: { mode: '分支误判', n: '7' } },
  ],
  build({ mode, n }) {
    const branch = mode === '分支误判', load = mode === '加载后使用' || mode === '插入独立指令'
    const source: Op = load
      ? { id: 'A', asm: 'mrmovq 0(%rdi), %rax', kind: 'load', srcB: '%rdi', constant: 0, dst: '%rax' }
      : branch ? { id: 'B', asm: `irmovq $${n}, %rax`, kind: 'imm', dst: '%rax', constant: +n }
      : { id: 'A', asm: 'addq %rsi, %rax', kind: 'add', src: '%rsi', srcB: '%rax', dst: '%rax' }
    const add: Op = { id: branch ? 'C' : 'B', asm: 'addq %rax, %rbx', kind: 'add', src: '%rax', srcB: '%rbx', dst: '%rbx' }
    const independent: Op = { id: 'C', asm: 'irmovq $1, %rcx', kind: 'imm', dst: '%rcx', constant: 1 }
    const jump: Op = { id: 'A', asm: 'je T', kind: 'je' }
    const wrong: Op[] = [
      { id: 'X', asm: 'irmovq $99, %rbx', kind: 'imm', dst: '%rbx', constant: 99 },
      { id: 'Y', asm: 'irmovq $0, %rax', kind: 'imm', dst: '%rax', constant: 0 },
    ]
    const order = branch ? [jump, source, add] : mode === '插入独立指令' ? [source, independent, add] : [source, add, independent]
    const program = Object.fromEntries((branch ? [...order, ...wrong] : order).map(op => [op.id, op.asm]))
    const reg: Record<string, number> = { '%rax': 0, '%rbx': 5, '%rcx': 0, '%rsi': +n, '%rdi': 96 }
    const memory: Record<number, number> = { 96: +n }
    const stages = ['F', 'D', 'E', 'M', 'W']
    const frames: Frame[] = [], history: string[][] = []
    // undefined is an idle slot, null is an explicit control bubble.
    type Slot = Op | undefined | null
    let queue = branch ? [jump, ...wrong] : [...order]
    let pipeSlots: Slot[] = [queue.shift(), undefined, undefined, undefined, undefined]
    let done = 0
    while (pipeSlots.some(Boolean)) {
      const cycle = frames.length + 1
      const [f, d, e, m, w] = pipeSlots
      const slots = pipeSlots.map(s => s === null ? '○' : s?.id ?? '')
      const loadUse = e?.kind === 'load' && [d?.src, d?.srcB].includes(e.dst)
      const miss = e?.kind === 'je' // In the branch scenario ZF is fixed at zero.
      const stall = loadUse ? [0, 1] : []
      const bubble = miss ? [1, 2] : loadUse ? [2] : []
      const exec = e && { ...e }
      if (exec?.kind === 'imm') exec.output = exec.constant
      if (exec?.kind === 'add') exec.output = exec.valA! + exec.valB!
      if (exec?.kind === 'load') exec.address = exec.valB! + exec.constant!
      const mem = m && { ...m }
      if (mem?.kind === 'load') mem.output = memory[mem.address!]
      const decode = d && { ...d }
      const forward: number[] = []
      let value: number | null = null
      if (decode && !loadUse && !miss) {
        // These short sequences have at most one bypassed operand per cycle.
        const sources = [exec, mem, w]
        const read = (src: string) => {
          const port = sources.findIndex(s => s?.dst === src && s.output !== undefined)
          if (port < 0) return reg[src]
          forward.push(2 + port, 1)
          value = sources[port]!.output!
          return value
        }
        if (decode.src) decode.valA = read(decode.src)
        if (decode.srcB) decode.valB = read(decode.srcB)
      }
      if (w) {
        done++
        if (w.dst && w.output !== undefined) reg[w.dst] = w.output
      }

      let title = '指令向后推进'
      let text = [f && `${f.id} 取指`, d && `${d.id} 译码`, e && `${e.id} 执行`, m && `${m.id} 通过访存段`, w && `${w.id} 完成`].filter(Boolean).join('，') + '。'
      if (cycle === 1) {
        title = '从取指段开始'
        text = `初始 %rbx = 5。${branch ? 'ZF = 0。PIPE 预测 je 跳转，下一拍从目标 T 取 X。' : `${load ? `%rdi = 96，该处的 8 字节整数为 ${n}。` : `%rax = 0，%rsi = ${n}。`}${order.map(op => op.id).join(' → ')} 为取指顺序，B 需要 A 产生的新 %rax。`}`
      } else if (loadUse) {
        title = '地址已算出，数据还没到'
        text = `E 中的 A 刚算出地址 ${exec!.address}，D 中的 B 已需要加载值。冻结 F、D 一拍，在 E 的入口放入气泡。A 仍会前进到 M。`
      } else if (miss) {
        title = '分支判断推翻预测'
        text = 'E 中的 A 判断出 ZF = 0，je 实际不跳转。D 中的 X 和 F 中的 Y 作废。下拍 D、E 都是气泡，F 改取顺序地址上的 B。'
      } else if (forward.length) {
        title = `${stages[forward[0]]} → D 转发 ${value}`
        text = `${forward[0] === 3 ? 'M 的读数已到达' : 'E 的结果已经可用'}。把 ${value} 直接送到 D 中的 ${d!.id}，无需等 ${source.id} 写回。下一拍，加法器就能用这个新值。`
      } else if (exec?.kind === 'add' && exec.dst === '%rbx') {
        title = '加法器用上转发值'
        text = `${exec.id} 在 E 算出 ${exec.valB} + ${exec.valA} = ${exec.output}。这个结果还要随指令经过 M 和 W，当前 %rbx 仍是 ${reg['%rbx']}。`
      } else if (e?.kind === 'load') {
        title = '让独立指令填补等待'
        text = 'A 在 E 计算地址，D 中的 C 不读 %rax。两条指令都能前进。下一拍 B 进入 D 时，A 恰好在 M 读出数据。'
      } else if (branch && m?.kind === 'je') {
        title = '取回正确路径'
        text = 'M 保存着分支的顺序地址，取指段据此读入 B。两条错路指令都没有机会写寄存器。'
      } else if (w?.kind === 'add' && w.dst === '%rbx') {
        title = '加法结果写回'
        text = `${w.id} 从 W 把 ${w.output} 写入 %rbx。后续独立指令不会再修改它。`
      }
      if (done === order.length) {
        title = '三条有效指令全部完成'
        text = `本拍完成 ${w!.id}，最终 %rbx = ${reg['%rbx']}。理想情况需要 3 + 4 = 7 拍，本次用 ${cycle} 拍，额外损失 ${cycle - 7} 拍。短序列还包含流水线填充和排空时间。`
      }
      const action = stall.length ? '冻结 F、D，下一拍 E 插入气泡'
        : miss ? '取消 X、Y，下一拍 D、E 插入气泡'
        : forward.length ? `${stages[forward[0]]} → D　转发 ${value}` : '○ 为气泡，— 为空位'
      history.push([String(cycle), ...slots.map(s => s || '—')])
      frames.push({
        title, text, label: `第 ${cycle} 拍`,
        data: { cycle, slots, program, stall, bubble, forward, value, done, rax: reg['%rax'], rbx: reg['%rbx'], address: exec?.address ?? null },
        fig: table(['拍', ...stages], [...history], cycle - 1,
          `${action}　·　完成 ${done}/3　·　%rbx = ${reg['%rbx']}`,
          Object.entries(program).map(([key, asm]) => `${key}　${asm}`).join('　·　')),
      })
      if (miss) queue = [source, add]
      pipeSlots = [loadUse ? f : queue.shift(), miss ? null : loadUse ? d : f, miss || loadUse ? null : decode, exec, mem]
    }
    return frames
  },
}

export const demos: Record<string, Demo> = {
  '4.1': encoding,
  '4.2': circuit,
  '4.3': seq,
  '4.4': throughput,
  '4.5': pipe,
}

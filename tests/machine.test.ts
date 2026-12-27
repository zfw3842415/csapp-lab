import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { assemble, Machine, HISTORY_LIMIT, MAX_RUN, MEMORY_SIZE, SAMPLES, type Step } from '../src/machine'

const SIGN = 1n << 63n
const MASK = (1n << 64n) - 1n
const INITIAL = { zf: true, sf: false, of: false }

function machine(source: string) {
  const program = assemble(source)
  if (!program.ok) assert.fail(JSON.stringify(program.errors))
  return new Machine(program.program)
}

function sample(id: string) {
  const item = SAMPLES.find(s => s.id === id)
  assert.ok(item)
  return machine(item.source)
}

function step(m: Machine): Step {
  const trace = m.step()
  assert.ok(trace)
  assert.ok(trace.description)
  return trace
}

test('内置例程输出可核算，初始内存与其他实例相互隔离', () => {
  assert.ok(Object.isFrozen(SAMPLES) && SAMPLES.every(s => Object.isFrozen(s)))
  assert.deepEqual(SAMPLES.map(s => s.id), ['sum', 'swap', 'branch', 'overflow', 'immediate'])
  const sum = sample('sum')
  const other = new Machine(sum.program)
  assert.equal(sum.run(), 'stopped')
  assert.deepEqual([sum.pc, sum.status, sum.steps], [0x62, 'HLT', 25])
  assert.equal(sum.regs[0], 14n)
  assert.equal(sum.readWord(0x118), 14n)
  assert.equal(other.readWord(0x118), 0n)
  assert.equal(sum.step(), null)
  assert.equal(sum.run(), 'stopped')
  assert.equal(sum.steps, 25)
  sum.reset()
  assert.deepEqual(sum.memory, other.memory)
  assert.deepEqual(sum.regs, other.regs)
  assert.deepEqual(sum.cc, INITIAL)
  assert.deepEqual([sum.steps, sum.pc, sum.status, sum.last, sum.canUndo], [0, 0, 'AOK', null, false])

  const swap = sample('swap')
  swap.run()
  assert.deepEqual([swap.status, swap.steps, swap.pc], ['HLT', 12, 0x27])
  assert.deepEqual([swap.readWord(0x100), swap.readWord(0x108)], [34n, 21n])
  assert.deepEqual([swap.regs[0], swap.regs[4]], [7n, 0x300n])
  assert.deepEqual([swap.readWord(0x2f0), swap.readWord(0x2f8)], [7n, 0x27n])

  for (const x of [-5, 0, 5]) {
    const branch = machine(sample('branch').program.source.replace('$-5', '$' + x))
    branch.run()
    assert.equal(branch.readWord(0x100), BigInt(Math.abs(x)))
  }
  const compare = sample('overflow')
  compare.run()
  assert.deepEqual(compare.cc, { zf: false, sf: false, of: true })
  assert.deepEqual([compare.regs[0], compare.regs[2]], [SIGN - 1n, 1n])
})

test('立即数加法例程区分有符号溢出与结果为零，支持断点和回退', () => {
  const m = sample('immediate')
  const points = new Set([30, 50])
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.pc, 30)
  const add = step(m)
  assert.deepEqual([add.mnemonic, add.nextPc, add.access], ['iaddq', 40, undefined])
  assert.deepEqual(add.registers, [{ index: 0, before: SIGN - 1n, after: SIGN }])
  const overflow = { zf: false, sf: true, of: true }
  assert.deepEqual(m.cc, overflow)
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.readWord(0x100), SIGN)
  assert.equal(m.pc, 50)
  const zero = step(m)
  assert.deepEqual(zero.beforeCC, overflow)
  assert.equal(m.regs[2], 0n)
  assert.deepEqual(m.cc, { zf: true, sf: false, of: false })
  assert.ok(m.undo())
  assert.equal(m.regs[2], MASK)
  assert.deepEqual(m.cc, overflow)
  assert.deepEqual(step(m), zero)
  m.run()
  assert.deepEqual([m.status, m.pc, m.steps, m.readWord(0x108)], ['HLT', 70, 8, 0n])
})

test('iaddq 64 位边界运算只写目的寄存器，立即数加零仍重算条件码', () => {
  const values = [-SIGN, -SIGN + 1n, -8n, -1n, 0n, 1n, 8n, SIGN - 2n, SIGN - 1n]
  const pairs = values.flatMap(x => values.map(y => ({ x, y })))
  const m = machine(pairs.map(({ x, y }) => `irmovq $${x}, %rsp\niaddq $${y}, %rsp`).join('\n'))
  for (const { x, y } of pairs) {
    step(m)
    const before = [...m.regs]
    const result = (x + y) & MASK
    const sf = (result & SIGN) !== 0n
    const of = (x < 0n) === (y < 0n) && (x < 0n) !== sf
    const delta = step(m)
    assert.equal(delta.access, undefined)
    assert.equal(delta.nextPc - delta.pc, 10)
    assert.deepEqual(m.cc, { zf: result === 0n, sf, of })
    before[4] = result
    assert.deepEqual(m.regs, before)
  }
  assert.deepEqual(m.memory, m.program.bytes)
  const loop = machine('irmovq $3, %r14\nloop: iaddq $-1, %r14\njg loop\nhalt')
  loop.run()
  assert.deepEqual([loop.status, loop.steps, loop.regs[14], loop.cc], ['HLT', 8, 0n, INITIAL])
})

test('OPq 的 64 位环绕结果与三类条件码，独立按符号位验证溢出', () => {
  const cases = [-SIGN, -SIGN + 1n, -123n, -1n, 0n, 1n, 123n, SIGN - 2n, SIGN - 1n]
  const operations = {
    addq: (x: bigint, y: bigint) => x + y,
    subq: (x: bigint, y: bigint) => x - y,
    xorq: (x: bigint, y: bigint) => x ^ y,
    andq: (x: bigint, y: bigint) => x & y,
  }
  const rows = []
  for (const x of cases) for (const y of cases) for (const [op, calculate] of Object.entries(operations)) {
    const result = calculate(x, y) & MASK
    const signChanged = ((x ^ result) & SIGN) !== 0n
    const signsDiffer = ((x ^ y) & SIGN) !== 0n
    const of = signChanged && ((op === 'addq' && !signsDiffer) || (op === 'subq' && signsDiffer))
    rows.push({ x, y, op, result, flags: { of, zf: result === 0n, sf: (result & SIGN) !== 0n } })
  }
  const m = machine(rows.map(({ x, y, op }) => `irmovq $${x}, %rbx\nirmovq $${y}, %rax\n${op} %rax, %rbx`).join('\n'))
  for (const { x, y, op, result, flags } of rows) {
    const old = m.cc
    step(m)
    step(m)
    assert.deepEqual(m.cc, old)
    const delta = step(m)
    const context = `${op} with ${x} and ${y}`
    assert.deepEqual(delta.beforeCC, old)
    assert.equal(m.regs[3], result, context)
    assert.equal(m.regs[0], y & MASK)
    assert.deepEqual(m.cc, flags, context)
  }
  assert.equal(m.steps, 972)
})

test('jXX 与 cmovXX 均按有符号关系判断，涵盖两种溢出和等值', () => {
  for (const [x, y] of [[-SIGN, 1n], [SIGN - 1n, -1n], [-3n, -3n], [5n, 8n], [2n, -1n], [0n, 0n]]) {
    const cases = { le: x <= y, l: x < y, e: x === y, ne: x !== y, ge: x >= y, g: x > y }
    for (const [suffix, expected] of Object.entries(cases)) {
      const m = machine(`irmovq $${x}, %rbx
irmovq $${y}, %rax
irmovq $7, %rcx
subq %rax, %rbx
cmov${suffix} %rcx, %rdx
j${suffix} yes
no: halt
yes: halt`)
      m.run(new Set(), 4)
      const flags = m.cc
      assert.equal(step(m).taken, expected)
      assert.equal(m.regs[2], expected ? 7n : 0n)
      assert.equal(step(m).taken, expected)
      assert.equal(m.pc, m.program.labels.get(expected ? 'yes' : 'no'))
      assert.deepEqual(m.cc, flags)
    }
  }
})

test('未对齐读写、负位移和 64 位有效地址加法环绕', () => {
  const m = machine(`irmovq $0x1122334455667788, %r10
irmovq $0x10b, %rbx
rmmovq %r10, -8(%rbx)
irmovq $-1, %rbx
mrmovq 0x104(%rbx), %r11
halt`)
  m.run(new Set(), 2)
  const write = step(m)
  assert.deepEqual(write.access, { kind: 'write', address: 0x103, before: 0n, after: 0x1122334455667788n })
  assert.deepEqual([...m.memory.slice(0x102, 0x10c)], [0, 0x88, 0x77, 0x66, 0x55, 0x44, 0x33, 0x22, 0x11, 0])
  step(m)
  const read = step(m)
  assert.deepEqual(read.access, { kind: 'read', address: 0x103, before: m.regs[10], after: m.regs[10] })
  assert.deepEqual(read.registers, [{ index: 11, before: 0n, after: m.regs[10] }])
  assert.equal(m.regs[11], m.regs[10])
  assert.equal(m.readWord(MEMORY_SIZE - 8), 0n)
  for (const bad of [-1, 1.5, NaN, Infinity, MEMORY_SIZE - 7]) assert.equal(m.readWord(bad), null)
})

test('pushq %rsp 保存旧指针，popq %rsp 以栈中读出值为准', () => {
  const m = machine(`irmovq top, %rsp
pushq %rsp
popq %rax
irmovq $99, %rdx
pushq %rdx
popq %rsp
halt
.pos 0x10000
top:`)
  step(m)
  step(m)
  assert.equal(m.regs[4], 65528n)
  assert.equal(m.readWord(65528), 65536n)
  step(m)
  assert.equal(m.regs[0], 65536n)
  assert.equal(m.regs[4], 65536n)
  step(m)
  step(m)
  assert.deepEqual(step(m).registers, [{ index: 4, before: 65528n, after: 99n }])
  assert.equal(m.regs[4], 99n)
  assert.ok(m.undo())
  assert.equal(m.regs[4], 65528n)
  assert.ok(m.undo())
  assert.equal(m.readWord(65528), 65536n)
  assert.equal(m.regs[4], 65536n)
})

test('嵌套调用依次压入各自的后继地址并按相反次序返回', () => {
  const m = machine(`irmovq $0x200, %rsp
call outer
halt
outer: call inner
       ret
inner: irmovq $42, %rax
       ret`)
  step(m)
  assert.equal(step(m).nextPc, 20)
  assert.equal(m.readWord(0x1f8), 19n)
  assert.equal(step(m).nextPc, 30)
  assert.equal(m.readWord(0x1f0), 29n)
  step(m)
  assert.equal(step(m).nextPc, 29)
  assert.equal(m.regs[4], 0x1f8n)
  assert.equal(step(m).nextPc, 19)
  assert.equal(m.regs[4], 0x200n)
  assert.equal(m.regs[0], 42n)
  assert.equal(step(m).mnemonic, 'halt')
})

test('反向执行和重新执行还原每一步的 PC、状态、标志、寄存器和内存', () => {
  for (const { source } of SAMPLES) {
    const m = machine(source)
    const trace: Step[] = []
    while (m.status === 'AOK' && m.steps < 100) trace.push(step(m))
    assert.equal(m.status, 'HLT')
    const end = m.memory.slice()
    for (let i = trace.length - 1; i >= 0; i--) {
      const delta = trace[i]
      assert.equal(m.last, delta)
      assert.ok(m.undo())
      assert.equal(m.steps, i)
      assert.equal(m.status, 'AOK')
      assert.equal(m.pc64, delta.pc64)
      assert.deepEqual(m.cc, delta.beforeCC)
      for (const change of delta.registers) assert.equal(m.regs[change.index], change.before)
      if (delta.access) assert.equal(m.readWord(delta.access.address), delta.access.before)
    }
    assert.equal(m.undo(), false)
    assert.deepEqual(m.regs, new Array(15).fill(0n))
    assert.deepEqual(m.memory, m.program.bytes)
    for (const delta of trace) assert.deepEqual(step(m), delta)
    assert.deepEqual(m.memory, end)
  }
})

test('取指依据实时字节，后退可撤销对指令内存的写入', () => {
  const m = machine(`irmovq $0x10, %rax
irmovq next, %rdi
rmmovq %rax, (%rdi)
next: halt
halt`)
  assert.equal(m.decode(30)?.mnemonic, 'halt')
  m.run(new Set(), 3)
  assert.equal(m.decode()?.mnemonic, 'nop')
  assert.equal(step(m).mnemonic, 'nop')
  assert.equal(m.pc, 31)
  m.undo()
  m.undo()
  assert.equal(m.decode(30)?.mnemonic, 'halt')
  assert.equal(m.program.bytes[30], 0)
})

test('非法功能码或寄存器编码触发 INS，不执行任何部分写入', () => {
  for (const input of [
    '0x01', '0x64', '0x27', '0x77', '0xf0', '0x30,0x01', '0x30,0xff', '0x60,0xf1',
    '0x40,0x1f', '0xa0,0x00', '0xb0,0xff', '0xc1,0xf0', '0xc0,0x01', '0xc0,0xff',
  ]) {
    const m = machine(`.byte ${input}`)
    assert.equal(m.decode(), null)
    const delta = step(m)
    assert.equal(m.status, 'INS', input)
    assert.ok(m.error)
    assert.equal(m.pc, 0)
    assert.deepEqual(delta.registers, [])
    assert.equal(delta.access, undefined)
    assert.deepEqual(m.memory, m.program.bytes)
    assert.ok(m.undo())
    assert.equal(m.error, '')
    assert.equal(m.status, 'AOK')
  }
})

test('越界访问触发 ADR，写内存、写寄存器和更新栈指针保持原子性', () => {
  for (const op of ['pushq %rax', 'call 0x100', 'ret', 'popq %rax', 'rmmovq %rax, (%rsp)', 'mrmovq (%rsp), %rax']) {
    const sp = op.startsWith('push') || op.startsWith('call') ? 7 : 65529
    const m = machine(`irmovq $123, %rax\nirmovq $${sp}, %rsp\n${op}\nhalt`)
    m.run(new Set(), 2)
    const old = [...m.regs]
    const fault = step(m)
    assert.equal(m.status, 'ADR', op)
    assert.equal(m.pc, 20)
    assert.deepEqual(m.regs, old)
    assert.deepEqual(m.memory, m.program.bytes)
    assert.deepEqual(fault.registers, [])
    assert.equal(fault.access, undefined)
    assert.equal(m.step(), null)
    assert.ok(m.undo())
    assert.deepEqual([m.status, m.steps, m.pc, m.error], ['AOK', 2, 20, ''])
  }
})

test('完整 64 位跳转目标在下次取指时检查，区分越界和指令截断', () => {
  const far = machine('jmp 0xffffffffffffffff')
  assert.equal(step(far).nextPc64, MASK)
  assert.equal(far.pc64, MASK)
  assert.equal(far.status, 'AOK')
  assert.equal(far.decode(), null)
  assert.equal(step(far).pc64, MASK)
  assert.equal(far.status, 'ADR')
  assert.match(far.error, /0xffffffffffffffff/)
  far.undo()
  assert.equal(far.pc64, MASK)
  far.undo()
  assert.equal(far.pc64, 0n)
  const short = machine('jmp near\n.pos 65535\nnear: .byte 0x30')
  short.run()
  assert.equal(short.status, 'ADR')
  assert.equal(short.pc, 65535)
  assert.deepEqual(short.last?.bytes, [0x30])
  assert.equal(short.last?.mnemonic, 'irmovq')
  const partialAdd = machine('jmp near\n.pos 65527\nnear: .byte 0xc0, 0xf0, 1')
  partialAdd.run()
  assert.equal(partialAdd.status, 'ADR')
  assert.equal(partialAdd.last?.mnemonic, 'iaddq')
  assert.equal(partialAdd.last?.bytes.length, 9)
  assert.equal(partialAdd.regs[0], 0n)
  assert.deepEqual(partialAdd.cc, INITIAL)
})

test('断点在执行前暂停，继续可通过原地循环，单步、后退、重置清除命中标记', () => {
  const m = machine('nop\nloop: jmp loop')
  const points = new Set([0, 1])
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.steps, 0)
  assert.equal(m.run(points, 1), 'breakpoint')
  assert.equal(m.pc, 1)
  assert.equal(m.steps, 1)
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.steps, 2)
  m.undo()
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.steps, 1)
  step(m)
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.steps, 2)
  m.reset()
  assert.equal(m.run(points), 'breakpoint')
  assert.equal(m.steps, 0)
})

test('单次运行有硬上限，环形历史只回退最近的固定步数', () => {
  const m = machine('loop: jmp loop')
  for (const n of [-1, 0, NaN]) assert.equal(m.run(undefined, n), 'limit')
  assert.equal(m.steps, 0)
  assert.equal(m.run(undefined, Infinity), 'limit')
  assert.equal(m.steps, MAX_RUN)
  for (let n = 0; n < HISTORY_LIMIT; n++) assert.ok(m.undo())
  assert.equal(m.steps, MAX_RUN - HISTORY_LIMIT)
  assert.equal(m.canUndo, false)
  assert.equal(m.undo(), false)
  assert.equal(m.last?.mnemonic, 'jmp')
  m.run(undefined, 9)
  for (let n = 0; n < 9; n++) assert.ok(m.undo())
  assert.equal(m.undo(), false)
  m.reset()
  assert.equal(m.last, null)
  assert.equal(m.steps, 0)
})

test('历史跨越环形边界后，连续覆盖同一内存位置仍能精确还原', () => {
  const m = machine(`irmovq $1, %rax
irmovq cell, %rdi
loop: addq %rax, %rcx
      rmmovq %rcx, (%rdi)
      jmp loop
.pos 0x100
cell: .quad 0`)
  m.run(undefined, 17)
  assert.equal(m.readWord(0x100), 5n)
  const checkpoint = { memory: m.memory.slice(), regs: [...m.regs], pc: m.pc, cc: m.cc, last: m.last }
  m.run(undefined, HISTORY_LIMIT)
  assert.equal(m.readWord(0x100), 5n + BigInt(Math.floor((HISTORY_LIMIT + 1) / 3)))
  for (let n = 0; n < HISTORY_LIMIT; n++) assert.ok(m.undo())
  assert.equal(m.canUndo, false)
  assert.deepEqual({ memory: m.memory, regs: m.regs, pc: m.pc, cc: m.cc, last: m.last }, checkpoint)
  m.run(undefined, 3)
  assert.equal(m.readWord(0x100), 6n)
  assert.equal(m.pc, checkpoint.pc)
})

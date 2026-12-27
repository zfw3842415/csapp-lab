import assert from 'node:assert/strict'
import test from 'node:test'
import { demos } from '../src/lab/c4'
import { defaults, type Values } from '../src/lab/model'
import notes from '../src/course/notes/4.json'
import meta from '../src/course/notes/meta-4.json'
import inquiries from '../src/course/inquiries/4.json'

function run(id: string, values: Values) {
  const demo = demos[id]
  return demo.build({ ...defaults(demo), ...values }).map(frame => {
    assert.ok(frame.data, id)
    return frame.data
  })
}

test('第 4 章印刷页、预设与预测区间逐项对应', () => {
  const pages = [
    [245, 245, 246, 250, 251, 255],
    [257, 257, 258, 261, 262],
    [264, 272, 274, 277],
    [282, 284, 284, 287],
    [288, 289, 292, 293, 295, 306, 308, 314, 322, 323],
  ]
  assert.deepEqual(notes.map(section => section.page), [245, 256, 264, 282, 288])
  assert.deepEqual(notes.map(section => section.topics.map(topic => topic[2])), pages)
  assert.deepEqual(meta['4'].summary, ['4.6', 325])
  assert.deepEqual(notes.map(section => section.id), Object.keys(demos))
  assert.deepEqual(Object.keys(inquiries), Object.keys(demos))
  for (const { id, topics, quiz } of notes) {
    topics.forEach((topic, i) => assert.equal(topic[0], `${id}.${i + 1}`))
    assert.ok(quiz.length >= 2 && quiz.length <= 4)
    const demo = demos[id]
    const inquiry = inquiries[id as keyof typeof inquiries]
    assert.ok(demo.presets && demo.presets.length >= 2)
    for (const values of [defaults(demo), ...demo.presets.map(p => p.params), inquiry.params] as Values[]) {
      for (const c of demo.controls!) {
        const value = values[c.key]
        assert.ok(value !== undefined)
        if (c.values) assert.ok(c.values.includes(value))
        if (c.kind === 'number') assert.ok(Number.isInteger(+value) && +value >= c.min! && +value <= c.max!)
      }
      const frames = demo.build(values)
      assert.ok(frames.length >= 4)
      for (const { title, text, fig } of frames) {
        assert.ok(title && text)
        assert.doesNotMatch(JSON.stringify([title, text, fig]), /undefined|NaN|Infinity/)
        if (fig.kind === 'trace') assert.ok(fig.rows.every(r => r.cells.length < 8))
        if (fig.kind === 'table') assert.ok(fig.head.length <= 6 && fig.data.every(r => r.length === fig.head.length))
      }
    }
    assert.ok(inquiry.start >= 0 && inquiry.start < inquiry.end && inquiry.end < demo.build(inquiry.params).length)
    assert.equal(new Set(inquiry.options).size, 3)
  }
})

test('传送指令保留完整的 64 位补码，区分数据寄存器与基址寄存器', () => {
  for (const [mode, code] of [['irmovq', 0x30], ['rmmovq', 0x40], ['mrmovq', 0x50]] as const) {
    for (const [reg, id] of [['%rax', 0], ['%rcx', 1], ['%r10', 10], ['%r14', 14]] as const) {
      for (const n of [-32768, -300, -256, -1, 0, 1, 255, 256, 4660, 32767]) {
        const frames = run('4.1', { mode, reg, n: String(n) })
        const end = frames.at(-1)!
        const word = Buffer.alloc(8)
        word.writeBigInt64LE(BigInt(n))
        assert.deepEqual(end.bytes, [code, mode === 'irmovq' ? 0xf0 + id : id * 16 + 7, ...word])
        assert.equal(end.valC, n)
        assert.equal(end.pc, 0x2a)
        assert.deepEqual(frames[0].bytes, [])
        if (mode === 'rmmovq') assert.equal(end.result, `M₈[${65536 + n}] ← 7`)
      }
    }
  }
})

test('四位寄存器的全部 1024 组输入都遵守选择优先级和单沿采样', () => {
  for (let q = 0; q < 16; q++) for (let x = 0; x < 16; x++) {
    for (const mode of ['累加', '装载', '保持', '清零']) {
      const frames = run('4.2', { mode, q: String(q), x: String(x) })
      const next = mode === '累加' ? (q + x) % 16 : mode === '装载' ? x : mode === '保持' ? q : 0
      assert.deepEqual(frames.map(f => f.q), [q, q, q, next, next])
      assert.equal(frames[2].d, next)
      assert.equal(frames[4].d, mode === '累加' ? (next + x) % 16 : next)
      if (mode === '清零') {
        assert.deepEqual(frames[2].matches, [true, true, false, true])
        assert.equal(frames[2].pick, 0)
      }
    }
  }
})

test('SEQ 栈地址、原栈顶压栈及写口冲突，包含 valM 为零和非对齐地址', () => {
  for (const sp of [64, 99, 128, 240]) for (const n of [0, 8, 88, 255]) {
    for (const mode of ['pushq %rax', 'popq %rax', 'pushq %rsp', 'popq %rsp']) {
      const stack = run('4.3', { mode, sp: String(sp), n: String(n) })
      assert.equal(stack.length, 6)
      const final = stack.at(-1)!
      const push = mode.startsWith('pushq'), rsp = mode.endsWith('%rsp')
      assert.equal(final.addr, push ? sp - 8 : sp)
      assert.equal(final.valE, push ? sp - 8 : sp + 8)
      assert.equal(final.valA, push && !rsp ? n : sp)
      assert.equal(final.valB, sp)
      assert.equal(final.valM, push ? null : n)
      assert.equal(final.nextSp, mode === 'popq %rsp' ? n : final.valE)
      assert.equal(final.nextMem, mode === 'pushq %rsp' ? sp : n)
      assert.equal(final.nextRax, rsp ? 0 : n)
      assert.equal(final.valP, 258)
    }
  }
})

test('流水线任务逐段移动，最慢段决定周期，单项也要走完所有段', () => {
  for (const [mode, k, longest] of [['单段', 1, 300], ['三段均衡', 3, 100], ['三段失衡', 3, 150], ['六段均衡', 6, 50]] as const) {
    for (let n = 1; n <= 8; n++) for (const h of [0, 1, 20, 60]) {
      const trace = run('4.4', { mode, n: String(n), h: String(h) })
      const cycles = trace.filter(f => f.phase === 'run')
      assert.equal(cycles.length, k + n - 1)
      const end = trace.at(-1)!
      assert.equal(end.elapsed, (k + n - 1) * (longest + h))
      assert.equal(end.latency, k * (longest + h))
      assert.equal(end.baseline, n * (300 + h))
      assert.equal(end.done, n)
      const exited: number[] = []
      for (const [i, frame] of cycles.entries()) {
        const slots = frame.slots as number[]
        const prev = (i ? cycles[i - 1] : trace[0]).slots as number[]
        assert.deepEqual(slots.slice(1), prev.slice(0, -1))
        if (slots[k - 1]) exited.push(slots[k - 1])
        assert.equal(frame.done, exited.length)
      }
      assert.deepEqual(exited, Array.from({ length: n }, (_, i) => i + 1))
    }
  }
})

test('PIPE 从实际转发路径得到加数，气泡或错路不写寄存器', () => {
  for (let n = 1; n <= 30; n++) {
    for (const [mode, count, bypassAt, src] of [['加载后使用', 8, 4, 3], ['插入独立指令', 7, 4, 3], ['算术转发', 7, 3, 2], ['分支误判', 9, 6, 2]] as const) {
      const frames = run('4.5', { mode, n: String(n) })
      assert.equal(frames.length, count)
      assert.equal(frames.at(-1)!.done, 3)
      assert.equal(frames.at(-1)!.rax, n)
      assert.equal(frames.at(-1)!.rbx, n + 5)
      assert.deepEqual(frames[bypassAt - 1].forward, [src, 1])
      assert.equal(frames[bypassAt - 1].value, n)
      assert.equal(frames[bypassAt - 1].rax, 0)
      assert.equal(frames[2].address, src === 3 ? 96 : null)
      const retired = frames.map(f => (f.slots as string[])[4]).filter(id => id && id !== '○')
      assert.deepEqual(retired, mode === '插入独立指令' ? ['A', 'C', 'B'] : ['A', 'B', 'C'])
      assert.deepEqual(frames[2].stall, mode === '加载后使用' ? [0, 1] : [])
      assert.deepEqual(frames[2].bubble, mode === '加载后使用' ? [2] : mode === '分支误判' ? [1, 2] : [])
      if (mode === '加载后使用') assert.deepEqual(frames[3].slots, ['C', 'B', '○', 'A', ''])
      if (mode === '分支误判') {
        assert.deepEqual(frames[2].slots, ['Y', 'X', 'A', '', ''])
        assert.deepEqual(frames[3].slots, ['B', '○', '○', 'A', ''])
        assert.ok(frames.slice(3).every(f => !(f.slots as string[]).some(id => id === 'X' || id === 'Y')))
      }
    }
  }
})

test('每道预测题在指定结束帧出现对应结果', () => {
  function answer(id: keyof typeof inquiries) {
    const { params, end } = inquiries[id]
    return run(id, params)[end]
  }
  assert.deepEqual((answer('4.1').bytes as number[]).slice(2, 4), [0xd4, 0xfe])
  assert.deepEqual([answer('4.2').q, answer('4.2').d], [2, 9])
  assert.deepEqual([answer('4.3').valE, answer('4.3').nextSp], [200, 88])
  assert.equal(answer('4.4').elapsed, 960)
  assert.deepEqual((answer('4.5').slots as string[]).slice(1, 4), ['B', '○', 'A'])
})

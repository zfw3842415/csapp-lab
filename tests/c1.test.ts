import test from 'node:test'
import assert from 'node:assert/strict'
import notes from '../src/course/notes/1.json' with { type: 'json' }
import meta from '../src/course/notes/meta-1.json' with { type: 'json' }
import tasks from '../src/course/inquiries/1.json' with { type: 'json' }
import { demos } from '../src/lab/c1'
import { defaults, type Values } from '../src/lab/model'

function play(id: string, values: Values = {}) {
  const demo = demos[id]
  return demo.build({ ...defaults(demo), ...values })
}

function result(id: string, values: Values = {}) {
  const data = play(id, values).at(-1)?.data
  assert.ok(data)
  return data
}

test('第 1 章目录、印刷页、问题和预设覆盖九节', () => {
  assert.deepEqual(notes.map(s => s.page), [1, 3, 4, 5, 9, 9, 10, 14, 16])
  assert.deepEqual(notes.flatMap(s => s.topics.map(([id,, page]) => [id, page])), [
    ['1.1', 1], ['1.2', 3], ['1.3', 4], ['1.4.1', 5], ['1.4.2', 7], ['1.5', 9], ['1.6', 9],
    ['1.7.1', 11], ['1.7.2', 12], ['1.7.3', 12], ['1.7.4', 14], ['1.8', 14],
    ['1.9.1', 16], ['1.9.2', 17], ['1.9.3', 19],
  ])
  assert.deepEqual(meta['1'].summary, ['1.10', 20])
  assert.equal(meta['1'].answers, 20)
  assert.ok(!('homework' in meta['1']))
  assert.deepEqual(Object.keys(demos), notes.map(s => s.id))
  assert.deepEqual(Object.keys(tasks), Object.keys(demos))
  for (const s of notes) {
    assert.ok(s.quiz.length >= 2 && s.quiz.length <= 4)
    for (const [question, choices, reason] of s.quiz) {
      assert.ok(question && reason && Array.isArray(choices))
      assert.equal(new Set(choices).size, 3)
    }
    const d = demos[s.id], presets = d.presets!.map(p => p.params)
    assert.ok(new Set(presets.map(v => JSON.stringify(v))).size >= 2)
    const task = tasks[s.id as keyof typeof tasks]
    assert.equal(new Set(task.options).size, 3)
    assert.ok(task.start >= 0 && task.start < task.end && task.end < d.build(task.params).length)
    for (const values of [defaults(d), ...presets, task.params] as Values[]) {
      assert.deepEqual(Object.keys(values).sort(), Object.keys(defaults(d)).sort())
      for (const c of d.controls!) {
        const v = values[c.key]
        assert.equal(typeof v, 'string')
        if (c.values) assert.ok(c.values.includes(v))
        if (c.kind === 'number') assert.ok(Number.isInteger(+v) && +v >= c.min! && +v <= c.max!)
      }
      const frames = d.build(values)
      assert.ok(frames.every(f => f.title && f.text && f.data))
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 4)
    }
  }
})

test('1.1 穷举 256 个字节，三种读法共享位序，ASCII 范围止于 127', () => {
  for (let x = 0; x <= 255; x++) {
    for (const mode of ['无符号', '补码', 'ASCII']) {
      const d = result('1.1', { mode, byte: String(x) })
      const bits = d.bits as number[], weights = d.weights as number[]
      assert.equal(bits.join(''), x.toString(2).padStart(8, '0'))
      assert.equal(parseInt(String(d.hex), 16), x)
      assert.equal(d.signed, new Int8Array([x])[0])
      assert.equal(bits.reduce((acc, b, i) => acc + b * weights[i], 0), mode === '补码' ? d.signed : x)
      if (x > 127) assert.equal(d.ascii, '非 ASCII')
      if (x > 32 && x < 127) assert.equal(d.ascii, String.fromCharCode(x))
      assert.equal(d.result, mode === 'ASCII' ? d.ascii : String(mode === '补码' ? d.signed : x))
    }
  }
  assert.equal(result('1.1', { byte: '0' }).ascii, 'NUL')
  assert.equal(result('1.1', { byte: '10' }).ascii, 'LF')
  assert.equal(result('1.1', { byte: '32' }).ascii, '空格')
  assert.equal(result('1.1', { byte: '127' }).ascii, 'DEL')
})

test('1.2 直接调用按下一条指令的地址重定位，区分仅汇编与缺少定义', () => {
  for (let address = 110; address <= 360; address++) {
    const end = result('1.2', { target: String(address), arg: '255' })
    const encoded = (end.call as string[]).slice(1).map(s => parseInt(s, 16))
    assert.equal(Buffer.from(encoded).readInt32LE() + 105, address)
    assert.deepEqual(end.argument, ['BF', 'FF', '00', '00', '00'])
    assert.equal(end.product, 'app')
  }
  assert.equal(result('1.2', { mode: '只生成 .o' }).product, 'main.o')
  const missing = result('1.2', { mode: '缺少定义' })
  assert.equal(missing.bound, false)
  assert.equal(missing.product, '无产物')
  assert.equal(missing.displacement, null)
})

test('1.3 两种求和的数值相同，算术成本分别为 4n 与 n+3', () => {
  for (let n = 2; n <= 6; n++) for (let k = 2; k <= 9; k++) {
    for (const mode of ['逐项乘', '求和后乘']) {
      const d = result('1.3', { mode, n: String(n), factor: String(k) })
      assert.equal(d.sum, n * (n + 1) / 2 * k)
      assert.equal(d.adds, n)
      assert.equal(d.cost, mode === '逐项乘' ? 4 * n : n + 3)
    }
  }
})

test('1.4 驻留页只省磁盘传送，命令行与输出分别按字节计数', () => {
  for (const mode of ['冷启动', '已缓存']) for (const name of ['hi','hello','system']) {
    const rows = play('1.4', { mode, name }).map(f => f.data!)
    assert.deepEqual(rows.map(d => d.pc), [0, 0, 4096, 4100, 4104, 0])
    assert.equal(rows[0].moved, Buffer.byteLength('./' + name + '\n'))
    assert.equal(rows[1].moved, mode === '冷启动' ? 4096 : 0)
    assert.equal(rows[1].from, mode === '冷启动' ? 'disk' : 'memory')
    assert.equal(rows[4].to, 'display')
    assert.equal(rows[4].moved, Buffer.byteLength(name + '\n'))
    assert.equal(rows[4].output, name + '\\n')
  }
})

test('1.5 对齐、跨块与容量变化会分别改变未命中次数', () => {
  for (const mode of ['连续读', '跨块读', '两块交替']) {
    for (let base = 0; base <= 3; base++) for (let capacity = 1; capacity <= 3; capacity++) {
      const frames = play('1.5', { mode, base: String(base), capacity: String(capacity) })
      const last = frames.at(-1)!.data!
      const misses = mode === '连续读' ? (base === 0 ? 2 : 3) : mode === '两块交替' && capacity > 1 ? 2 : 8
      assert.equal(last.misses, misses)
      assert.equal(last.cycles, 8 + 20 * misses)
      assert.deepEqual(frames[0].data!.cache, [])
      for (const frame of frames.slice(1)) {
        const d = frame.data!, blocks = d.cache as number[]
        assert.equal(blocks[0], Math.floor(Number(d.address) / 4))
        assert.ok(blocks.length <= capacity)
        assert.equal(new Set(blocks).size, blocks.length)
        const f = frame.fig
        assert.ok(f.kind === 'matrix' && f.second)
        assert.equal(f.second.labels![f.second.active[0]], String(d.address))
      }
    }
  }
})

test('1.6 首读逐层计费，回填不会把已经算过的时间再加一遍', () => {
  const costs = { 'L1': 1, 'L2': 5, '主存': 65, '磁盘': 100065 }
  for (const [mode, cost] of Object.entries(costs)) for (const n of [2, 4, 16]) {
    const frames = play('1.6', { mode, reads: String(n) })
    assert.equal(frames.at(-2)!.data!.ns, cost)
    assert.equal(frames.at(-1)!.data!.ns, cost + n - 1)
    assert.deepEqual(frames[0].data!.work, [0, 0, 0, 0])
  }
})

test('1.7 写入后按物理页框读取，文本字节数独立于变量大小', () => {
  for (const value of ['1', '10', '128', '255']) {
    const shared = play('1.7', { mode: '同进程线程', value })
    assert.deepEqual(shared[0].data!.memory, { 5: 0, 9: 0 })
    assert.equal(shared[4].data!.loaded, +value)
    assert.equal(shared[5].data!.output, value)
    const isolated = result('1.7', { mode: '独立进程', value })
    assert.equal(isolated.output, '0')
    assert.deepEqual(isolated.memory, { 5: +value, 9: 0 })
  }
})

test('1.8 请求与响应都要计入传播时间，速率只影响发送时间', () => {
  for (const ms of [1, 10, 60]) for (const rate of [1, 2, 4, 8]) for (const reply of [1, 8, 15, 64]) {
    const frames = play('1.8', { mode: ms + ' ms', rate: String(rate), reply: String(reply) })
    assert.equal(frames[2].data!.elapsed, ms + 1 / rate)
    assert.equal(frames[5].data!.elapsed, 2 * ms + (1 + reply) / rate + 2)
  }
})

test('1.9 检查从 0% 到 100% 的加速比、理想极限和零时间边界', () => {
  for (let part = 0; part <= 100; part++) {
    for (const k of [2, 4, 8, Infinity]) {
      const d = result('1.9', { part: String(part), mode: k === Infinity ? '理想极限' : k + ' 倍' })
      const total = 100 - part + part / k
      assert.equal(d.total, total)
      assert.equal(d.speed, total === 0 ? null : 100 / total)
      assert.equal(d.ceiling, part === 100 ? null : 100 / (100 - part))
    }
  }
})

test('九道预测题的回放终帧与题面数值一致', () => {
  const expected = [
    ['result', '-63'], ['displacement', 95], ['cost', 7], ['moved', 7], ['cycles', 68],
    ['ns', 70], ['output', '128'], ['elapsed', 26], ['speed', 2.5],
  ] as const
  for (const [i, [key, value]] of expected.entries()) {
    const id = '1.' + (i + 1), task = tasks[id as keyof typeof tasks]
    const end = play(id, task.params)[task.end]
    assert.equal(end.data![key], value)
  }
})

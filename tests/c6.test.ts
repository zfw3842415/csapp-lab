import test from 'node:test'
import assert from 'node:assert/strict'
import { demos } from '../src/lab/c6'
import { defaults, type Values } from '../src/lab/model'
import inquiries from '../src/course/inquiries/6.json' with { type: 'json' }

function run(id: string, values: Values = {}) {
  const demo = demos[id]
  return demo.build({ ...defaults(demo), ...values }).map(f => f.data!)
}

test('6 · 六项实验的预设、初始状态与预测回放均可独立构建', () => {
  assert.deepEqual(Object.keys(demos), Object.keys(inquiries))
  for (const [id, demo] of Object.entries(demos)) {
    const initial = defaults(demo)
    assert.ok(demo.presets!.length >= 2)
    for (const values of [initial, ...demo.presets!.map(p => p.params)]) {
      assert.deepEqual(Object.keys(values).sort(), Object.keys(initial).sort())
      const frames = demo.build(values)
      assert.ok(frames.length >= 4)
      assert.ok(frames.every(f => f.fig && f.data && f.title && f.text))
      assert.notDeepEqual(frames[0].data, frames.at(-1)!.data)
    }
  }
  for (const [id, q] of Object.entries(inquiries)) {
    const frames = run(id, q.params)
    assert.ok(0 <= q.start && q.start < q.end && q.end < frames.length)
    assert.equal(new Set(q.options).size, 3)
  }
})

test('6.1 · 遍历转速、磁道、扇区，验证旋转相位与连续读取', () => {
  for (const rpm of [5400, 7200, 10000]) for (let track = 0; track < 8; track++) for (let sector = 0; sector < 12; sector++) {
    const frames = run('6.1', { rpm: String(rpm), track: String(track), sector: String(sector), count: '4' })
    const aligned = frames[2], end = frames.at(-1)!
    const period = 60000 / rpm
    assert.equal(frames[0].head, 2)
    assert.equal(frames[1].head, track)
    assert.ok(Number(aligned.waitMs) >= 0 && Number(aligned.waitMs) < period)
    const phase = Number(aligned.turns) - sector / 12
    assert.ok(Math.abs(phase - Math.round(phase)) < 1e-9)
    assert.ok(Math.abs(Number(end.elapsed) - Number(aligned.elapsed) - period / 3) < 1e-9)
    assert.equal(end.read, 4)
  }
  const instant = run('6.1', { track: '2', sector: '0', count: '1' })
  assert.equal(instant[2].elapsed, 0)
  const exact = run('6.1', { rpm: '10000', track: '7', sector: '8' })
  assert.equal(exact[2].waitMs, 0)
})

test('6.2 · 近期窗口随跨度变化，指令重用距离按不同项计', () => {
  assert.equal(run('6.2').at(-1)!.neighbors, 12)
  const stride = { mode: '跨步读数' }
  assert.equal(run('6.2', stride).at(-1)!.neighbors, 0)
  assert.equal(run('6.2', { ...stride, window: '4' }).at(-1)!.neighbors, 12)
  const fetch = run('6.2', { mode: '循环取指', window: '4' })
  assert.equal(fetch[1].distance, null)
  assert.equal(fetch[5].distance, 3)
  assert.equal(fetch[5].same, true)
  assert.equal(fetch[5].near, false)
  assert.equal(fetch.at(-1)!.repeats, 12)
})

test('6.3 · 包含关系在 L2 淘汰时仍成立，串行成本由请求次数重算', () => {
  const frames = run('6.3', { mode: '2 块', source: '0 1 0 2 0 3 0 4 0', penalty: '100' })
  assert.equal(frames[8].invalidated, 0)
  assert.equal(frames[9].level, '主存')
  frames.forEach((f, i) => {
    assert.ok((f.l1 as number[]).every(b => (f.l2 as number[]).includes(b)))
    assert.equal(f.total, i + 4 * (i - Number(f.l1Hits)) + 100 * Number(f.memoryReads))
  })
  for (const source of ['', '0 1 2', '0 -1 2 3', '0 1 2 64', 'a b c d']) {
    assert.throws(() => run('6.3', { source }), /块号/)
  }
})

test('6.4 · 每个 8 位地址拆分后均可重建，同一块内必命中', () => {
  for (const mode of ['直接映射', '两路组相联', '全相联']) for (let addr = 0; addr <= 255; addr++) {
    const frames = run('6.4', { mode, source: [addr, addr ^ 1, addr ^ 2, addr ^ 3].join(' ') })
    const f = frames[1]
    assert.equal((Number(f.tag) * Number(f.sets) + Number(f.set)) * 4 + Number(f.offset), addr)
    assert.equal(frames[4].hits, 3)
    assert.equal(frames[4].readBytes, 4)
  }
  for (const source of ['-1 0 0 0', 'W2 1 0 W256', '1 2 3', '0 0 R3 4', '0 '.repeat(17)]) {
    assert.throws(() => run('6.4', { source }), /地址/)
  }
})

test('6.4 · 对比冲突与容量未命中，脏行读命中保留脏位，直写未命中不占行', () => {
  const source = '0 16 1 17'
  assert.equal(run('6.4', { source })[3].reason, '冲突不命中')
  assert.equal(run('6.4', { source, mode: '两路组相联' })[4].hits, 2)
  const full = run('6.4', { mode: '全相联', source: '0 4 8 12 16 0' })
  assert.equal(full[6].reason, '容量不命中')
  const wb = run('6.4', { mode: '两路组相联', source: 'W0 8 1 16 8' })
  assert.equal(wb[4].evicted, 2)
  assert.equal(wb[4].writeBytes, 0)
  assert.equal(wb[5].evicted, 0)
  assert.equal(wb[5].writeBack, true)
  assert.equal(wb[5].writeBytes, 4)
  assert.equal(wb[5].readBytes, 16)
  const wt = run('6.4', { policy: '直写＋非写分配', source: '0 W16 1 w3 16 0' })
  assert.equal(wt[2].bypass, true)
  assert.equal(wt[2].slot, -1)
  assert.deepEqual(wt[1].slots, wt[2].slots)
  assert.equal(wt[3].hit, true)
  assert.equal(wt[6].writeBytes, 2)
  assert.equal(wt[6].readBytes, 12)
})

test('6.5 · 每条路线均覆盖所有元素，按列重用取决于能否保留整列的块', () => {
  for (const mode of ['按行', '按列', '分块']) for (const n of [4, 8]) for (const lines of [2, 4, 8]) {
    const frames = run('6.5', { mode, n: String(n), lines: String(lines) })
    const end = frames.at(-1)!, size = n * n
    assert.equal(frames.length, size + 1)
    assert.equal(new Set(end.order as number[]).size, size)
    assert.equal(end.sum, size * (size + 1) / 2)
    assert.equal(end.misses, mode === '按列' && lines < n ? size : size / 4)
    assert.equal(Number(end.hits) + Number(end.misses), size)
    assert.deepEqual(frames[0].slots, Array(lines).fill(null))
  }
})

test('6.6 · 四种乘法的乘加次数与结果一致，分块工作集可核算', () => {
  const defaultRun = run('6.6').at(-1)!.rows as { misses: number }[]
  assert.deepEqual(defaultRun.map(r => r.misses), [552, 160, 1040, 96])
  for (const n of [4, 8, 12, 16]) for (const lines of [4, 12, 32]) {
    const frames = run('6.6', { mode: '分块', n: String(n), lines: String(lines) })
    const last = frames.at(-1)!
    assert.equal(last.operations, n ** 3)
    assert.equal(frames.reduce((total, f) => total + Number(f.delta), 0), last.misses)
    for (const r of last.rows as { counts: number[]; misses: number; sum: number }[]) {
      assert.equal(r.sum, 6.25 * n ** 3)
      assert.equal(r.counts.reduce((s, x) => s + x, 0), r.misses)
      assert.ok(r.misses >= 3 * n * n / 4)
      if (3 * n * n / 4 <= lines) assert.equal(r.misses, 3 * n * n / 4)
    }
    if (n === 8 && lines === 12) {
      assert.equal(frames[1].work, 12)
      assert.equal(frames[1].misses, 12)
      assert.deepEqual((frames[1].rows as { counts: number[] }[])[3].counts, [4, 4, 4])
    }
  }
})

test('6 · 预测题的答案可从对应回放区间复算', () => {
  const frame = (id: keyof typeof inquiries, first = false) => {
    const q = inquiries[id]
    return run(id, q.params)[first ? q.start : q.end]
  }
  assert.equal(frame('6.1').elapsed, 10.5)
  assert.equal(frame('6.2').near, false)
  assert.equal(frame('6.2').same, false)
  assert.equal(Number(frame('6.3').total) - Number(frame('6.3', true).total), 6)
  assert.equal(frame('6.4').evicted, 2)
  assert.equal(frame('6.4').writeBack, false)
  assert.equal(frame('6.5').misses, 5)
  assert.equal(frame('6.6').misses, 12)
})

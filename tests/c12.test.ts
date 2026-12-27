import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demos } from '../src/lab/c12'
import { defaults, type Values } from '../src/lab/model'

type Prediction = {start: number; end: number; params: Values; options: string[]}
const questions: Record<string, Prediction> = JSON.parse(
  readFileSync(new URL('../src/course/inquiries/12.json', import.meta.url), 'utf8')
)

function run(section: number, params: Values = {}) {
  const demo = demos['12.' + section]
  return demo.build({...defaults(demo), ...params}).map(f => f.data!)
}

test('12 • every selectable combination, preset and prediction produces a complete timeline', () => {
  assert.deepEqual(Object.keys(demos), Object.keys(questions))
  assert.equal(Object.keys(demos).length, 7)
  for (const [key, demo] of Object.entries(demos)) {
    let inputs: Values[] = [{}]
    for (const c of demo.controls!) {
      const choices = c.values ?? Array.from({length: c.max! - c.min! + 1}, (_, i) => String(c.min! + i))
      inputs = inputs.flatMap(values => choices.map(choice => ({...values, [c.key]: choice})))
    }
    const q = questions[key]
    const examples = demo.presets!.map(p => p.params)
    assert.ok(new Set(examples.map(p => JSON.stringify(p))).size >= 2)
    for (const entry of [defaults(demo), q.params, ...examples]) {
      assert.ok(inputs.some(p => Object.keys(p).length === Object.keys(entry).length &&
        Object.keys(p).every(k => p[k] === entry[k])), key)
    }
    assert.ok(q.start >= 0 && q.start < q.end && q.end < demo.build(q.params).length)
    assert.equal(new Set(q.options).size, 3)
    for (const v of inputs) {
      const frames = demo.build(v)
      assert.ok(frames.length >= 4)
      assert.notDeepEqual(frames[0].data, frames.at(-1)!.data)
      for (const {fig, data, text, title} of frames) {
        assert.ok(title && text && data)
        assert.doesNotMatch(JSON.stringify(fig), /undefined|NaN|Infinity/)
        if (fig.kind === 'trace') {
          for (const r of fig.rows) {
            assert.ok(r.cells.length && r.cells.length < 8)
            assert.ok(r.mark?.every(i => i >= 0 && i < r.cells.length))
          }
        } else if (fig.kind === 'table') {
          assert.ok(fig.head.length <= 6)
          assert.ok(fig.data.every(r => r.length === fig.head.length))
        } else if (fig.kind === 'graph') {
          const ids = new Set(fig.nodes.map(n => n.id))
          assert.equal(ids.size, fig.nodes.length)
          assert.ok(fig.edges.every(e => ids.has(e.from) && ids.has(e.to)))
        }
      }
    }
  }
})

test('12.1 • inherited copies, descriptor reuse and independent child reaping', () => {
  const early = run(1, {n: '2'})
  assert.deepEqual(early[6].copies, [[0, 0], [4, 0], [0, 4]])
  assert.deepEqual(early[6].counts, [1, 1])
  const late = run(1, {mode: '延后关闭', n: '2'})
  assert.deepEqual(late[5].counts, [3, 2])
  assert.deepEqual(late[5].copies, [[4, 5], [4, 0], [4, 5]])
  assert.deepEqual(late[6].copies, [[4, 5], [4, 0], [0, 5]])
  assert.deepEqual(late.at(-2)!.states, ['监听', '已回收', '已回收'])
  assert.deepEqual(late.at(-2)!.counts, [1, 1])
  assert.deepEqual(late.at(-1)!.counts, [0, 0])
  const batch = run(1, {mode: '集中回收', n: '3'})
  assert.deepEqual(batch.at(-2)!.states, ['监听', '待回收', '待回收', '待回收'])
  assert.deepEqual(batch.at(-2)!.counts, [0, 0, 0])
  assert.deepEqual(batch.at(-1)!.states, ['监听', '已回收', '已回收', '已回收'])
})

test('12.2 • select readiness, application buffering and head-of-line delay', () => {
  for (let delay = 2; delay <= 6; delay++) {
    const n = String(delay)
    const good = run(2, {n})
    assert.deepEqual(good[1].ready, [4])
    assert.deepEqual(good[2].buffer, ['h', ''])
    assert.deepEqual(good[3].ready, [5])
    assert.deepEqual(good.at(-1)!.replies, [delay, 1])
    const missed = run(2, {mode: '沿用返回集', n}).at(-1)!
    assert.deepEqual(missed.monitored, [4])
    assert.deepEqual(missed.replies, [delay, null])
    assert.deepEqual(missed.incoming, ['', 'b\n'])
    const blocked = run(2, {mode: '阻塞读整行', n}).at(-1)!
    assert.deepEqual(blocked.replies, [delay, delay])
  }
})

test('12.3 • join waits for one target only and detached threads outlive pthread_exit', () => {
  assert.deepEqual(run(3)[3].states, ['运行', '待回收'])
  for (let b = 1; b <= 5; b++) {
    const n = String(b)
    for (const mode of ['先等 A', '先等 B', '分离 B']) {
      const frames = run(3, {n, mode})
      const last = frames.at(-1)!
      assert.equal(last.time, Math.max(3, b))
      assert.deepEqual(last.results, mode === '先等 A' ? [10, 20] : mode === '先等 B' ? [20, 10] : [10])
      assert.deepEqual(last.states, ['已回收', mode === '分离 B' ? '自动回收' : '已回收'])
      assert.equal(frames.some(f => f.main === '已退出'), mode === '分离 B' && b > 3)
    }
  }
})

test('12.4 • pointer identity, scope and instance count control visibility', () => {
  for (const initial of [0, 9, 20]) {
    const n = String(initial)
    const independent = run(4, {n}).at(-1)!
    assert.deepEqual(independent.loads, [initial, initial])
    assert.deepEqual(independent.values, [initial + 1, initial + 2])
    for (const mode of ['同一静态量', '主线程栈变量']) {
      const shared = run(4, {n, mode}).at(-1)!
      assert.deepEqual(shared.targets, [0, 0])
      assert.deepEqual(shared.loads, [initial, initial + 1])
      assert.deepEqual(shared.values, [initial + 3])
    }
  }
})

test('12.5 • each thread executes read/add/write once and mutex forbids overlap', () => {
  for (let initial = 0; initial <= 20; initial++) {
    for (const mode of ['交错读写', '串行读写', '互斥保护']) {
      const frames = run(5, {mode, n: String(initial)})
      const last = frames.at(-1)!
      assert.equal(last.counter, initial + (mode === '交错读写' ? 1 : 2))
      assert.equal(last.owner, '')
      assert.deepEqual(last.pc, [3, 3])
      for (const t of ['A', 'B']) {
        const steps = frames.filter(f => f.actor === t && ['read', 'add', 'write'].includes(String(f.op)))
        assert.deepEqual(steps.map(f => f.op), ['read', 'add', 'write'])
        assert.ok(steps.every(f => f.owner === (mode === '互斥保护' ? t : '')))
      }
      if (mode === '互斥保护') {
        const waiting = frames.find(f => f.op === 'wait')!
        assert.equal(waiting.owner, 'A')
        assert.deepEqual(waiting.pc, [1, 0])
        assert.deepEqual(waiting.regs, [initial, null])
      }
    }
  }
})

test('12.6 • balanced partitions cover 1..N exactly and modeled cost includes the serial reduction', () => {
  for (let n = 4; n <= 16; n++) {
    for (let p = 2; p <= 4; p++) {
      for (const mode of ['分段归并', '逐项加锁']) {
        const last = run(6, {mode, n: String(n), p: String(p)}).at(-1)!
        const start = last.start as number[]
        const size = last.size as number[]
        const items = start.flatMap((s, i) => Array.from({length: size[i]}, (_, k) => s + k))
        assert.deepEqual(items, Array.from({length: n}, (_, i) => i + 1))
        assert.deepEqual(last.consumed, size)
        assert.equal(last.ticks, mode === '分段归并' ? Math.ceil(n / p) + p : n)
        assert.equal(last.sum, n * (n + 1) / 2)
        assert.equal(last.merged, mode === '分段归并' ? p : 0)
      }
    }
  }
})

test('12.7 • opposite lock orders depend on the schedule and a single lock order prevents the cycle', () => {
  for (const first of ['A', 'B']) {
    const cycle = run(7, {mode: '逆序交错', first})
    assert.equal(cycle[1].actor, first)
    assert.deepEqual(cycle[2].owners, ['A', 'B'])
    assert.equal(cycle[3].deadlock, false)
    assert.equal(cycle[4].deadlock, true)
    assert.deepEqual(cycle[4].waiting, ['Y', 'X'])
    assert.deepEqual(cycle[4].done, [false, false])
    for (const mode of ['统一顺序', '逆序串行']) {
      const safe = run(7, {mode, first})
      assert.equal(safe.some(f => f.op === 'wait'), mode === '统一顺序')
      assert.ok(safe.every(f => !f.deadlock))
      assert.deepEqual(safe.at(-1)!.owners, ['', ''])
      assert.deepEqual(safe.at(-1)!.waiting, ['', ''])
      assert.deepEqual(safe.at(-1)!.done, [true, true])
    }
  }
})

test('12 • each prediction stops at the event that resolves its numerical or state claim', () => {
  const answer = (section: number) => {
    const q = questions['12.' + section]
    return run(section, q.params)[q.end]
  }
  assert.deepEqual(answer(1).counts, [3, 2])
  assert.equal((answer(2).replies as number[])[1] - 1, 4)
  assert.deepEqual(answer(3).states, ['运行', '待回收'])
  assert.deepEqual(answer(4).loads, [8, 9])
  assert.equal(answer(5).counter, 8)
  assert.equal(answer(6).ticks, 7)
  assert.equal(answer(7).deadlock, true)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demos } from '../src/lab/c8'
import { defaults, type Frame, type Values } from '../src/lab/model'

type Inquiry = { params: Values; start: number; end: number; options: string[] }
const inquiries = JSON.parse(readFileSync(new URL('../src/course/inquiries/8.json', import.meta.url), 'utf8')) as Record<string, Inquiry>
function run(id: string, args: Values = {}) {
  return demos[id].build({ ...defaults(demos[id]), ...args })
}
function dataAt(frames: Frame[], i = -1) {
  const data = frames.at(i)?.data
  assert.ok(data)
  return data
}
function answer(id: string) {
  const { params, end } = inquiries[id]
  return dataAt(run(id, params), end)
}

test('8 · seven demos have runnable, distinct presets and bounded prediction windows', () => {
  const ids = ['8.1', '8.2', '8.3', '8.4', '8.5', '8.6', '8.7']
  assert.deepEqual(Object.keys(demos), ids)
  assert.deepEqual(Object.keys(inquiries), ids)
  for (const id of ids) {
    const demo = demos[id], task = inquiries[id]
    const presets = demo.presets!.map(p => p.params)
    assert.ok(new Set(presets.map(p => JSON.stringify(p))).size >= 2)
    for (const params of [defaults(demo), ...presets, task.params]) {
      assert.deepEqual(Object.keys(params).sort(), Object.keys(defaults(demo)).sort())
      for (const control of demo.controls!) {
        const value = params[control.key]
        if (control.values) assert.ok(control.values.includes(value))
        if (control.kind === 'number') assert.ok(Number.isInteger(+value) && +value >= control.min! && +value <= control.max!)
      }
      const frames = demo.build(params)
      assert.ok(frames.length >= 4)
      assert.ok(frames.every(f => f.title && f.text && f.data && f.fig))
      assert.doesNotMatch(JSON.stringify(frames), /NaN|undefined|Infinity/)
    }
    assert.ok(task.start >= 0 && task.start < task.end && task.end < run(id, task.params).length)
    assert.equal(new Set(task.options).size, 3)
  }
})

test('8.1 · a repair retries the load, syscall and timer continue, invalid access terminates', () => {
  for (const offset of ['0', '31', '255']) {
    const pc = 0x4000 + Number(offset)
    const fault = run('8.1', { mode: '缺页', offset })
    assert.equal(dataAt(fault, 1).resume, pc)
    assert.equal(dataAt(fault, 3).userPC, pc)
    assert.equal(dataAt(fault).userPC, pc + 3)
    assert.equal(dataAt(run('8.1', { mode: '系统调用', offset })).userPC, pc + 2)
    assert.equal(dataAt(run('8.1', { mode: '时钟中断', offset })).userPC, pc + 3)
    const invalid = dataAt(run('8.1', { mode: '非法访问', offset }))
    assert.equal(invalid.userPC, null)
    assert.equal(invalid.state, '进程终止')
  }
  assert.equal(answer('8.1').userPC, 0x4010)
})

test('8.2 · round robin preserves private counters and only charges real switches', () => {
  for (const mode of ['1 步', '2 步', '3 步']) for (let a = 2; a <= 5; a++) for (let b = 2; b <= 5; b++) {
    const result = dataAt(run('8.2', { mode, a: String(a), b: String(b) }))
    const history = String(result.history)
    assert.equal(history.length, a + b)
    assert.equal((history.match(/A/g) ?? []).length, a)
    assert.equal(result.xA, 10 + a)
    assert.equal(result.xB, 10 - b)
    assert.equal(result.switches, [...history].filter((c, i) => i > 0 && history[i - 1] !== c).length)
  }
  assert.equal(answer('8.2').history, 'AABBA')
  assert.equal(answer('8.2').xA, 13)
  assert.equal(answer('8.2').xB, 8)
})

test('8.3 · only positive returns advance the buffer, short reads, EINTR, EOF and EIO stay distinct', () => {
  for (const mode of ['短读', '信号打断', '提前结束', '读取失败']) for (const n of ['4', '7', '12']) for (const chunk of ['1', '2', '3']) {
    const frames = run('8.3', { mode, n, chunk })
    let used = 0
    for (const { data } of frames) {
      used += Math.max(Number(data!.ret), 0)
      assert.equal(data!.used, used)
      assert.equal(used + Number(data!.remaining), +n)
    }
    const final = dataAt(frames)
    if (mode === '短读' || mode === '信号打断') {
      assert.equal(final.used, +n)
      assert.equal(final.calls, Math.ceil(+n / +chunk) + Number(mode === '信号打断'))
      if (mode === '信号打断') assert.equal(dataAt(frames, 1).err, 'EINTR')
    } else {
      assert.equal(final.calls, 2)
      assert.equal(final.used, +chunk)
      assert.equal(dataAt(frames, 2).ret, mode === '提前结束' ? 0 : -1)
      assert.equal(dataAt(frames, 2).err, mode === '提前结束' ? '' : 'EIO')
    }
  }
  assert.equal(answer('8.3').calls, 5)
  assert.equal(answer('8.3').used, 7)
})

test('8.4 · child termination precedes reaping, only an early waiter blocks, failed exec uses 127', () => {
  for (const mode of ['父先等待', '子先退出']) for (const exec of ['成功', '失败']) for (const code of ['0', '127', '255']) {
    const states = run('8.4', { mode, exec, code }).map(f => f.data!)
    const phases = states.map(d => d.phase)
    assert.deepEqual(phases, mode === '父先等待'
      ? ['start', 'fork', 'wait', 'exec', 'exit', 'reap']
      : ['start', 'fork', 'exec', 'exit', 'wait', 'reap'])
    assert.equal(states[phases.indexOf('wait')].parent, mode === '父先等待' ? '等待' : '运行')
    assert.equal(states[phases.indexOf('exec')].image, exec === '成功' ? 'worker' : 'shell')
    assert.equal(states[phases.indexOf('exit')].child, '僵死')
    assert.ok(states.slice(0, -1).every(d => d.waitCode === null))
    assert.equal(states.at(-1)!.child, '已回收')
    assert.equal(states.at(-1)!.waitCode, exec === '成功' ? +code : 127)
  }
  assert.equal(answer('8.4').waitCode, 127)
})

test('8.5 · pending is a bit, total sent equals entered + coalesced + pending at every frame', () => {
  for (const mode of ['先阻塞', '逐次处理', '处理中再发']) for (let n = 2; n <= 6; n++) {
    const frames = run('8.5', { mode, n: String(n) })
    for (const frame of frames) {
      const { sent, handled, merged, pending, blocked, handling } = frame.data!
      assert.equal(sent, Number(handled) + Number(merged) + Number(pending))
      assert.ok(!handling || blocked)
    }
    const end = dataAt(frames)
    assert.equal(end.handled, mode === '先阻塞' ? 1 : mode === '逐次处理' ? n : 2)
    assert.equal(end.pending, false)
    assert.equal(end.blocked, false)
    assert.equal(end.handling, false)
  }
  assert.equal(answer('8.5').handled, 2)
  assert.equal(answer('8.5').merged, 3)
})

test('8.6 · longjmp normalizes zero and skips per-frame cleanup', () => {
  for (const depth of ['2', '3', '5']) for (const value of ['0', '1', '9']) {
    const jumps = run('8.6', { mode: '非本地跳转', depth, value })
    assert.equal((dataAt(jumps, +depth + 1).stack as string[]).length, +depth + 1)
    assert.equal(dataAt(jumps).result, Number(value) || 1)
    assert.deepEqual(dataAt(jumps).stack, ['main'])
    assert.equal(dataAt(jumps).recorded, 0)
    const normal = run('8.6', { mode: '逐层返回', depth, value })
    assert.equal(dataAt(normal).recorded, +depth)
    assert.equal(dataAt(normal).result, 0)
  }
  assert.equal(answer('8.6').result, 1)
  assert.equal(answer('8.6').recorded, 0)
})

test('8.7 · interval CPU is bounded, sums to the total and can be positive even at an S snapshot', () => {
  for (const mode of ['先运行', '先等待', '分两段']) for (let ms = 1; ms < 400; ms++) {
    const frames = run('8.7', { mode, ms: String(ms) })
    const samples = frames.slice(1, 5).map(f => Number(f.data!.delta))
    assert.ok(samples.every(value => value >= 0 && value <= 100))
    assert.equal(samples.reduce((a, b) => a + b, 0), ms)
    assert.equal(dataAt(frames).average, ms / 4)
  }
  assert.equal(answer('8.7').delta, 35)
  assert.equal(answer('8.7').state, 'S')
})

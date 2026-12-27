import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { demos } from '../src/lab/c5'
import { defaults, range, type Values } from '../src/lab/model'

const read = (file: string) => JSON.parse(readFileSync(new URL('../src/course/' + file + '.json', import.meta.url), 'utf8'))
const tasks: Record<string, {params: Values; start: number; end: number; options: string[]}> = read('inquiries/5')
const ids = range(14).map(i => '5.' + (i + 1))
const run = (num: number, params: Values = {}) => {
  const demo = demos['5.' + num]
  return demo.build({...defaults(demo), ...params})
}
const last = (num: number, params: Values = {}) => run(num, params).at(-1)!.data!
const reveal = (num: number) => {
  const task = tasks['5.' + num]
  return run(num, task.params)[task.end].data!
}

test('第五章印刷页码、讲义、演示与预测题逐节匹配', () => {
  const notes: {id: string; page: number; topics: [string, string, number, string, string][]; quiz: [string, string[], string][]}[] = read('notes/5')
  const meta = read('notes/meta-5')['5']
  assert.deepEqual(notes.map(n => n.page), [342,345,347,350,353,354,357,366,369,377,378,382,387,388])
  assert.deepEqual(notes.map(n => n.id), ids)
  assert.deepEqual(meta.summary, ['5.15',392])
  assert.deepEqual([meta.references[1],meta.homework,meta.answers], [393,393,395])
  assert.deepEqual(notes.flatMap(n => n.topics.filter(t => t[0] !== n.id).map(t => [t[0],t[2]])), [
    ['5.7.1',357],['5.7.2',361],['5.7.3',362],['5.9.1',370],['5.9.2',373],
    ['5.11.1',378],['5.11.2',379],['5.12.1',382],['5.12.2',383],['5.14.1',388],['5.14.2',390]
  ])
  for (const note of notes) {
    assert.ok(note.quiz.length >= 2 && note.quiz.length <= 4)
    for (const [, choices] of note.quiz) assert.equal(new Set(choices).size, 3)
  }
  assert.deepEqual(Object.keys(demos), ids)
  assert.deepEqual(Object.keys(tasks), ids)
})

test('每个预设及挑战参数可执行，图表有界，快照可重放', () => {
  for (const id of ids) {
    const demo = demos[id], task = tasks[id], initial = defaults(demo)
    const presets = demo.presets!.map(p => p.params)
    assert.ok(new Set(presets.map(p => JSON.stringify(p))).size >= 2, id)
    for (const params of [initial, ...presets, task.params]) {
      assert.deepEqual(Object.keys(params).sort(), Object.keys(initial).sort(), id)
      for (const c of demo.controls!) {
        const value = params[c.key]
        assert.equal(typeof value, 'string')
        if (c.values) assert.ok(c.values.includes(value), id)
        if (c.kind === 'number') assert.ok(Number.isInteger(+value) && +value >= c.min! && +value <= c.max!, id)
      }
      const frames = demo.build(params)
      assert.ok(frames.length >= 4, id)
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 3, id)
      for (const f of frames) {
        assert.ok(f.title && f.text)
        assert.doesNotMatch(JSON.stringify(f), /NaN|undefined|Infinity|£\{|`/)
        if (f.fig.kind === 'trace') {
          for (const row of f.fig.rows) {
            assert.ok(row.cells.length >= 1 && row.cells.length <= 7, id)
            assert.ok(row.mark?.every(i => i >= 0 && i < row.cells.length), id)
          }
        }
        if (f.fig.kind === 'table') {
          const size = f.fig.head.length
          assert.ok(size <= 6 && f.fig.data.every(r => r.length === size), id)
        }
      }
    }
    assert.ok(task.start >= 0 && task.start < task.end && task.end < demo.build(task.params).length, id)
    assert.equal(new Set(task.options).size, 3)
  }
})

test('别名会改变重复加载的结果，局部累积必须核对输出位置', () => {
  for (const seed of ['1','8','20']) {
    const separate = last(1, {mode:'分离',seed,delta:'9'})
    const alias = last(1, {mode:'同址',seed,delta:'9'})
    assert.equal(separate.actual, separate.saved)
    assert.equal(alias.actual, +seed + 9)
    assert.equal(alias.saved, +seed)
  }
  for (const seed of ['1','2','3']) {
    const clean = last(6, {mode:'独立',seed})
    assert.equal(clean.direct, clean.acc)
    assert.equal(clean.stores, 5)
    assert.equal(clean.lateStores, 1)
    assert.equal(last(6, {mode:'指向首项',seed}).direct, 28)
    assert.equal(last(6, {mode:'指向末项',seed}).direct, 2 * (+seed + 12))
  }
})

test('CPE 保持斜率，固定成本只改截距，n 为零时没有单点均值', () => {
  for (const mode of ['0.5','1','2','4']) for (const base of ['0','1','32','64']) {
    const frames = run(2,{mode,base})
    assert.equal(frames[0].data!.avg, null)
    const points = frames.at(-1)!.data!.points as {cycles:number; n:number}[]
    assert.deepEqual(points.map(p => p.n), [0,16,32,48,64])
    for (const p of points) assert.equal(p.cycles, +base + +mode * p.n)
    assert.equal(frames.at(-1)!.data!.avg, +mode + +base / 64)
  }
})

test('归约单位元、零因子、输入边界和前缀和', () => {
  assert.equal(last(3, {mode:'求积', source:'[]'}).acc, 1)
  assert.equal(last(3, {mode:'求和', source:'[]'}).acc, 0)
  assert.equal(last(3, {mode:'求积', source:'-9 9 9 9 9 9'}).acc, -(9 ** 6))
  assert.equal(last(3, {mode:'求积', source:'-3 0 -2'}).acc, 0)
  for (const source of ['10', '1 2 3 4 5 6 7', 'q']) assert.throws(() => run(3, {source}))
  assert.throws(() => run(13, {source:'7'}))
  for (const mode of ['回读输出','局部变量']) {
    const result = last(13, {mode,source:'99 -50 0 -99 50 1'})
    assert.deepEqual(result.ys, [99,49,49,-50,0,1])
    assert.equal(result.reads, mode === '回读输出' ? 5 : 0)
    assert.equal(result.writes, 6)
  }
})

test('求长计入失败判断与终止符，访问过程在首次失败处停止', () => {
  for (let i=2;i<=6;i++) {
    const n = String(i)
    assert.equal(last(4, {mode:'每次判断',n}).bytes, (i+1)**2)
    assert.equal(last(4, {mode:'循环之前',n}).bytes, i+1)
    const call = last(5, {mode:'逐项调用',m:n})
    const inline = last(5, {mode:'内联检查',m:n})
    const limited = last(5, {mode:'预定范围',m:n})
    assert.equal(call.accessCalls, Math.min(i,5))
    assert.equal(inline.accessCalls, 0)
    assert.equal(inline.checks, call.checks)
    assert.equal(limited.checks, 1)
    assert.equal(limited.sum, call.sum)
    assert.equal(call.sum, [7,10,17,17,17][i-2])
  }
})

type Operation = {index:number; lane:number; start:number; end:number; pred?:number}
test('执行单元可流水化，串行链仍等待每个前驱', () => {
  for (const latency of ['1','2','3','4']) for (const units of ['1','2']) {
    const chain = last(7, {mode:'串行',latency,units})
    const independent = last(7, {mode:'独立',latency,units})
    assert.equal(chain.cycle, 8 * +latency)
    assert.equal(independent.cycle, 8 / +units - 1 + +latency)
    for (const op of independent.ops as Operation[]) {
      assert.equal(op.lane, op.index % +units)
      assert.equal(op.start, Math.floor(op.index / +units))
      assert.equal(op.pred, undefined)
    }
    for (const op of chain.ops as Operation[]) assert.equal(op.start, op.index * +latency)
  }
})

test('任意受支持的展开倍数和余数都不漏项、不复用，且逐帧部分和正确', () => {
  for (const mode of ['1','2','4']) for (let n = 8; n <= 16; n++) {
    const frames = run(8, {mode,n:String(n)})
    const visited: number[] = []
    for (const f of frames) {
      const {start,end,sum} = f.data as {start:number;end:number;sum:number}
      assert.equal(start, visited.length)
      for (let j = start; j < end; j++) visited.push(j)
      assert.equal(sum, end * (end + 1) / 2)
    }
    assert.deepEqual(visited,range(n))
    assert.equal(frames.at(-1)!.data!.groups, Math.floor(n / +mode))
    assert.equal(frames.at(-1)!.data!.tail, n % +mode)
  }
})

test('轮转累积器遵守单发射与同路依赖，完整分组可按闭式核算', () => {
  for (const mode of ['1','2','3','4']) for (const latency of ['1','2','3','4']) {
    const frames = run(9, {mode,latency})
    const final = frames.at(-1)!.data!
    const ops = final.ops as Operation[]
    assert.equal(ops.length, 12)
    assert.deepEqual(frames[0].data!.ops, [])
    const sums = range(+mode).map(() => 0)
    for (const op of ops) {
      const expected = Math.floor(op.index / +mode) * Math.max(+latency,+mode) + op.index % +mode
      assert.equal(op.start, expected)
      assert.equal(op.end, expected + +latency)
      assert.equal(op.lane, op.index % +mode)
      assert.equal(op.pred, op.index < +mode ? undefined : op.index - +mode)
      if (op.pred !== undefined) assert.ok(op.start >= ops[op.pred].end)
      sums[op.lane] += op.index + 1
      assert.deepEqual(frames[op.index+1].data!.sums,sums)
    }
    assert.equal(sums.reduce((a,b) => a+b),78)
    assert.equal(final.cycles, ops.at(-1)!.end)
  }
})

test('向量化后仍受数据供给限制，分支一位预测器逐次更新', () => {
  for (const mode of ['1','2','4','8']) {
    const frames = run(10, {mode,latency:'4',units:'2'})
    assert.equal(frames[0].data!.floor, 4)
    assert.equal(frames[1].data!.floor, 4)
    assert.equal(frames[2].data!.floor, 1)
    assert.equal(frames[3].data!.floor, Math.max(0.25, 1 / +mode))
  }
  assert.equal(last(11,{mode:'一段连续'}).misses, 1)
  assert.equal(last(11,{mode:'一直不跳'}).misses, 0)
  const alternating = last(11, {mode:'交替',penalty:'16'})
  assert.deepEqual(alternating.predictions, [0,0,1,0,1,0])
  assert.equal(alternating.extra, 80)
})

test('追指针必须等地址返回，独立加载可以重叠', () => {
  for (const ports of ['1','2']) for (const latency of ['2','4','6']) {
    const chain = last(12, {mode:'追指针',ports,latency})
    const direct = last(12, {mode:'顺序扫描',ports,latency})
    assert.deepEqual(chain.order, [0,2,1,5,3,4])
    assert.equal(chain.cycles, 6 * +latency)
    assert.equal(direct.cycles, 6 / +ports - 1 + +latency)
  }
})

test('剖析只缩短目标阶段，瓶颈可转移或并列', () => {
  const fast = last(14, {mode:'查表',factor:'4'})
  assert.deepEqual(fast.times, [60,45,60])
  assert.equal(fast.total,165)
  assert.equal(fast.speedup,300/165)
  assert.equal(fast.hottest,'分词和排序')
  assert.equal(last(14, {mode:'查表',factor:'3'}).hottest,'全部三个阶段')
  assert.equal(last(14, {mode:'排序',factor:'6'}).total,250)
})

test('预测挑战在指定结束帧提供可验证的数值', () => {
  assert.deepEqual([reveal(1).actual,reveal(1).saved],[12,8])
  assert.equal((reveal(2).points as {cycles:number}[]).at(-1)!.cycles,40)
  assert.equal(reveal(3).acc,-30)
  assert.equal(reveal(4).bytes,25)
  assert.deepEqual([reveal(5).accessCalls,reveal(5).limit],[5,4])
  assert.deepEqual([reveal(6).direct,reveal(6).acc],[30,31])
  assert.equal((reveal(7).ops as Operation[]).at(-1)!.end,5)
  assert.equal(reveal(8).sum,45)
  assert.equal((reveal(9).ops as Operation[]).at(-1)!.start,7)
  assert.equal(reveal(10).floor,0.5)
  assert.equal(reveal(11).extra,25)
  assert.equal(reveal(12).cycles,16)
  assert.deepEqual([reveal(13).reads,reveal(13).writes],[0,4])
  assert.equal(reveal(14).total,165)
})

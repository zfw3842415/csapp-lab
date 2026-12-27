import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demos } from '../src/lab/c7'
import { defaults, type Values } from '../src/lab/model'
import inquiries from '../src/course/inquiries/7.json' with { type: 'json' }
import notes from '../src/course/notes/7.json' with { type: 'json' }

function run(section: number, values: Values = {}) {
  const demo = demos['7.' + section]
  return demo.build({ ...defaults(demo), ...values })
}
const final = (section: number, values: Values = {}) => run(section, values).at(-1)!.data!

test('第 7 章所有预测、预设与步骤都能运行', () => {
  assert.equal(notes.length, 14)
  assert.deepEqual(notes.map(s => s.id), Object.keys(demos))
  assert.deepEqual(Object.keys(inquiries), Object.keys(demos))
  assert.deepEqual(notes.flatMap(s => s.topics.filter(t => t[0] !== s.id).map(t => t[2])),
    [471, 475, 477, 479, 479, 492, 492, 494])
  for (const [id, q] of Object.entries(inquiries)) {
    const demo = demos[id]
    const keys = Object.keys(defaults(demo)).sort()
    const presets = demo.presets!.map(p => p.params)
    assert.ok(new Set(presets.map(p => JSON.stringify(p))).size >= 2)
    for (const params of [defaults(demo), ...presets, q.params] as Values[]) {
      assert.deepEqual(Object.keys(params).sort(), keys)
      for (const c of demo.controls!) {
        const s = params[c.key]
        if (c.values) assert.ok(c.values.includes(s))
        if (c.kind === 'number') assert.ok(Number.isInteger(+s) && +s >= c.min! && +s <= c.max!)
      }
      const frames = demo.build(params)
      assert.ok(frames.length >= 4)
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 3)
      for (const { fig, text } of frames) {
        assert.doesNotMatch(text, /NaN|undefined|Infinity/)
        if (fig.kind === 'trace') for (const r of fig.rows) {
          assert.ok(r.cells.length <= 7 && r.cells.length > 0)
          assert.ok(r.mark?.every(k => k >= 0 && k < r.cells.length))
        }
        if (fig.kind === 'table') assert.ok(fig.data.every(r => r.length === fig.head.length))
      }
    }
    const frames = demo.build(q.params)
    assert.ok(q.start >= 0 && q.start < q.end && q.end < frames.length)
    assert.notDeepEqual(frames[q.start].fig, frames[q.end].fig)
    assert.equal(new Set(q.options).size, 3)
  }
})

test('7.1–7.5 增量构建、对齐、普通符号值与对象初值', () => {
  assert.deepEqual(final(1, { mode: '只改 ink.c', n: '5' }), { rebuilt: 1, linked: 5 })
  assert.deepEqual(final(1, { mode: '改公共头', n: '4' }), { rebuilt: 4, linked: 4 })
  for (const align of [4, 8, 16]) for (let n = 4; n <= 64; n++) {
    const { pad, offset, target } = final(2, { mode: align + ' B', n: String(n) })
    assert.ok(Number(pad) >= 0 && Number(pad) < align)
    assert.equal(Number(offset) % align, 0)
    assert.equal(target, 0x4000 + n + Number(pad) + 4)
  }
  assert.equal(final(3).value, 24)
  assert.equal(final(3, { mode: '固定地址程序' }).address, 0x401018)
  assert.equal(final(3, { mode: '共享库' }).address, 0x501018)
  assert.equal(final(4, { n: '6' }).payload, 0)
  assert.equal(final(4, { mode: '首项为 7', n: '6' }).payload, 24)
  assert.equal(final(5, { mode: '文件内定义', n: '3' }).unresolved, 3)
  assert.equal(final(5, { mode: '只引用', n: '3' }).unresolved, 4)
  assert.equal(final(5, { mode: '暂定定义' }).unresolved, 0)
})

test('7.6 归档内反复提取，跨库按输入次序扫描', () => {
  assert.deepEqual(final(6).included, ['main.o', 'draw.o', 'ink.o'])
  assert.deepEqual(final(6, { mode: 'B → A' }).missing, ['ink'])
  assert.deepEqual(final(6, { mode: 'B → A → B' }).missing, [])
  assert.deepEqual(final(6, { link: '只用 A' }).included, ['main.o', 'draw.o', 'clip.o'])
  assert.deepEqual(final(6, { link: '回到 A' }).missing, ['clip'])
  assert.deepEqual(final(6, { mode: 'A → B → A', link: '回到 A' }).included, ['main.o', 'draw.o', 'ink.o', 'clip.o'])
})

test('7.7 逐一解码所有 128 种 PC32 指令并验证实际落点', () => {
  for (const mode of ['向前调用', '向后调用']) for (let n = 1; n <= 32; n++) {
    const low = final(7, { mode, n: String(n) })
    for (const base of ['0x4000', '0x6000']) {
      const frames = run(7, { mode, n: String(n), base })
      const d = frames.at(-1)!.data!
      assert.deepEqual(d.bytes, low.bytes)
      assert.deepEqual(frames.map(f => f.data?.patched), [false, false, false, true, true])
      const encoded = Buffer.from((d.bytes as string[]).join(''), 'hex')
      assert.equal(encoded.length, 5)
      assert.equal(encoded[0], 0xe8)
      const delta = encoded.readInt32LE(1)
      assert.equal(delta, d.delta)
      assert.equal(Number(d.call) + 5 + delta, d.S)
      assert.equal(Number(d.S) - Number(d.call), (mode === '向前调用' ? 16 : -16) * n)
    }
  }
  assert.deepEqual(final(7, inquiries['7.7'].params).bytes, ['e8', 'db', 'ff', 'ff', 'ff'])
})

test('7.8–7.10 段同余、跨页读取与物理页共享', () => {
  assert.equal(final(8, inquiries['7.8'].params).end, 0x7060)
  assert.equal(final(8, { mode: '虚址多 8 B' }).ok, false)
  assert.equal(final(8, { n: '0' }).memSize, 48)
  assert.deepEqual(final(9, { n: '4079' }).pages, [0])
  assert.deepEqual(final(9, { n: '4080' }).pages, [0, 1])
  assert.deepEqual(final(9, { n: '4095', stride: '4096 B' }).pages, [0, 1, 2])
  assert.equal(run(9, { mode: '动态程序' })[1].data?.owner, '解释器')
  assert.equal(run(9, { mode: '静态程序' })[1].data?.owner, '_start')
  assert.equal(final(10).pages, 5)
  assert.equal(final(10, { mode: '分别静态链接' }).pages, 9)
})

test('7.11–7.14 插件错误与引用配对、GOT、打桩与重定位偏移', () => {
  const calls = run(11, inquiries['7.11'].params)
  assert.deepEqual(calls.map(f => f.data?.refs), [0, 1, 2, 2, 2, 1, 0])
  assert.equal(calls[5].data?.result, 81)
  assert.equal(final(11, { mode: '没有该符号' }).result, undefined)
  assert.ok(run(11, { mode: '打开失败' }).every(f => f.data?.refs === 0))
  assert.deepEqual(run(12).map(f => f.data?.lookups), [0, 0, 0, 1, 1])
  assert.deepEqual(run(12, { mode: '立即绑定' }).map(f => f.data?.lookups), [0, 1, 1, 1, 1])
  const got = final(12, inquiries['7.12'].params)
  assert.equal(got.slot, 0x7108)
  assert.equal(got.distance, 0x1002)
  assert.equal(got.content, 0xb030)
  for (const [i, mode] of ['编译时', '链接时', '运行时'].entries()) {
    assert.deepEqual(final(13, { mode, n: '3' }), { count: 3 * (i + 1), total: 9, sum: 36 })
  }
  assert.deepEqual(final(14, { n: '4' }).fields, [0x11, 0x19, 0x21, 0x29])
  assert.equal(final(14, { mode: '局部定义' }).ok, false)
})

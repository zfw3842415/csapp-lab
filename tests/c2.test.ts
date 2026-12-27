import test from 'node:test'
import assert from 'node:assert/strict'
import { demos } from '../src/lab/c2'
import { defaults, type Values } from '../src/lab/model'
import notes from '../src/course/notes/2.json' with { type: 'json' }
import challenges from '../src/course/inquiries/2.json' with { type: 'json' }
import meta from '../src/course/notes/meta-2.json' with { type: 'json' }

const last = (section: string, values: Values) => {
  const data = demos[section].build(values).at(-1)?.data
  assert.ok(data)
  return data
}

test('第 2 章的 31 个小节与纸书起页一致，四节习题及预设都可独立播放', () => {
  const pageSets = [
    [25, 27, 29, 34, 34, 35, 37, 39, 40],
    [42, 43, 44, 49, 52, 54, 56, 58],
    [60, 62, 66, 67, 67, 70, 71, 74],
    [76, 78, 79, 83, 85, 86],
  ]
  assert.deepEqual(notes.map(s => s.page), [24, 41, 60, 75])
  assert.deepEqual(notes.map(s => s.topics.map(t => t[2])), pageSets)
  assert.deepEqual(meta['2'].summary, ['2.5', 87])
  assert.deepEqual(Object.keys(challenges), notes.map(s => s.id))
  assert.deepEqual(Object.keys(demos), notes.map(s => s.id))
  for (const section of notes) {
    section.topics.forEach(([id, title, , text, example], i) => {
      assert.equal(id, `${section.id}.${i + 1}`)
      assert.ok(title && text && example)
    })
    for (const [, answers] of section.quiz) {
      assert.ok(Array.isArray(answers))
      assert.equal(new Set(answers).size, 3)
    }
    const demo = demos[section.id]
    const challenge = challenges[section.id as keyof typeof challenges]
    const presetValues = demo.presets!.map(p => p.params)
    assert.ok(new Set(presetValues.map(p => JSON.stringify(p))).size >= 2)
    for (const values of [defaults(demo), ...presetValues, challenge.params]) {
      for (const control of demo.controls!) {
        const value = (values as Values)[control.key]
        assert.equal(typeof value, 'string')
        if (control.values) assert.ok(control.values.includes(value))
        if (control.kind === 'number') {
          assert.ok(Number.isInteger(+value) && +value >= control.min! && +value <= control.max!)
        }
      }
      const frames = demo.build(values)
      assert.ok(frames.length >= 4)
      assert.ok(frames.every(f => f.title && f.text && f.data))
      assert.ok(challenge.start >= 0 && challenge.start < challenge.end && challenge.end < frames.length)
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 4)
    }
  }
})

test('2.1 逐列验证与、或、异或，通用图按低位优先每步新增两位', () => {
  for (const mode of ['按位与', '按位或', '按位异或']) {
    for (let a = 0; a < 256; a++) {
      for (const b of [0, 255, 0x55, a]) {
        const frames = demos['2.1'].build({ mode, a: String(a), b: String(b) })
        const expected = Array.from({ length: 8 }, (_, j) => {
          const x = Boolean(a & (128 >> j)), y = Boolean(b & (128 >> j))
          return Number(mode === '按位与' ? x && y : mode === '按位或' ? x || y : x !== y)
        }).join('')
        frames.forEach(({ fig, data }, i) => {
          assert.equal(data?.shown, i * 2)
          assert.equal(data?.result, parseInt(expected, 2))
          assert.equal(fig.kind, 'trace')
          assert.equal(fig.rows.at(-1)?.cells.join(''), expected.slice(8 - 2 * i).padStart(8, '·'))
        })
      }
    }
  }
})

test('2.2 穷举 256 种位串，扩展保持原值，截断由低四位决定', () => {
  for (const mode of ['补码', '无符号']) {
    for (let x = 0; x < 256; x++) {
      const data = last('2.2', { mode, x: String(x) })
      const value = mode === '补码' ? new Int8Array([x])[0] : x
      assert.equal(data.value, value)
      assert.equal(data.wide, new Uint16Array([value])[0].toString(2).padStart(16, '0'))
      assert.equal(data.narrow, (x % 16).toString(2).padStart(4, '0'))
      assert.equal(data.narrowValue, mode === '补码' ? (x << 28) >> 28 : x % 16)
    }
  }
})

test('2.3 穷举所有四位加数，按数学和判定溢出，按局部和验证每一级进位', () => {
  for (const mode of ['补码', '无符号']) {
    const read = (x: number) => mode === '补码' ? (x << 28) >> 28 : x % 16
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        const data = last('2.3', { mode, a: String(a), b: String(b) })
        const exact = read(a) + read(b)
        assert.equal(data.exact, exact)
        assert.equal(data.result, read(a + b))
        assert.equal(data.overflow, mode === '补码' ? exact < -8 || exact > 7 : exact > 15)
        assert.equal(data.outBits, ((a + b) % 16).toString(2).padStart(4, '0'))
        assert.deepEqual(data.carries, [1, 2, 4, 8, 16].map(m => Number(a % m + b % m >= m)))
      }
    }
  }
})

test('2.4 验证 256 个浮点编码，含 ±0、非规格化边界、无穷与 NaN', () => {
  const counts: Record<string, number> = {}
  const magnitudes: number[] = []
  for (let code = 0; code < 256; code++) {
    const sign = code >> 7, e = code >> 4 & 7, f = code & 15
    const data = last('2.4', { mode: sign ? '负号' : '正号', e: String(e), f: String(f) })
    assert.equal(data.bits, code.toString(2).padStart(8, '0'))
    const kind = String(data.kind)
    counts[kind] = (counts[kind] ?? 0) + 1
    if (e === 7) {
      assert.equal(data.E, null)
      assert.equal(data.M, null)
      assert.equal(data.value, f ? 'NaN' : sign ? '-∞' : '+∞')
      continue
    }
    const magnitude = (e === 0 ? f : (16 + f) << (e - 1)) / 64
    assert.equal(Number(data.value), sign ? -magnitude : magnitude)
    assert.equal(data.E, Math.max(e, 1) - 3)
    assert.equal(data.M, f / 16 + Number(e !== 0))
    if (!sign) magnitudes.push(magnitude)
  }
  assert.deepEqual(counts, { 零: 2, 非规格化数: 30, 规格化数: 192, 无穷大: 2, NaN: 30 })
  assert.deepEqual(magnitudes.slice(14, 18), [14 / 64, 15 / 64, 16 / 64, 17 / 64])
  assert.equal(magnitudes.at(-1), 15.5)
  assert.equal(Math.fround(16777217), 16777216)
  assert.equal(Math.fround(16777219), 16777220)
})

test('四道预测题和实验终点相符', () => {
  const answer = (id: keyof typeof challenges) => {
    const q = challenges[id]
    return demos[id].build(q.params)[q.end].data!
  }
  const mask = answer('2.1'), encoding = answer('2.2'), sum = answer('2.3'), float = answer('2.4')
  assert.equal(mask.outBits, '11100011')
  assert.equal(mask.result, 227)
  assert.equal(encoding.wide, '1111111111101101')
  assert.equal(encoding.narrowValue, -3)
  assert.deepEqual(sum.carries, [0, 1, 0, 1, 1])
  assert.equal(sum.overflow, false)
  assert.equal(float.value, '0.1875')
})

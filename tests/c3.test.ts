import test from 'node:test'
import assert from 'node:assert/strict'
import { demos } from '../src/lab/c3'
import { defaults, type Values } from '../src/lab/model'
import notes from '../src/course/notes/3.json' with { type: 'json' }
import meta from '../src/course/notes/meta-3.json' with { type: 'json' }
import inquiries from '../src/course/inquiries/3.json' with { type: 'json' }

function run(id: string, patch: Values = {}) {
  const d = demos[id]
  return d.build({ ...defaults(d), ...patch })
}
const last = (id: string, patch?: Values) => run(id, patch).at(-1)!.data!

test('第 3 章各节、三级目录和章末材料对应印刷起页', () => {
  assert.deepEqual(notes.map(s => s.page), [110,113,119,119,128,135,164,176,183,192,204])
  assert.deepEqual(notes.map(s => s.topics.map(t => t[2])), [
    [110], [113,114,117], [119], [121,122,125,127], [129,130,131,131,133],
    [135,136,138,139,141,145,149,159], [164,165,168,170,172,174], [176,177,178,179,181],
    [183,186,189], [192,193,194,198,201], [205,209,210,212,212,213,215],
  ])
  for (const [i, section] of notes.entries()) {
    assert.equal(section.id, '3.' + (i + 1))
    section.topics.forEach(([id, title, , text, example], j) => {
      assert.equal(id, i === 0 || i === 2 ? section.id : section.id + '.' + (j + 1))
      assert.ok(title && String(text).length >= 70 && String(example).length >= 30)
    })
    assert.ok(section.quiz.length >= 2 && section.quiz.length <= 4)
    for (const [q, options, why] of section.quiz) {
      assert.ok(q && why && Array.isArray(options))
      assert.equal(new Set(options).size, 3)
    }
  }
  const end = meta['3']
  assert.deepEqual([end.summary, end.references, end.homework, end.answers], [['3.12',216],['参考文献说明',216],216,226])
})

test('全部实验默认参数、预设和挑战参数合法，回放有可见状态变化', () => {
  assert.deepEqual(Object.keys(demos), notes.map(s => s.id))
  assert.deepEqual(Object.keys(inquiries), Object.keys(demos))
  for (const [id, d] of Object.entries(demos)) {
    const q = inquiries[id as keyof typeof inquiries]
    const initial = defaults(d)
    assert.ok(d.controls?.[0].values?.length)
    assert.ok(new Set(d.presets?.map(p => JSON.stringify(p.params))).size >= 2)
    for (const v of [initial, ...d.presets!.map(p => p.params), q.params as Values]) {
      assert.deepEqual(Object.keys(v).sort(), Object.keys(initial).sort())
      for (const c of d.controls!) {
        const x = v[c.key]
        if (c.values) assert.ok(c.values.includes(x))
        if (c.kind === 'number') assert.ok(Number.isInteger(+x) && +x >= c.min! && +x <= c.max!)
      }
      const frames = d.build(v)
      assert.ok(frames.length >= 4)
      assert.ok(frames.every(f => f.title && f.text && f.fig))
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 4, id)
      assert.doesNotMatch(JSON.stringify(frames), /NaN|undefined|Infinity/)
    }
    assert.ok(q.start >= 0 && q.start < q.end && q.end < d.build(q.params).length)
    assert.equal(new Set(q.options).size, 3)
  }
})

test('3.1 用整数精确模拟 16、32、64 位加法与进位', () => {
  for (const width of [16,32,64]) {
    const mode = width + ' 位'
    const ones = String(width)
    assert.deepEqual(last('3.1', { mode, ones, delta: '9' }), { result: '8', carry: 1 })
    assert.deepEqual(last('3.1', { mode, ones: '15', delta: '1' }), { result: '32768', carry: 0 })
  }
  assert.equal(last('3.1', { mode: '64 位', ones: '63', delta: '3' }).result, '9223372036854775810')
})

test('3.2 立即数以四字节小端编码，操作码和 ret 保持固定位置', () => {
  for (const mode of ['原数', '相反数', '加一']) for (const x of [0,1,127,255,256,4660,65535]) {
    const { value, stream } = last('3.2', { mode, x: String(x) })
    const bytes = Buffer.from((stream as string[]).join(''), 'hex')
    assert.deepEqual([bytes.length, bytes[0], bytes[5]], [6,0xb8,0xc3])
    assert.equal(value, mode === '相反数' ? 0 - x : mode === '加一' ? x + 1 : x)
    assert.equal(bytes.readInt32LE(1), value)
  }
})

test('3.3 最高有效位随读取宽度改变，元素步长按字节计算', () => {
  assert.deepEqual(last('3.3', { mode: 'char' }), { n: 1, unsigned: 129, signed: -127, next: 0x1001 })
  assert.deepEqual(last('3.3', { mode: 'short', x: '255' }), { n: 2, unsigned: 65409, signed: -127, next: 0x1002 })
  for (const [mode,n] of [['int',4], ['long',8]] as const) {
    assert.deepEqual(last('3.3', { mode, x: '255' }), { n, signed: 130945, unsigned: 130945, next: 0x1000 + n })
  }
})

test('3.4 别名读写保留规则和写入时刻正确', () => {
  for (const [mode, expected] of Object.entries({
    '%al': '112233445566772A', '%ax': '112233445566002A',
    '%eax': '000000000000002A', '%rax': '000000000000002A',
  })) {
    const frames = run('3.4', { mode, x: '42' })
    frames.forEach((f, i) => {
      const bytes = f.data!.bytes as string[]
      assert.equal([...bytes].reverse().join(''), i < 3 ? '1122334455667788' : expected)
      assert.equal(f.data!.written, i >= 3)
      assert.equal((f.data!.incoming as string[]).length * 8, f.data!.width)
    })
  }
})

test('3.5 三种移位对全部字节及 1 至 7 位移量给出正确结果和最后移出位', () => {
  for (const mode of ['算术右移','逻辑右移','左移']) {
    for (let x = -128; x <= 127; x++) for (let k = 1; k <= 7; k++) {
      const r = last('3.5', { mode, x: String(x), k: String(k) })
      const left = mode === '左移'
      const expected = left ? x << k : mode === '算术右移' ? x >> k : (x & 255) >>> k
      assert.equal(r.unsigned, expected & 255)
      assert.equal(r.signed, (expected << 24) >> 24)
      assert.equal(r.cf, (x >> (left ? 8 - k : k - 1)) & 1)
    }
  }
})

test('3.6 有符号小于用 SF 与 OF，无符号小于用 CF，跳转前不揭示结果', () => {
  for (const mode of ['有符号','无符号']) for (let a = -128; a <= 127; a++) {
    for (const b of [-128,-120,-1,0,1,10,127,a]) {
      const frames = run('3.6', { mode, a: String(a), b: String(b) })
      const data = frames.map(f => f.data!)
      assert.equal(data[0].diff, null)
      assert.equal(data[1].zf, Number(a === b))
      assert.equal(data[2].taken, null)
      const less = mode === '有符号' ? a < b : (a & 255) < (b & 255)
      assert.equal(data[3].taken, less)
      assert.equal(data[3].result, null)
      assert.equal(data[4].result, Number(less))
    }
  }
})

test('3.7 两次 call 和 ret 恢复调用方栈顶以及被调用者保存寄存器', () => {
  for (const mode of ['加倍','平方']) for (let n = 1; n <= 12; n++) {
    const data = run('3.7', { mode, n: String(n) }).map(f => f.data!)
    assert.deepEqual(data.map(f => f.rsp), [0x800,0x7f8,0x7f0,0x7f0,0x7e8,0x7e8,0x7f0,0x7f0,0x7f8,0x800])
    const g = mode === '加倍' ? n * 2 : n * n
    assert.deepEqual([data[6].proc,data[6].rax,data[6].rbx], ['f',g,n])
    assert.deepEqual([data[9].proc,data[9].rax,data[9].rbx,data[9].slots], ['main',g+n,99,[]])
    for (const f of data) {
      const slots = f.slots as { addr: number }[]
      assert.deepEqual(slots.map(s => s.addr), [0x7f8,0x7f0,0x7e8].slice(0, slots.length))
    }
  }
})

test('3.8 行宽、行列下标和元素大小共同决定地址', () => {
  for (const [mode, n] of [['short',2],['int',4],['long',8]] as const) {
    for (let cols = 4; cols <= 6; cols++) for (let i = 0; i < 3; i++) for (let j = 0; j < cols; j++) {
      const column = j < 4 ? String(j) : j === cols - 1 ? '末列' : '倒数第二列'
      const frames = run('3.8', { mode, cols: String(cols), i: String(i), j: column })
      const { fig, data } = frames.at(-1)!
      assert.ok(fig.kind === 'matrix')
      assert.deepEqual(fig.active, [cols * i + j])
      assert.equal(data?.addr, 0x1000 + n * (cols * i + j))
    }
  }
})

test('3.9 成员对齐、内部填充和数组尾填充', () => {
  assert.deepEqual(last('3.9'), { offsets: { a: 0, b: 4, c: 8 }, size: 12, tail: 3, padding: 6 })
  assert.deepEqual(last('3.9', { mode: 'a c b' }), { offsets: { a: 0, c: 1, b: 4 }, size: 8, tail: 0, padding: 2 })
  assert.deepEqual(last('3.9', { mode: 'b a c', type: 'long' }), { offsets: { b: 0, a: 8, c: 9 }, size: 16, tail: 6, padding: 6 })
})

test('3.10 对每一组容量与输入长度，拒绝则不写，接受则包含 NUL', () => {
  for (const mode of ['整串拒绝','允许截短']) {
    for (let cap = 2; cap <= 8; cap++) for (let n = 0; n <= 9; n++) {
      const { data, fig } = run('3.10', { mode, capacity: String(cap), n: String(n) }).at(-1)!
      assert.ok(data && fig.kind === 'memory')
      const reject = n >= cap && mode === '整串拒绝'
      const written = reject ? 0 : Math.min(cap, n + 1)
      assert.equal(fig.slots.length, cap)
      assert.equal(data.written, written)
      assert.equal(data.status, reject ? '拒绝' : n >= cap ? '已截短' : '完整')
      assert.equal(fig.slots.findIndex(s => s.label === 'NUL'), written - 1)
      assert.equal(fig.slots.filter(s => s.label !== '·').length, written)
    }
  }
})

test('3.11 每条指令独立舍入，临界指数分别为 24 和 53', () => {
  for (const mode of ['单精度','双精度']) for (let e = 20; e <= 55; e++) {
    const frames = run('3.11', { mode, e: String(e) })
    const kept = e < (mode === '单精度' ? 24 : 53)
    assert.equal(frames[3].data!.exact, String(2n ** BigInt(e) + 1n))
    assert.equal(frames[3].data!.stored, String(2n ** BigInt(e) + BigInt(kept)))
    assert.equal(frames[4].data!.diff, Number(kept))
  }
})

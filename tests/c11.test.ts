import test from 'node:test'
import assert from 'node:assert/strict'
import { demos } from '../src/lab/c11'
import { defaults, type Values } from '../src/lab/model'
import notes from '../src/course/notes/11.json' with {type:'json'}
import meta from '../src/course/notes/meta-11.json' with {type:'json'}
import inquiries from '../src/course/inquiries/11.json' with {type:'json'}

const run = (id:string, values:Values) => demos[id].build({...defaults(demos[id]), ...values})

test('11 · 印刷起页、目录编号、预设参数与分步图相互匹配', () => {
  assert.deepEqual(notes.map(x => x.page), [642,643,646,652,665,671])
  assert.deepEqual(notes.map(x => x.topics.map(t => t[2])), [
    [642], [643], [647,649,651], [653,654,654,654,655,655,656,660,662], [665,666,667,669], [671],
  ])
  assert.deepEqual(meta['11'].summary, ['11.7',678])
  assert.deepEqual([meta['11'].homework, meta['11'].answers], [678,679])
  assert.deepEqual(Object.keys(demos), notes.map(x => x.id))
  assert.deepEqual(Object.keys(inquiries), Object.keys(demos))
  for (const section of notes) {
    const { id, topics, quiz } = section
    topics.forEach(([key, title, , text, example], index) => {
      assert.equal(key, topics.length > 1 ? id+'.'+(index+1) : id)
      assert.ok(title && text && example)
    })
    assert.ok(quiz.length >= 2 && quiz.length <= 4)
    for (const [, choices] of quiz) {
      assert.ok(Array.isArray(choices))
      assert.equal(new Set(choices).size, 3)
    }
    const demo = demos[id]
    const presets = demo.presets!.map(p => p.params)
    const challenge = inquiries[id as keyof typeof inquiries]
    assert.ok(new Set(presets.map(p => JSON.stringify(p))).size >= 2)
    assert.equal(new Set(challenge.options).size, 3)
    for (const values of [defaults(demo), ...presets, challenge.params] as Values[]) {
      for (const c of demo.controls!) {
        const value = values[c.key]
        assert.equal(typeof value, 'string')
        if (c.values) assert.ok(c.values.includes(value))
        if (c.kind === 'number') assert.ok(Number.isInteger(+value) && +value >= c.min! && +value <= c.max!)
      }
      const frames = demo.build(values)
      assert.ok(frames.length >= 4 && frames.every(f => f.title && f.text))
      assert.ok(new Set(frames.map(f => JSON.stringify(f.fig))).size >= 4)
      for (const {fig} of frames) {
        if (fig.kind === 'table') assert.ok(fig.head.length <= 6 && fig.data.every(r => r.length === fig.head.length))
        if (fig.kind === 'graph') assert.ok(fig.nodes.every(node => node.jump == null || node.jump >= 0 && node.jump < frames.length))
        if (fig.kind === 'trace') assert.ok(fig.rows.every(r => r.cells.length < 8))
      }
    }
  }
})

test('11.1 · 合并仅减少往返，服务端工作总量不变', () => {
  for (const count of [2, 3, 5]) for (const delay of [1, 60]) for (const cost of [1, 20]) {
    for (const mode of ['逐项请求', '合并请求']) {
      const frames = run('11.1', {mode, n:String(count), delay:String(delay), cost:String(cost)})
      const rounds = mode === '逐项请求' ? count : 1
      assert.equal(frames.length, 4*rounds)
      const end = frames.at(-1)!.data!
      assert.equal(end.now, 2*delay*rounds+cost*count)
      assert.equal(end.work, cost*count)
      assert.equal(end.ready, count)
      frames.forEach(({data}, index) => {
        assert.equal(data!.now, Number(data!.transit)+Number(data!.work))
        if (index % 4 === 2) assert.equal(data!.ready, frames[index-1].data!.ready)
      })
    }
  }
})

test('11.2 · 帧长度、逐跳接口、累计链路字节数与 TTL 独立变化', () => {
  const paths = [['A>B'], ['A>R1左', 'R1右>B'], ['A>R1左', 'R1右>R2左', 'R2右>B']]
  for (const payload of [16, 120, 1460]) {
    paths.forEach((path, routers) => {
      const mode = demos['11.2'].controls![0].values![routers]
      const frames = run('11.2', {mode, bytes:String(payload)}).map(f => f.data!)
      const links = frames.filter(f => f.phase === 'link')
      assert.deepEqual(links.map(f => f.srcMac+'>'+f.dstMac), path)
      assert.equal(frames.filter(f => f.phase === 'router').length, routers)
      assert.equal(new Set(frames.map(f => f.dstIp)).size, 1)
      links.forEach((f, hop) => {
        assert.equal(f.hop, hop)
        assert.equal(f.ttl, 64-hop)
        assert.equal(f.tcpBytes, payload+20)
        assert.equal(f.ipBytes, payload+40)
        assert.equal(f.frameBytes, payload+58)
        assert.equal(f.sent, (payload+58)*(hop+1))
      })
      assert.equal(frames.at(-1)!.payload, payload)
      assert.equal(frames.at(-1)!.sent, (routers+1)*(payload+58))
      assert.equal(frames.at(-1)!.ttl, 64-routers)
    })
  }
})

test('11.3 · 端口跨字节进位、边界以及 TCP 四元组判等', () => {
  for (const port of [1024, 4095, 4096, 50001, 65534]) {
    for (const [mode, field] of [['换客户端口', 1], ['换服务地址', 2], ['原样重复', -1]] as const) {
      const frames = run('11.3', {mode, port:String(port)})
      const expected = Buffer.alloc(2)
      expected.writeUInt16BE(port)
      assert.deepEqual(frames[2].data!.portBytes, expected.toString('hex').toUpperCase().match(/../g))
      const result = frames.at(-1)!.data!
      assert.deepEqual(result.changed, field < 0 ? [] : [field])
      assert.equal(result.distinct, field >= 0)
      assert.equal((result.other as string[])[1], String(port + Number(field === 1)))
    }
  }
})

test('11.4 · accept 按队首分配最低空闲 fd，逐个处理可复用，快照保留旧值', () => {
  for (const n of [2,3,4]) for (const mode of ['逐个处理', '同时保留']) {
    const frames = run('11.4', {n:String(n), mode}).map(f => f.data!)
    const ids = Array.from({length:n}, (_, i) => i+1)
    assert.equal(frames.length, 3+4*n)
    assert.ok(frames.every(f => f.socket === 3 && f.port === 8080))
    assert.deepEqual(frames[2+n].pending, ids)
    const accepts = frames.filter(f => f.phase === 'accept')
    assert.deepEqual(accepts.map(f => f.current), ids)
    accepts.forEach((f, i) => {
      const live = f.open as {client:number,fd:number}[]
      assert.deepEqual(f.pending, ids.slice(i+1))
      assert.equal(live.length, mode === '逐个处理' ? 1 : i+1)
      assert.deepEqual(live.at(-1), {client:i+1, fd:mode === '逐个处理' ? 4 : 4+i})
      assert.equal(new Set(live.map(item => item.fd)).size, live.length)
    })
    assert.deepEqual(frames.at(-1)!.closed, ids)
    assert.deepEqual(frames.at(-1)!.open, [])
  }
})

test('11.5 · UTF-8 按字节计数，HEAD 与 GET 共用长度字段，响应换行严格按 CRLF', () => {
  for (const source of ['', 'AB', '风A', '你好，Web!', '🧩', '风'.repeat(20)]) {
    for (const path of ['/note.txt', '/missing.txt']) for (const mode of ['GET', 'HEAD']) {
      const frames = run('11.5', {source, path, mode})
      const headers = String(frames[3].data!.headers)
      const result = frames.at(-1)!.data!
      const content = path === '/note.txt' ? source : 'Not Found'
      assert.equal(result.status, path === '/note.txt' ? '200 OK' : '404 Not Found')
      assert.equal(result.length, Buffer.byteLength(content))
      assert.equal(result.actual, mode === 'GET' ? Buffer.byteLength(content) : 0)
      assert.ok(headers.endsWith('\r\n\r\n') && headers.includes('Content-Length: '+Buffer.byteLength(content)+'\r\n'))
      assert.equal(result.total, Buffer.byteLength(headers + (mode === 'HEAD' ? '' : content)))
      assert.equal(frames[1].data!.requestBytes, Buffer.byteLength(String(frames[1].data!.request)))
    }
  }
  assert.throws(() => run('11.5', {source:'x'.repeat(21)}))
  const wire = notes[4].example.code.replaceAll('\\r\\n\n', '\r\n')
  assert.equal(Buffer.byteLength(wire), 86)
})

test('11.6 · 内存表的读取、执行、缺失、权限和未实现方法分支', () => {
  for (const [uri, code, body] of [
    ['/', 200, '<p>Hi</p>'], ['/cgi-bin/sum?8&9', 200, '17'], ['/cgi-bin/sum?120&30', 200, '150'],
    ['/missing.txt', 404, undefined], ['/private.txt', 403, undefined],
  ] as const) {
    const result = run('11.6', {uri}).at(-1)!.data!
    assert.equal(result.status, code)
    assert.equal(result.payload, body)
    assert.equal(result.length, body === undefined ? undefined : Buffer.byteLength(body))
    assert.equal(result.listening, true)
    assert.equal(result.owner, uri.includes('cgi-bin') ? '子进程' : '主进程')
    const methodFail = run('11.6', {mode:'POST', uri})
    assert.equal(methodFail.at(-1)!.data!.status, 501)
    assert.ok(!methodFail.some(f => f.label === '资源映射'))
  }
  assert.throws(() => run('11.6', {uri:'/not-in-list'}))
})

test('第 11 章 · 每道预测题在指定结束帧给出实际结果', () => {
  const result = (id:keyof typeof inquiries) => {
    const task = inquiries[id]
    const frames = run(id, task.params)
    assert.ok(0 <= task.start && task.start < task.end && task.end < frames.length)
    return frames[task.end].data!
  }
  assert.equal(result('11.1').now, 36)
  assert.deepEqual([result('11.2').sent, result('11.2').ttl], [534, 62])
  assert.equal((result('11.3').other as string[])[1], '4096')
  assert.equal(result('11.3').distinct, true)
  assert.deepEqual(result('11.4').open, [{client:2, fd:4}])
  assert.deepEqual([result('11.5').length, result('11.5').actual], [4, 0])
  assert.deepEqual([result('11.6').owner, result('11.6').length], ['子进程', 3])
})

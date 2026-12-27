import { input, num, parseInts, range, row, select, table, trace, type Demo, type Figure, type Frame } from './model'

// All cycle counts below describe explicit teaching models, not timings of the reader's device.
const show = (x: number) => String(Number(x.toFixed(3)))
const relation = (x: number) => (Number(show(x)) === x ? '= ' : '≈ ') + show(x)
const strings = (xs: number[]) => xs.map(String)
const total = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const frame = (title: string, text: string, fig: Figure, data: Record<string, unknown>): Frame =>
  ({ title, text, fig, data })

const alias: Demo = {
  title: '一次写入，能否沿用旧读数？',
  how: '让 p 与 q 指向同一格或两格，比较重新读取和复用旧值两条路径。',
  controls: [select('两个指针', ['同址', '分离']), num('p 指向的初值', 6, 1, 20, 'seed'), num('写入增量', 3, 1, 9, 'delta')],
  presets: [
    {label: '同址改写', params: {mode: '同址', seed: '6', delta: '3'}},
    {label: '各写各的', params: {mode: '分离', seed: '6', delta: '3'}}
  ],
  build({mode, seed, delta}) {
    const same = mode === '同址'
    const a = +seed, b = same ? a : 10, next = b + +delta, after = same ? next : a
    const beats = [
      ['定位两个指针', same ? 'p、q 都指向 A。下面两次读取 *p，中间穿插一次对 *q 的写入。' : 'p 指向 A，q 指向 B。下面两次读取 *p，中间穿插一次对 *q 的写入。'],
      ['保存第一次读数', `执行 t = *p，得到 ${a}。局部变量 t 保存的是数值副本。`],
      ['通过 q 写入', `*q 从 ${b} 加到 ${next}。${same ? 'A 同时也是 p 的目标。' : 'B 的变化不会传到 A。'}`],
      ['重新读取 *p', `原程序得到 ${after}，复用 t 的版本得到 ${a}。比较的是第二次读取的结果。`],
      [same ? '找到反例' : '本次结果相同', same ? '对合法的同址输入，替换改变了结果。编译器必须保留这次读取的语义。' : '本次可以沿用旧值。要对所有输入都这么做，还需证明两块内存始终互不重叠。']
    ]
    return beats.map(([title, text], i) => {
      const p = i < 2 ? a : after, q = i < 2 ? b : next
      return frame(title, text, trace([
        row('内存', same ? [`A=${p}`] : [`A=${p}`, `B=${q}`], [i === 2 && !same ? 1 : 0], 'blue'),
        row('副本 t', i >= 1 ? seed : '—', i === 1 ? [0] : [], 'amber'),
        row('重读', i >= 3 ? String(after) : '—', i >= 3 ? [0] : [], 'teal'),
        row('复用', i >= 3 ? seed : '—', i >= 3 ? [0] : [], same ? 'rose' : 'teal')
      ], same ? 'p → A  •  q → A' : 'p → A  •  q → B', 't = *p   →   *q += ' + delta + '   →   r = *p'), {
        p, q, saved: i >= 1 ? a : null, actual: i >= 3 ? after : null, same
      })
    })
  }
}

const slope: Demo = {
  title: '从周期曲线读出 CPE',
  how: '保持单个元素的稳态成本不变，单独调高启动开销，比较斜率与总周期除以长度。',
  controls: [select('周期 / 元素', ['0.5', '1', '2', '4'], 'mode', '2'), num('固定开销（周期）', 32, 0, 64, 'base')],
  presets: [
    {label: '启动开销高', params: {mode: '2', base: '64'}},
    {label: '一次处理多项', params: {mode: '0.5', base: '24'}},
    {label: '过原点', params: {mode: '2', base: '0'}}
  ],
  build({mode, base: b}) {
    const cpe = +mode, base = +b
    const samples = [0, 16, 32, 48, 64].map(n => ({n, cycles: base + cpe * n}))
    return range(6).map(i => {
      const points = samples.slice(0, i + 1)
      const {n, cycles} = points[points.length - 1]
      const avg = n ? cycles / n : null
      const text = [
        `用无噪声模型模拟计时。空输入也花 ${base} 周期，先记录纵轴截距。`,
        `16 个元素共用 ${cycles} 周期。单点均值 T(16)/16 ${relation(avg ?? 0)}，包含了分摊到每项的启动成本。`,
        `从 16 项增至 32 项，周期增加 ${16 * cpe}。相除得到 ${16 * cpe} ÷ 16 = ${cpe} 周期/元素。`,
        `多加 16 项又增加 ${16 * cpe} 周期。斜率保持不变，固定开销在两次相减时抵消。`,
        `64 项共用 ${cycles} 周期。每项分摊的固定开销为 ${base}/64 ${relation(base / 64)} 周期。`,
        `拟合式为 T(n) = ${base} + ${cpe}n。64 项时 T(n)/n ${relation(avg ?? 0)}，直线斜率为 ${cpe}。实际测量应在同一性能区间取多个长度拟合。`
      ][i]
      return frame(i === 5 ? '分开截距与斜率' : `计时 · ${n} 个元素`, text, table(
        ['元素', '总周期', '周期 / n', '斜率'],
        points.map(p => [String(p.n), String(p.cycles), p.n ? show(p.cycles / p.n) : '—', p.n ? mode : '—']),
        points.length - 1, 'T(n) = 固定开销 + CPE × n', 'n 为 0 时不能用除法算平均成本。'
      ), {cpe, base, points, avg})
    })
  }
}

const reduceVector: Demo = {
  title: '从一个向量得到一个数',
  how: '自定义不超过 6 个整数，用同一个循环分别求和和求积。输入 [] 可检验空向量。',
  controls: [select('归约', ['求和', '求积']), input('向量', '2 3 -1 4', '1 至 6 个整数，绝对值不超过 9，空向量写作 []。', 'source', 42)],
  presets: [
    {label: '正负抵消', params: {mode: '求和', source: '2 -5 3 7'}},
    {label: '含零的乘积', params: {mode: '求积', source: '3 2 0 5'}},
    {label: '空向量', params: {mode: '求积', source: '[]'}}
  ],
  build({mode, source}) {
    const xs = source.trim() === '[]' ? [] : parseInts(source, 1, 6, 9)
    const product = mode === '求积', unit = product ? 1 : 0, symbol = product ? '×' : '+'
    let acc = unit
    const frames: Frame[] = []
    function snapshot(title: string, text: string, count: number, done = false) {
      frames.push(frame(title, text, trace([
        row('数组', xs.length ? strings(xs) : ['∅'], count > 0 && !done ? [count - 1] : []),
        row('已处理', `${Math.max(count, 0)} / ${xs.length}`),
        row('累积值', count < 0 ? '—' : String(acc), count >= 0 ? [0] : [], 'teal'),
        row('输出', done ? String(acc) : '—', done ? [0] : [], 'violet')
      ], `向量长度 ${xs.length}  ·  运算 ${symbol}`), {xs, count: Math.max(0, count), acc: count < 0 ? null : acc, done}))
    }
    snapshot('读向量描述符', `长度决定有效下标。${xs.length ? '从 0 到 ' + (xs.length - 1) + ' 都能读取。' : '长度为 0，不能解引用数据指针。'}`, -1)
    snapshot('设置单位元', `${mode}从 ${unit} 开始。对任意 x，${unit} ${symbol} x = x。`, 0)
    xs.forEach((x, i) => {
      const before = acc
      acc = product ? acc * x : acc + x
      snapshot(`读取 a[${i}]`, `${before} ${symbol} (${x}) = ${acc}。现在累积值只覆盖前 ${i + 1} 项。`, i + 1)
    })
    snapshot('下标到达长度', `下一个下标 i = ${xs.length}，条件 i < n 已经为假。此时没有额外读取。`, xs.length)
    snapshot('写出归约结果', `最终${mode}得到 ${acc}。${xs.length ? '一次写出即可交给调用者。' : '空输入保留初值，恰好检验了单位元。'}`, xs.length, true)
    return frames
  }
}

const invariant: Demo = {
  title: '数清长度检查扫过的字节',
  how: '假定逐字节查找结尾的零，循环只替换字母。切换求长位置，逐轮数出 strlen 的访问量。',
  controls: [select('求长时机', ['每次判断', '循环之前']), num('字符数', 5, 2, 6)],
  presets: [
    {label: '重复扫描', params: {mode: '每次判断', n: '5'}},
    {label: '只扫一次', params: {mode: '循环之前', n: '5'}},
    {label: '两个字符', params: {mode: '每次判断', n: '2'}}
  ],
  build(v) {
    const n = +v.n, hoist = v.mode === '循环之前'
    const chars = Array.from('ABCDEF'.slice(0, n))
    const frames: Frame[] = []
    let calls = 0
    function emit(i: number, title: string, text: string, scan: boolean) {
      const bytes = calls * (n + 1)
      frames.push(frame(title, text, trace([
        row('字节', [...chars, '\\0'], scan ? range(n + 1) : i >= 0 && i < n ? [i] : []),
        row('求长次数', String(calls), scan ? [0] : [], 'teal'),
        row('扫描字节', String(bytes), scan ? [0] : [], 'amber')
      ], '只计 strlen 的读取', '包含终止符，忽略循环体自身的读写。'), {i, calls, bytes, chars: [...chars]}))
    }
    emit(-1, '放好字符串', `${n} 个字母后还有一个终止符。每次从头求长都要检查 ${n + 1} 个字节。`, false)
    if (hoist) {
      calls++
      emit(-1, '在循环之前求长', `存下 n = ${n}，改变大小写不会移动终止符。`, true)
    }
    for (let i = 0; i <= n; i++) {
      if (!hoist) calls++
      if (i < n) chars[i] = chars[i].toLowerCase()
      emit(i, i < n ? `判断 ${i} < ${n}，替换字母` : '最后一次判断失败',
        (hoist ? '读已保存的长度。' : `重新扫描 ${n + 1} 字节。`) +
        (i < n ? `第 ${i + 1} 个字母改成 ${chars[i]}。` : '循环体没有再执行，但判断依然发生。'), !hoist)
    }
    emit(n, '核对访问量', `求长 ${calls} 次，每次 ${n + 1} 字节，共 ${calls * (n + 1)} 字节。把长度移到循环前，求长工作量从平方级降为线性。`, false)
    return frames
  }
}

const calls: Demo = {
  title: '逐项访问还是先验证范围？',
  how: '向长度为 4 的数组请求前 m 项。比较逐项调用、内联访问函数和预先限定范围的工作量。',
  controls: [select('访问方式', ['逐项调用', '内联检查', '预定范围']), num('请求项数', 5, 2, 6, 'm')],
  presets: [
    {label: '跨过边界', params: {mode: '逐项调用', m: '6'}},
    {label: '保留检查', params: {mode: '内联检查', m: '6'}},
    {label: '先算上限', params: {mode: '预定范围', m: '6'}}
  ],
  build({mode, m}) {
    const a = [2, 5, 3, 7], pre = mode === '预定范围', call = mode === '逐项调用'
    const limit = Math.min(a.length, +m)
    let sum = 0, accessCalls = 0, checks = 0
    const frames: Frame[] = []
    function emit(title: string, text: string, i: number) {
      frames.push(frame(title, text, trace([
        row('数据', strings(a), i >= 0 && i < limit ? [i] : []),
        row('调用', String(accessCalls), [], 'violet'),
        row('越界判断', String(checks), [], 'amber'),
        row('前缀和', String(sum), i >= 0 ? [0] : [], 'teal')
      ], `长度 4  ·  请求 ${m} 项`, '只计访问函数调用和额外的范围检查，不计循环条件。'), {i, accessCalls, checks, sum, limit}))
    }
    emit('确定请求范围', '数组在处理期间保持不变。遇到第一个无效下标就停止，只累加有效前缀。', -1)
    if (pre) {
      checks++
      emit('提前比较一次', `取 min(${m}, 4) = ${limit} 作为循环上限，确保直接访问始终有效。`, -1)
    }
    const attempts = pre ? limit : Math.min(+m, a.length + 1)
    for (let i = 0; i < attempts; i++) {
      if (call) accessCalls++
      if (!pre) checks++
      if (i >= a.length) {
        emit('拒绝无效下标', `${i} 已等于数组长度。检查失败后退出，没有读取 a[${i}]。`, i)
        break
      }
      sum += a[i]
      emit(`读入 a[${i}]`, (call ? '调用访问函数并检查范围。' : pre ? '循环上限保证了安全。' : '函数体已内联，仍要检查范围。') + `读出 ${a[i]}，累加到 ${sum}。`, i)
    }
    emit('核对有效前缀', `实际取得 ${limit} 项，总和 ${sum}。本模型记录了 ${accessCalls} 次调用和 ${checks} 次额外判断，真实耗时还取决于编译器优化和分支预测。`, -1)
    return frames
  }
}

const writeback: Demo = {
  title: '把中间结果留在局部变量中',
  how: '并排计算每轮回写与最后回写两种写法。切换输出地址，观察输入何时会被提前改掉。',
  controls: [select('输出位置', ['独立', '指向首项', '指向末项']), num('首项数值', 2, 1, 3, 'seed')],
  presets: [
    {label: '独立输出', params: {mode: '独立', seed: '2'}},
    {label: '覆盖首项', params: {mode: '指向首项', seed: '2'}},
    {label: '覆盖末项', params: {mode: '指向末项', seed: '3'}}
  ],
  build({mode, seed}) {
    const slot = mode === '独立' ? -1 : mode === '指向首项' ? 0 : 3
    const a = [+seed, 4, 8, 16], b = [...a]
    const frames: Frame[] = []
    let direct = 0, acc = 0, stores = 0
    function emit(title: string, text: string, i: number, done = false) {
      const hot = i >= 0 ? [i] : []
      frames.push(frame(title, text, trace([
        row('逐轮写', strings(a), hot, 'amber'),
        row('末尾写', strings(b), hot, 'teal'),
        row('部分和', [stores ? String(direct) : '—', stores ? String(acc) : '—'], stores ? [0, 1] : []),
        row('写入次数', [String(stores), done ? '1' : '0'])
      ], slot < 0 ? '输出独立于数组' : `输出就是 a[${slot}]`, '下两行从左至右对应逐轮写、末尾写。'), {
        i, direct, acc, early: [...a], late: [...b], stores, lateStores: Number(done), slot
      }))
    }
    emit('复制相同的输入', '两份数组分别运行两种写法。只数源码中对输出位置的写入，包含初始化。', -1)
    if (slot >= 0) a[slot] = 0
    stores++
    emit('两种清零位置', slot < 0 ? '一种把 0 写到独立输出，另一种只把局部变量设为 0。' : `第一种直接清零 a[${slot}]，第二种只清零局部变量。`, slot)
    for (let i = 0; i < a.length; i++) {
      const x = a[i], y = b[i]
      direct += x
      acc += y
      stores++
      if (slot >= 0) a[slot] = direct
      emit(`累加第 ${i + 1} 项`, `逐轮写读到 ${x}，末尾写读到 ${y}。${x === y ? '本轮两个加数相同。' : '先前的输出改写了尚未消费的输入。'}`, i)
    }
    if (slot >= 0) b[slot] = acc
    emit('局部结果一次写出', `输出写入次数由 ${stores} 降为 1。${direct === acc ? '两者都得到 ' + acc + '。' : '逐轮写得到 ' + direct + '，末尾写得到 ' + acc + '，此处不能等价替换。'}`, slot, true)
    return frames
  }
}

type Op = {index: number; label: string; lane: number; start: number; end: number; pred?: number}

// 5.7 maps lanes to pipelined units. In 5.9 lanes are registers sharing a single unit.
// The diagrams grow in issue order. Blocks occupy [start, end), in cycles.
function schedule(kind: '串行' | '独立' | '归约', k: number, latency: number): Frame[] {
  const reduction = kind === '归约', serial = kind === '串行'
  const n = reduction ? 12 : 8
  const units = reduction ? 1 : k
  const ops: Op[] = []
  const sums = range(k).map(() => 0)
  const frames: Frame[] = []
  function emit(title: string, text: string, focus: number) {
    const cycles = ops.at(-1)?.end ?? 0
    const shown = ops.slice(-5)
    const footer = reduction ? '部分和 · ' + sums.join(' / ') : `${k} 个单元  ·  每个单元每周期可启动 1 次`
    const fig = !shown.length ? trace([
      row(reduction ? '累积器' : '功能单元', range(k).map(i => (reduction ? 's' : 'U') + i)),
      row('延迟', latency + ' 周期'),
      row('发射上限', units + ' 次/周期')
    ], `${n} 次运算  ·  ${kind}`, footer) : table(
      ['操作', reduction ? '累积器' : '单元', '依赖', '启动', '可用'],
      shown.map(op => [op.label, String(op.lane), op.pred === undefined ? '—' : ops[op.pred].label, String(op.start), String(op.end)]),
      focus < 0 ? undefined : shown.length - 1, `已排 ${ops.length} / ${n} 项，最晚在周期 ${cycles} 可用`, footer
    )
    frames.push(frame(title, text, fig, {k, n, latency, ops: [...ops], cycle: cycles, cycles, focus, sums: [...sums]}))
  }
  emit(reduction ? '分配累积器' : '设置执行资源', reduction
    ? `把 1 到 12 轮流交给 ${k} 个累积器，初值均为 0。每周期至多启动 1 次加法，延迟 ${latency} 周期。`
    : `${k} 个流水化单元，每个每周期能接收一次运算，结果在 ${latency} 周期后可用。${serial ? '后一项必须等前一项的结果。' : '各项互不依赖。'}`, -1)
  for (const i of range(n)) {
    const lane = serial ? 0 : i % k
    const pred = reduction ? i - k : serial ? i - 1 : -1
    const dataReady = pred < 0 ? 0 : ops[pred].end
    const lanesInUse = serial ? 1 : units
    const resourceReady = i < lanesInUse ? 0 : ops[i - lanesInUse].start + 1
    const start = Math.max(dataReady, resourceReady)
    const end = start + latency
    const label = (reduction ? '+' : 'A') + (i + 1)
    const op: Op = {index: i, lane, start, end, label}
    if (pred >= 0) op.pred = pred
    ops.push(op)
    const wait = start - resourceReady
    const why = wait > 0 ? `等 ${ops[pred].label} 的结果，空出 ${wait} 个周期。` : pred < 0 ? '没有前驱依赖。' : '轮到它时，前驱结果已经可用。'
    if (reduction) {
      const before = sums[lane]
      sums[lane] += i + 1
      emit(`s${lane} 接收 ${i + 1}`, `${why}周期 ${start} 启动，周期 ${end} 得到 ${before} + ${i + 1} = ${sums[lane]}。`, i)
    } else {
      emit(`调度 ${label} 到单元 ${lane}`, `${why}周期 ${start} 启动，周期 ${end} 可用。${!serial && lane > 0 ? '不同单元可以同时启动。' : ''}`, i)
    }
  }
  const cycles = ops[n - 1].end
  if (reduction) {
    const bound = Math.max(1, latency / k)
    emit('核对总和与主循环耗时', `各路相加得 ${total(sums)}。主循环用 ${cycles} 周期，含流水线排空，不含最后合并。长输入的稳态下界为 max(1, ${latency}/${k}) ${relation(bound)} 周期/元素。`, -1)
  } else {
    const bottleneck = serial ? '每一步都依赖上一步，增加单元不能缩短这条链。' : `最后一批在周期 ${ops[n - 1].start} 启动，再过 ${latency} 周期才完成。`
    emit('核对最后一个结果', `8 次操作共跨 ${cycles} 周期。${bottleneck}这里忽略访存、取指和提交开销。`, -1)
  }
  return frames
}

const processor: Demo = {
  title: '同一批运算，要等多少周期？',
  how: '把 8 次等延迟操作接成一条链，再断开依赖。分别改变功能单元个数和运算延迟。',
  controls: [select('数据关系', ['串行', '独立']), num('延迟（周期）', 3, 1, 4, 'latency'), select('单元数量', ['1', '2'], 'units', '2')],
  presets: [
    {label: '单链双单元', params: {mode: '串行', latency: '3', units: '2'}},
    {label: '独立双单元', params: {mode: '独立', latency: '3', units: '2'}},
    {label: '独立单单元', params: {mode: '独立', latency: '3', units: '1'}}
  ],
  build: v => schedule(v.mode === '串行' ? '串行' : '独立', +v.units, +v.latency)
}

const unroll: Demo = {
  title: '把同一条求和循环展开',
  how: '调节每轮处理的元素数，留意完整分组与剩余元素。所有加法仍在同一个累积器上顺序执行。',
  controls: [select('展开倍数', ['1', '2', '4'], 'mode', '4'), num('元素个数', 11, 8, 16)],
  presets: [
    {label: '逐项处理', params: {mode: '1', n: '11'}},
    {label: '剩下 3 项', params: {mode: '4', n: '11'}},
    {label: '完整分组', params: {mode: '4', n: '12'}}
  ],
  build(v) {
    const n = +v.n, width = +v.mode
    const values = range(n).map(i => i + 1)
    let sum = 0, groups = 0, tail = 0
    const frames: Frame[] = []
    function emit(title: string, text: string, start: number, end: number) {
      const rows = range(Math.ceil(n / 4)).map(r => {
        const pos = r * 4
        const batch = values.slice(pos, pos + 4)
        const hot = range(batch.length).filter(j => pos + j >= start && pos + j < end)
        return row(`i ${pos}–${pos + batch.length - 1}`, strings(batch), hot, tail ? 'amber' : 'blue')
      })
      frames.push(frame(title, text, trace(rows, `已处理 ${end} / ${n} 项，累积和 ${sum}`,
        `主循环 ${groups} 轮  ·  尾循环 ${tail} 轮  ·  展开 ${width} 倍`), {
        width, n, values, start, end, sum, groups, tail
      }))
    }
    emit('从下标 0 开始', `每轮主循环必须还剩至少 ${width} 项。累计和从 0 开始，下标从 0 计。`, 0, 0)
    let i = 0
    while (n - i >= width) {
      const chunk = values.slice(i, i + width)
      const before = sum
      for (const x of chunk) sum += x
      groups++
      emit(`主循环第 ${groups} 轮`, `${before} + ${chunk.join(' + ')} = ${sum}。下标从 ${i} 前进到 ${i + width}，尚余 ${n - i - width} 项。`, i, i + width)
      i += width
    }
    for (; i < n; i++) {
      tail++
      sum += values[i]
      emit(`尾循环第 ${tail} 轮`, `只剩 ${n - i} 项，凑不成 ${width} 项。单独加上 a[${i}] = ${values[i]}，得到 ${sum}。`, i, i + 1)
    }
    emit('核对每个元素恰用一次', `${groups} × ${width} + ${tail} = ${n} 项，和为 ${sum}。循环体共执行 ${groups + tail} 轮，依赖前一个部分和的加法仍有 ${n} 次。`, n, n)
    return frames
  }
}

const accumulators: Demo = {
  title: '让多个累积器轮流工作',
  how: '改变独立累积器的数量，观察两次更新同一累积器之间能安排多少次其他加法。',
  controls: [select('累积器数', ['1', '2', '3', '4'], 'mode', '2'), num('加法延迟（周期）', 3, 1, 4, 'latency')],
  presets: [
    {label: '单路等待', params: {mode: '1', latency: '3'}},
    {label: '三路轮转', params: {mode: '3', latency: '3'}},
    {label: '继续加路', params: {mode: '4', latency: '3'}}
  ],
  build: v => schedule('归约', +v.mode, +v.latency)
}


const bounds: Demo = {
  title: '哪条下界挡住了下一次提速？',
  how: '逐步增加展开度、累积器和向量宽度。模型只考虑运算依赖、发射能力和数据供给。',
  controls: [
    select('每周期供给元素数', ['1', '2', '4', '8'], 'mode', '2'),
    num('运算延迟（周期）', 4, 1, 5, 'latency'),
    select('每周期发射上限', ['1', '2'], 'units', '2')
  ],
  presets: [
    {label: '供数有限', params: {mode: '1', latency: '4', units: '2'}},
    {label: '供数充足', params: {mode: '8', latency: '4', units: '2'}},
    {label: '单发射', params: {mode: '4', latency: '2', units: '1'}}
  ],
  build(v) {
    const supply = +v.mode, latency = +v.latency, units = +v.units
    const paths: [string, number, number, string][] = [
      ['逐项', 1, 1, '一个累积器，单次运算只消费一个元素。'],
      ['展开 ×4', 1, 1, '顺序展开减少循环控制，单链上的依赖仍在。模型没有计入控制开销。'],
      ['四路', 4, 1, '四个累积器轮流更新，依赖链的摊销成本降到原来的四分之一。'],
      ['四路向量', 4, 4, '仍用四个累积器，每个保存四个元素。假定向量运算和标量运算的延迟、发射上限相同。']
    ]
    const history: string[][] = []
    return paths.map(([stage, k, width, why], i) => {
      const dependency = latency / (k * width), execution = 1 / (units * width), memory = 1 / supply
      const floor = Math.max(dependency, execution, memory)
      const limits = ['数据依赖', '发射能力', '数据供给'].filter((_, j) => [dependency, execution, memory][j] === floor)
      history.push([stage, show(dependency), show(execution), show(memory), show(floor)])
      return frame(`${stage} · ${limits.join('、')}限制`, `${why}三项下界中的最大值为 ${show(floor)} 周期/元素。`, table(
        ['方式', '依赖', '发射', '供数', '下界'], [...history], i, '稳态 CPE 的理想下界', '忽略启动、尾循环、最终合并与其他指令。'
      ), {stage, k, width, dependency, execution, memory, floor, limits})
    })
  }
}

const predictor: Demo = {
  title: '分支结果如何影响下一次猜测？',
  how: '使用一位预测器，初次猜不跳，之后沿用上次真实方向。按步累加预测错误的额外周期。',
  controls: [select('方向序列', ['一段连续', '交替', '一直不跳']), num('错误代价（周期）', 5, 1, 16, 'penalty')],
  presets: [
    {label: '只换一次方向', params: {mode: '一段连续', penalty: '5'}},
    {label: '频繁翻转', params: {mode: '交替', penalty: '5'}},
    {label: '稳定路径', params: {mode: '一直不跳', penalty: '8'}}
  ],
  build(v) {
    const outcomes = range(6).map(i => Number(v.mode === '交替' ? i % 2 : v.mode === '一段连续' && i >= 3))
    const labels = ['不跳', '跳转']
    const predictions: number[] = []
    let state = 0, misses = 0
    const frames: Frame[] = []
    function emit(i: number, title: string, text: string) {
      const hot = i < 0 ? [] : [i], extra = misses * +v.penalty
      frames.push(frame(title, text, trace([
        row('实际', outcomes.map(d => labels[d]), hot),
        row('预测', outcomes.map((_, j) => labels[predictions[j]] ?? '·'), hot, 'amber'),
        row('命中', outcomes.map((d, j) => j >= predictions.length ? '·' : d === predictions[j] ? '✓' : '×'), hot, 'teal'),
        row('多用周期', String(extra))
      ], '模型只记上次方向', `错误 ${misses} 次，每次多付 ${v.penalty} 周期。`), {outcomes, predictions: [...predictions], misses, state, extra}))
    }
    emit(-1, '初始猜不跳', '先用状态位预测，再根据当前分支的真实结果改写状态位。真实处理器往往使用更长的历史。')
    outcomes.forEach((actual, i) => {
      predictions.push(state)
      const wrong = state !== actual
      if (wrong) misses++
      state = actual
      emit(i, `第 ${i + 1} 次 · ${wrong ? '猜错' : '命中'}`,
        `预测${labels[predictions[i]]}，实际${labels[actual]}。${wrong ? '撤销错误路径上的工作。' : '继续执行预测路径。'}下次猜${labels[state]}。`)
    })
    emit(-1, '只统计额外代价', `6 次分支中有 ${misses} 次猜错，多付 ${misses * +v.penalty} 周期。实际是否改用条件传送，还要比较计算两侧结果的成本。`)
    return frames
  }
}

const loads: Demo = {
  title: '相同六次加载，地址何时就绪？',
  how: '逐一排入加载请求。顺序扫描预先知道地址，追指针必须等前一项返回。假设每次都命中缓存。',
  controls: [select('访问顺序', ['追指针', '顺序扫描']), num('加载延迟（周期）', 4, 2, 6, 'latency'), select('每周期加载上限', ['1', '2'], 'ports', '2')],
  presets: [
    {label: '链上找地址', params: {mode: '追指针', latency: '4', ports: '2'}},
    {label: '双路顺序读', params: {mode: '顺序扫描', latency: '4', ports: '2'}},
    {label: '单路顺序读', params: {mode: '顺序扫描', latency: '4', ports: '1'}}
  ],
  build(v) {
    const next = [2, 5, 1, 4, -1, 3], linked = v.mode === '追指针'
    const latency = +v.latency, ports = +v.ports
    const order: number[] = [], starts: number[] = [], ends: number[] = []
    const frames: Frame[] = []
    function emit(title: string, text: string, idx: number) {
      const active = idx < 0 ? [] : [idx]
      const times = (xs: number[]) => range(6).map(j => String(xs[order.indexOf(j)] ?? '·'))
      frames.push(frame(title, text, trace([
        row('地址号', strings(range(6)), active),
        row('存放值', next.map(i => i < 0 ? '空' : String(i)), active, 'violet'),
        row('发起周期', times(starts), active, 'amber'),
        row('可用周期', times(ends), active, 'teal')
      ], linked ? '从 0 出发，用读回的值定位下一项' : '按地址号从 0 扫描到 5',
      `${ports} 次/周期  ·  延迟 ${latency} 周期  ·  空表示链尾`), {
        order: [...order], starts: [...starts], ends: [...ends], cycles: ends.at(-1) ?? 0
      }))
    }
    emit('从相同的六个槽位开始', linked ? '当前只知道第一个地址。值是下一个槽位的编号，空值让遍历停止。' : '六个槽位的地址可以预先算好，读出的值不会改变下次地址。', -1)
    for (let idx = 0; idx >= 0 && idx < next.length; idx = linked ? next[idx] : idx + 1) {
      const start = linked ? ends.at(-1) ?? 0 : Math.floor(order.length / ports)
      const end = start + latency
      order.push(idx)
      starts.push(start)
      ends.push(end)
      const msg = !linked ? '下一次请求只需有空闲的加载端口。' : next[idx] < 0 ? '读到空值，遍历结束。' : `这时才知道下一项在 ${next[idx]} 号槽位。`
      emit(`加载 ${idx} 号槽位`, `周期 ${start} 发起，周期 ${end} 可用。${msg}`, idx)
    }
    emit('检查重叠程度', `最后一项在周期 ${ends.at(-1)} 可用。${linked ? '六次加载串成一条依赖链，增加端口也无法提前发起。' : '独立加载可以重叠，仍需等待末批结果返回。'}`, -1)
    return frames
  }
}

const prefix: Demo = {
  title: '优化前缀和时保留每一个输出',
  how: '相同的输入按顺序生成每个前缀和，比较回读上一项与在局部变量里传递结果的访问量。',
  controls: [select('前值来源', ['回读输出', '局部变量']), input('输入序列', '4 -1 5 2', '输入 2 至 6 个整数，绝对值不超过 99。', 'source', 42)],
  presets: [
    {label: '先写再读', params: {mode: '回读输出', source: '4 -1 5 2'}},
    {label: '保留前值', params: {mode: '局部变量', source: '4 -1 5 2'}},
    {label: '负数与零', params: {mode: '局部变量', source: '-7 3 0 -2 6 4'}}
  ],
  build(v) {
    const xs = parseInts(v.source, 2, 6, 99)
    const local = v.mode === '局部变量', ys: number[] = []
    const frames: Frame[] = []
    let reads = 0, acc = 0
    function emit(i: number, title: string, text: string) {
      const hot = i < 0 ? [] : [i]
      frames.push(frame(title, text, trace([
        row('输入', strings(xs), hot),
        row('前缀和', xs.map((_, j) => String(ys[j] ?? '·')), hot, 'teal'),
        row('读入次数', [`输入 ${ys.length}`, `输出 ${reads}`], [], 'amber'),
        row('写出次数', String(ys.length))
      ], '两块数组互不重叠', '按源码统计数组访问，编译后可能进一步消除回读。'), {
        ys: [...ys], reads, writes: ys.length, acc
      }))
    }
    emit(-1, '约定输出含义', '第 i 个输出是从第 0 项到第 i 项的总和。即使只保留一个局部累积器，也要逐项写出。')
    xs.forEach((x, i) => {
      const previous = local ? acc : ys[i - 1] ?? 0
      if (!local && i > 0) reads++
      acc = previous + x
      ys.push(acc)
      const source = !i ? '第一项以前值 0 起算。' : local ? '沿用上轮局部变量。' : `重新读取输出的第 ${i} 项。`
      emit(i, `写出 p[${i}]`, `${source}${previous} + (${x}) = ${acc}。`)
    })
    emit(-1, '核对输出与读写次数', `写出 ${ys.length} 个前缀和，读取输入 ${xs.length} 次，回读输出 ${reads} 次。局部传递可去掉回读，但前缀之间的数值依赖仍在。`)
    return frames
  }
}

const profile: Demo = {
  title: '按耗时选择优化目标',
  how: '给一份文本处理任务做简化剖析。只加速一个阶段，比较整体收益和剩下的热点。',
  controls: [select('优先优化', ['分词', '查表', '排序']), num('目标提速倍数', 4, 2, 6, 'factor')],
  presets: [
    {label: '最常调用', params: {mode: '分词', factor: '4'}},
    {label: '最耗时', params: {mode: '查表', factor: '4'}},
    {label: '只排一次', params: {mode: '排序', factor: '2'}}
  ],
  build(v) {
    const names = ['分词', '查表', '排序']
    const counts = [60000, 12000, 1], us = [1, 15, 60000]
    const base = counts.map((x, i) => x * us[i] / 1000)
    const target = names.indexOf(v.mode), factor = +v.factor
    const after = base.map((x, i) => x / (i === target ? factor : 1))
    const orig = total(base), current = total(after), speedup = orig / current
    const hottest = (a: number[]) => {
      const top = names.filter((_, i) => a[i] === Math.max(...a))
      return top.length === names.length ? '全部三个阶段' : top.join('和')
    }
    const titles = ['记录调用次数', '换算各阶段自耗时', `只加速${v.mode}`, '比较整体用时', '重新定位热点']
    const texts = [
      '给定各阶段的调用数和单次平均自耗时。三个阶段互不重叠，先不要把调用次数当成时间占比。',
      `次数乘微秒，再除以 1000 得到毫秒。整次耗时 ${orig} 毫秒，${hottest(base)}耗时最长。`,
      `${v.mode}用时从 ${base[target]} 毫秒变为 ${show(after[target])} 毫秒。假定其余阶段耗时保持不变。`,
      `总用时 ${show(current)} 毫秒，整体提速 ${orig} ÷ ${show(current)} ≈ ${speedup.toFixed(2)} 倍。局部提速只作用于原来所占的份额。`,
      `接下来应关注${hottest(after)}。实际工作中要用相同数据重新剖析，检查新瓶颈，并确认输出未变。`
    ]
    return titles.map((title, i) => {
      const times = i < 2 ? base : after
      const rows = names.map((name, j) => [
        name, String(counts[j]), String(us[j]), i >= 1 ? show(base[j]) : '—', i >= 2 ? show(after[j]) : '—'
      ])
      const hot = i === 4 ? times.flatMap((v, j) => v === Math.max(...times) ? [[j, 4]] : []) : undefined
      return frame(title, texts[i], table(
        ['阶段', '次数', '原 μs/次', '原 ms', '新 ms'], rows, i === 2 ? target : undefined,
        '自耗时排除子调用', i < 3 ? '各阶段互不重叠。' : `${orig} ms → ${show(current)} ms  ·  提速 ${speedup.toFixed(2)} 倍`, hot
      ), {times: i ? times : [], total: i >= 3 ? current : null, speedup: i >= 3 ? speedup : null, hottest: i === 4 ? hottest(after) : null})
    })
  }
}

export const demos: Record<string, Demo> = {
  '5.1': alias, '5.2': slope, '5.3': reduceVector, '5.4': invariant,
  '5.5': calls, '5.6': writeback, '5.7': processor, '5.8': unroll,
  '5.9': accumulators, '5.10': bounds, '5.11': predictor, '5.12': loads,
  '5.13': prefix, '5.14': profile
}

import { num, range, row, select, table, trace, type Demo, type Frame } from './model'

const bitsOf = (x: number, width: number) => x.toString(2).padStart(width, '0')
const hexByte = (x: number) => '0x' + x.toString(16).toUpperCase().padStart(2, '0')
const decode = (x: number, width: number, signed: boolean) =>
  signed && x >= 2 ** (width - 1) ? x - 2 ** width : x
const asTerm = (x: number) => x < 0 ? `(${x})` : String(x)
const interpretation = () => select('解读方式', ['补码', '无符号'])

// 两位一组，通用图与电路图采用相同的揭示顺序。
const masks: Demo = {
  title: '用掩码改写一个字节',
  intro: '看 B 中的每一位怎样控制 A 的同一位。试试把运算切到异或，再把 B 设为 255。',
  how: '用十进制输入两个字节，每个字节有 8 位。A 是原始数据，B 是掩码。',
  controls: [select('运算', ['按位与', '按位或', '按位异或']), num('数据 A', 182, 0, 255, 'a'), num('掩码 B', 15, 0, 255, 'b')],
  presets: [
    { label: '只取低四位', params: { mode: '按位与', a: '182', b: '15' } },
    { label: '置最高位', params: { mode: '按位或', a: '37', b: '128' } },
    { label: '交替翻转', params: { mode: '按位异或', a: '182', b: '85' } },
    { label: '相同输入', params: { mode: '按位异或', a: '107', b: '107' } },
  ],
  build(v) {
    const a = +v.a, b = +v.b
    const op = v.mode === '按位与' ? '&' : v.mode === '按位或' ? '|' : '^'
    const result = op === '&' ? a & b : op === '|' ? a | b : a ^ b
    const rule = op === '&' ? 'B 为 1 时保留 A，为 0 时清零' :
      op === '|' ? 'B 为 1 时置 1，为 0 时保留 A' : 'B 为 1 时翻转 A，为 0 时保留 A'
    const aBits = bitsOf(a, 8), bBits = bitsOf(b, 8), outBits = bitsOf(result, 8)
    const pairs = (bits: string) => range(4).map(i => bits.slice(i * 2, i * 2 + 2))
    return range(5).map(i => {
      const shown = i * 2, active = i === 0 ? [] : [4 - i]
      const lo = Math.max(0, shown - 2)
      const pair = (n: number) => bitsOf((n >> lo) & 3, 2)
      const formula = `${pair(a)} ${op} ${pair(b)} = ${pair(result)}`
      const visible = pairs(outBits).map((pair, j) => j < 4 - i ? '··' : pair)
      const title = !i ? '对齐两个输入' : i < 4 ? `处理第 ${lo + 1}、${lo} 位` : '合并四组输出'
      const text = !i ? `从右向左将各位编号为 0 到 7。${rule}。每一列独立计算，分组只为方便观察。` :
        i < 4 ? `这一组有 ${formula}。${rule}。目前低 ${shown} 位为 ${outBits.slice(-shown)}，各组之间没有进位。` :
        `最高两位算得 ${formula}。把四组连起来，${hexByte(a)} ${op} ${hexByte(b)} = ${hexByte(result)}，十进制结果是 ${result}。`
      return {
        title, text,
        data: { a, b, op, result, aBits, bBits, outBits, shown },
        fig: trace([
          row('位号', ['7–6', '5–4', '3–2', '1–0'], active, 'gray'),
          row('数据 A', pairs(aBits), active, 'blue', hexByte(a)),
          row('掩码 B', pairs(bBits), active, 'amber', hexByte(b)),
          row('A ' + op + ' B', visible, active, 'teal', i === 4 ? hexByte(result) : undefined),
        ], v.mode, i ? formula : rule),
      }
    })
  },
}

const encoding: Demo = {
  title: '最高位的权重是多少',
  intro: '保持八位图案不变，切换解读方式，再比较扩展和截断时数值怎样变化。',
  how: '输入 0 到 255 选择一种八位图案。用补码解读时，128 到 255 对应负数。',
  controls: [interpretation(), num('八位图案的无符号值', 237, 0, 255, 'x')],
  presets: [
    { label: '负数扩展', params: { mode: '补码', x: '237' } },
    { label: '相同图案，零扩展', params: { mode: '无符号', x: '237' } },
    { label: '最小补码', params: { mode: '补码', x: '128' } },
    { label: '截断后变号', params: { mode: '补码', x: '13' } },
  ],
  build(v): Frame[] {
    const x = +v.x, signed = v.mode === '补码'
    const bits = bitsOf(x, 8), low = x & 127, topWeight = signed ? -128 : 128
    const signedValue = decode(x, 8, true), value = signed ? signedValue : x
    const fill = signed ? bits[0] : '0'
    const wide = fill.repeat(8) + bits, narrow = bits.slice(-4)
    const narrowValue = decode(x & 15, 4, signed)
    const data = { x, signed, bits, unsignedValue: x, signedValue, value, topWeight, low, wide, narrow, narrowValue }
    const upper = Number(bits[0]) * topWeight
    const sum = range(7).reverse().filter(i => (x >> i) & 1).map(i => 2 ** i).join(' + ') || '0'
    const split = (phase: number) => table(['位段', '图案', '贡献'], [
      ['最高位', bits[0], phase > 0 ? String(upper) : '？'],
      ['低七位', bits.slice(1), phase > 1 ? String(low) : '？'],
      ['合计', bits, phase > 1 ? String(value) : '？'],
    ], phase === 0 ? undefined : phase === 1 ? 0 : 2, `${v.mode} · 8 位`, phase === 2 ? `低七位之和为 ${sum}` : '从最低位起依次读取位权')
    const groups = (s: string) => s.match(/.{4}/g) ?? []
    return [
      {
        data, title: '把最高位单独取出',
        text: `输入的图案是 ${bits}。先分开第 7 位和其余七位。低七位的权重从右向左是 1、2、4，依次翻倍到 64。`,
        fig: split(0),
      },
      {
        data, title: '给最高位分配权重',
        text: `用${v.mode}解读，最高位的权重是 ${topWeight}。该位为 ${bits[0]}，对总数的贡献就是 ${bits[0]} × ${asTerm(topWeight)} = ${upper}。`,
        fig: split(1),
      },
      {
        data, title: '合计各位贡献',
        text: `低七位合计 ${low}，加上最高位得到 ${upper} + ${low} = ${value}。${bits[0] === '1' ? `同一图案的无符号值 ${x} 比补码值 ${signedValue} 大 256。` : '最高位为 0，两种解读给出的数值相同。'}`,
        fig: split(2),
      },
      {
        data, title: '扩成十六位',
        text: `${signed ? '做符号扩展，复制原最高位' : '做零扩展，高位一律填'} ${fill}，补足左边八位。${fill === '1' ? '新增各位与原最高位合计仍贡献 −128。' : '新增的 0 对总和没有贡献。'}结果仍是 ${value}。`,
        fig: trace([
          row('原八位', groups(bits), [], 'blue', String(value)),
          row('十六位', groups(wide), [0, 1], 'teal', String(value)),
        ], signed ? '符号扩展' : '零扩展', `左侧补入 ${wide.slice(0, 8)}`),
      },
      {
        data, title: '只留下最低四位',
        text: `保留 ${narrow}，用四位${v.mode}解读，最高位权重变为 ${signed ? '−8' : '8'}。${value === narrowValue ? `原值 ${value} 在新范围内，截断后不变。` : `${value} 超出新范围，截断后的值为 ${narrowValue}。两者相差 16 的整数倍。`}`,
        fig: trace([
          row('十六位', groups(wide), [0, 1, 2], 'amber', String(value)),
          row('四位', [narrow], [0], 'teal', String(narrowValue)),
        ], '截去左侧十二位', signed ? '四位补码范围为 −8 到 7' : '四位无符号范围为 0 到 15'),
      },
    ]
  },
}

const adder: Demo = {
  title: '沿着四位加法器追踪进位',
  intro: '逐列相加，分别检查最高位的进位和补码溢出。这个模型只保留四位，C 的有符号溢出属于未定义行为。',
  how: '用 0 到 15 输入两个四位图案。按补码解读时，8 到 15 分别代表 −8 到 −1。',
  controls: [interpretation(), num('A 的无符号值', 7, 0, 15, 'a'), num('B 的无符号值', 3, 0, 15, 'b')],
  presets: [
    { label: '正溢出', params: { mode: '补码', a: '7', b: '3' } },
    { label: '负溢出', params: { mode: '补码', a: '10', b: '12' } },
    { label: '异号相加', params: { mode: '补码', a: '15', b: '1' } },
    { label: '无符号回绕', params: { mode: '无符号', a: '15', b: '1' } },
  ],
  build(v) {
    const a = +v.a, b = +v.b, signed = v.mode === '补码'
    const aBits = bitsOf(a, 4), bBits = bitsOf(b, 4)
    const valueA = decode(a, 4, signed), valueB = decode(b, 4, signed)
    const exact = valueA + valueB
    const carries = [0]
    let word = 0
    for (let k = 0; k < 4; k++) {
      const sum = ((a >> k) & 1) + ((b >> k) & 1) + carries[k]
      carries.push(sum >> 1)
      word |= (sum & 1) << k
    }
    const outBits = bitsOf(word, 4), result = decode(word, 4, signed)
    const overflow = signed ? carries[3] !== carries[4] : carries[4] === 1
    const reason = signed ? `最高位的进位输入 ${carries[3]} 和输出 ${carries[4]} ${overflow ? '不同' : '相同'}` :
      `最高位的进位输出为 ${carries[4]}`
    const formula = `${valueA} + ${asTerm(valueB)}`
    return range(6).map(i => {
      const shown = Math.min(i, 4), j = 4 - shown, k = shown - 1
      const title = !i ? '对齐最低位' : i === 5 ? `判断${v.mode}溢出` : `计算第 ${k} 位`
      const text = !i ? `按四位${v.mode}计算 ${formula}。最低位从 0 开始编号，初始进位也是 0。每列只写下一位，把进位送到左边。` :
        i < 5 ? `${aBits[j]} + ${bBits[j]} + ${carries[k]} = ${2 * carries[shown] + Number(outBits[j])}。写下 ${outBits[j]}，${shown === 4 ? '字长之外的进位' : '送往左边的进位'}为 ${carries[shown]}。低 ${shown} 位现在是 ${outBits.slice(j)}。` :
        `数学和为 ${exact}，四位结果 ${outBits} 解作 ${result}。${reason}，所以${overflow ? '发生溢出' : '没有溢出'}。${overflow && signed ? 'C 程序不能依赖这种有符号回绕。' : ''}`
      return {
        title, text,
        data: { a, b, signed, aBits, bBits, outBits, carries, valueA, valueB, exact, result, overflow, shown },
        fig: table(['位', 'A', 'B', '进位入', '和位', '进位出'], range(4).map(bit => {
          const index = 3 - bit
          return [String(bit), aBits[index], bBits[index], bit <= shown ? String(carries[bit]) : '·',
            bit < shown ? outBits[index] : '·', bit < shown ? String(carries[bit + 1]) : '·']
        }), i && i < 5 ? k : undefined, `${formula} · ${v.mode}`,
        i === 5 ? `${outBits} → ${result} · ${overflow ? '溢出' : '未溢出'}` : '当前结果 ' + '·'.repeat(j) + outBits.slice(j)),
      }
    })
  },
}

const floating: Demo = {
  title: '拆开一个八位浮点数',
  intro: '用缩小的 IEEE 754 模型看隐藏位何时消失。把阶码从 1 改成 0，比较两侧的值。',
  how: '教学格式使用 1 位符号、3 位阶码、4 位小数，偏置为 3。e 和 f 分别输入对应字段的无符号十进制值。',
  controls: [select('符号', ['正号', '负号']), num('阶码 e', 4, 0, 7, 'e'), num('小数字段 f', 6, 0, 15, 'f')],
  presets: [
    { label: '规格化数', params: { mode: '正号', e: '4', f: '6' } },
    { label: '最小正的规格化数', params: { mode: '正号', e: '1', f: '0' } },
    { label: '最大正的非规格化数', params: { mode: '正号', e: '0', f: '15' } },
    { label: '负零', params: { mode: '负号', e: '0', f: '0' } },
    { label: '负无穷', params: { mode: '负号', e: '7', f: '0' } },
    { label: '非数', params: { mode: '正号', e: '7', f: '8' } },
  ],
  build(v) {
    const sign = v.mode === '负号' ? 1 : 0, e = +v.e, f = +v.f
    const bias = 3, expBits = bitsOf(e, 3), fracBits = bitsOf(f, 4)
    const bits = `${sign}${expBits}${fracBits}`
    const special = e === 7
    const kind = special ? (f ? 'NaN' : '无穷大') : e ? '规格化数' : f ? '非规格化数' : '零'
    const exponent = (e || 1) - bias
    const E = special ? null : exponent
    const M = special ? null : (e ? 1 : 0) + f / 16
    const value = E === null || M === null ? (f ? 'NaN' : sign ? '-∞' : '+∞') :
      (sign ? '-' : '') + String(M * 2 ** E)
    const data = { sign, e, f, bits, bias, E, M, kind, value }
    const classify = special ? `阶码全为 1，且小数字段${f ? '非零' : '为零'}` :
      e === 0 ? `阶码全为 0，且小数字段${f ? '非零' : '为零'}` : '阶码既不全为 0，也不全为 1'
    const gap = !e && !f ? '即便数值为零，编码仍保留正负号。' :
      `这一档的相邻数间距为 ${2 ** exponent / 16}。`
    const beats = [
      ['按字段拆开八位', `${bits} 从左到右分成三段。首位为 ${sign}，阶码 ${expBits} 读作 ${e}，小数字段 ${fracBits} 读作 ${f}。先检查阶码是否在两个端点。`],
      ['判断编码类别', `${classify}，因此编码属于${kind}。${special ? '这里不能套用有限数公式。' : '接下来分别确定指数 E 和有效数 M。'}`],
      [special ? '跳过指数换算' : '去掉阶码偏置', special ? '阶码 111 已被保留。它没有对应的有限指数，不能用 7 减去偏置 3 来计算。' :
        e ? `三位阶码的偏置为 2² − 1 = 3。因此 E = ${e} − 3 = ${E}，数值的缩放因子为 ${2 ** exponent}。` :
          '阶码全零时取 E = 1 − 3 = −2，与最小正的规格化数共用同一个指数。这样两类数可以按相同的步长衔接。'],
      [special ? '检查小数字段' : '恢复隐藏位', special ?
        (f ? `${fracBits} 含有 1。此时小数字段用来区分 NaN 编码，不能读作有效数 M。` : '小数字段是 0000，符合无穷大的编码。接着用符号位决定方向。') :
        `${e ? '规格化数的隐藏位是 1' : '阶码全零时，隐藏位是 0'}。四位小数贡献 ${f}/16，所以 M = ${e ? 1 : 0} + ${f}/16 = ${M}。`],
      [special ? '读出特殊值' : '合成带符号的值', special ?
        (f ? '结果是 NaN。它不代表可排序的实数，改变符号位也无法把它变成无穷大。' : `符号位为 ${sign}，因此该编码表示 ${value}。把小数字段改为任一非零值，再观察类别。`) :
        `符号因子是 ${sign ? '−1' : '+1'}。计算 ${sign ? '(−1)' : '1'} × ${M} × 2^(${E}) 得 ${value}。${gap}`],
    ]
    return beats.map(([title, text], i) => ({
      title, text, data,
      fig: table(['字段', '位串', '读数', '用途'], [
        ['符号', String(sign), String(sign), sign ? '负号位' : '正号位'],
        ['阶码', expBits, String(e), i >= 2 ? special ? '保留' : `E = ${E}` : '·'],
        ['小数', fracBits, String(f), i >= 3 ? special ? f ? '非零' : '全零' : `M = ${M}` : '·'],
      ], i === 1 || i === 2 ? 1 : i === 3 ? 2 : undefined, i ? `${bits} · ${kind}` : bits,
      i === 4 ? `解码结果为 ${value}` : special && i ? '阶码 111 表示特殊值' : '教学格式 · 偏置为 3'),
    }))
  },
}

export const demos: Record<string, Demo> = { '2.1': masks, '2.2': encoding, '2.3': adder, '2.4': floating }

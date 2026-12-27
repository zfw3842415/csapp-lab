import { num, range, row, select, step, table, trace } from './model'
import type { Demo, Figure, Frame } from './model'

const hex = (x: number | bigint, places = 2) => x.toString(16).toUpperCase().padStart(places, '0')
const address = (x: number) => '0x' + hex(x)
const bits = (x: number) => (x & 255).toString(2).padStart(8, '0')
const little = (n: number | bigint, count: number) =>
  range(count).map(i => hex((BigInt(n) >> BigInt(i * 8)) & 255n))
const words = (x: bigint, w: number) => hex(x, w / 4).match(/.{4}/g) || []
const withData = (frame: Frame, data: Record<string, unknown>): Frame => ({ ...frame, data })
const typeSizes: Record<string, number> = { char: 1, short: 2, int: 4, long: 8 }

const history: Demo = {
  title: '同一个加法，三代寄存器',
  how: '选定一代 x86 的代表性操作数宽度。初值由连续的低位 1 组成，观察无符号加法进位。',
  controls: [select('目标宽度', ['16 位', '32 位', '64 位']), num('初值中连续的 1', 16, 1, 64, 'ones'), num('加数', 1, 1, 31, 'delta')],
  presets: [
    { label: '16 位跨界', params: { mode: '16 位', ones: '16', delta: '1' } },
    { label: '32 位容纳进位', params: { mode: '32 位', ones: '16', delta: '1' } },
    { label: '64 位边界', params: { mode: '64 位', ones: '64', delta: '9' } },
  ],
  build({ mode, ones, delta }) {
    const w = parseInt(mode), size = BigInt(w)
    const [era, reg] = w === 16 ? ['8086', 'AX'] : w === 32 ? ['IA-32', 'EAX'] : ['x86-64', 'RAX']
    const raw = (1n << BigInt(ones)) - 1n
    const loaded = BigInt.asUintN(w, raw), sum = loaded + BigInt(delta)
    const result = BigInt.asUintN(w, sum), carry = Number(sum >> size)
    const count = w / 16, empty = range(count).map(() => '····')
    const fig = (i: number): Figure => trace([
      row('原数', words(raw, Math.ceil(+ones / 16) * 16), i === 0 ? range(Math.ceil(+ones / 16)) : []),
      row(reg, i < 1 ? empty : words(i < 3 ? loaded : result, w), i === 1 || i === 3 ? range(count) : [], 'teal'),
      row('加数', i < 2 ? '·' : hex(+delta, 4), i === 2 ? [0] : [], 'violet'),
      row('进位 CF', i < 3 ? '?' : String(carry), i === 3 ? [0] : [], 'amber'),
    ], `${era} · ${w} 位加法`, '每格四位十六进制数，最高位在左。CF 用二进制表示。')
    return [
      step('选择一代寄存器', `初值是 2^${ones} − 1。用 ${era} 的 ${reg} 演示 ${w} 位运算，先数一数要保留多少组十六位。`, fig(0)),
      withData(step('按目标宽度装入', `只取低 ${w} 位，得到 ${loaded}。${raw === loaded ? '初值全部放得下。' : '更高的位已舍去，这一步不计入后面加法的进位。'}`, fig(1)), { loaded: String(loaded) }),
      step('对齐最低位', `将加数 ${delta} 与 ${reg} 的低位对齐。选定宽度后，硬件只允许低 ${w} 位回到目标中。`, fig(2)),
      withData(step('分开结果和进位', `${loaded} + ${delta} = ${sum}。${reg} 写回 ${result}，CF = ${carry}。切换宽度可以检验同一个进位是留在结果内，还是越过边界。`, fig(3)), { result: String(result), carry }),
    ]
  },
}

const encoding: Demo = {
  title: '把常量函数装进六个字节',
  how: '固定使用 movl 立即数和 ret 这一种合法编码。选择常量表达式，观察编译期求值及小端排列。',
  controls: [select('常量表达式', ['原数', '相反数', '加一']), num('源代码中的常量', 4660, 0, 65535, 'x')],
  presets: [
    { label: '交换字节顺序', params: { mode: '原数', x: '4660' } },
    { label: '补码常量', params: { mode: '相反数', x: '2' } },
    { label: '跨过 16 位', params: { mode: '加一', x: '65535' } },
  ],
  build({ mode, x }) {
    const value = mode === '相反数' ? 0 - Number(x) : mode === '加一' ? +x + 1 : +x
    const expr = mode === '相反数' ? '-' + x : mode === '加一' ? x + ' + 1' : x
    const imm = little(value, 4), stream = ['B8', ...imm, 'C3']
    const fig = (i: number) => trace([
      row('偏移', range(6).map(j => '+' + j)),
      row('指令', ['B8', '·', '·', '·', '·', 'C3'].map((s, j) => i < 2 ? '·' : i >= 3 ? stream[j] : s),
        [[], [], [0, 5], [1, 2, 3, 4], [0, 1, 2, 3, 4]][i], 'teal'),
      row('临时值', i === 0 ? '?' : String(value), i === 1 ? [0] : [], 'violet'),
      row('返回值', i === 4 ? String(value) : '?', i === 4 ? [0] : [], 'blue'),
    ], `int f(void) { return ${expr}; }`, i < 2 ? '指令栏暂为空，位置按地址递增排列。' : 'B8 后跟 4 字节立即数，C3 单独构成 ret。')
    return [
      step('从返回表达式出发', `函数只依赖编译时已知的整数。这里选择一个固定长度的指令序列，其他编译设置也可能生成更短的代码。`, fig(0)),
      step('在编译时求值', `${expr} 的值是 ${value}。编译器可以直接生成 movl $${value}, %eax 和 ret。`, fig(1)),
      step('标出指令边界', '第一条从偏移 0 开始。B8 表示把 32 位立即数送进 %eax，接下来的 4 个字节属于这条指令。ret 从偏移 5 开始。', fig(2)),
      withData(step('按小端序填入常量', `32 位的位模式是 0x${[...imm].reverse().join('')}，最低字节 ${imm[0]} 放在偏移 1。操作码本身不参与翻转。`, fig(3)), { stream }),
      withData(step('从偏移 0 反向解读', `解码器读完前 5 字节后才读 C3。按本例的 int 返回约定，调用者从 %eax 取得 ${value}。`, fig(4)), { value, stream }),
    ]
  },
}

const formats: Demo = {
  title: '同一段内存，换一种读取宽度',
  how: '使用 Linux x86-64 的 LP64 数据模型。按指定整数宽度读取从 0x1000 开始的一组小端字节。',
  controls: [select('读取类型', ['char', 'short', 'int', 'long'], 'mode', 'short'), num('第二个字节', 128, 0, 255, 'x')],
  presets: [
    { label: '两字节符号位', params: { mode: 'short', x: '128' } },
    { label: '四字节解释', params: { mode: 'int', x: '128' } },
    { label: '八字节解释', params: { mode: 'long', x: '255' } },
  ],
  build({ mode, x }) {
    const n = typeSizes[mode], size = n * 8
    const bytes = [0x81, +x, 0x01, 0, 0, 0, 0, 0]
    const window = bytes.slice(0, n)
    const unsigned = window.reduceRight((v, b) => v * 256 + b, 0)
    const signed = Number(BigInt.asIntN(size, BigInt(unsigned)))
    const suffix = ({ char: 'b', short: 'w', int: 'l', long: 'q' } as Record<string, string>)[mode]
    const fig = (i: number): Figure => ({
      kind: 'memory', title: `0x1000 起 · 每格 1 字节 · 地址向右增大`,
      slots: bytes.map((b, j) => ({ label: hex(b), hot: i > 0 && j < n, tone: i >= 2 && j === n - 1 ? 'amber' : j < n ? 'teal' : 'gray' })),
      side: [
        row('宽度', `${size} 位`),
        row('无符号', i >= 2 ? String(unsigned) : '?', i === 2 ? [0] : [], 'teal'),
        row('有符号', i >= 3 ? String(signed) : '?', i === 3 ? [0] : [], 'amber'),
      ],
      footer: i === 4 ? `下一元素在 ${address(0x1000 + n)}` : '比较同一位模式的无符号和补码解释。'
    })
    return [
      step('按字节编址', '本实验只模拟从字节序列还原整数。把 char 的宽度取作一字节，符号解释分别列出。每格显示两位十六进制数。', fig(0)),
      step('确定读取跨度', `${mode} 占 ${n} 字节。汇编指令可用后缀 ${suffix} 指明这一宽度，本次读取覆盖 0x1000 到 ${address(0x1000 + n - 1)}。`, fig(1)),
      step('还原位模式', `最低地址给出最低有效字节。按高位在左写出 0x${[...window].reverse().map(b => hex(b)).join('')}，无符号值为 ${unsigned}。`, fig(2)),
      step('检查最高有效位', `最高字节是 0x${hex(bytes[n - 1])}。${signed < 0 ? `最高位为 1，补码值为 ${unsigned} − 2^${size} = ${signed}。` : `最高位为 0，两种解释都是 ${signed}。`}`, fig(3)),
      withData(step('移动到下一元素', `相邻同类元素的起始地址相差 ${n} 字节。下一地址是 ${address(0x1000 + n)}，读取宽度改变也会改变步长。`, fig(4)), { n, unsigned, signed, next: 0x1000 + n }),
    ]
  },
}

const registers: Demo = {
  title: '写低位时，高位会怎样',
  how: '切换目的寄存器。一次写入同一非负立即数，比较保留的旧字节和被清零的字节。',
  controls: [select('目的寄存器', ['%al', '%ax', '%eax', '%rax'], 'mode', '%eax'), num('立即数', 42, 0, 255, 'x')],
  presets: [
    { label: '保留七字节', params: { mode: '%al', x: '255' } },
    { label: '写入低字', params: { mode: '%ax', x: '42' } },
    { label: '清空高半部', params: { mode: '%eax', x: '42' } },
    { label: '完整覆盖', params: { mode: '%rax', x: '42' } },
  ],
  build({ mode: reg, x: source }) {
    const x = +source
    const [n, suffix] = ({ '%al': [1, 'b'], '%ax': [2, 'w'], '%eax': [4, 'l'], '%rax': [8, 'q'] } as const)[reg as '%al' | '%ax' | '%eax' | '%rax']
    const old = little(0x1122334455667788n, 8), incoming = little(x, n)
    const next = old.map((b, j) => j < n ? incoming[j] : n === 4 ? '00' : b)
    const high = n === 4 ? '写 %eax 同时清空高 32 位。' : n === 8 ? '本次覆盖整个寄存器。' : `其余 ${8 - n} 个高字节保持原值。`
    const captions = [
      ['一个寄存器，四个名字', '初始 %rax 为 0x1122334455667788。%al、%ax、%eax 与它共享低位，最低字节的内容是 88。'],
      ['圈定目的范围', `mov${suffix} $${x}, ${reg} 选择最低的 ${n} 个字节。此时只看寄存器别名，尚未执行写入。`],
      ['将源值写成目标宽度', `十进制 ${x} 用 ${8 * n} 位表示为 0x${[...incoming].reverse().join('')}。这一步拆开观察数据，整条 mov 仍只执行一次。`],
      ['执行一次写入', `低 ${n} 个字节一起更新。${high}`],
      ['按 64 位回读', `完整结果是 0x${[...next].reverse().join('')}。切换目的宽度，观察从哪一位开始能看到旧内容。`],
    ]
    return captions.map(([title, text], i) => {
      const written = i >= 3, bytes = written ? next : old
      const fig = trace([
        row('高四字节', bytes.slice(4).reverse(), i > 0 && (n === 8 || (written && n === 4)) ? range(4) : [], 'amber'),
        row('低四字节', bytes.slice(0, 4).reverse(), i > 0 ? range(4).filter(j => 3 - j < n) : [], 'teal'),
        row('立即数', i < 2 ? String(x) : '0x' + hex(x), i === 2 ? [0] : [], 'violet')
      ], `mov${suffix} $${x}, ${reg}`, '每行高位在左，最低字节在低四字节一行的最右端。')
      return withData(step(title, text, fig), { reg, width: n * 8, x, bytes, incoming, written })
    })
  },
}

const shifting: Demo = {
  title: '移走的位和补入的位',
  how: '模拟 8 位寄存器上的移位指令。用同一字节切换算术右移、逻辑右移和左移。',
  controls: [select('指令', ['算术右移', '逻辑右移', '左移']), num('起始值', -13, -128, 127, 'x'), num('移动位数', 2, 1, 7, 'k')],
  presets: [
    { label: '负数向下取整', params: { mode: '算术右移', x: '-13', k: '2' } },
    { label: '高位补零', params: { mode: '逻辑右移', x: '-13', k: '2' } },
    { label: '左移舍位', params: { mode: '左移', x: '65', k: '2' } },
  ],
  build({ mode, x: s, k: count }) {
    const x = +s, k = +count, left = mode === '左移', sign = mode === '算术右移'
    const op = left ? 'salb' : sign ? 'sarb' : 'shrb'
    const src = bits(x), fill = sign && x < 0 ? '1' : '0'
    const part = left ? src.slice(k) : src.slice(0, 8 - k)
    const dropped = left ? src.slice(0, k) : src.slice(8 - k)
    const gap = '·'.repeat(k), added = fill.repeat(k)
    const before = left ? part + gap : gap + part, result = left ? part + added : added + part
    const u = parseInt(result, 2), signed = u >= 128 ? u - 256 : u
    const cf = +(left ? dropped[k - 1] : dropped[0])
    const fig = (i: number) => trace([
      row('原字节', [src.slice(0, 4), src.slice(4)], i === 0 ? [0, 1] : []),
      row('移出', i < 1 ? '·' : dropped, i === 1 ? [0] : [], 'amber'),
      row('结果', i < 2 ? ['····', '····'] : [(i === 2 ? before : result).slice(0, 4), (i === 2 ? before : result).slice(4)], i >= 2 ? [0, 1] : [], 'teal'),
      row('CF', i < 4 ? '?' : String(cf), i === 4 ? [0] : [], 'violet'),
    ], `${op} $${k}, %al`, i === 4 ? `补码值 ${signed} · 无符号值 ${u} · 最后移出 ${cf}` : '按二进制显示，最高位在左。点号表示待填的位。')
    return [
      step('装入同一个字节', `${x} 的 8 位补码是 ${src}。若当作无符号数读，对应 ${x & 255}。`, fig(0)),
      step('确定谁会移出', `${mode} ${k} 位，舍去${left ? '左' : '右'}边的 ${dropped}。图中按原来的高低顺序展示移出的部分。`, fig(1)),
      step('移动保留下来的位', `${part} 整体向${left ? '左' : '右'}移动 ${k} 格。点号标记将要填入的空位。`, fig(2)),
      step('填充空位', `${sign ? '算术右移复制原符号位' : '这条指令补零'}，填入 ${added}。结果为 ${result}。`, fig(3)),
      withData(step('检查整数值和进位', `最后移出的位进入 CF，值为 ${cf}。${sign ? `算术右移得到 ⌊${x} / ${2 ** k}⌋ = ${signed}，负数有余数时与 C 的向零取整有别。` : `按无符号解释得到 ${u}，按补码解释得到 ${signed}。`}`, fig(4)), { unsigned: u, signed, cf }),
    ]
  },
}

const control: Demo = {
  title: '同一次 cmp，两条不同的跳转',
  how: '用两个十进制有符号数指定低 8 位。先执行 cmpb，再选择按有符号数或无符号数判断 a < b。',
  controls: [select('比较语义', ['有符号', '无符号']), num('a 的补码值', -120, -128, 127, 'a'), num('b 的补码值', 10, -128, 127, 'b')],
  presets: [
    { label: '减法溢出', params: { mode: '有符号', a: '-120', b: '10' } },
    { label: '相同字节看借位', params: { mode: '无符号', a: '-120', b: '10' } },
    { label: '相等不跳', params: { mode: '有符号', a: '-7', b: '-7' } },
  ],
  build({ mode, a: x, b: y }) {
    const a = +x, b = +y, signed = mode === '有符号', op = signed ? 'jl' : 'jb'
    const ua = a & 255, ub = b & 255, diff = (a - b) & 255
    const zf = Number(diff === 0), sf = diff >> 7, of = Number(a - b < -128 || a - b > 127), cf = Number(ua < ub)
    const taken = signed ? sf !== of : cf === 1, result = Number(taken)
    const rule = signed ? 'SF ≠ OF' : 'CF = 1'
    const captions = [
      ['先看两个字节', `a 是 0x${hex(ua)}，b 是 0x${hex(ub)}。按${mode}解释，这次比较的是 ${signed ? a : ua} 和 ${signed ? b : ub}。`],
      ['比较只更新标志', `cmpb %sil, %dil 按 a − b 置位，低 8 位差为 0x${hex(diff)}。${of ? '有符号差超出补码范围，OF 置 1。' : '有符号差能放入一个字节，OF 为 0。'}输入寄存器保持原值。`],
      ['挑出要读的条件码', `${op} 检查 ${rule}。${signed ? '减法溢出可能使结果符号翻转，需用 OF 修正。' : '无符号减法要借位时 CF 为 1。'}ZF 为 1 时两数相等，两种严格小于都不成立。`],
      ['决定下一条指令', `${signed ? `SF = ${sf}，OF = ${of}` : `CF = ${cf}`}，${op} ${taken ? '跳到 .Less' : '不跳转，顺序执行'}。只有选中的路径会设置返回值。`],
      ['合并到返回点', `${signed ? a : ua} < ${signed ? b : ub} ${taken ? '成立' : '不成立'}，%eax 带回 ${result}。保持字节不变，换一个跳转条件再试一次。`],
    ]
    return captions.map(([title, text], i) => {
      const compared = i >= 1, jumped = i >= 3
      const fig = trace([
        row('a 与 b', ['0x' + hex(ua), '0x' + hex(ub)], i === 0 ? [0, 1] : []),
        row('差的低位', compared ? '0x' + hex(diff) : '?', i === 1 ? [0] : [], 'teal'),
        row('条件码', ['ZF', 'SF', 'OF', 'CF'].map((flag, j) => flag + '=' + (compared ? [zf, sf, of, cf][j] : '?')), i >= 2 ? signed ? [1, 2] : [3] : [], 'violet'),
        row(op, jumped ? taken ? '跳转' : '顺序' : rule, i === 3 ? [0] : [], 'amber'),
        row('%eax', i === 4 ? String(result) : '?', i === 4 ? [0] : [], 'teal'),
      ], 'cmpb %sil, %dil', 'a 在 %dil，b 在 %sil。')
      return withData(step(title, text, fig), {
        a, b, signed, op, diff: compared ? diff : null, zf: compared ? zf : null,
        sf: compared ? sf : null, of: compared ? of : null, cf: compared ? cf : null,
        taken: jumped ? taken : null, result: i === 4 ? result : null,
      })
    })
  },
}

type Slot = { addr: number; value: string; kind: 'ret' | 'saved' }
const procedures: Demo = {
  title: '跟着栈顶往返两次调用',
  how: '模拟 System V AMD64 下的一种实现。main 调用 f，f 先保存 %rbx，再调用 g。观察每次返回究竟弹出什么。',
  controls: [select('g 的算法', ['加倍', '平方']), num('传入的 n', 5, 1, 12)],
  presets: [
    { label: '两倍再加原数', params: { mode: '加倍', n: '5' } },
    { label: '平方再加原数', params: { mode: '平方', n: '7' } },
  ],
  build({ mode, n: arg }) {
    const n = +arg, g = mode === '加倍' ? n * 2 : n * n, ans = g + n
    const stack: Slot[] = [], frames: Frame[] = []
    let rax: number | null = null, rbx = 99
    const rsp = () => 0x800 - stack.length * 8
    const push = (value: string, kind: Slot['kind']) => stack.push({ addr: rsp() - 8, value, kind })
    const emit = (proc: 'main' | 'f' | 'g', title: string, text: string) => {
      const slots = [...stack]
      const fig: Figure = {
        kind: 'memory', vertical: true, title: `当前过程 ${proc} · 高地址在上`,
        slots: range(3).map(j => ({
          label: `${address(0x7f8 - 8 * j)}  ${slots[j]?.value ?? '空闲'}`,
          hot: j === slots.length - 1,
          tone: !slots[j] ? 'gray' : slots[j].kind === 'ret' ? 'blue' : 'amber',
        })),
        side: [row('%rsp', address(rsp()), [0]), row('%rbx', String(rbx)), row('%rax', rax === null ? '·' : String(rax))],
        footer: '每个栈槽 8 字节，空闲表示已不属于当前栈帧。'
      }
      frames.push(withData(step(title, text, fig), { proc, n, rsp: rsp(), rax, rbx, slots }))
    }
    emit('main', '调用前对齐栈顶', `main 把 ${n} 放入 %rdi。这里的 f(n) = g(n) + n，g 负责${mode}。调用前 %rsp 为 0x800，是 16 的倍数。`)
    push('回 main', 'ret')
    emit('f', 'call 保存第一处返回地址', '栈先向低地址扩展 8 字节。0x7F8 存放 main 中 call 之后的续执行地址，控制转到 f。')
    push(String(rbx), 'saved')
    emit('f', '为调用者保存旧值', 'f 将改用 %rbx，先用 pushq 保存旧值 99。现在 %rsp 是 0x7F0，满足下一次调用前的对齐要求。')
    rbx = n
    emit('f', '让参数跨过一次调用', `将 n = ${n} 从 %rdi 复制到 %rbx。g 可以改写 %rdi，但返回时必须保留 %rbx。`)
    push('回 f', 'ret')
    emit('g', 'call 再压入一个地址', '栈顶来到 0x7E8。这次的返回地址指向 f 中调用之后的位置，下面更早保存的内容仍然有效。')
    rax = g
    emit('g', 'g 把结果放入寄存器', `${n} ${mode}得到 ${g}，写入 %rax。g 无需额外的局部栈空间。`)
    stack.pop()
    emit('f', '第一次 ret', '从栈顶取出 f 的续执行地址并把 %rsp 加 8。控制回到 f，%rax 中的计算结果一起带回。')
    rax = ans
    emit('f', '使用保留下来的 n', `addq %rbx, %rax 计算 ${g} + ${rbx} = ${ans}。旧的 %rbx 还在栈顶等着恢复。`)
    rbx = Number(stack.pop()!.value)
    emit('f', '恢复被调用者保存寄存器', 'popq %rbx 取回 99，%rsp 再增加 8。此时栈顶才是给 main 的返回地址。')
    stack.pop()
    emit('main', '第二次 ret', `main 从 %rax 取得 ${ans}。%rsp 回到 0x800，%rbx 与调用前相同。弹栈只改变有效范围，无需把内存清零。`)
    return frames
  },
}

const arrays: Demo = {
  title: '把二维下标换成字节地址',
  how: '数组从 0x1000 开始，固定三行，按行连续存放。可固定列下标，也可选择末列，观察行宽改变时地址如何移动。',
  controls: [select('元素类型', ['short', 'int', 'long'], 'mode', 'int'), num('每行列数', 5, 4, 6, 'cols'), num('行下标 i', 1, 0, 2, 'i'), select('列下标 j', ['0', '1', '2', '3', '倒数第二列', '末列'], 'j', '2')],
  presets: [
    { label: '五列整数', params: { mode: 'int', cols: '5', i: '1', j: '2' } },
    { label: '四列末端', params: { mode: 'long', cols: '4', i: '2', j: '3' } },
    { label: '加宽行距', params: { mode: 'short', cols: '6', i: '2', j: '末列' } },
  ],
  build({ mode, cols, i: r, j: c }) {
    const w = +cols, i = +r, j = c === '末列' ? w - 1 : c === '倒数第二列' ? w - 2 : +c
    const n = typeSizes[mode], offset = i * w + j
    const stride = n * w, base = 0x1000, addr = base + n * offset
    const fig = (k: number): Figure => ({
      kind: 'matrix', w, h: 3, title: `${mode} A[3][${w}] · A[${i}][${j}]`,
      labels: range(w * 3).map(m => k < 3 ? String(m) : '+' + m * n),
      active: k < 1 ? [0] : k === 1 ? range(w).map(m => i * w + m) : [offset],
      visited: range(k === 0 ? 0 : k === 1 ? i * w : offset),
      caption: k < 3 ? '格内为从 0 开始的线性序号' : '格内为相对于首地址的字节偏移',
      footer: k === 4 ? `0x1000 + ${n * offset} B = ${address(addr)} · 末字节 ${address(addr + n - 1)}` : undefined,
      sizes: ['3 行', `${w} 列`],
    })
    return [
      step('确定数组的起点', `A[0][0] 从 0x1000 开始，每个 ${mode} 占 ${n} 字节。一行依次放 ${w} 个元素。`, fig(0)),
      step('先跨过完整的行', `一行占 ${w} × ${n} = ${stride} 字节。到达第 ${i} 行的行首，要跳过 ${i * w} 个元素，即 ${stride * i} 字节。`, fig(1)),
      step('再沿本行走到第 j 列', `下标从 0 开始。在本行再走 ${j} 格，线性序号是 ${i} × ${w} + ${j} = ${offset}，还没换成字节数。`, fig(2)),
      step('按类型缩放', `每一格改写为相对首地址的字节偏移。目标格偏移 ${offset} × ${n} = ${offset * n} 字节。`, fig(3)),
      withData(step('定位首尾字节', `0x1000 加十进制 ${offset * n}，得到 ${address(addr)}。目标元素占用 ${address(addr)} 至 ${address(addr + n - 1)}。改变列数，留意行首也会移动。`, fig(4)), { addr, stride, offset, n }),
    ]
  },
}

const layout: Demo = {
  title: '换一换成员顺序，数一数填充',
  how: '采用常见 Linux x86-64 的自然对齐规则，不使用打包选项。a 和 c 都为 char，改变 b 的类型或三个成员的声明顺序。',
  controls: [select('声明顺序', ['a b c', 'a c b', 'b a c']), select('成员 b', ['short', 'int', 'long'], 'type', 'int')],
  presets: [
    { label: '中间放 int', params: { mode: 'a b c', type: 'int' } },
    { label: '两个 char 相邻', params: { mode: 'a c b', type: 'int' } },
    { label: '首成员占八字节', params: { mode: 'b a c', type: 'long' } },
  ],
  build({ mode, type }) {
    const order = mode.split(' '), align = typeSizes[type]
    const sizes: Record<string, number> = { a: 1, b: align, c: 1 }
    const frames: Frame[] = [], offsets: Record<string, number> = {}
    const slots: { label: string; length: number; tone: 'teal' | 'blue' | 'violet' | 'amber' }[] = []
    let pos = 0
    const fig = (hot: number, complete = false): Figure => ({
      kind: 'memory', title: `成员顺序 ${mode} · b 为 ${type}`,
      slots: slots.map((s, i) => ({ ...s, hot: i === hot })),
      side: [
        row('起始偏移', order.map(k => k + ' +' + (offsets[k] ?? '?'))),
        row('当前长度', pos + ' B', [0]),
      ],
      footer: complete
        ? `sizeof = ${pos} B · 字段 ${align + 2} B · 填充 ${pos - align - 2} B`
        : '从左到右按地址增长，填充区不属于任何成员。'
    })
    frames.push(step('先核算各字段', `a 和 c 各占 1 字节，b 占 ${align} 字节。字段合计 ${align + 2} 字节，结构体的对齐要求为 ${align} 字节。`,
      trace([row('声明次序', order), row('长度 B', order.map(k => String(sizes[k]))), row('对齐 B', order.map(k => String(sizes[k])))], '从偏移 0 开始放置')))
    for (const k of order) {
      const n = sizes[k], pad = (n - pos % n) % n
      if (pad) slots.push({ label: `填 ${pad}`, length: pad, tone: 'amber' })
      pos += pad
      offsets[k] = pos
      slots.push({ label: `${k} · ${n}`, length: n, tone: k === 'a' ? 'blue' : k === 'b' ? 'teal' : 'violet' })
      pos += n
      frames.push(withData(step(`放置成员 ${k}`, `起点需为 ${n} 的倍数。${pad ? `先填充 ${pad} 字节，` : '无需额外填充，'}从偏移 ${offsets[k]} 放入 ${n} 字节，下一空闲偏移为 ${pos}。`, fig(slots.length - 1)), { offsets: { ...offsets }, pos }))
    }
    const tail = (align - pos % align) % align
    if (tail) slots.push({ label: `尾 ${tail}`, length: tail, tone: 'amber' })
    pos += tail
    frames.push(withData(step('让数组中下一个对象也对齐', `尾部补 ${tail} 字节，使总长成为 ${align} 的倍数。sizeof 为 ${pos} 字节，包含 ${pos - align - 2} 字节填充。结构体数组的步长就是 ${pos}。`, fig(tail ? slots.length - 1 : -1, true)), { offsets, size: pos, tail, padding: pos - align - 2 }))
    return frames
  },
}

const bounds: Demo = {
  title: '在写入前给结束符留座',
  how: '把一串 ASCII 字母放入固定容量的空字符数组。选择超长时整串拒绝，或明确接受截短并返回状态。',
  controls: [select('超长策略', ['整串拒绝', '允许截短']), num('容量（字节）', 6, 2, 8, 'capacity'), num('输入长度（字节）', 6, 0, 9, 'n')],
  presets: [
    { label: '刚好放下', params: { mode: '整串拒绝', capacity: '6', n: '5' } },
    { label: '超长不写入', params: { mode: '整串拒绝', capacity: '6', n: '6' } },
    { label: '显式截短', params: { mode: '允许截短', capacity: '4', n: '6' } },
  ],
  build({ mode, n, capacity }) {
    const cap = +capacity, len = +n, limit = cap - 1
    const chars = 'ABCDEFGHI'.slice(0, len), fits = len <= limit
    const reject = !fits && mode === '整串拒绝', count = reject ? 0 : Math.min(len, limit)
    const status = fits ? '完整' : reject ? '拒绝' : '已截短'
    const fig = (i: number): Figure => ({
      kind: 'memory', title: `目标容量 ${cap} B · 输入 ${len} B`,
      slots: range(cap).map(j => ({
        label: i >= 3 && j < count ? chars[j] : i >= 4 && !reject && j === count ? 'NUL' : '·',
        tone: i >= 2 && !reject && j === count ? 'amber' : i >= 3 && j < count ? 'teal' : 'gray',
        hot: i === 1 && j === limit || i === 2 && !reject && j <= count || i === 3 && j < count || i === 4 && !reject && j === count,
      })),
      side: [row('可放字符', i < 1 ? '?' : String(limit)), row('已写字节', String(i < 3 ? 0 : count + Number(i === 4 && !reject))), row('状态', i === 4 ? status : '待完成')],
      footer: '点号表示未写入，NUL 是占一字节的字符串结束符。'
    })
    return [
      step('先核对字节数', `输入为${chars ? '“' + chars + '”' : '空串'}，每个字母一字节，长度不含结束符。目标共有 ${cap} 个位置。`, fig(0)),
      step('预留一个位置', `最后一个合法下标是 ${limit}。保留一个字节写 NUL 后，可放的正文最多 ${limit} 字节。`, fig(1)),
      step('先判断再决定', fits ? `${len} ≤ ${limit}，允许完整写入。` : reject ? `${len} > ${limit}，按约定拒绝整串，目标内容保持不变。` : `${len} > ${limit}，本次调用明确允许截短，只计划接收前 ${count} 个字母。`, fig(2)),
      step(reject ? '跳过复制' : '按检查结果复制', reject ? '没有向目标数组写入任何字节。调用者必须检查失败状态，不能将目标当成本次生成的新字符串。' : `复制 ${count} 个字节，${count ? `已占用下标 0 到 ${count - 1}` : '正文为空'}。在写入结束符之前不读取这个临时结果。`, fig(3)),
      withData(step('交回明确状态', reject ? '返回“拒绝”，连结束符也不写。调用者可以选择更大容量后重试。' : `在下标 ${count} 写 NUL。共使用 ${count + 1} 字节，返回“${status}”，调用者可以区分完整输入与部分输入。`, fig(4)), { status, count, written: reject ? 0 : count + 1, nul: reject ? null : count }),
    ]
  },
}

const floating: Demo = {
  title: '加一再减回去，为什么会得到零',
  how: '按 IEEE 754 最近偶数舍入，逐条执行 (x + 1) − x。x 是 2 的整数次幂，切换标量运算精度观察差异。',
  controls: [select('精度', ['单精度', '双精度']), num('x 的指数 e', 24, 20, 55, 'e')],
  presets: [
    { label: '单精度中点', params: { mode: '单精度', e: '24' } },
    { label: '双精度保留增量', params: { mode: '双精度', e: '24' } },
    { label: '双精度中点', params: { mode: '双精度', e: '53' } },
  ],
  build({ mode, e }) {
    const single = mode === '单精度', p = single ? 24 : 53, suffix = single ? 'ss' : 'sd'
    const x = 2 ** +e, exact = (1n << BigInt(e)) + 1n
    const gapExponent = +e - (p - 1)
    const spacing = gapExponent < 0 ? '2^' + gapExponent : String(2 ** gapExponent)
    const stored = single ? Math.fround(x + 1) : x + 1
    const diff = stored - x
    const reason = gapExponent <= 0 ? '增量 1 是间隔的整数倍，加法精确。' :
      gapExponent === 1 ? '精确值正好在中点。按最近偶数舍入，x 的有效数末位为 0，因此选 x。' : '增量 1 小于向上间隔的一半，因此舍入回 x。'
    const fig = (i: number) => table(['阶段', '寄存器值', '相对 x 的增量'], [
      ['装入 x', `2^${e}`, '0'],
      ['精确和', i >= 2 ? 'x + 1' : '·', i >= 2 ? '1' : '·'],
      ['vadd' + suffix, i >= 3 ? (diff === 1 ? 'x + 1' : 'x') : '·', i >= 3 ? String(diff) : '·'],
      ['vsub' + suffix, i >= 4 ? String(diff) : '·', '—'],
    ], Math.max(0, i - 1), `${mode} · 有效精度 ${p} 位`, i >= 1 ? `从 x 向上，相邻可表示数的间隔为 ${spacing}。` : '精确和一行只供数学对照。')
    return [
      step('把 x 放入低位通道', `x = 2^${e} 可以精确表示。这里的${mode}有 ${p} 位有效精度，包含正规数隐含的最高位。`, fig(0)),
      step('计算向上的间隔', `从 2^${e} 往上，相邻数之差为 2^(${e} − ${p - 1})，即 ${spacing}。将这个间隔与 1 比较。`, fig(1)),
      step('先算数学上的和', `准确的整数和是 ${exact}。这一步用精确整数作参照，浮点寄存器未必能原样保存它。`, fig(2)),
      withData(step('在加法指令结束时舍入', `${reason}vadd${suffix} 保存 ${BigInt(stored)}。`, fig(3)), { stored: String(BigInt(stored)), exact: String(exact), gapExponent }),
      withData(step('再减去原来的 x', `vsub${suffix} 从已经舍入的值中减去 x，得到 ${diff}。减法本身精确，它只能使用上一条指令留下来的值。`, fig(4)), { diff, gapExponent }),
    ]
  },
}

export const demos: Record<string, Demo> = {
  '3.1': history, '3.2': encoding, '3.3': formats, '3.4': registers,
  '3.5': shifting, '3.6': control, '3.7': procedures, '3.8': arrays,
  '3.9': layout, '3.10': bounds, '3.11': floating,
}

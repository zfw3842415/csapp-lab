import { type Demo, type Frame, type Figure, range, num, row, select, table, trace } from './model'

const hex = (n: number) => n.toString(16).toUpperCase().padStart(2, '0')
const asciiControls = 'NUL SOH STX ETX EOT ENQ ACK BEL BS HT LF VT FF CR SO SI DLE DC1 DC2 DC3 DC4 NAK SYN ETB CAN EM SUB ESC FS GS RS US'.split(' ')
function decodeASCII(byte: number) {
  if (byte < 32) return asciiControls[byte]
  if (byte === 32) return '空格'
  if (byte === 127) return 'DEL'
  return byte > 127 ? '非 ASCII' : String.fromCharCode(byte)
}

const byteDemo: Demo = {
  title: '一串位，三种读法',
  how: '用十进制指定一个字节，再切换解释规则。试试把 65 的最高位从 0 改成 1。',
  controls: [select('解释规则', ['ASCII', '无符号', '补码']), num('字节值', 65, 0, 255, 'byte')],
  presets: [
    { label: '字母 A', params: { mode: 'ASCII', byte: '65' } },
    { label: '换行', params: { mode: 'ASCII', byte: '10' } },
    { label: '最高位为 1', params: { mode: '补码', byte: '193' } },
    { label: '全 1', params: { mode: '无符号', byte: '255' } },
  ],
  build(v) {
    const mode = v.mode, byte = Number(v.byte)
    const bits = range(8).map(i => (byte >> (7 - i)) & 1)
    const signed = byte < 128 ? byte : byte - 256
    const ascii = decodeASCII(byte)
    const weights = bits.map((_, i) => i === 0 && mode === '补码' ? -128 : 2 ** (7 - i))
    const sum = weights.reduce((s, w, i) => s + w * bits[i], 0)
    const result = mode === 'ASCII' ? ascii : String(sum)
    const value = hex(byte)
    const asciiNote = byte > 127
      ? '标准 ASCII 只有 0 到 127。要把这个字节还原为文字，还得知道编码，可能还需要相邻字节。'
      : byte < 33 || byte === 127
        ? `ASCII 中的 ${byte} 表示 ${ascii}。控制字符或空格没有常规的可见字形。`
        : `ASCII 码表把十进制 ${byte} 对应到字符「${ascii}」。换一种解释，存储的位仍然相同。`
    const focus = ['bits', 'hex', mode === '补码' ? 'signed' : 'unsigned', 'all']
    const ones = weights.filter((_, i) => bits[i])
    const calculation = ones.length === 0 ? '所有位都是 0，和为 0' : ones.length === 1 ? `只有一位为 1，权重是 ${sum}` : `${ones.join(' + ')} = ${sum}`
    const captions = [
      ['取出一个字节', '从左到右看 8 个位置，最左一格是最高位。现在只记录每一位是 0 还是 1，稍后再赋予它含义。'],
      [`四位写成一位十六进制数`, `高四位 ${bits.slice(0,4).join('')} 写作 ${value[0]}，低四位 ${bits.slice(4).join('')} 写作 ${value[1]}。合起来是 0x${value}，位模式没有改变。`],
      [mode === '补码' ? '把最高位的权重改为 −128' : '把每个 1 所在的位权相加', `${calculation}。${mode === 'ASCII' ? '先求出无符号编号，再查码表。' : '为 0 的位对总和没有贡献。'}`],
      [`${mode} · ${result}`, mode === 'ASCII' ? asciiNote : `同一个 0x${value} 读成无符号数是 ${byte}，读成八位补码是 ${signed}。${bits[0] ? '最高位的权重相差 256，两个结果也相差 256。' : '最高位为 0，两种读法得到相同的值。'}`],
    ]
    return captions.map(([title, text], i) => ({
      title, text, label: ['字节', '分组', '位权', '解释'][i],
      data: { byte, bits, hex: value, unsigned: byte, signed, ascii, weights, result, mode, focus: focus[i] },
      fig: trace([
        ...[0, 4].map(start => {
          const group = bits.slice(start, start + 4)
          return row(start === 0 ? '高四位' : '低四位', group.map(String),
            range(4).filter(k => group[k] === 1), start === 0 ? 'blue' : 'teal',
            i > 0 ? value[start / 4] : undefined)
        }),
        row('高位权重', i >= 2 ? weights.slice(0, 4).map(String) : ['—'], [], 'violet'),
        row('低位权重', i >= 2 ? weights.slice(4).map(String) : ['—'], [], 'violet'),
        row(mode, i === 3 ? result : '？', i === 3 ? [0] : [], 'amber'),
      ], i ? `0x${value}` : '1 字节 = 8 位', i === 2 ? `加权和为 ${sum}` : title)
    }))
  },
}

// Simplified fixed layout for a direct call in one executable. The real linker
// also handles symbol visibility, alignment and, when needed, dynamic linking.
const translation: Demo = {
  title: '从一处函数调用追到目标文件',
  how: '观察宏、函数名和机器码各自在哪一步发生改变。地址均为十进制，机器码按十六进制显示。',
  controls: [select('构建方式', ['完整链接', '只生成 .o', '缺少定义']), num('宏 LEVEL 的值', 7, 0, 255, 'arg'), num('完整链接时函数入口', 165, 110, 360, 'target')],
  presets: [
    { label: '正常链接', params: { mode: '完整链接', arg: '7', target: '165' } },
    { label: '只编译', params: { mode: '只生成 .o', arg: '12', target: '200' } },
    { label: '漏掉 adjust.o', params: { mode: '缺少定义', arg: '3', target: '160' } },
    { label: '更远的入口', params: { mode: '完整链接', arg: '255', target: '355' } },
  ],
  build({ mode, arg, target }) {
    const linked = mode === '完整链接', stop = mode === '只生成 .o'
    const displacement = Number(target) - (100 + 5)
    const products = ['main.c', 'main.i', 'main.s', 'main.o', linked ? 'app' : stop ? 'main.o' : '无产物']
    const captions = [
      ['源文件里有一个外部调用', `main.c 定义宏 LEVEL 为 ${arg}，并声明函数 adjust。调用处只写 adjust(LEVEL)，函数体另在 adjust.c。`],
      ['预处理器展开宏', `预处理器把调用中的 LEVEL 替换为 ${arg}。main.i 仍然是 C 文本，声明只告诉编译器怎样调用 adjust。`],
      ['把调用翻译成汇编', `以 x86-64 的一种调用约定为例，先把数值 ${arg} 装入参数寄存器 %edi，再用 call 指令调用 adjust。这里省略栈操作。`],
      ['汇编器保留待填的位移', 'main.o 里已能找到机器码。E8 是直接调用的操作码，后面四个字节先占位。重定位记录说明要根据 adjust 的位置修正此处。'],
      stop ? ['按 -c 的要求停下', '已经得到可重定位目标文件 main.o。它能保留暂时未解析的符号，本次没有请求生成可执行文件。']
        : linked ? [`把相对位移 ${displacement} 写入指令`, `设链接后这条指令从地址 100 开始，长 5 字节。下一条地址为 105，入口在 ${target}，故位移是 ${target} − 105 = ${displacement}。按小端顺序先写最低字节。`]
          : ['链接器找不到 adjust 的定义', '这次要求生成可执行文件，却没有提供 adjust.o，也没有其他定义。编译和汇编已经完成，链接仍会失败。'],
    ]
    return captions.map(([title, text], i) => {
      const bound = linked && i === 4
      const call = i < 2 ? [`adjust(${i ? arg : 'LEVEL'})`] : i === 2 ? ['call', 'adjust'] : ['E8', bound ? hex(displacement) : '00', '00', '00', '00']
      const argument = i < 2 ? [i === 0 ? 'LEVEL' : arg] : i === 2 ? ['movl', '$' + arg, '%edi'] : ['BF', hex(+arg), '00', '00', '00']
      return {
        title, text, label: ['源码','预处理','编译','汇编',stop ? '停止' : '链接'][i],
        data: { product: products[i], displacement: bound ? displacement : null, bound, call, argument },
        fig: trace([
          row('产物', products.slice(0, 4), i < 4 ? [i] : [], 'blue'),
          row('传参', argument, i === 3 ? [1] : [], 'teal'),
          row('调用', call, bound ? [1, 2, 3, 4] : [0], 'violet'),
          row('符号', i < 3 ? '已声明' : bound ? `入口 ${target}` : i === 4 && !stop ? '缺少定义' : '待解析', [0], bound ? 'teal' : 'amber'),
        ], `当前产物 · ${products[i]}`, i < 3 ? '文本形式' : bound ? `105 + ${displacement} = ${target}` : '目标文件中的指令按字节显示')
      }
    })
  },
}

const costModel: Demo = {
  title: '乘法放在循环的哪一侧',
  how: '数组元素从 1 开始连续递增。切换计算顺序，比较同一结果背后的算术操作。',
  controls: [select('乘法位置', ['逐项乘', '求和后乘']), num('数组长度', 4, 2, 6, 'n'), num('公共因子', 3, 2, 9, 'factor')],
  presets: [
    { label: '四次乘法', params: { mode: '逐项乘', n: '4', factor: '3' } },
    { label: '一次乘法', params: { mode: '求和后乘', n: '4', factor: '3' } },
    { label: '六项求和', params: { mode: '求和后乘', n: '6', factor: '7' } },
  ],
  build(v) {
    const before = v.mode === '逐项乘', k = +v.factor, xs = range(+v.n).map(i => i + 1)
    let sum = 0, adds = 0, muls = 0
    const frames: Frame[] = []
    function record(title: string, text: string, index = -1) {
      const cost = adds + 3 * muls
      frames.push({
        title, text, data: { sum, adds, muls, cost },
        fig: trace([
          row('数组', xs.map(String), index >= 0 ? [index] : []),
          row('累加器', String(sum), [0], 'teal'),
          row('加法', [String(adds), '× 1', '= ' + adds], [], 'violet'),
          row('乘法', [String(muls), '× 3', '= ' + muls * 3], [], 'amber'),
        ], `${v.mode} · 因子 ${k}`, `已花费 ${cost} 个成本单位`)
      })
    }
    record('从累加器为 0 开始', '用小整数比较两段等价程序。约定一次加法计 1 个单位，一次乘法计 3 个单位，暂时忽略访存、循环控制和并行执行。')
    xs.forEach((x, i) => {
      const previous = sum
      if (before) muls++
      sum += before ? x * k : x
      adds++
      record(`处理第 ${i + 1} 项`, before
        ? `先算 ${x} × ${k}，再把乘积加进累加器。${previous} + ${x * k} = ${sum}，本轮增加 4 个成本单位。`
        : `先累加原数，${previous} + ${x} = ${sum}。公共因子 ${k} 留到循环结束后再用，本轮只增加 1 个成本单位。`, i)
    })
    const subtotal = sum
    if (!before) { sum *= k; muls++ }
    record(`结果 ${sum}，成本 ${adds + 3 * muls}`, `${before ? '乘积已经逐项累加。' : `最后计算 ${subtotal} × ${k} = ${sum}。`}逐项乘的成本为 ${xs.length * 4}，求和后乘为 ${xs.length + 3}。这只是算术模型，实际速度还要看编译器生成的指令和实测时间。`)
    return frames
  },
}

const execution: Demo = {
  title: '一行命令在机器里走了多远',
  how: '假设程序只用一页，打印自己的名字并换行。切换启动状态，看哪些字节不必再次从磁盘读取。',
  controls: [select('程序页', ['冷启动', '已缓存']), select('程序名', ['hello', 'hi', 'system'], 'name')],
  presets: [
    { label: '初次运行', params: { mode: '冷启动', name: 'hello' } },
    { label: '再次运行', params: { mode: '已缓存', name: 'hello' } },
    { label: '短输出', params: { mode: '冷启动', name: 'hi' } },
  ],
  build({ mode, name }) {
    const cached = mode === '已缓存'
    const command = './' + name, output = name + '\\n', bytes = name.length + 1
    const endpoints: Record<string, string> = { keyboard: '键盘', cpu: '处理器', memory: '主存', disk: '磁盘', display: '终端' }
    // Semantic transfers, omitting individual bus transactions and kernel buffers.
    const stages: [string, string, number, number, string, string][] = [
      ['keyboard', 'memory', 0, command.length + 1, '键入命令，按下回车', `输入 ${command} 和一个换行。按 ASCII 计，终端向 shell 提供 ${command.length + 1} 字节。图中只追踪主要数据，不画每次总线传输。`],
      [cached ? 'memory' : 'disk', 'memory', 0, cached ? 0 : 4096,
        cached ? '复用已在主存的程序页' : '把缺失的程序页读进主存',
        cached ? '所需的 4 KiB 程序页还在主存的文件页缓存里。内核可建立新的映射，本次无须从磁盘再取程序页。' : '假设代码和文字正好落在同一张 4 KiB 页中。缺页时，磁盘控制器可通过 DMA 将 4096 字节送入主存。'],
      ['memory', 'cpu', 4096, 4, '按程序计数器取指', '示意处理器每条指令长 4 字节。程序计数器 PC 指向入口 4096，取出指令并译码。这里忽略指令缓存和启动代码。'],
      ['memory', 'cpu', 4100, bytes, '执行读取操作', `PC 顺序前进到 4100。示意程序读出 ${bytes} 字节的消息，末尾的 \\n 编码为 1 个换行字节。这里合并了多条实际指令。`],
      ['memory', 'display', 4104, bytes, `终端收到 ${bytes} 字节`, `系统代程序把缓冲区中的 ${name.length} 个字母和 1 个换行字节送往终端。这里统计程序提交的字节，未计终端转换和屏幕像素。`],
      ['cpu', 'memory', 0, 4, '命令结束，shell 继续', '程序以状态 0 退出。假设等待中的 shell 通过一个 4 字节整数接收退出信息。图中 PC 归零仅表示不再跟踪该程序。'],
    ]
    return stages.map(([from, to, pc, moved, title, text], i) => ({
      title, text, label: ['输入','装载','取指','执行','输出','返回'][i],
      data: { command, output, bytes, from, to, cached, pc, moved },
      fig: trace([
        row('命令', command, i === 0 ? [0] : []),
        row('路径', [endpoints[from], from === to ? '复用' : '→', endpoints[to]], [0, 2], 'teal'),
        row('本步数据', `${moved} B`, [0], 'violet'),
        row('PC', pc ? String(pc) : '—'),
        row('终端', i >= 4 ? output : '—', i === 4 ? [0] : [], 'amber'),
      ], title, mode + ' · 只统计图示的数据')
    }))
  },
}
const locality: Demo = {
  title: '八次读，留下几块数据',
  how: '每次读一个字节，每块有 4 字节。改变读法和可容纳的块数，观察谁被留下，谁被赶走。',
  controls: [select('读法', ['连续读', '跨块读', '两块交替']), num('缓存块数', 2, 1, 3, 'capacity'), num('首字节地址', 0, 0, 3, 'base')],
  presets: [
    { label: '连续 8 字节', params: { mode: '连续读', capacity: '2', base: '0' } },
    { label: '每次跨 4 字节', params: { mode: '跨块读', capacity: '2', base: '1' } },
    { label: '反复替换', params: { mode: '两块交替', capacity: '1', base: '0' } },
    { label: '刚好装下', params: { mode: '两块交替', capacity: '2', base: '0' } },
  ],
  build(v) {
    const capacity = +v.capacity
    const addresses = range(8).map(i => +v.base + (v.mode === '连续读' ? i : v.mode === '跨块读' ? 4 * i : 4 * (i % 2)))
    const cache: number[] = []
    const frames: Frame[] = []
    let hits = 0, misses = 0
    function record(title: string, text: string, address?: number, hit?: boolean) {
      const cycles = hits + 21 * misses
      const resident = cache.flatMap(block => range(4).map(i => 4 * block + i))
      const labels = range(capacity * 4).map(i => resident[i] === undefined ? '·' : String(resident[i]))
      frames.push({
        title, text, data: { addresses, cache: [...cache], hits, misses, cycles, address, hit },
        fig: {
          kind: 'matrix', w: 4, h: 8, labels: range(32).map(String), title: '主存地址',
          visited: resident, active: address === undefined ? [] : [address],
          second: { w: 4, h: capacity, labels, title: '缓存 · 新到旧', active: address === undefined ? [] : [address % 4] },
          caption: `访问顺序 · ${addresses.join('  ')}`,
          footer: `命中 ${hits} 次 · 未命中 ${misses} 次 · 累计 ${cycles} 周期`
        }
      })
    }
    record('缓存从空开始', '主存每行是一块，缓存可放任意块，最近用过的排在顶端。每次查找耗 1 周期，未命中还需 20 周期取回整块。')
    addresses.forEach((address, i) => {
      const block = Math.floor(address / 4)
      const where = cache.indexOf(block), hit = where >= 0
      if (hit) { hits++; cache.splice(where, 1) } else { misses++ }
      cache.unshift(block)
      const evicted = cache.length > capacity ? cache.pop() : undefined
      const text = hit
        ? `地址 ${address} 所在的第 ${block} 块已经在缓存里。读出偏移 ${address % 4} 处的字节，把这一块移到最前面，用时 1 周期。`
        : `地址 ${address} 落在第 ${block} 块，取回地址 ${4 * block} 到 ${4 * block + 3} 的四个字节，共花 21 周期。${evicted !== undefined ? `空间已满，替换最久未用的第 ${evicted} 块。` : '缓存还有空位。'}`
      record(`第 ${i + 1} 次读${hit ? '命中' : '未命中'}`, text, address, hit)
    })
    return frames
  },
}

const levels = ['L1', 'L2', '主存', '磁盘']
const costs = [1, 4, 60, 100000]
const hierarchy: Demo = {
  title: '沿存储层次找回一个字节',
  how: '指定起初在哪一层能找到数据，再连续读取同一地址。这里用串行时间模型，回填成本计入首次查询。',
  controls: [select('最近的副本', levels), num('总读取次数', 4, 2, 16, 'reads')],
  presets: [
    { label: '一级缓存已有', params: { mode: 'L1', reads: '4' } },
    { label: '从主存取', params: { mode: '主存', reads: '4' } },
    { label: '缺页后反复读', params: { mode: '磁盘', reads: '10' } },
  ],
  build({ mode, reads }) {
    const source = levels.indexOf(mode)
    const state: string[] = levels.map((_, i) => i < source ? '无副本' : '有副本')
    const work = levels.map(() => 0)
    const frames: Frame[] = []
    let ns = 0
    function record(title: string, text: string, level?: number, count = 0) {
      frames.push({
        title, text, data: { ns, count, state: [...state], work: [...work] },
        fig: table(['层次', '状态', '单次 ns', '累计 ns'],
          levels.map((name, i) => [name, state[i], String(costs[i]), String(work[i])]),
          level, `同一字节 · 已读 ${count} / ${reads} 次`, `累计 ${ns} ns`)
      })
    }
    record('先找离处理器最近的副本', '用四层简化模型读取文件中的一个字节。表内时间都是示例值，每层独立计费。若数据只在磁盘上，还要等操作系统把页调进主存。')
    for (let i = 0; i <= source; i++) {
      ns += costs[i]
      work[i] += costs[i]
      const found = i === source
      state[i] = found ? '找到' : '未找到'
      record(`${levels[i]} ${found ? '找到数据' : '没有副本'}`, found
        ? `在${levels[i]}找到数据，本层增加 ${costs[i]} ns。${i === 0 ? '可以直接交给处理器。' : '接下来在更快的层次留下副本，回填用时已经计入表中的成本。'}`
        : `${levels[i]} 查询增加 ${costs[i]} ns，接下来查${levels[i + 1]}。${i === 2 ? '这里把缺页处理和读盘合在下一项里。' : '这笔查询时间也要计入总数。'}`, i)
    }
    for (let i = source - 1; i >= 0; i--) {
      state[i] = '已回填'
      record(`${levels[i]} 留下副本`, i === 2
        ? '磁盘以页为单位提供数据。这里将 4 KiB 页读入主存，只请求一个字节也会带回周围的内容。'
        : `从${levels[i + 1]}取出包含目标字节的 64 B 块，送入${levels[i]}。每层传送的数据量可以不同。`, i)
    }
    record(`第一次读完，共 ${ns} ns`, `到这里，L1 已经有了目标块。只要它不被替换，后续 ${+reads - 1} 次读取都能在 L1 完成。`, 0, 1)
    const first = ns, extra = (+reads - 1) * costs[0]
    ns += extra
    work[0] += extra
    state[0] = '重复命中'
    record(`${reads} 次合计 ${ns} ns`, `第一次用了 ${first} ns，随后 ${+reads - 1} 次合计 ${extra} ns。平均每次约 ${Number((ns / +reads).toFixed(2))} ns。这里没有其他访问与这些读操作交错。`, 0, +reads)
    return frames
  },
}

const operatingSystem: Demo = {
  title: '同一个地址，谁能看到这次写入',
  how: '让 A 写入，再由 B 读取并打印。A、B 的交接已经同步，两个独立进程各用私有页。',
  controls: [select('执行关系', ['同进程线程', '独立进程']), num('写入的整数', 42, 1, 255, 'value')],
  presets: [
    { label: '共享全局变量', params: { mode: '同进程线程', value: '42' } },
    { label: '进程私有变量', params: { mode: '独立进程', value: '42' } },
    { label: '三位十进制数', params: { mode: '同进程线程', value: '128' } },
  ],
  build({ mode, value }) {
    const shared = mode === '同进程线程'
    const frames: Frame[] = []
    const page: Record<string, number> = { A: 5, B: shared ? 5 : 9 }
    const memory: Record<number, number> = { 5: 0, 9: 0 }
    const address = (who: string) => '0x' + hex(page[who] * 4096 + 0x234)
    let loaded: number | undefined
    let output = ''
    function record(title: string, text: string, who: string, phase: 'start' | 'store' | 'switch' | 'translate' | 'load' | 'write') {
      const activePage = page[who]
      const fig: Figure = {
        kind: 'graph',
        nodes: [
          ...['A','B'].map((id, i) => ({
            id, x: 14, y: 25 + 50 * i, label: id + ' · 0x1234', note: id === who ? '正在运行' : '等待',
            shape: 'rect' as const, active: id === who,
          })),
          ...(shared ? [5] : [5, 9]).map((p, i) => ({
            id: 'p' + p, x: 47, y: shared ? 50 : 25 + 50 * i, label: `页框 ${p} · ${memory[p]}`,
            note: address(i ? 'B' : 'A'), shape: 'rect' as const, tone: 'teal' as const,
            active: p === activePage && (phase === 'store' || phase === 'translate' || phase === 'load'),
          })),
          { id: 'reg', x: 74, y: 50, shape: 'rect', label: `B 读出 ${loaded ?? '？'}`, active: phase === 'load' },
          { id: 'fd', x: 92, y: 50, shape: 'rect', label: output || '待写', note: '标准输出', active: phase === 'write' },
        ],
        edges: [
          ...['A','B'].map(from => ({ from, to: 'p' + page[from], active: who === from && ['store','translate','load'].includes(phase) })),
          { from: 'p' + page.B, to: 'reg', active: phase === 'load' },
          { from: 'reg', to: 'fd', active: phase === 'write' },
        ],
        caption: `${mode} · 每页 4 KiB`, footer: output ? `向文件描述符 1 写入 ${output.length} B` : title,
      }
      frames.push({ title, text, fig, data: { page, memory: { ...memory }, who, loaded, output, phase } })
    }
    record('同名变量都从 0 开始', 'A 和 B 都用虚拟地址 0x1234 访问一个字节。页大小为 4096 字节，虚拟页号是 1，页内偏移为 0x234。', 'A', 'start')
    memory[page.A] = +value
    record(`A 写下 ${value}`, `A 的页表把虚拟页 1 映射到页框 5。保留偏移 0x234，物理地址就是 ${address('A')}，这里的字节从 0 变成 ${value}。`, 'A', 'store')
    record('操作系统把处理器交给 B', shared
      ? '保存 A 的寄存器和执行位置，再恢复 B 的上下文。两条线程在同一进程内，共用地址空间。这里通过同步保证写入先于读取。'
      : '保存 A 的上下文，恢复 B 的寄存器并启用 B 的地址空间。这里的两个进程没有建立共享内存映射。', 'B', 'switch')
    record(`B 查到页框 ${page.B}`, `B 的虚拟地址仍是 0x1234，页表给出的物理地址是 ${address('B')}。${shared ? '这个位置刚被 A 写过。' : '它和 A 修改的位置分属两个页框。'}`, 'B', 'translate')
    loaded = memory[page.B]
    record(`B 读到 ${loaded}`, shared ? '读写的是同一物理字节，交接之后 B 可见 A 的更新。每条线程仍有各自的寄存器和执行位置。' : 'B 的私有页保留初值 0。虚拟地址的数值相同，并不能确定两个进程读到同一份数据。', 'B', 'load')
    output = String(loaded)
    record('把整数转成十进制文本', `假设标准输出连到终端，B 把数字写成「${output}」，不加换行。变量本身只有 1 字节，写入的 ASCII 文本占 ${output.length} 字节。`, 'B', 'write')
    return frames
  },
}

const network: Demo = {
  title: '向远端发一次请求，要等多久',
  how: '假设连接已建立，忽略排队、协议头与重传。调整传播时间、链路速率和响应长度，观察最后一个字节的到达时刻。',
  controls: [select('单程传播', ['1 ms', '10 ms', '60 ms']), select('速率（kB/ms）', ['1','2','4','8'], 'rate', '2'), num('响应长度（kB）', 8, 1, 64, 'reply')],
  presets: [
    { label: '短距离小响应', params: { mode: '1 ms', rate: '2', reply: '8' } },
    { label: '长距离小响应', params: { mode: '60 ms', rate: '2', reply: '8' } },
    { label: '长距离大响应', params: { mode: '60 ms', rate: '2', reply: '64' } },
    { label: '加宽链路', params: { mode: '60 ms', rate: '8', reply: '64' } },
  ],
  build({ mode, rate, reply }) {
    const delay = parseInt(mode, 10)
    const durations = [0, 1 / +rate, delay, 2, +reply / +rate, delay]
    const labels = ['客户端准备', '发完请求', '到达服务端', '处理完毕', '发完响应', '客户端收齐']
    const descriptions = [
      `客户准备发送 1 kB 请求，服务端收齐后处理 2 ms 并回复 ${reply} kB。两端速率都是 ${rate} kB/ms，每个方向的传播用时都是 ${mode}。`,
      `把 1 kB 请求推上链路需要 1 ÷ ${rate} = ${durations[1]} ms。这段时间取决于数据量与发送速率。`,
      `请求的最后一个字节还需要传播 ${mode}。此时服务器才收齐整条请求。`,
      '服务器进程读入请求并生成结果。设处理过程固定花费 2 ms，两端均无需等待其他任务。',
      `响应有 ${reply} kB，发完需要 ${reply} ÷ ${rate} = ${durations[4]} ms。这里用十进制单位，1 kB 等于 1000 字节。`,
      `最后一个字节再传播 ${mode}。两段传播合计 ${delay * 2} ms，发送合计 ${durations[1] + durations[4]} ms，另有服务器处理的 2 ms。`,
    ]
    let elapsed = 0
    return labels.map((label, i) => {
      elapsed += durations[i]
      const blocks: [string, string, string][] = labels.map((name, j) =>
        [name, j <= i ? `+${durations[j]} ms` : '—', ['code','flow','box','cpu','flow','check'][j]])
      return {
        label, title: `${label} · ${elapsed} ms`, text: descriptions[i],
        data: { elapsed, duration: durations[i] },
        fig: { kind: 'flow' as const, blocks, active: i, jump: true,
          value: `累计 ${elapsed} ms`, sub: `请求 1 kB · 响应 ${reply} kB · 单程传播 ${mode}` },
      }
    })
  },
}

const acceleration: Demo = {
  title: '局部加速能省下多少时间',
  how: '原来用时 100 秒。指定能提速的部分占原耗时的比例，在其余工作不变、没有额外开销的条件下比较总时间。',
  controls: [select('局部速度', ['2 倍','4 倍','8 倍','理想极限'], 'mode', '4 倍'), num('可提速比例（%）', 80, 0, 100, 'part')],
  presets: [
    { label: '八成可提速', params: { mode: '4 倍', part: '80' } },
    { label: '只优化一成', params: { mode: '8 倍', part: '10' } },
    { label: '观察上限', params: { mode: '理想极限', part: '80' } },
    { label: '全部可提速', params: { mode: '4 倍', part: '100' } },
  ],
  build({ mode, part }) {
    const old = +part, fixed = 100 - old
    const limit = mode === '理想极限'
    const improved = limit ? 0 : old / parseInt(mode, 10)
    const total = fixed + improved
    const speed = total ? 100 / total : null
    const ceiling = fixed ? 100 / fixed : null
    const ratio = (n: number | null) => n === null ? '无有限上限' : `${Number(n.toFixed(3))} 倍`
    const captions = [
      ['测量整个任务', '把一次完整运行归一化为 100 秒。这里只有一部分工作能得到改进，其他工作仍占原来的时间。'],
      ['按原耗时拆分', `可提速部分占 ${part}%，即 ${old} 秒。其余 ${fixed} 秒不会因为局部变快而消失。`],
      ['只缩短选中的部分', limit ? '考虑局部速度不断增加的极限，可改进部分所需的时间趋近于零。' : `局部速度变成原来的 ${mode}，对应时间从 ${old} 秒降至 ${improved} 秒。`],
      [`合计 ${total} 秒`, `把没变的 ${fixed} 秒加回来，得到 ${fixed} + ${improved} = ${total} 秒。整个任务共节省 ${100 - total} 秒。`],
      [speed === null ? '理想加速比没有有限上限' : `整体加速约 ${ratio(speed)}`, speed === null
        ? '全部工作都可提速，理想模型里总时间趋于零，加速比趋向无穷。这里讨论极限，没有实际执行除以零的计算。'
        : `整体加速比是旧时间除以新时间，100 ÷ ${total} 约为 ${ratio(speed)}。${ceiling === null ? '此时所有工作都能得到同样的加速。' : `即使局部无限快，整体也只能趋近 ${ratio(ceiling)}。`}`],
    ]
    return captions.map(([title, text], i) => ({
      title, text, label: ['原耗时','拆分','提速','合计','比较'][i],
      data: { fixed, old, improved: i >= 2 ? improved : null, total: i >= 3 ? total : null, speed: i === 4 ? speed : null, ceiling: i === 4 ? ceiling : null },
      fig: trace([
        row('原用时', '100 s', i === 0 ? [0] : []),
        row('不变部分', i >= 1 ? `${fixed} s` : '—', i === 1 ? [0] : [], 'gray'),
        row('可提速部分', i >= 2 ? [`${old} s`, '→', `${improved} s`] : i === 1 ? [`${old} s`] : ['—'], i === 2 ? [2] : [], 'teal'),
        row('新用时', i >= 3 ? `${total} s` : '—', i === 3 ? [0] : [], 'blue'),
        row('加速比', i === 4 ? ratio(speed) : '—', i === 4 ? [0] : [], 'amber'),
      ], `可提速比例 ${part}% · 局部速度 ${mode}`, i === 4 ? `理想极限 · ${ratio(ceiling)}` : '总时间 = 不变部分 + 改进后的部分')
    }))
  },
}

export const demos: Record<string, Demo> = {
  '1.1': byteDemo,
  '1.2': translation,
  '1.3': costModel,
  '1.4': execution,
  '1.5': locality,
  '1.6': hierarchy,
  '1.7': operatingSystem,
  '1.8': network,
  '1.9': acceleration,
}

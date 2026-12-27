import { num, range, row, select, table, trace, type Demo, type Frame } from './model'

const hex = (v: number) => '0x' + v.toString(16)
const bytes = (v: number) => v + ' B'
const all = (items: string[]) => items.length ? items : ['∅']
const highlight = (yes: boolean) => yes ? [0] : []
const names = ['main', 'ink', 'pen', 'grid', 'view']
const binaries = ['.o 模块', '固定地址程序', '共享库']
const inc = (n: number) => n < 0 ? '− ' + Math.abs(n) : '+ ' + n

const driver: Demo = {
  title: '哪些源文件需要重新编译？',
  how: '各个 .c 都包含同一份画笔接口头文件。改变文件数量，比较构建系统交给驱动程序的工作量。',
  controls: [select('这次变化', ['首次构建', '只改 ink.c', '改公共头']), num('源文件数', 3, 2, 5)],
  presets: [
    { label: '首次生成程序', params: { mode: '首次构建', n: '3' } },
    { label: '只改了颜色算法', params: { mode: '只改 ink.c', n: '5' } },
    { label: '接口一起变了', params: { mode: '改公共头', n: '5' } },
  ],
  build({ mode, n }) {
    const files = names.slice(0, +n)
    const todo = files.map(name => mode !== '只改 ink.c' || name === 'ink')
    const count = todo.filter(Boolean).length
    const tips = [
      ['找出过期的目标文件', mode === '首次构建' ? '还没有可复用的 .o。每份源文件将独立生成一份目标文件。' :
        mode === '改公共头' ? '所有源文件都包含这个头文件。构建系统把每个依赖它的模块都标为过期。' : '接口不变。构建系统只要求重建 ink.o，其余目标文件仍可复用。'],
      ['展开预处理指令', '驱动程序安排预处理。头文件被展开进各自的翻译单元，图中的 .i 表示概念上的中间结果。'],
      ['把 C 翻译为汇编', `这次有 ${count} 个翻译单元要生成汇编代码。调用者只需知道外部函数的声明。`],
      ['汇编出目标模块', `本轮生成 ${count} 份 .o，沿用 ${+n - count} 份。此时模块内仍可以保留对外部函数的引用。`],
      ['一次链接得到画板程序', `把 ${n} 份用户目标文件一起送入链接阶段，得到一个程序。这里省略启动文件和系统库。`],
    ]
    return tips.map(([title, text], i) => {
      const active = todo.flatMap((rebuild, k) => rebuild || i === 4 ? [[k, i === 4 ? 2 : 1]] : [])
      const data = files.map((name, k) => [
        name + '.c',
        todo[k] ? name + ['.c', '.i', '.s', '.o', '.o'][i] : name + '.o',
        i === 4 ? '已链接' : todo[k] ? ['待建', '预处理', '编译', '汇编'][i] : '沿用',
      ])
      return {
        title, text, fig: table(['源文件', '当前产物', '状态'], data, undefined, mode, i === 4 ? '输出程序  sketch' : '常用阶段选项  -E · -S · -c', active),
        data: { rebuilt: i >= 3 ? count : 0, linked: i === 4 ? +n : 0 },
      }
    })
  },
}

const staticLink: Demo = {
  title: '对齐会把函数地址推后多少字节？',
  how: '拼接两段 .text，求出 tone 的地址，并把它写入 a.o 的 64 位函数指针。假设输出地址固定。',
  controls: [select('b.o 的对齐要求', ['16 B', '8 B', '4 B']), num('a.o 的代码字节数', 19, 4, 64)],
  presets: [
    { label: '跨过边界', params: { mode: '16 B', n: '17' } },
    { label: '刚好对齐', params: { mode: '16 B', n: '16' } },
    { label: '较宽松的要求', params: { mode: '4 B', n: '17' } },
  ],
  build({ mode, n }) {
    const base = 0x4000
    const align = parseInt(mode, 10)
    const offset = Math.ceil(+n / align) * align
    const pad = offset - +n
    const target = base + offset + 4
    const steps = [
      ['确认引用来自哪里', 'a.o 在可写数据节中保存一个指向 tone 的指针。这个名字还没找到定义，指针的值也尚未填入。'],
      ['匹配同名的全局定义', 'b.o 定义了 tone，它在自己的 .text 内偏移 4 字节。符号解析确定了定义来源。'],
      ['合并两个代码节', `第一段从 0x4000 开始，长 ${n} 字节。向上对齐到 ${mode} 的倍数，需要填充 ${pad} 字节。`],
      ['给函数分配地址', `b.o 的代码起点为 ${hex(base + offset)}。加上节内偏移 4 字节，得到 tone 的地址 ${hex(target)}。`],
      ['回填数据中的指针', `链接器在 a.o 对应的数据区写入完整的 64 位绝对地址 ${hex(target)}。这里的附加值为 0。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { pad, offset, target, patched: i === 4 },
      fig: trace([
        row('符号', ['a.o', 'tone', i ? 'b.o' : '?'], [i ? 2 : 1], 'violet'),
        row('.text', [hex(base), bytes(+n), i >= 2 ? '+' + bytes(pad) : '对齐？'], i === 2 ? [2] : [], 'blue'),
        row('b 起点', [i >= 2 ? hex(base + offset) : '?', '+ 4', i >= 3 ? hex(target) : '?'], i === 2 ? [0] : i === 3 ? [2] : [], 'teal'),
        row('指针值', i === 4 ? hex(target) : '待写入', highlight(i === 4), 'amber'),
      ], '合并节与修正绝对引用', 'b.o 的代码长 16 B，tone 位于其中的第 5 个字节。'),
    }))
  },
}

const objectTypes: Demo = {
  title: '同一个符号的值在三个文件里各指什么？',
  how: '调整函数在 .text 中的位置。示例中的可重定位模块会链接进固定地址程序，共享库则另选装入基址。',
  controls: [select('文件', binaries), num('函数的节内偏移（字节）', 24, 0, 96)],
  presets: [
    { label: '链接前的目标模块', params: { mode: binaries[0], n: '24' } },
    { label: '固定地址的程序', params: { mode: binaries[1], n: '24' } },
    { label: '换基址的共享库', params: { mode: binaries[2], n: '24' } },
  ],
  build({ mode, n }) {
    const kind = binaries.indexOf(mode)
    const id = ['ET_REL', 'ET_EXEC', 'ET_DYN'][kind]
    const textVA = [0, 0x401000, 0x1000][kind]
    const value = textVA + +n
    const adjustment = [0x401000, 0, 0x500000][kind]
    const address = value + adjustment
    const action = kind === 0 ? '模块代码最终起点' : '装入偏移'
    const steps = [
      ['查 ELF 文件头', `这里的文件类型是 ${id}。示例只跟踪本文件内定义的普通函数，忽略符号替换。`],
      ['读出节内位置', `从 .text 起点再走 ${n} 字节就是 tone。相同的节内距离，在不同文件里可以对应不同的符号值。`],
      ['解释符号表的值', kind === 0 ? 'ET_REL 中，普通定义的符号值以所在节为起点。此时无需知道最终程序将它放在哪里。' :
        `链接时 .text 的虚拟地址为 ${hex(textVA)}。符号值是这个地址加上 ${n} 字节。`],
      ['求执行时的函数地址', `本例的${action}是 ${hex(adjustment)}。用它加上 ${hex(value)}，最后得到 ${hex(address)}。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { id, value, adjustment, address },
      fig: trace([
        row('文件头', id, highlight(i === 0)),
        row('节内', ['.text', i >= 1 ? '+' + hex(+n) : '?'], i === 1 ? [1] : [], 'teal'),
        row('符号值', i >= 2 ? hex(value) : '?', highlight(i === 2), 'violet'),
        row('运行时', i === 3 ? [hex(adjustment), '+', hex(value), '=', hex(address)] : ['?'], i === 3 ? [4] : [], 'amber'),
      ], '符号 tone 的地址变化', kind === 2 ? 'ET_DYN 也可用于位置无关可执行文件。' : '这里的普通可执行文件采用固定装入地址。'),
    }))
  },
}

const relocatable: Demo = {
  title: '一个非零初值能让文件多出多少内容？',
  how: '每个整数占 4 字节。假定一个可写数组整体放在一个节，全零数组放入 .bss，忽略对齐与元数据。',
  controls: [select('数组初值', ['全零', '首项为 7', '全为 7']), num('整数个数', 4, 2, 6)],
  presets: [
    { label: '全零的六项', params: { mode: '全零', n: '6' } },
    { label: '只改第一项', params: { mode: '首项为 7', n: '6' } },
    { label: '两个非零整数', params: { mode: '全为 7', n: '2' } },
  ],
  build({ mode, n }) {
    const values = range(+n).map(k => mode === '全零' || (k > 0 && mode === '首项为 7') ? '0' : '7')
    const bss = values.every(x => x === '0')
    const section = bss ? '.bss' : '.data'
    const size = +n * 4
    const payload = bss ? 0 : size
    const steps = [
      ['确定数组大小', `这 ${n} 个 32 位整数是一个完整的可写对象。无论初值如何，运行时都要给它 ${size} 字节。`],
      ['选择节的类型', bss ? '数组全零，放入类型为 NOBITS 的 .bss。节头仍记录所需的大小。' : '至少有一项非零，整个数组都放入类型为 PROGBITS 的 .data，数组中的零也保留。'],
      ['计算文件内的数据量', `这份目标文件为数组实际保存 ${payload} 字节的初值。节头和符号表另计。`],
      ['对照装入后的数组', `链接并装入后，${bss ? '系统为这块空间提供全零初值' : '文件内容提供每个初值'}，共占 ${size} 字节。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { values, section, size, payload },
      fig: trace([
        row('初值', values, i === 0 ? range(+n) : []),
        row('节头', i >= 1 ? [section, bytes(size)] : ['?'], i === 1 ? [0, 1] : [], 'violet'),
        row('文件', i >= 2 ? (bss ? ['无初值字节'] : values) : ['?'], i === 2 ? range(bss ? 1 : +n) : [], 'amber'),
        row('内存', i === 3 ? values : ['?'], i === 3 ? range(+n) : [], 'teal'),
      ], '每个数字代表一个 4 B 整数', i < 2 ? '只统计数组本身的存储。' : `文件初值 ${bytes(payload)}  ·  内存空间 ${bytes(size)}`),
    }))
  },
}

const symtab: Demo = {
  title: '谁能满足其他模块对 tint 的引用？',
  how: '编译 palette.c 并检查符号表。其余模块各有一处对外部 tint 的引用，且没有其他定义。',
  controls: [select('palette.c 中的写法', ['全局定义', '文件内定义', '只引用', '暂定定义']), num('其他模块数', 2, 1, 4)],
  presets: [
    { label: '模块私有', params: { mode: '文件内定义', n: '3' } },
    { label: '一个公共定义', params: { mode: '全局定义', n: '3' } },
    { label: '使用 -fcommon', params: { mode: '暂定定义', n: '2' } },
    { label: '只有外部引用', params: { mode: '只引用', n: '1' } },
  ],
  build({ mode, n }) {
    const local = mode === '文件内定义'
    const undef = mode === '只引用'
    const common = mode === '暂定定义'
    const bind = local ? 'LOCAL' : 'GLOBAL'
    const section = undef ? 'UND' : common ? 'COM' : '.data'
    const source = undef ? 'extern int tint' : common ? 'int tint' : (local ? 'static ' : '') + 'int tint = 7'
    const pending = +n + Number(undef)
    const unresolved = local || undef ? pending : 0
    const steps = [
      ['从使用点回看声明', `palette.c 中有 ${source}，代码实际读取 tint。另有 ${n} 个模块各留下一处外部引用。${common ? '本例显式启用 -fcommon。' : ''}`],
      ['读绑定属性', local ? '文件作用域的 static 使 tint 只有内部链接。其他模块看不到这里的定义。' : 'GLOBAL 说明该名字参与跨模块解析。还要读节索引，才能判断它是否提供存储。'],
      ['检查节索引', undef ? 'UND 表示当前模块也需要别人提供定义。外部声明本身不分配存储。' : common ? 'COM 表示 COMMON 暂定符号。链接器可以为它分配空间，这里按 4 字节对齐。' : '这个有非零初值的对象在 .data 中占 4 字节。能否满足其他模块的引用还要看绑定属性。'],
      ['结算未满足的引用', unresolved ? `仍有 ${unresolved} 处外部引用需要同一个名字 tint。没有别的输入时，静态链接失败。` : `这 ${pending} 处外部引用都绑定到同一个 4 字节对象。引用再多也只需一份定义。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { bind, section, unresolved, pending },
      fig: trace([
        row('名字', ['tint', 'int'], highlight(i === 0)),
        row('绑定', i >= 1 ? bind : '?', highlight(i === 1), 'violet'),
        row('节索引', i >= 2 ? section : '?', highlight(i === 2), 'teal'),
        row('外部引用', range(i === 3 ? unresolved : pending).map(k => 'U' + (k + 1)).concat(i === 3 && !unresolved ? ['已清空'] : []), i === 3 ? range(unresolved || 1) : [], i < 3 || unresolved ? 'amber' : 'teal'),
      ], 'palette.o · tint', i < 3 ? 'U 表示尚待匹配的引用位置。' : `未满足的引用共 ${unresolved} 处`),
    }))
  },
}

type Member = { name: string; needs: string[] }
const archive: Demo = {
  title: '把两个静态库换个顺序',
  how: '主程序调用 draw。A 提供 draw 和 clip，B 提供 ink。切换调用关系，观察传统单遍命令行扫描何时漏掉成员。',
  controls: [
    select('静态库顺序', ['A → B', 'B → A', 'B → A → B', 'A → B → A']),
    select('调用关系', ['单向依赖', '回到 A', '只用 A'], 'link'),
  ],
  presets: [
    { label: '先调用者后提供者', params: { mode: 'A → B', link: '单向依赖' } },
    { label: '先看见 B', params: { mode: 'B → A', link: '单向依赖' } },
    { label: '跨库回访', params: { mode: 'A → B → A', link: '回到 A' } },
    { label: '库内间接引用', params: { mode: 'A → B', link: '只用 A' } },
  ],
  build({ mode, link }) {
    const libs: Record<string, Member[]> = {
      A: [{ name: 'clip', needs: [] }, { name: 'draw', needs: [link === '只用 A' ? 'clip' : 'ink'] }],
      B: [{ name: 'ink', needs: link === '回到 A' ? ['clip'] : [] }, { name: 'mix', needs: [] }],
    }
    const order = ['main.o', ...mode.split(' → ')]
    const included: string[] = []
    const defs = new Set<string>()
    const missing = new Set<string>()
    const frames: Frame[] = []
    let previousSize = 0
    const record = (i: number, title: string, text: string, footer: string) => {
      const done = i === order.length
      const added = included.length > previousSize
      previousSize = included.length
      frames.push({
        title, text,
        data: { included: [...included], defs: [...defs], missing: [...missing], done },
        fig: trace([
          row('扫描', order, done ? [] : [i], 'blue'),
          row('已选 E', all([...included]), added ? [included.length - 1] : [], 'violet'),
          row('定义 D', all([...defs]), [], 'teal'),
          row('待解 U', all([...missing]), [0], missing.size ? 'amber' : 'teal'),
        ], '传统静态链接 · ' + link, footer),
      })
    }
    function include(m: Member) {
      included.push(m.name + '.o')
      defs.add(m.name)
      missing.delete(m.name)
      for (const dep of m.needs) if (!defs.has(dep)) missing.add(dep)
    }
    include({ name: 'main', needs: ['draw'] })
    record(0, '先纳入普通目标文件', 'main.o 一定进入输出。它定义 main 并调用 draw，因此把 draw 记入待解析集合。', 'A 里有 clip、draw，B 里有 ink、mix。')
    for (let i = 1; i < order.length; i++) {
      const name = order[i]
      const members = libs[name]
      let count = 0
      // A single archive can supply references introduced by its own members.
      for (let m = members.find(m => missing.has(m.name)); m; m = members.find(m => missing.has(m.name))) {
        include(m)
        count++
        record(i, `从 ${name} 取出 ${m.name}.o`,
          `当前需要 ${m.name}，因此取出定义它的模块。` + (m.needs.length ? `该模块又用到 ${m.needs.join('、')}，继续在本库内查找。` : '该模块没有带来新引用。'),
          `正在检查 ${name} · 已提取 ${count} 份成员`)
      }
      if (!count) record(i, `跳过库 ${name}`, missing.size ? `当前缺少 ${[...missing].join('、')}，库 ${name} 里没有对应成员。以后有新需求时不会自动回到这个库。` :
        '当前待解析集合已经为空。静态库中没有被引用的成员会留在库中。', `本次没有从 ${name} 提取成员`)
    }
    record(order.length, missing.size ? '链接仍缺少定义' : '引用已经全部匹配',
      missing.size ? `扫描结束，${[...missing].join('、')} 仍未解决。试着把提供它的库再放到命令行末尾。` :
        `共选入 ${included.length} 份目标模块，可以进入地址布局。mix 从未被引用，始终没有进入输出。`,
      missing.size ? '缺少 ' + [...missing].join('、') : 'U 为空 · 可以重定位')
    return frames
  },
}

const relocation: Demo = {
  title: '把 call 的四字节位移填进去',
  how: '采用 x86-64 的直接调用和 PC32 重定位。两处代码在同一个输出节内。把目标移到低地址，再试着平移整个节。',
  controls: [
    select('目标方向', ['向前调用', '向后调用']),
    num('起点相隔几个 16 B', 3, 1, 32),
    select('代码节基址', ['0x4000', '0x6000'], 'base'),
  ],
  presets: [
    { label: '目标在高地址', params: { mode: '向前调用', n: '3', base: '0x4000' } },
    { label: '以补码写入负位移', params: { mode: '向后调用', n: '2', base: '0x4000' } },
    { label: '整体平移', params: { mode: '向前调用', n: '3', base: '0x6000' } },
    { label: '进位到第 2 字节', params: { mode: '向前调用', n: '17', base: '0x4000' } },
  ],
  build(v) {
    const base = Number(v.base)
    const call = base + 0x200
    const S = call + (v.mode === '向前调用' ? 16 : -16) * Number(v.n)
    const P = call + 1
    const A = -4
    const next = P + 4
    const delta = S + A - P
    const bytes = ['e8', ...range(4).map(i => ((delta >>> (8 * i)) & 255).toString(16).padStart(2, '0'))]
    const steps = [
      ['摆好调用者和目标函数', `.text 从 ${hex(base)} 开始。call 位于 ${hex(call)}，目标函数 tone 的首址 S 为 ${hex(S)}。`],
      ['找准重定位字段 P', `e8 是操作码，紧随其后的 4 字节才是待填字段。P = ${hex(P)}。条目里的附加值 A = −4，补偿这 4 字节。`],
      ['以字段地址计算位移', `按 PC32 公式，S + A − P = ${hex(S)} − 4 − ${hex(P)} = ${delta} 字节。这里的结果能用 32 位有符号数表示。`],
      ['按小端序写回', `${delta < 0 ? '先取 32 位补码，' : ''}最低有效字节写进最低地址。只改后面四格，整条指令为 ${bytes.join(' ')}。`],
      ['从下一条指令反算', `处理器以返回地址 ${hex(next)} 为基准，加上有符号位移。${hex(next)} ${inc(delta)} = ${hex(next + delta)}，正好到达 tone。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text,
      data: { base, call, S, P, A, next, delta, bytes, patched: i >= 3 },
      fig: trace([
        row('调用', [hex(call), '→', hex(S)], i === 0 ? [0, 2] : [], 'blue'),
        row('字段 P', i ? [hex(P), 'A = −4'] : ['?'], highlight(i === 1), 'violet'),
        row('位移', i >= 2 ? String(delta) : '?', highlight(i === 2), 'amber'),
        row('指令', i >= 3 ? bytes : ['e8', '00', '00', '00', '00'], i === 1 || i === 3 ? [1, 2, 3, 4] : [], 'teal'),
        row('验算', i === 4 ? [hex(next), inc(delta), '=', hex(next + delta)] : ['?'], i === 4 ? [3] : []),
      ], 'R_X86_64_PC32 · 直接调用', '操作码占 1 字节，有符号位移占 4 字节。'),
    }))
  },
}

const programHeaders: Demo = {
  title: '从一条 PT_LOAD 读出数据段的范围',
  how: '段按 4096 字节对齐，文件中的初值占 48 字节。试试起始偏移不匹配时，为什么不能直接按页映射。',
  controls: [
    select('段起点', ['页内偏移相同', '虚址多 8 B']),
    num('补零字节数', 32, 0, 256),
    select('文件偏移', ['0x2080', '0x2ff0'], 'offset'),
  ],
  presets: [
    { label: '同页内补零', params: { mode: '页内偏移相同', n: '32', offset: '0x2080' } },
    { label: '跨页的数据', params: { mode: '页内偏移相同', n: '64', offset: '0x2ff0' } },
    { label: '不符合对齐要求', params: { mode: '虚址多 8 B', n: '32', offset: '0x2080' } },
    { label: '只有文件数据', params: { mode: '页内偏移相同', n: '0', offset: '0x2080' } },
  ],
  build({ mode, offset, n }) {
    const file = Number(offset)
    const addr = 0x6000 + (file % 4096) + (mode === '虚址多 8 B' ? 8 : 0)
    const ok = addr % 4096 === file % 4096
    const fileSize = 48
    const memSize = fileSize + +n
    const end = addr + memSize
    const steps = [
      ['读取可写段的程序头', `PT_LOAD 描述一个可装入段。文件从 ${hex(file)} 处提供初值，预定虚拟起点是 ${hex(addr)}。`],
      ['分别取页内偏移', `用两个起点分别对 4096 求余，得到 ${hex(file % 4096)} 和 ${hex(addr % 4096)}。本例要求两者相等。`],
      ['对照文件和内存大小', `p_filesz = ${fileSize} 字节，p_memsz = ${memSize} 字节。${+n ? '差出的 ' + n + ' 字节按规范应当补零。' : '两者相等，无需额外补零。'}`],
      ok ? ['标出段的末端', `文件字节覆盖 [${hex(addr)}, ${hex(addr + fileSize)})。` + (+n ? `之后补零，整个段到 ${hex(end)} 为止，不含末端地址。` : '这里也是整个段的范围。')] :
        ['对齐检查未通过', '虽然两个长度的关系合法，但对应字节落在页内的不同位置，不符合此 PT_LOAD 的对齐约束。'],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { file, addr, ok, fileSize, memSize, end },
      fig: table(['位置', '起点', '页内偏移', '长度', '右端点'], [
        ['文件', hex(file), i >= 1 ? hex(file % 4096) : '?', i >= 2 ? bytes(fileSize) : '?', i === 3 ? hex(file + fileSize) : '?'],
        ['内存', hex(addr), i >= 1 ? hex(addr % 4096) : '?', i >= 2 ? bytes(memSize) : '?', i === 3 && ok ? hex(end) : '—'],
      ], undefined, 'PT_LOAD · RW · 4 KiB 对齐',
      i === 3 ? (ok ? `有效 · 尾部补零 ${bytes(+n)}` : '页内偏移不一致') : '区间左闭右开，右端点不在段内。', [[0, i + 1], [1, i + 1]]),
    }))
  },
}

const loader: Demo = {
  title: '从装入入口走到第一次读数据',
  how: '观察静态和动态程序启动时的控制权。再改变第一次访问的偏移，观察三次单字节读取涉及哪些数据页。',
  controls: [
    select('装入路径', ['静态程序', '动态程序']),
    num('第一次读取的页内偏移', 4090, 0, 4095),
    select('每次前进', ['8 B', '4096 B'], 'stride'),
  ],
  presets: [
    { label: '动态启动并跨页', params: { mode: '动态程序', n: '4090', stride: '8 B' } },
    { label: '在第一页重复读', params: { mode: '静态程序', n: '64', stride: '8 B' } },
    { label: '每次都换一页', params: { mode: '动态程序', n: '0', stride: '4096 B' } },
  ],
  build({ mode, n, stride }) {
    const dynamic = mode === '动态程序'
    const pages = new Set<number>()
    const dataBase = 0x8000
    const stages = dynamic ? ['内核', '解释器', '_start', 'main'] : ['内核', '_start', 'main']
    const frames: Frame[] = []
    function emit(idx: number, title: string, text: string, address?: number) {
      const page = address === undefined ? -1 : Math.floor((address - dataBase) / 4096)
      frames.push({
        title, text, data: { owner: stages[idx], address, pages: [...pages] },
        fig: trace([
          row('控制权', stages, [idx]),
          row('数据页', range(3).map(k => hex(dataBase + 4096 * k)), page < 0 ? [] : [page], 'violet'),
          row('已访问', range(3).map(k => pages.has(k) ? '是' : '—'), [...pages], 'teal'),
          row('读地址', address === undefined ? '—' : hex(address), highlight(page >= 0), 'amber'),
        ], '仅追踪三页示例数据 · 每页 4 KiB', `程序已读到 ${pages.size} 个不同的数据页`),
      })
    }
    emit(0, '用新映像替换旧程序', '内核依据程序头建立段映射并准备初始栈。三页数据已处在虚拟地址空间，程序尚未读取它们。')
    if (dynamic) emit(1, '先交给 ELF 解释器', '主程序有 PT_INTERP。内核首先把控制权交给动态链接器，由它安排依赖库映射和必要的重定位。')
    emit(stages.length - 2, '进入程序的 _start', (dynamic ? '动态链接器完成启动准备后' : '本例没有解释器，内核建立映像后') + '，控制转到主程序入口。启动代码利用初始栈安排运行库初始化。')
    emit(stages.length - 1, '运行库调用 main', '从 0x8000 起有三页数据。只追踪 main 的三次单字节读取，不把代码、栈或预读算入其中。')
    for (const k of range(3)) {
      const offset = +n + k * parseInt(stride, 10)
      const p = Math.floor(offset / 4096)
      const seen = pages.has(p)
      pages.add(p)
      emit(stages.length - 1, `第 ${k + 1} 次读取`, `地址 ${hex(dataBase + offset)} 位于数据区第 ${p + 1} 页，页内偏移 ${offset % 4096}。` +
        (seen ? '这一页先前已经读过，访问过的页数不变。' : '首次触及这一页。若页尚未驻留，系统可按需调入。'), dataBase + offset)
    }
    return frames
  },
}

const sharedCode: Demo = {
  title: '三个画图程序，几份常驻代码？',
  how: '每个进程运行不同程序，但使用同一套绘图功能。只数库的常驻物理页，假设代码已全部读入，每个进程都写过自己的数据页。',
  controls: [
    select('链接方式', ['共享库', '分别静态链接']),
    num('独立程序数', 3, 2, 5),
    num('每份代码的页数', 2, 1, 8, 'code'),
  ],
  presets: [
    { label: '共用同一个文件', params: { mode: '共享库', n: '3', code: '2' } },
    { label: '各自带一份代码', params: { mode: '分别静态链接', n: '3', code: '2' } },
    { label: '较大的库', params: { mode: '共享库', n: '5', code: '8' } },
  ],
  build({ mode, n, code }) {
    const shared = mode === '共享库'
    const ids = range(+n).map(k => 'P' + (k + 1))
    return range(+n + 2).map(i => {
      const done = i > +n
      const active = Math.min(i, +n)
      const copies = shared ? Math.min(1, active) : active
      const textPages = copies * +code
      const pages = textPages + active
      const title = done ? '合计常驻物理页' : !i ? '区分文件来源' : '运行程序 P' + i
      const text = !i ? (shared ? '链接时各程序记录对同一共享库的依赖。装入时动态链接器会为进程建立相应映射并解析所需符号。' :
        '各程序从静态库抽取相同功能的代码，分别写入不同的可执行文件。模型不考虑跨文件的相同页合并。') :
        done ? `代码 ${textPages} 页，私有数据 ${active} 页，总共 ${pages} 页。每页 4 KiB，共 ${pages * 4} KiB。` :
        `P${i} ${shared && i > 1 ? '复用同一库文件的只读代码页' : '带来 ' + code + ' 页只读代码'}，另占 1 页私有可写数据。`
      return {
        title, text, data: { active, textPages, pages, copies },
        fig: trace([
          row('进程', ids, i && !done ? [i - 1] : []),
          row('代码副本', ids.map((_, k) => k < active ? 'C' + (shared ? 1 : k + 1) : '—'), i && !done ? [i - 1] : [], 'violet'),
          row('私有数据', ids.map((_, k) => k < active ? 'D' + (k + 1) : '—'), i && !done ? [i - 1] : [], 'teal'),
          row('物理页', [String(textPages), '+', String(active), '=', String(pages)], done ? [4] : [], 'amber'),
        ], mode + ' · 不同程序各运行一次', `每份代码 ${code} 页，每份私有数据 1 页。同编号表示共用同一份。`),
      }
    })
  },
}

const plugin: Demo = {
  title: '运行中按需打开一个平方插件',
  how: '模拟一个只提供 square 的本地插件。改动输入，观察打开、查找、调用与释放。模型不加载实际文件。',
  controls: [
    select('情况', ['正常', '打开两次', '没有该符号', '打开失败']),
    num('传给插件的整数', 7, 1, 20),
  ],
  presets: [
    { label: '计算 7 的平方', params: { mode: '正常', n: '7' } },
    { label: '同一个插件打开两次', params: { mode: '打开两次', n: '9' } },
    { label: '版本不匹配', params: { mode: '没有该符号', n: '4' } },
    { label: '插件缺失', params: { mode: '打开失败', n: '4' } },
  ],
  build({ mode, n }) {
    const frames: Frame[] = []
    let refs = 0
    let found = false
    let result: number | undefined
    function emit(title: string, text: string, action: string, error = '无') {
      frames.push({
        title, text, data: { action, refs, found, result, error },
        fig: trace([
          row('步骤', action, [0]),
          row('持有引用', String(refs), highlight(action === 'dlopen' || action === 'dlclose'), 'violet'),
          row('函数', ['square', found ? '可调用' : '不可调'], found ? [1] : [], 'teal'),
          row('计算', [n, '→', result === undefined ? '—' : String(result)], action === 'square' ? [2] : [], 'amber'),
          row('错误', error, highlight(error !== '无'), error === '无' ? 'gray' : 'rose'),
        ], '插件生命周期 · 只计本程序持有的引用', '失去最后一个引用后，本程序停止使用函数指针。'),
      })
    }
    emit('收到计算请求', `主程序收到输入 ${n}。先尝试装入自己的数学插件，再按名称查找支持的运算。`, '请求')
    if (mode === '打开失败') {
      emit('打开失败', 'dlopen 返回空句柄。直接读取错误信息，不能把它当作成功打开的插件句柄。', 'dlopen', '文件缺失')
      emit('跳过符号查找', '没有取得插件引用，不执行 dlsym，不尝试调用 square。', '跳过查找', '文件缺失')
      emit('返回功能不可用', '没有需要配对关闭的成功打开操作。调用方收到失败状态，主程序仍能继续。', '结束', '不可用')
      return frames
    }
    const opens = mode === '打开两次' ? 2 : 1
    for (let i = 0; i < opens; i++) {
      refs++
      emit('取得第 ' + refs + ' 个引用', refs === 1 ? 'dlopen 成功返回句柄。这里选择立即完成插件所需的符号解析。' :
        '在同一命名空间再次打开同一插件，引用计数增加，无需再装入一份代码。', 'dlopen')
    }
    found = mode !== '没有该符号'
    emit('按名字查找 square', '先用 dlerror 清掉旧错误，调用 dlsym 后再读一次。' +
      (found ? '本次没有错误，函数指针有效。' : '本次报告找不到符号，不能调用。'), 'dlsym', found ? '无' : '缺少符号')
    if (found) result = +n * +n
    emit(found ? '通过函数指针求值' : '取消这次运算', found ? `接口匹配，调用 square(${n}) 得到 ${result}。结果已复制到主程序。` :
      '查找失败，主程序返回不可用状态。即使没有执行计算，也需要释放打开时取得的引用。', found ? 'square' : '跳过调用', found ? '无' : '不可用')
    while (refs > 0) {
      refs--
      found = found && refs > 0
      emit('释放一次打开取得的引用', refs ? '还有一个成功打开的引用没有关闭，插件仍然可用。' :
        '本程序的引用已经归零，不再使用旧指针。是否立即卸载还取决于其他依赖和装入策略。', 'dlclose')
    }
    return frames
  },
}

const pic: Demo = {
  title: '两次外部调用之间，GOT 槽变了吗？',
  how: '模拟一条传统 x86-64 PLT 路径。改变主模块的基址，比较 RIP 到槽的距离、槽内的函数地址和首次解析时机。',
  controls: [
    select('绑定时机', ['延迟绑定', '立即绑定']),
    select('主模块基址', ['0x4000', '0x6000'], 'base'),
    select('函数来自', ['库甲', '库乙'], 'lib'),
  ],
  presets: [
    { label: '首次调用才查名', params: { mode: '延迟绑定', base: '0x4000', lib: '库甲' } },
    { label: '装入时解析', params: { mode: '立即绑定', base: '0x4000', lib: '库甲' } },
    { label: '平移主模块', params: { mode: '延迟绑定', base: '0x6000', lib: '库甲' } },
    { label: '改由另一个库提供', params: { mode: '延迟绑定', base: '0x4000', lib: '库乙' } },
  ],
  build({ mode, base, lib }) {
    const lazy = mode === '延迟绑定'
    const next = Number(base) + 0x106
    const slot = Number(base) + 0x1108
    const target = (lib === '库甲' ? 0x9000 : 0xb000) + 0x30
    const distance = slot - next
    const steps = [
      ['给 PLT 和 GOT 安排位置', `PLT 的间接跳转以 ${hex(next)} 为下一条指令地址。加上 ${hex(distance)} 就能定位到 GOT 槽 ${hex(slot)}。`],
      ['装入模块并准备槽位', lazy ? '本例采用经典延迟绑定。槽先指回 PLT 内的后续指令，由这条路径进入动态解析器。' :
        `动态链接器现在就查找 tone，把 ${lib} 提供的地址 ${hex(target)} 写入槽。`],
      ['第一次调用进入 PLT', `PLT 用 RIP 相对寻址读取 ${hex(slot)}。` + (lazy ? '此时槽还指向解析路径。' : '槽已经指向 tone，无需再查符号名。')],
      ['第一次到达目标', lazy ? `动态链接器得到 ${hex(target)}，写入槽后转交给 tone。改的是数据槽，调用者和跳转指令保持不变。` :
        `通过槽中已有的 ${hex(target)} 直接到达 tone。该调用没有新增符号解析。`],
      ['第二次沿同一路径调用', `再从 ${hex(slot)} 读到 ${hex(target)}，直接跳到函数。两次调用合计只为这个符号查找一次。`],
    ]
    return steps.map(([title, text], i) => {
      const bound = i >= (lazy ? 3 : 1)
      const content = i === 0 ? null : bound ? target : next
      const calls = Math.max(0, i - 2)
      return {
        title, text, data: { next, slot, distance, content, target, calls, lookups: bound ? 1 : 0 },
        fig: trace([
          row('定位槽', [hex(next), '+', hex(distance), '=', hex(slot)], i === 0 ? [0, 2, 4] : []),
          row('槽内值', content === null ? '?' : hex(content), highlight(i === 1 || i === 3), 'violet'),
          row('跳向', !i ? '—' : bound ? 'tone' : 'PLT 后续', highlight(i >= 2), 'teal'),
          row('次数', ['解析', bound ? '1' : '0', '到达', String(calls)], i >= 3 ? [3] : [], 'amber'),
        ], 'tone@plt · ' + mode, '第一行是槽的地址，第二行是槽保存的地址。'),
      }
    })
  },
}

const wrapStages = ['编译时', '链接时', '运行时']
const interpose: Demo = {
  title: '给自写的 twice 函数计数',
  how: '主模块、预编译目标模块和独立共享库各调用 twice 若干次。选择包装时机，观察哪些调用能够被记录。',
  controls: [select('包装时机', wrapStages), num('每个模块的调用次数', 2, 1, 5)],
  presets: [
    { label: '只改主模块', params: { mode: '编译时', n: '2' } },
    { label: '包装链接输入', params: { mode: '链接时', n: '2' } },
    { label: '可动态绑定的调用', params: { mode: '运行时', n: '2' } },
  ],
  build({ mode, n }) {
    const origins = ['主模块', '目标模块', '共享库']
    const hit = [true, mode !== '编译时', mode === '运行时']
    const notes = [
      ['编译主模块时用宏把 twice 改为包装函数名。另两个模块沿用原有代码。',
        '主模块和目标模块各有一处对 twice 的未定义引用。链接器可以将这两处改指向包装函数。',
        '三个来源都经由可替换的动态符号调用 twice。本例让它们先找到计数包装函数。'][wrapStages.indexOf(mode)],
      '主模块在三个模型中都会通过包装函数，计数后再调用原来的 twice(1)。',
      mode === '编译时' ? '第二个模块早已编译，未使用主模块的替换声明。执行 twice(2) 时没有经过包装。' :
        '目标模块中的外部引用也符合本次包装条件。它经过计数器，再调用 twice(2)。',
      mode === '运行时' ? '这个独立共享库也通过可替换的动态符号调用 twice(3)，本例中解析到了包装函数。' :
        '独立共享库未参与源码替换，内部调用也不在这次静态链接器要改写的引用中。twice(3) 直接执行。',
    ]
    let count = 0
    let sum = 0
    return range(5).map(i => {
      const k = i - 1
      if (i > 0 && i < 4) {
        if (hit[k]) count += +n
        sum += 2 * i * +n
      }
      const total = Math.min(i, 3) * +n
      const index = i > 0 && i < 4 ? k : undefined
      const data = origins.map((origin, r) => [origin, String(r + 1), i > r ? n : '—', i > r ? (hit[r] ? n : '0') : '—'])
      return {
        title: i === 0 ? '设定三个调用来源' : i === 4 ? '检查计数和返回值' : origins[k] + '发起调用',
        text: i < 4 ? notes[i] : `一共调用 ${total} 次，包装器记录 ${count} 次。每次都只执行一次原函数，返回值合计 ${sum}。`,
        data: { count, total, sum },
        fig: table(['来源', '实参', '已调用', '已记录'], data, index, '自写函数 twice(x) = 2x · ' + mode,
          `实际调用 ${total} 次 · 包装器计数 ${count} · 返回值之和 ${sum}`),
      }
    })
  },
}

const inspect: Demo = {
  title: '从几条调用记录查出一个缺失的定义',
  how: '对自写的画板程序查看简化工具输出。把静态库放在 main.o 后，判断其中的 tone 能否满足所有调用。',
  controls: [select('库内情况', ['全局定义', '局部定义', '没有定义']), num('调用点数', 2, 1, 4)],
  presets: [
    { label: '三次调用一个符号', params: { mode: '全局定义', n: '3' } },
    { label: '被 static 限定', params: { mode: '局部定义', n: '3' } },
    { label: '库里只有其他函数', params: { mode: '没有定义', n: '1' } },
  ],
  build({ mode, n }) {
    const offsets = range(+n).map(i => 0x10 + i * 8)
    const ok = mode === '全局定义'
    const symbol = ok ? 'T tone' : mode === '局部定义' ? 't tone' : 'T fade'
    const steps = [
      ['先看未定义符号', 'nm -u main.o 只有一个名字 tone。名字出现一次，还不能推出代码里只调用了一次。'],
      ['按指令找到每个调用点', `objdump -dr 的简化记录中，call 从节内 ${hex(offsets[0])} 开始，此后每隔 8 字节有一个调用，共 ${n} 处。`],
      ['用重定位表交叉检查', `readelf -r 显示 ${n} 条指向 tone 的重定位记录。每个字段都在对应 call 的操作码后 1 字节。`],
      ['查静态库中的定义', `ar t 列出成员，nm -A 再看各自的符号。唯一成员 ink.o 显示 ${symbol}。`],
      ['对照绑定属性作出判断', ok ? `大写 T 表示这里有外部可用的代码定义。只取出一份 ink.o 即可解决 ${n} 个位置的引用。` :
        (mode === '局部定义' ? '小写 t 是局部代码符号，不能满足 main.o 的外部引用。' : '只有 fade，看不到 tone 的定义。') + `仍有 ${n} 处调用需要同一个外部名字。`],
    ]
    return steps.map(([title, text], i) => ({
      title, text, data: { offsets, fields: offsets.map(v => v + 1), symbol, ok },
      fig: trace([
        row('nm -u', 'U tone', highlight(i === 0)),
        row('call', i >= 1 ? offsets.map(hex) : ['?'], i === 1 ? range(+n) : [], 'blue'),
        row('重定位', i >= 2 ? offsets.map(v => hex(v + 1)) : ['?'], i === 2 ? range(+n) : [], 'violet'),
        row('库成员', i >= 3 ? ['ink.o', symbol] : ['?'], i === 3 ? [1] : [], 'teal'),
        row('待解位置', i === 4 ? String(ok ? 0 : +n) : '?', highlight(i === 4), i === 4 && ok ? 'teal' : 'amber'),
      ], 'main.o + libink.a · 节内偏移均为十六进制', '工具输出仅保留与调用和定义有关的字段。'),
    }))
  },
}

export const demos: Record<string, Demo> = {
  '7.1': driver,
  '7.2': staticLink,
  '7.3': objectTypes,
  '7.4': relocatable,
  '7.5': symtab,
  '7.6': archive,
  '7.7': relocation,
  '7.8': programHeaders,
  '7.9': loader,
  '7.10': sharedCode,
  '7.11': plugin,
  '7.12': pic,
  '7.13': interpose,
  '7.14': inspect,
}

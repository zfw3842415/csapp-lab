import { ensure, input, num, range, row, select, table, trace, type Demo, type Frame } from './model'

const fixed = (n: number) => String(Number(n.toFixed(3)))
const disk: Demo = {
  title: '从磁头出发，等到目标扇区',
  intro: '寻道时盘片也在转。改变转速或扇区，比较磁头到达时还要等多久。',
  how: '示意盘有 8 条磁道，每道 12 个等长扇区。连续读取限定在同一道上，越过 11 号扇区就回到 0 号。',
  controls: [
    select('转速（转/分）', ['5400', '7200', '10000'], 'rpm', '7200'),
    num('目标磁道', 6, 0, 7, 'track'),
    num('起始扇区', 8, 0, 11, 'sector'),
    num('连续读取扇区数', 3, 1, 4, 'count'),
  ],
  presets: [
    { label: '同一道，立即读', params: { rpm: '7200', track: '2', sector: '0', count: '4' } },
    { label: '刚错过起点', params: { rpm: '10000', track: '7', sector: '7', count: '1' } },
    { label: '越过扇区 11', params: { rpm: '5400', track: '0', sector: '11', count: '3' } },
  ],
  build(v) {
    const rpm = +v.rpm, track = +v.track, sector = +v.sector, count = +v.count
    const period = 60000 / rpm
    const distance = Math.abs(track - 2)
    const seekMs = distance ? 1 + .6 * distance : 0
    // The platter moves throughout the seek. Exact alignment needs no extra turn.
    const gap = (sector / 12 - seekMs / period) % 1
    const waitMs = Math.abs(gap) < 1e-12 ? 0 : (gap < 0 ? 1 + gap : gap) * period
    const transferMs = period * count / 12
    return range(count + 3).map(i => {
      const head = i === 0 ? 2 : track, read = Math.max(i - 2, 0)
      const elapsed = (i > 0 ? seekMs : 0) + (i > 1 ? waitMs : 0) + read * period / 12
      const turns = elapsed / period
      const last = (sector + read + 11) % 12
      let title: string, text: string
      if (i === 0) {
        title = '磁头停在磁道 2，正对扇区 0'
        text = `以 ${rpm} 转/分旋转，一圈需 ${fixed(period)} ms。要从磁道 ${track} 的扇区 ${sector} 开始读 ${count} 个扇区，每个 4 KiB。`
      } else if (i === 1) {
        title = distance ? `寻道跨过 ${distance} 个磁道间距` : '已在目标磁道上'
        text = distance
          ? `假设移动成本为 1 ms 加每个间距 0.6 ms。寻道花了 ${fixed(seekMs)} ms，盘片同时转了 ${fixed(turns)} 圈。`
          : '磁头无需径向移动，寻道耗时为 0。接下来要看目标扇区是否也刚好转到磁头下。'
      } else if (i === 2) {
        title = `扇区 ${sector} 的起点到达磁头下`
        text = waitMs === 0
          ? '寻道结束时恰好对齐，旋转等待为 0。数据此刻才开始经过磁头。'
          : `继续转 ${fixed(waitMs / period)} 圈，实际等待 ${fixed(waitMs)} ms。只有角位置均匀随机时，平均等待才是半圈。`
      } else {
        title = `读完扇区 ${last}，共 ${read * 4} KiB`
        text = read === count
          ? `寻道 ${fixed(seekMs)} ms、旋转等待 ${fixed(waitMs)} ms、传输 ${fixed(transferMs)} ms，共约 ${fixed(elapsed)} ms。这里略去排队和控制器开销。`
          : `传输一个扇区用时约 ${fixed(period / 12)} ms。扇区 ${(last + 1) % 12} 紧随其后，可以接着读，无需再次寻道。`
      }
      return {
        title, text,
        fig: trace([
          row('磁道', [String(head), '→', String(track)], [0]),
          row('位置', [fixed(turns) + ' 圈', '目标 ' + sector], [0], 'violet'),
          row('读完', range(read).map(n => String((sector + n) % 12)), read ? [read - 1] : [], 'teal'),
          row('耗时', [fixed(elapsed) + ' ms'], [0], 'amber'),
        ], `${rpm} 转/分 · 每圈 12 个扇区`, `已传输 ${4 * read} / ${4 * count} KiB`),
        data: { rpm, track, sector, count, turns, head, read, elapsed, seekMs, waitMs, transferMs },
      }
    })
  },
}

const locality: Demo = {
  title: '最近几次访问里，谁又出现了？',
  intro: '将地址按块分组。看看程序是在重读同一项，还是顺手读到了它旁边的项。',
  how: '每项占 4 B。取指模式采用等长的示意指令。窗口只包含当前访问之前的若干次引用。',
  controls: [
    select('访问模式', ['顺序读数', '跨步读数', '热点读数', '循环取指']),
    select('每块容纳的项数', ['2', '4', '8'], 'words', '4'),
    num('回看最近几次', 3, 1, 6, 'window'),
  ],
  presets: [
    { label: '步长 4，回看 3 次', params: { mode: '跨步读数', words: '4', window: '3' } },
    { label: '步长 4，回看 4 次', params: { mode: '跨步读数', words: '4', window: '4' } },
    { label: '四条指令循环', params: { mode: '循环取指', words: '2', window: '4' } },
    { label: '反复查同一项', params: { mode: '热点读数', words: '4', window: '2' } },
  ],
  build(v) {
    const words = +v.words, window = +v.window, fetch = v.mode === '循环取指'
    const refs = range(16).map(i => {
      if (fetch) return i % 4
      if (v.mode === '热点读数') return i % 2 ? 8 + Math.floor(i / 2) : 0
      if (v.mode === '跨步读数') return (i % 4) * 4 + Math.floor(i / 4)
      return i
    })
    const pattern = fetch ? '把 4 条连续的定长指令执行 4 轮'
      : v.mode === '热点读数' ? '每读一项新数据就回到第 0 项'
        : v.mode === '跨步读数' ? '从 0、1、2、3 分别出发，每次跨 4 项' : '从第 0 项连续读到第 15 项'
    const name = fetch ? '指令' : '数据'
    let repeats = 0, neighbors = 0
    return range(refs.length + 1).map(i => {
      const word = i ? refs[i - 1] : -1
      const block = Math.floor(word / words)
      const past = refs.slice(0, Math.max(0, i - 1)), recent = past.slice(-window)
      const previous = past.lastIndexOf(word)
      const distance = previous < 0 ? null : new Set(past.slice(previous + 1)).size
      const same = recent.includes(word)
      const near = !same && recent.some(n => Math.floor(n / words) === block)
      if (same) repeats++
      if (near) neighbors++
      const reason = same ? '窗口内见过同一项，计作重读。'
        : near ? '窗口里有同块的其他项，计作邻近访问。' : '窗口里没有这个块。'
      const reuse = distance === null ? '这是首次访问该项。' : `距上次使用它，隔了 ${distance} 个不同的项。`
      const first = block * words
      return {
        title: i ? `${name} ${word} · ${same ? '重读' : near ? '同块邻居' : '窗口内未见该块'}` : `观察 ${window} 次引用的窗口`,
        text: i ? `${name} ${word} 落在第 ${block} 块，覆盖第 ${first} 至 ${first + words - 1} 项。${reason}${reuse}`
          : `${pattern}。每项占 4 B，每 ${words} 项一块，从地址 0 开始。先查重读，再查同块邻居，每次最多记一类。`,
        fig: trace([
          row('前序项', recent.map(String), recent.flatMap((r, j) => (same ? r === word : Math.floor(r / words) === block) ? [j] : []), 'blue'),
          row('对应块', recent.map(n => String(Math.floor(n / words))), recent.flatMap((r, j) => Math.floor(r / words) === block ? [j] : []), 'violet'),
          row('当前', i ? [name + ' ' + word, '地址 ' + word * 4, '块 ' + block] : ['待访问'], i ? [0, 2] : [], same ? 'teal' : near ? 'blue' : 'amber'),
          row('累计', ['重读 ' + repeats, '邻近 ' + neighbors, '其余 ' + (i - repeats - neighbors)], i ? [same ? 0 : near ? 1 : 2] : [], 'teal'),
        ], `${v.mode} · 第 ${i} / 16 次`, `每块 ${words * 4} B · 这里只统计近期引用，不模拟缓存命中`),
        data: { refs, word, block, recent, distance, same, near, repeats, neighbors },
      }
    })
  },
}

// A short MRU-first list for the inclusive two-level read model.
function promote(list: number[], block: number, capacity: number) {
  const at = list.indexOf(block)
  if (at >= 0) list.splice(at, 1)
  list.unshift(block)
  return list.length > capacity ? list.pop() : undefined
}

const hierarchy: Demo = {
  title: '一串请求会走到哪一层？',
  intro: '追踪每个块在 L1、L2 与主存之间的去向，按实际经过的层次累计延迟。',
  how: '两级均为全相联，按各自看到的请求更新 LRU。L2 容纳 4 块并包含 L1。示例只读，忽略并行、预取和回填的额外耗时。',
  controls: [
    select('L1 容量', ['1 块', '2 块', '3 块'], 'mode', '2 块'),
    input('读取块号', '0 1 0 2 1 3 4 0', '用空格分隔 4 至 16 个 0 至 63 的十进制块号。'),
    num('主存额外周期数', 60, 10, 200, 'penalty'),
  ],
  presets: [
    { label: '刚好装入 L1', params: { mode: '2 块', source: '0 1 0 1 0 1', penalty: '60' } },
    { label: '只在 L2 命中', params: { mode: '1 块', source: '0 1 0 1 0 1', penalty: '60' } },
    { label: '下层淘汰，上层失效', params: { mode: '2 块', source: '0 1 0 2 0 3 0 4 0', penalty: '100' } },
  ],
  build(v) {
    const capacity = parseInt(v.mode, 10), penalty = +v.penalty
    const tokens = v.source.trim().split(/[,，\s]+/)
    ensure(tokens.length >= 4 && tokens.length <= 16 && tokens.every(t => /^\d{1,2}$/.test(t) && +t <= 63), '请输入 4 至 16 个块号，每个在 0 至 63 之间，用空格隔开。')
    const refs = tokens.map(Number)
    const l1: number[] = [], l2: number[] = []
    let l1Hits = 0, l2Hits = 0, memoryReads = 0, total = 0
    return range(refs.length + 1).map(i => {
      const block = i ? refs[i - 1] : -1
      const level = i === 0 ? '开始' : l1.includes(block) ? 'L1' : l2.includes(block) ? 'L2' : '主存'
      let invalidated: number | undefined, evicted: number | undefined
      let cycles = 0
      if (i) {
        cycles = 1
        if (level === 'L1') l1Hits++
        else {
          cycles += 4
          if (level === 'L2') l2Hits++
          else { memoryReads++; cycles += penalty }
          evicted = promote(l2, block, 4)
          if (evicted !== undefined && l1.includes(evicted)) {
            invalidated = evicted
            l1.splice(l1.indexOf(evicted), 1)
          }
        }
        promote(l1, block, capacity)
        total += cycles
      }
      const describe = level === 'L1' ? 'L1 直接返回数据，L2 的顺序保持不变。'
        : level === 'L2' ? '先查 L1 用 1 周期，再查 L2 用 4 周期。找到块后将它补入 L1。'
          : `两层均未命中，主存额外花 ${penalty} 周期，再把块补入两层。`
      const drop = invalidated !== undefined ? `L2 淘汰块 ${invalidated}，L1 中的副本也失效。`
        : evicted !== undefined ? `L2 淘汰块 ${evicted}。` : ''
      const cells = (list: number[], n: number) => range(n).map(j => list[j] === undefined ? '—' : String(list[j]))
      return {
        title: i ? `读取块 ${block} · ${level} 返回，耗时 ${cycles} 周期` : '两层缓存初始为空',
        text: i ? `${describe}${drop}累计 ${total} 周期，平均每次 ${fixed(total / i)} 周期。`
          : `串行查找，L1 用 1 周期，若失败再查 L2 用 4 周期，仍失败再加 ${penalty} 周期。两层各自把最近访问的块放左端，L2 始终包含 L1。`,
        fig: trace([
          row('待读块', refs.slice(i, i + 6).map(String), i < refs.length ? [0] : [], 'gray'),
          row('L1', cells(l1, capacity), i ? [0] : [], 'teal', l1Hits + ' 次命中'),
          row('L2', cells(l2, 4), i && level !== 'L1' ? [0] : [], 'violet', l2Hits + ' 次命中'),
          row('主存', [memoryReads + ' 次读取'], level === '主存' ? [0] : [], 'amber'),
        ], `第 ${i} / ${refs.length} 次 · 最近访问的块在左侧`, `累计 ${total} 周期 · 待读序列至多显示 6 项`),
        data: { block, level, l1: [...l1], l2: [...l2], cycles, total, invalidated, l1Hits, l2Hits, memoryReads },
      }
    })
  },
}

type Line = { tag: number; block: number; dirty: boolean; last: number }

// Keep physical slots stable. On a miss, take the first empty way or the oldest way.
class Cache {
  readonly slots: (Line | null)[]
  private clock = 0
  hits = 0
  misses = 0
  readBytes = 0
  writeBytes = 0

  constructor(readonly sets: number, readonly ways: number, readonly blockBytes: number, readonly writeThrough = false) {
    this.slots = Array(sets * ways).fill(null)
  }

  access(addr: number, write = false) {
    const block = Math.floor(addr / this.blockBytes)
    const set = block % this.sets, tag = Math.floor(block / this.sets), offset = addr % this.blockBytes
    const start = set * this.ways
    let slot = -1, victim = start, oldest = Infinity
    for (let j = start; j < start + this.ways; j++) {
      const line = this.slots[j]
      if (line?.tag === tag) { slot = j; break }
      if ((line?.last ?? -1) < oldest) {
        victim = j
        oldest = line?.last ?? -1
      }
    }
    const hit = slot !== -1, bypass = !hit && write && this.writeThrough
    const last = ++this.clock
    if (write && this.writeThrough) this.writeBytes++
    if (hit) this.hits++
    else this.misses++
    let evicted: number | null = null, writeBack = false
    if (!bypass) {
      if (!hit) {
        slot = victim
        const old = this.slots[slot]
        evicted = old?.block ?? null
        writeBack = old?.dirty ?? false
        if (writeBack) this.writeBytes += this.blockBytes
        this.readBytes += this.blockBytes
      }
      const dirty = !this.writeThrough && (write || (hit && !!this.slots[slot]?.dirty))
      this.slots[slot] = { tag, block, last, dirty }
    }
    return { block, set, tag, offset, slot, hit, evicted, writeBack, bypass }
  }
}

const writeBackPolicy = '写回＋写分配', throughPolicy = '直写＋非写分配'
const conflict = '0 1 W16 0 17 5 9 13 4 2'

const associativity: Demo = {
  title: '拆开地址，找出被替换的那一行',
  intro: '保持容量为 16 B，改变组数与每组行数。相同的字节地址会去哪里？',
  how: '每次读或写一个字节。组内采用 LRU，统计与下层之间传送的数据量，不强制写回末尾仍在缓存中的脏行。',
  controls: [
    select('映射方式', ['直接映射', '两路组相联', '全相联']),
    select('写策略', [writeBackPolicy, throughPolicy], 'policy'),
    input('字节地址序列', conflict, '用空格分隔 4 至 16 个十进制地址（0 至 255）。写操作加 W，例如 0 W1 16 0。'),
  ],
  presets: [
    { label: '冲突与脏行', params: { mode: '直接映射', policy: writeBackPolicy, source: conflict } },
    { label: '两路容纳相同序列', params: { mode: '两路组相联', policy: writeBackPolicy, source: conflict } },
    { label: '写未命中绕过缓存', params: { mode: '直接映射', policy: throughPolicy, source: '0 W16 1 W3 16 0' } },
    { label: '第五块挤掉谁', params: { mode: '全相联', policy: writeBackPolicy, source: '0 W4 8 12 1 16 4' } },
  ],
  build(v) {
    const tokens = v.source.trim().split(/[,，\s]+/)
    ensure(tokens.length >= 4 && tokens.length <= 16 && tokens.every(t => /^w?\d{1,3}$/i.test(t) && Number(t.replace(/^w/i, '')) <= 255), '请输入 4 至 16 个 0 至 255 的十进制地址。写入时在地址前加 W，例如 0 W1 16 0。')
    const ops = tokens.map(t => ({ addr: Number(t.replace(/^w/i, '')), write: /^w/i.test(t) }))
    const sets = v.mode === '直接映射' ? 4 : v.mode === '两路组相联' ? 2 : 1
    const ways = 4 / sets, blockBytes = 4
    const cache = new Cache(sets, ways, blockBytes, v.policy === throughPolicy)
    const seen = new Set<number>(), shadow = new Cache(1, 4, blockBytes)
    const initial = { block: -1, set: -1, tag: -1, offset: -1, slot: -1, hit: false, evicted: null, writeBack: false, bypass: false }
    return range(ops.length + 1).map(i => {
      const op = ops[i - 1]
      const event = i ? cache.access(op.addr, op.write) : initial
      const { block, set, tag, offset, slot, hit, evicted, writeBack, bypass } = event
      const { hits, misses, readBytes, writeBytes } = cache
      const slots = [...cache.slots]
      const s = Math.log2(sets)
      const policy = cache.writeThrough ? '直写时写未命中绕过缓存' : '写回时写未命中先装入整块'
      let title = `${sets} 组 × 每组 ${ways} 行 × 每行 4 B`
      let text = `缓存初始为空。8 位地址从高到低分为 ${6 - s} 位标记、${s} 位组索引、2 位块内偏移。每次访问 1 B，${policy}。`
      let reason = ''
      if (i) {
        const shadowHit = shadow.access(op.addr).hit
        reason = hit ? '命中' : bypass ? '写未命中，绕过缓存'
          : !seen.has(block) ? '冷不命中' : cache.writeThrough ? '未命中' : shadowHit ? '冲突不命中' : '容量不命中'
        seen.add(block)
        title = `${op.write ? '写' : '读'}地址 ${op.addr} · ${reason}`
        const chosen = bypass ? '直接向下层写 1 B，组内保持原样。'
          : hit ? `第 ${slot % ways} 路标记相同，有效位为 1。`
            : evicted === null ? `用第 ${slot % ways} 路空行装入 4 B。`
              : `${ways > 1 ? '按 LRU ' : ''}淘汰块 ${evicted}${writeBack ? '，写回 4 B' : ''}，再装入 4 B。`
        const store = op.write && !bypass ? cache.writeThrough ? '同时向下层写 1 B。' : '修改后置脏位。' : ''
        text = `块 ${block} 映射到组 ${set}，标记 ${tag}，偏移 ${offset}。${chosen}${store}`
        if (i === ops.length) text += `共命中 ${hits} 次，从下层读入 ${readBytes} B、写出 ${writeBytes} B。`
      }
      return {
        title, text,
        fig: table(['组', '路', '标记', '块号', '状态'],
          slots.map((l, j) => [String(Math.floor(j / ways)), String(j % ways), l ? String(l.tag) : '—', l ? String(l.block) : '—', l ? l.dirty ? '脏' : '净' : '无效']),
          slot < 0 ? undefined : slot, `${v.mode} · ${v.policy}`,
          `命中 ${hits} · 未命中 ${misses} · 下层读 ${readBytes} B、写 ${writeBytes} B`),
        data: { sets, ways, blockBytes, slots, ops, ...event, hits, misses, readBytes, writeBytes, reason },
      }
    })
  },
}

function sumOrder(n: number, mode: string) {
  const order: number[] = []
  if (mode === '分块') {
    for (let ii = 0; ii < n; ii += 2) for (let jj = 0; jj < n; jj += 2) {
      for (let i = ii; i < ii + 2; i++) for (let j = jj; j < jj + 2; j++) order.push(i * n + j)
    }
  } else {
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) order.push(mode === '按行' ? i * n + j : j * n + i)
  }
  return order
}

const matrixSum: Demo = {
  title: '同一个矩阵，三条求和路线',
  intro: '所有路线都只读每个数一次。改变读数顺序，看一个块里的四个数能否在淘汰前用完。',
  how: '行优先布局，首地址为 0，每个整数 4 B。全相联 LRU 缓存每行 16 B，求和变量保存在寄存器里。',
  controls: [
    select('遍历方式', ['按行', '按列', '分块']),
    select('方阵边长', ['4', '8'], 'n'),
    select('缓存行数', ['2', '4', '8'], 'lines'),
  ],
  presets: [
    { label: '按列，容不下整列', params: { mode: '按列', n: '4', lines: '2' } },
    { label: '按列，装得下整列', params: { mode: '按列', n: '4', lines: '4' } },
    { label: '两行缓存读小块', params: { mode: '分块', n: '8', lines: '2' } },
  ],
  build(v) {
    const n = +v.n, lines = +v.lines, order = sumOrder(n, v.mode)
    const cache = new Cache(1, lines, 16)
    const labels = range(n * n).map(x => String(x + 1))
    let sum = 0
    const route = v.mode === '分块' ? '先读完一个 2×2 小方块，再向右移' : v.mode === '按列' ? `每向下走一格，地址增加 ${4 * n} B` : '每向右走一格，地址增加 4 B'
    return range(order.length + 1).map((i): Frame => {
      const x = i ? order[i - 1] : -1
      const { hit, slot, evicted } = i ? cache.access(x * 4) : { hit: false, slot: -1, evicted: null }
      const slots = cache.slots.map(l => l?.block ?? null)
      const { hits, misses } = cache
      const block = Math.floor(x / 4)
      sum += x + 1
      const name = `a[${Math.floor(x / n)}][${x % n}]`
      const result = hit ? `块 ${block} 仍在缓存中，直接读出 ${x + 1}。`
        : `${evicted === null ? '使用空行' : '淘汰最久未用的块 ' + evicted}，装入块 ${block}，包含 ${4 * block + 1} 至 ${4 * block + 4}。`
      const final = i === order.length ? `总和为 ${sum}，未命中率 ${fixed(misses * 100 / i)}%，共读入 ${misses * 16} B。` : `累加后为 ${sum}。`
      return {
        title: i ? `${name} = ${x + 1} · ${hit ? '命中' : '未命中'}` : `${n}×${n} 方阵，${lines} 行空缓存`,
        text: i ? `字节地址为 ${x * 4}。${result}${final}`
          : `按行存放，从地址 0 开始，每个整数 4 B，每个块含 4 个数。全相联缓存采用 LRU。${route}。`,
        fig: {
          kind: 'matrix', w: n, h: n, active: i ? [x] : [], visited: order.slice(0, i), labels,
          title: `矩阵 A · ${v.mode}求和`, caption: `命中 ${hits} · 未命中 ${misses} · 和 ${sum}`,
          footer: `缓存块号  ${slots.map(s => s ?? '—').join(' · ')}`,
        },
        data: { n, lines, order, slots, slot, hit, evicted, hits, misses, sum },
      }
    })
  },
}

const orders = ['ijk', 'ikj', 'kji', '分块']
type Multiplication = { mode: string; work: number; counts: number[]; misses: number; sum: number }

function multiply(mode: string, n: number, lines: number) {
  const cache = new Cache(1, lines, 16)
  const entries = n * n
  const c = Array<number>(entries).fill(0)
  const counts = [0, 0, 0], touched = new Set<number>()
  const steps: Multiplication[] = []
  let done = 0
  const snapshot = () => {
    steps.push({ mode, work: touched.size, counts: [...counts], misses: cache.misses, sum: c.reduce((s, x) => s + x, 0) })
    touched.clear()
  }
  const read = (matrix: number, index: number) => {
    const { block, hit } = cache.access((matrix * entries + index) * 4)
    touched.add(block)
    if (!hit) counts[matrix]++
  }
  const mac = (i: number, k: number, j: number) => {
    read(0, i * n + k)
    read(1, k * n + j)
    read(2, i * n + j)
    // Each update writes C immediately after reading it, so that store always hits.
    c[i * n + j] += (1 + (i + k) % 4) * (1 + (3 * k + j) % 4)
    if (++done % entries === 0) snapshot()
  }
  snapshot()
  if (mode === '分块') {
    for (let ii = 0; ii < n; ii += 4) for (let kk = 0; kk < n; kk += 4) for (let jj = 0; jj < n; jj += 4) {
      for (let i = ii; i < ii + 4; i++) for (let k = kk; k < kk + 4; k++) for (let j = jj; j < jj + 4; j++) mac(i, k, j)
    }
  } else {
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) for (let d = 0; d < n; d++) {
      if (mode === 'ijk') mac(a, d, b)
      else if (mode === 'ikj') mac(a, b, d)
      else mac(d, a, b)
    }
  }
  return steps
}

const matrixProduct: Demo = {
  title: '循环换序能省几次块传送？',
  intro: '让四种矩阵乘法完成相同数量的乘加，比较每轮触及的不同块与累计读不命中次数。',
  how: 'A[i][k]＝1＋(i＋k) mod 4，B[k][j]＝1＋(3k＋j) mod 4，C 初始为零。三个方阵按行存放并对齐，每项 4 B，每块 16 B。模拟全相联 LRU，只计读不命中，忽略预取与跨次寄存器复用。',
  controls: [
    select('关注的循环顺序', orders, 'mode', 'ikj'),
    select('矩阵边长', ['4', '8', '12', '16'], 'n', '8'),
    select('可容纳的块数', ['4', '8', '12', '16', '32'], 'lines', '8'),
  ],
  presets: [
    { label: '一列跨八行', params: { mode: 'ijk', n: '8', lines: '4' } },
    { label: '三个子块刚好装下', params: { mode: '分块', n: '8', lines: '12' } },
    { label: '大矩阵换序', params: { mode: 'ikj', n: '16', lines: '16' } },
  ],
  build(v) {
    const n = +v.n, lines = +v.lines, focus = orders.indexOf(v.mode)
    const runs = orders.map(mode => multiply(mode, n, lines))
    const detail = [
      `内层 k 使 A 连续，B 跨行跳 ${n * 4} B，C 固定。`,
      '内层 j 使 B、C 同步向右走，A 固定。',
      `内层 i 使 A、C 都跨行跳 ${n * 4} B，B 固定。`,
      '按 ii、kk、jj 选取三个 4×4 子块，块内按 ikj 累加。',
    ][focus]
    return range(n + 1).map(i => {
      const rows = runs.map(r => r[i])
      const { work, misses, sum } = rows[focus]
      const delta = i ? misses - runs[focus][i - 1].misses : 0
      const baseline = rows[focus === 0 ? 1 : 0]
      const difference = misses - baseline.misses
      const compare = difference === 0 ? `和 ${baseline.mode} 一样多`
        : `比 ${baseline.mode} ${difference > 0 ? '多' : '少'} ${Math.abs(difference)} 次`
      const summary = i === n
        ? `四种算法的结果元素和均为 ${sum}。${v.mode} 读不命中 ${misses} 次，${compare}，共读入 ${misses * 16} B。模型次数不能直接换算成实测时间。`
        : `${detail}本轮触及 ${work} 个不同块，读不命中 ${delta} 次。${delta > work ? '有块在这轮中被反复装入。' : '缓存状态会保留到下一轮。'}`
      return {
        title: i ? `${v.mode} · 完成 ${i * n * n} / ${n ** 3} 次乘加` : `四种顺序计算同一组 ${n}×${n} 矩阵`,
        text: i ? summary : `${detail}每轮做 ${n * n} 次乘加。每次依次读 A、B、C 并立即写 C。每块 4 项，缓存可放 ${lines} 块，按 LRU 淘汰。`,
        fig: table(['顺序', '本轮块数', 'A', 'B', 'C', '合计'],
          rows.map(r => [r.mode, String(r.work), ...r.counts.map(String), String(r.misses)]), focus,
          'A、B、C 列为各矩阵累计读不命中次数',
          `第 ${i} / ${n} 轮 · ${v.mode} 本轮读入 ${delta} 块 · 缓存 ${lines * 16} B`),
        data: { rows, focus, delta, work, misses, sum, operations: i * n * n },
      }
    })
  },
}

export const demos: Record<string, Demo> = {
  '6.1': disk,
  '6.2': locality,
  '6.3': hierarchy,
  '6.4': associativity,
  '6.5': matrixSum,
  '6.6': matrixProduct,
}

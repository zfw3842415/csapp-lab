import { num, range, row, select, table, trace, type Demo, type Edge, type Frame, type Node } from './model'

const threads = ['A', 'B'] as const
const locks = ['X', 'Y'] as const

const processes: Demo = {
  title: '同一个连接还剩几份引用？',
  how: '让几个客户先后接入，再让子进程依次结束。比较关闭描述符和回收子进程各改变了什么。',
  controls: [select('父进程策略', ['及时关闭', '延后关闭', '集中回收']), num('客户数', 2, 1, 3)],
  presets: [
    {label: '复用 4 号描述符', params: {mode: '及时关闭', n: '2'}},
    {label: '副本随 fork 增多', params: {mode: '延后关闭', n: '3'}},
    {label: '一次回收三个', params: {mode: '集中回收', n: '3'}},
  ],
  build({mode, n}) {
    const ids = range(+n)
    const name = (i: number) => 'ABC'[i]
    const frames: Frame[] = []
    // 每行保存该进程中通向各客户的描述符。0 表示没有，实际描述符从 4 起。
    const parent = ids.map(() => 0)
    const copies = [parent]
    const listening = [true]
    const states = ['监听']
    const refs = (i: number) => copies.filter(fds => fds[i] !== 0).length
    function record(title: string, text: string, active: number) {
      const counts = ids.map(refs)
      const rows = copies.map((fds, j) => [
        j ? '子' + name(j - 1) : '父', states[j], listening[j] ? '3' : '—', ...fds.map(fd => fd ? String(fd) : '—')
      ])
      rows.push(['引用数', '合计', String(listening.filter(Boolean).length), ...counts.map(String)])
      frames.push({title, text,
        fig: table(['进程', '状态', '监听', ...ids.map(i => '客户' + name(i))], rows, active,
          '描述符表 · 每个进程独立编号', '同列指向同一套接字。最后一行只数本机表项。'),
        data: {counts, copies: copies.map(fds => [...fds]), states: [...states], listening: [...listening]},
      })
    }
    record('先打开监听套接字', '设标准输入、输出和错误占用 0 至 2，父进程用 3 监听。每次 accept 都分配当前最小的空闲描述符。', 0)
    for (const i of ids) {
      let fd = 4
      while (parent.includes(fd)) fd++
      parent[i] = fd
      states[0] = '接入'
      record('接入客户 ' + name(i), '父进程得到描述符 ' + fd + '。即使另一个进程也有这个编号，两者也可能指向不同连接。', 0)
      copies.push([...parent])
      listening.push(true)
      states.push('已复制')
      const extra = parent.filter(Boolean).length - 1
      record('fork 复制描述符表', '新连接有了两份引用。子进程还继承监听描述符' + (extra ? '和 ' + extra + ' 份旧连接引用。' : '。'), i + 1)
      listening[i + 1] = false
      copies[i + 1] = ids.map(k => k === i ? fd : 0)
      states[i + 1] = '服务'
      states[0] = '监听'
      if (mode !== '延后关闭') parent[i] = 0
      record(parent[i] ? '父进程保留副本' : '两边各留所需的表项', '子进程只保留客户 ' + name(i) + ' 的连接。' +
        (parent[i] ? '父进程仍留着副本，该连接还有两份引用。' : '父进程关闭自己的副本，可再次分配编号 ' + fd + '。'), i + 1)
    }
    for (const i of ids) {
      copies[i + 1][i] = 0
      states[i + 1] = '待回收'
      record('子进程 ' + name(i) + ' 已退出', '退出关闭了它的描述符。' +
        (refs(i) ? '父进程仍引用这个套接字，仅靠退出还无法向对端发出关闭通知。' : '连接引用归零，正常关闭时，对端读完在途数据后可读到 EOF。'), i + 1)
      if (mode !== '集中回收') {
        states[i + 1] = '已回收'
        record('waitpid 取走退出状态', '父进程回收了子进程 ' + name(i) + '。客户 ' + name(i) + ' 的连接引用仍为 ' + refs(i) + '，waitpid 不会替父进程关闭描述符。', i + 1)
      }
    }
    if (mode === '延后关闭') {
      parent.fill(0)
      record('父进程终于关闭副本', '父进程关闭自己保留的 ' + n + ' 个连接描述符，所有连接的本地引用才归零。监听套接字仍然可用。', 0)
    } else if (mode === '集中回收') {
      for (const i of ids) states[i + 1] = '已回收'
      record('循环回收所有已退出的子进程', '普通信号可能合并。这里用循环调用 waitpid，配合 WNOHANG 一共取走 ' + n + ' 份退出状态。', 0)
    }
    return frames
  },
}

const multiplex: Demo = {
  title: '半行数据会挡住另一个客户吗？',
  how: '4 号连接在第 0 拍发来半行，5 号在第 1 拍发来整行。调整后半行的到达时刻，观察 5 号何时收到回复。',
  controls: [select('事件循环', ['重建集合', '沿用返回集', '阻塞读整行']), num('后半行到达时刻', 4, 2, 6)],
  presets: [
    {label: '分段读取', params: {mode: '重建集合', n: '4'}},
    {label: '漏掉 5 号', params: {mode: '沿用返回集', n: '4'}},
    {label: '等到第 6 拍', params: {mode: '阻塞读整行', n: '6'}},
  ],
  build({mode, n}) {
    const frames: Frame[] = []
    const sockets = [4, 5]
    const replies: (number | null)[] = [null, null]
    const buffer = ['', '']
    const incoming = ['', '']
    let time = 0
    let monitored = [...sockets]
    let ready: number[] = []
    const show = (s: string) => s.replace('\n', '↵') || '—'
    function record(title: string, text: string, active = -1) {
      const marks = active < 0 ? [] : [active]
      frames.push({title, text,
        fig: trace([
          row('连接', ['fd 4', 'fd 5'], marks),
          row('传入集', sockets.map(fd => monitored.includes(fd) ? '✓' : '—'), [], 'violet'),
          row('返回集', sockets.map(fd => ready.includes(fd) ? '✓' : '—'), ready.map(fd => fd - 4), 'teal'),
          row('待接收', incoming.map(show), marks, 'amber'),
          row('已暂存', buffer.map(show), marks, 'blue'),
          row('回复时刻', replies.map(t => t === null ? '—' : 't=' + t), marks, 'teal'),
        ], '第 ' + time + ' 拍 · ↵ 表示换行', ready.length ? '每列一条连接。返回集记录上一次 select 的结果。'
          : time === 0 ? '准备第一次调用 select。' : '当前 select 还在等待，尚未返回就绪集合。'),
        data: {time, monitored: [...monitored], ready: [...ready], buffer: [...buffer], incoming: [...incoming], replies: [...replies]},
      })
    }
    function poll() {
      if (mode !== '沿用返回集') monitored = [...sockets]
      else if (ready.length) monitored = [...ready]
      ready = monitored.filter(fd => incoming[fd - 4].length > 0)
    }
    function receive(i: number) {
      buffer[i] += incoming[i]
      incoming[i] = ''
      if (buffer[i].endsWith('\n')) {
        const line = show(buffer[i])
        buffer[i] = ''
        replies[i] = time
        record('回复 ' + (i + 4) + ' 号连接', '读到完整的 ' + line + '，第 ' + time + ' 拍即可回复。' +
          (i === 1 ? '从它发来整行到回复相隔 ' + (time - 1) + ' 拍。' : '暂存区随之清空。'), i)
      } else {
        record('只读到半行', '4 号可以读到 h，但换行符尚未到达。' +
          (mode === '阻塞读整行' ? '这次调用要一直等到读完整行。' : '暂存 h，把控制权交还给事件循环。'), i)
      }
    }
    record('准备两个已连接的描述符', '每个客户只发一行，回复耗时忽略不计。调用 select(6, …) 时，6 是最高描述符编号加一。')
    incoming[0] = 'h'
    poll()
    record('第一次 select 返回', '只有 4 号可读。select 把传入的读集合改成只含 4 的就绪集合。', 0)
    receive(0)
    time = 1
    incoming[1] = 'b\n'
    if (mode === '阻塞读整行') {
      record('5 号已发来完整一行', '事件循环还停在 4 号的读取调用中，内核已经收到了 5 号的数据，应用却没有机会处理。', 1)
    } else {
      poll()
      if (ready.length) {
        record('重新监听两个连接', '从原集合重新复制 4 和 5，第二次 select 发现 5 号就绪。4 号的半行仍在应用中。', 1)
        receive(1)
      } else {
        record('只监听了上次返回的 4 号', '本轮 select 仍在等待。5 号的整行已到达，却不在本轮传入的集合中。', 1)
      }
    }
    time = +n
    incoming[0] = 'i\n'
    if (mode !== '阻塞读整行') poll()
    record('4 号补齐后半行', '第 ' + time + ' 拍，i 和换行符到达。' +
      (mode === '阻塞读整行' ? '阻塞中的读取可以继续。' : '4 号在监听集合内，select 返回就绪。'), 0)
    receive(0)
    if (mode === '阻塞读整行') {
      poll()
      record('终于再次调用 select', '一直等在接收队列里的 5 号数据立即让 select 返回。', 1)
      receive(1)
    } else if (replies[1] === null) {
      poll()
      record('5 号的数据仍在内核里', '沿用只含 4 的集合后，5 号即使已有整行也不会唤醒这次等待。应在每轮调用前重建集合。', 1)
    }
    return frames
  },
}

const lifecycle: Demo = {
  title: '等待一个线程时，另一个在做什么？',
  how: 'A 工作 3 拍，B 的用时可调。假设两者从第 0 拍并行运行，创建和回收耗时忽略不计。',
  controls: [select('主线程策略', ['先等 A', '先等 B', '分离 B']), num('B 的用时（拍）', 1, 1, 5)],
  presets: [
    {label: 'B 先结束', params: {mode: '先等 A', n: '1'}},
    {label: 'A 等待回收', params: {mode: '先等 B', n: '5'}},
    {label: '主线程先退出', params: {mode: '分离 B', n: '4'}},
  ],
  build({mode, n}) {
    const frames: Frame[] = []
    const duration = [3, +n]
    const joinQueue = mode === '分离 B' ? [0] : mode === '先等 A' ? [0, 1] : [1, 0]
    const detached = (i: number) => i === 1 && mode === '分离 B'
    const states = ['未创建', '未创建']
    const results: number[] = []
    let main = '准备'
    let time = 0
    function record(title: string, text: string, focus?: number) {
      frames.push({title, text,
        fig: table(['线程', '属性', '剩余拍数', '状态'], threads.map((t, i) => [
          t, detached(i) ? '分离' : '可连接', String(Math.max(0, duration[i] - time)), states[i],
        ]), focus, '第 ' + time + ' 拍 · 主线程' + main, '主线程已取得的返回值 ' + (results.join('、') || '—')),
        data: {time, main, states: [...states], results: [...results]},
      })
    }
    record('约定工作量与回收方式', '两个线程用各自的稳定参数。A 返回 10，B 返回 20，只有成功 join 才能取得对应的返回值。')
    states.fill('运行')
    main = '已创建 A 与 B'
    record('两个工作线程开始运行', detached(1) ? '创建 B 时就把它设为分离状态，B 结束后自动回收。主线程只需要等待 A。' : '两者均可连接。先创建谁、先等待谁，都不保证谁先完成。')
    function join() {
      while (joinQueue.length) {
        const i = joinQueue[0]
        if (states[i] === '运行') {
          if (main !== '等待 ' + threads[i]) {
            main = '等待 ' + threads[i]
            record('主线程等待 ' + threads[i], 'pthread_join 的目标还在运行。主线程先阻塞，尚未完成的工作线程仍按自己的进度执行。', i)
          }
          return
        }
        joinQueue.shift()
        states[i] = '已回收'
        results.push((i + 1) * 10)
        main = '取得 ' + threads[i] + ' 的结果'
        record('回收 ' + threads[i], '目标已终止，pthread_join 取得返回值 ' + results.at(-1) + ' 并回收线程资源。这个线程不能再被 join。', i)
      }
      if (states.includes('运行')) {
        main = '已退出'
        record('主线程调用 pthread_exit', '主线程只结束自己。分离的 B 仍可完成剩余工作。如果直接从 main 返回，整个进程都会终止。')
      }
    }
    join()
    for (time = 1; time <= Math.max(...duration); time++) {
      const finished = [0, 1].filter(i => duration[i] === time)
      for (const i of finished) states[i] = detached(i) ? '自动回收' : '待回收'
      if (!finished.length) {
        record('工作继续', main === '已退出' ? '主线程已经退出，B 仍在执行。B 还剩 ' + (duration[1] - time) + ' 拍工作。'
          : '又过一拍。运行中的工作线程各完成一拍任务，等待某个目标只会阻塞调用 join 的线程。')
      } else {
        record(finished.map(i => threads[i]).join('、') + ' 结束运行',
          finished.map(i => detached(i) ? 'B 已分离，结束时自动回收。' : threads[i] + ' 保留退出结果，等待 join。').join(''), finished[0])
        if (joinQueue.length) join()
      }
    }
    return frames
  },
}

const sharing: Demo = {
  title: '两个指针，几份对象？',
  how: 'A 给自己的目标加 1，B 加 2。按 A、B 的顺序在同一把锁内操作，观察 B 读到的值。',
  controls: [select('指针指向', ['各自局部量', '同一静态量', '主线程栈变量']), num('每份对象的初值', 5, 0, 20)],
  presets: [
    {label: '同名的两份 x', params: {mode: '各自局部量', n: '5'}},
    {label: '共用一个 static', params: {mode: '同一静态量', n: '5'}},
    {label: '传递栈地址', params: {mode: '主线程栈变量', n: '8'}},
  ],
  build({mode, n}) {
    const frames: Frame[] = []
    const separate = mode === '各自局部量'
    const names = separate ? ['A 栈', 'B 栈'] : [mode === '同一静态量' ? '静态区' : '主栈']
    const values = names.map(() => +n)
    const targets = [0, separate ? 1 : 0]
    const loads: (number | null)[] = [null, null]
    const stored = [false, false]
    function record(title: string, text: string, focus?: number) {
      const nodes: Node[] = threads.map((id, i) => ({
        id, label: id, x: 13, y: 20 + i * 60, shape: 'circle',
        note: loads[i] === null ? '指针 p' : '读到 ' + loads[i],
        active: i === focus, done: stored[i],
      }))
      names.forEach((name, i) => nodes.push({
        id: 'obj' + i, label: 'x = ' + values[i], x: 82, y: separate ? 20 + i * 60 : 50,
        note: name, shape: 'rect', tone: separate ? 'blue' : 'violet', active: focus !== undefined && targets[focus] === i,
      }))
      const edges: Edge[] = threads.map((id, i) => ({
        from: id, to: 'obj' + targets[i], label: i === focus ? (stored[i] ? '写回' : '读取') : 'p', active: i === focus,
      }))
      frames.push({title, text,
        fig: {kind: 'graph', nodes, edges, caption: '线程 → 指针指向的对象', footer: '每个线程有自己的 p。沿两条箭头找 x 的实例。'},
        data: {values: [...values], targets: [...targets], loads: [...loads]},
      })
    }
    record('找出指针的落点', mode === '主线程栈变量'
      ? '主线程把仍在生存期内的 x 的地址传给两个工作线程，并且会等它们结束后再离开作用域。'
      : separate ? '每次调用都创建一个初值为 ' + n + ' 的自动变量 x。两个线程分别保存自己那份 x 的地址。'
      : '函数内的 static 变量 x 在两次调用间只有一个实例。两个线程分别保存它的地址。')
    for (const i of [0, 1]) {
      const target = targets[i]
      const before = values[target]
      loads[i] = before
      record(threads[i] + ' 通过 p 读取 x', '取得锁后，' + threads[i] + ' 沿着指针找到' + names[target] + '里的 x，读到 ' + before + '。' +
        (i ? (separate ? 'A 刚才改动的是另一份 x。' : 'A 刚才的更新已经可见。') : ''), i)
      values[target] = before + i + 1
      stored[i] = true
      record(threads[i] + ' 将结果写回', before + ' + ' + (i + 1) + ' = ' + values[target] + '，写回后释放锁。' +
        (i ? (separate ? '两份 x 的值分别是 ' + values.join(' 和 ') + '。' : '两次更新落在同一份 x 上。') : '接下来轮到 B。'), i)
    }
    return frames
  },
}

const semaphore: Demo = {
  title: '两次加一，为什么只多了一个？',
  how: '把每次更新拆成读、加、写。切换执行顺序，再试用初值为 1 的信号量包住三步。',
  controls: [select('执行方式', ['交错读写', '串行读写', '互斥保护']), num('计数器初值', 0, 0, 20)],
  presets: [
    {label: '重叠的更新', params: {mode: '交错读写', n: '0'}},
    {label: '恰好串行', params: {mode: '串行读写', n: '0'}},
    {label: '保护临界区', params: {mode: '互斥保护', n: '8'}},
  ],
  build({mode, n}) {
    const frames: Frame[] = []
    const protectedMode = mode === '互斥保护'
    let counter = +n
    const regs: (number | null)[] = [null, null]
    const pc = [0, 0]
    let owner = ''
    function record(title: string, text: string, actor: string, op: string) {
      const progress = ['未读', '已读', '已加', '已写']
      frames.push({title, text,
        fig: trace([
          ...threads.map((t, i) => row('线程 ' + t, [progress[pc[i]], 'r=' + (regs[i] ?? '—')], actor === t ? [0, 1] : [], i ? 'violet' : 'blue')),
          row('共享值', String(counter), op === 'write' ? [0] : [], 'teal'),
          row('信号量', protectedMode ? ['s=' + (owner ? '0' : '1'), owner ? owner + ' 占用' : '空闲'] : '未启用',
            ['lock','wait','unlock'].includes(op) ? [0] : [], op === 'wait' ? 'rose' : 'amber'),
        ], '初值 ' + n + ' · A、B 各加 1', '每次读写单独原子化，寄存器 r 为线程私有。'),
        data: {counter, initial: +n, owner, actor, op, regs: [...regs], pc: [...pc]},
      })
    }
    function acquire(i: number) {
      const actor = threads[i]
      if (owner) {
        record(actor + ' 暂时进不去', '信号量为 0，' + actor + ' 在 P 操作处阻塞，尚未读出共享值。持有许可的 ' + owner + ' 可以继续。', actor, 'wait')
      } else {
        owner = actor
        record(actor + ' 取得许可', 'P 操作原子地把信号量从 1 减到 0。' + actor + ' 可以开始整段读、加、写。', actor, 'lock')
      }
    }
    function release(i: number) {
      owner = ''
      record(threads[i] + ' 归还许可', 'V 操作把信号量从 0 加回 1。' +
        (i ? '两段临界区都已完成，计数器为 ' + counter + '。' : '等待的 B 有机会取得许可并读到新的计数值。'), threads[i], 'unlock')
    }
    function advance(i: number) {
      const actor = threads[i]
      const op = ['read', 'add', 'write'][pc[i]++]
      if (op === 'read') {
        regs[i] = counter
        record(actor + ' 读取 ' + counter, '把共享值复制到 ' + actor + ' 的寄存器。以后别的线程改写共享值，不会自动刷新这个副本。', actor, op)
      } else if (op === 'add') {
        regs[i] = regs[i]! + 1
        record(actor + ' 在寄存器中加一', actor + ' 的局部结果变为 ' + regs[i] + '，此刻共享计数器仍为 ' + counter + '。', actor, op)
      } else {
        const previous = counter
        counter = regs[i]!
        const detail = i === 0 ? '另一线程接下来依据自己读到的值做更新。' :
          counter === +n + 2 ? (protectedMode ? '整段更新受保护，两次加一都已计入。' : '这次恰好串行执行，两次加一都已计入。换一种调度再试。') :
            '两个线程都从 ' + n + ' 开始算，第二次写入相同的值，丢了一次更新。'
        record(actor + ' 写回共享计数器', '共享值从 ' + previous + ' 变为 ' + counter + '。' + detail, actor, op)
      }
    }
    record('从同一个计数器出发', '模型中每次读写都单独原子化，并按画面顺序生效。寄存器中的加法与两次访存是三个独立步骤。', '', 'start')
    if (protectedMode) {
      acquire(0)
      advance(0)
      acquire(1)
      advance(0)
      advance(0)
      release(0)
      acquire(1)
      for (let k = 0; k < 3; k++) advance(1)
      release(1)
    } else {
      const order = mode === '交错读写' ? [0, 1, 0, 1, 0, 1] : [0, 0, 0, 1, 1, 1]
      order.forEach(advance)
    }
    return frames
  },
}

const reduction: Demo = {
  title: '把一次求和分给几个核心',
  how: '把 1 至 N 连续分段，每个线程占一核。设每次加法耗时一拍，忽略创建、加锁本身和访存的成本。',
  controls: [select('求和策略', ['分段归并', '逐项加锁']), num('整数个数 N', 12, 4, 16), num('工作线程数', 3, 2, 4, 'p')],
  presets: [
    {label: '均匀三段', params: {mode: '分段归并', n: '12', p: '3'}},
    {label: '分段有余数', params: {mode: '分段归并', n: '10', p: '4'}},
    {label: '争用总和', params: {mode: '逐项加锁', n: '12', p: '3'}},
    {label: '归并开销超过收益', params: {mode: '分段归并', n: '4', p: '4'}},
  ],
  build({mode, n, p}) {
    const frames: Frame[] = []
    const local = mode === '分段归并'
    const ids = range(+p)
    const base = Math.floor(+n / +p)
    const extra = +n % +p
    const start = ids.map(i => i * base + Math.min(i, extra) + 1)
    const size = ids.map(i => base + Number(i < extra))
    const partials = ids.map(() => 0)
    const consumed = ids.map(() => 0)
    let ticks = 0
    let sum = 0
    let merged = 0
    function record(title: string, text: string, active: number[] = [], finished = false) {
      const status = finished
        ? '加速比 ' + (+n / ticks).toFixed(2) + ' 倍 · 效率 ' + (100 * +n / ticks / +p).toFixed(1) + '%'
        : '串行基准 ' + n + ' 拍 · 每核每拍至多加一次'
      frames.push({title, text,
        fig: trace([
          row('线程', ids.map(i => 'T' + i), active, 'blue'),
          row('范围', ids.map(i => start[i] + '–' + (start[i] + size[i] - 1)), [], 'gray'),
          row('已处理', ids.map(i => consumed[i] + '/' + size[i]), active, 'blue'),
          row(local ? '局部和' : '持锁次数', (local ? partials : consumed).map(String), active, 'violet'),
          row('总和', String(sum), !local || merged > 0 ? [0] : [], 'teal'),
        ], '第 ' + ticks + ' 拍 · ' + mode, status),
        data: {ticks, sum, merged, start: [...start], size: [...size], partials: [...partials], consumed: [...consumed]},
      })
    }
    record('分派连续的整数区间', '每个线程先分 ' + base + ' 项，' + (extra ? '前 ' + extra + ' 个线程各多一项。' : '刚好分完。') +
      (local ? '各核算好局部和，再由主线程从 0 开始逐项归并这些结果。' : '每次都在同一把锁内更新总和。'))
    for (let round = 0; round < Math.max(...size); round++) {
      const active = ids.filter(i => consumed[i] < size[i])
      if (local) {
        const addends = active.map(i => start[i] + consumed[i])
        active.forEach((i, k) => {partials[i] += addends[k]; consumed[i]++})
        ticks++
        record('并行累加第 ' + ticks + ' 轮', '本拍有 ' + active.length + ' 个线程工作，分别加上 ' + addends.join('、') + '。' +
          (active.length === ids.length ? '各自写入私有的局部和。' : '较短的分段已算完，需要等最长的一段。'), active)
      } else {
        for (const i of active) {
          const value = start[i] + consumed[i]++
          sum += value
          ticks++
          record('T' + i + ' 独占更新总和', '本拍只有 T' + i + ' 可以加上 ' + value + '，总和变为 ' + sum + '。同一把锁让这些加法依次执行。', [i])
        }
      }
    }
    if (local) {
      for (const i of ids) {
        ticks++
        merged++
        const previous = sum
        sum += partials[i]
        record('归并 T' + i + ' 的结果', '主线程执行 ' + previous + ' + ' + partials[i] + ' = ' + sum + '。本模型的串行归并一共需要 ' + p + ' 拍。', [i])
      }
    }
    record('用同一工作量比较时间', '校验和为 ' + n + ' × ' + (+n + 1) + ' ÷ 2 = ' + sum + '。耗时 ' + ticks + ' 拍，加速比为 ' + n + ' ÷ ' + ticks +
      ' ≈ ' + (+n / ticks).toFixed(2) + '，再除以 ' + p + ' 得到效率。这里的拍数来自模型。', [], true)
    return frames
  },
}

const lockOrder: Demo = {
  title: '两把锁如何形成环路？',
  how: '每个线程都拿到两把锁后才逆序释放。切换申请顺序和调度顺序，观察等待关系是否闭合。',
  controls: [select('取锁与调度', ['逆序交错', '统一顺序', '逆序串行']), select('先运行的线程', ['A', 'B'], 'first')],
  presets: [
    {label: '各占一把', params: {mode: '逆序交错', first: 'A'}},
    {label: '都先取 X', params: {mode: '统一顺序', first: 'B'}},
    {label: 'B 先做完', params: {mode: '逆序串行', first: 'B'}},
  ],
  build({mode, first}) {
    const frames: Frame[] = []
    const owners = ['', '']
    const waiting = ['', '']
    const orders = ['XY', mode === '统一顺序' ? 'XY' : 'YX']
    const pc = [0, 0]
    const done = () => pc.map(i => i === 4)
    const cycle = () => waiting.every((key, i) => key && owners[locks.indexOf(key as 'X' | 'Y')] === threads[1 - i])
    function record(title: string, text: string, actor: string, op: string) {
      const deadlock = cycle()
      const nodes: Node[] = threads.map((id, i) => ({
        id, label: id, shape: 'circle', x: 13, y: 20 + i * 60, active: actor === id, done: done()[i],
        note: done()[i] ? '完成' : waiting[i] ? '等 ' + waiting[i] : orders[i], tone: waiting[i] ? 'rose' : 'blue',
      }))
      const edges: Edge[] = []
      locks.forEach((id, i) => {
        nodes.push({id, label: id, shape: 'rect', x: 85, y: 20 + i * 60, note: owners[i] ? owners[i] + ' 持有' : '空闲', tone: owners[i] ? 'amber' : 'gray'})
        if (owners[i]) edges.push({from: id, to: owners[i], active: deadlock || actor === owners[i]})
        if (waiting[i]) edges.push({from: threads[i], to: waiting[i], active: true, dashed: true})
      })
      frames.push({title, text,
        fig: {kind: 'graph', nodes, edges, caption: '实线指向持有者 · 虚线指向等待的锁',
          footer: deadlock ? '两个线程都在等对方释放，形成死锁。' : '取锁次序  A ' + orders[0] + '  ·  B ' + orders[1]},
        data: {actor, op, owners: [...owners], waiting: [...waiting], orders: [...orders], deadlock, done: done()},
      })
    }
    record('两把锁都空闲', 'A 按 X、Y 的顺序申请，B 按 ' + orders[1].split('').join('、') + ' 的顺序申请。两者都要拿齐两把锁，才能开始释放。', '', 'start')
    let i = first === 'A' ? 0 : 1
    while (!done().every(Boolean) && !cycle()) {
      if (done()[i] || waiting[i]) i = 1 - i
      const actor = threads[i]
      const k = pc[i]
      const key = orders[i][k < 2 ? k : 3 - k] as 'X' | 'Y'
      const slot = locks.indexOf(key)
      if (k < 2 && owners[slot]) {
        waiting[i] = key
        record(actor + ' 等待 ' + key, cycle()
          ? '两条等待边闭合成环。A 等 B 的 Y，B 等 A 的 X。没有线程能到达释放操作，继续调度也无法前进。'
          : key + ' 已由 ' + owners[slot] + ' 持有，' + actor + ' 暂停在申请处。接下来只有 ' + owners[slot] + ' 能推进。', actor, 'wait')
      } else if (k < 2) {
        owners[slot] = actor
        pc[i]++
        record(actor + ' 取得 ' + key, k === 0
          ? actor + ' 拿到第一把锁，还要申请 ' + orders[i][1] + '。等待期间不会主动归还 ' + key + '。'
          : actor + ' 现在持有两把锁，完成临界区后即可逆序释放。', actor, 'lock')
      } else {
        owners[slot] = ''
        pc[i]++
        const wake = waiting[1 - i] === key
        if (wake) waiting[1 - i] = ''
        record(actor + ' 释放 ' + key, done().every(Boolean)
          ? (mode === '统一顺序' ? '两个线程都完成了。统一先取 X，避免了占有 Y 再等 X 的反向依赖。' : '这次两者恰好串行完成。申请次序仍然相反，换成交错执行就可能死锁。')
          : wake ? key + ' 回到空闲状态，等待它的 ' + threads[1 - i] + ' 可以重新竞争这把锁。'
          : actor + (k === 2 ? ' 还持有 ' + orders[i][0] + '。' : ' 已交还两把锁。'), actor, 'unlock')
      }
      if (mode !== '逆序串行') i = 1 - i
    }
    return frames
  },
}

export const demos: Record<string, Demo> = {
  '12.1': processes, '12.2': multiplex, '12.3': lifecycle, '12.4': sharing,
  '12.5': semaphore, '12.6': reduction, '12.7': lockOrder,
}

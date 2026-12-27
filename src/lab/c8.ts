import { num, range, row, select, table, trace, type Demo, type Frame } from './model'

const hex = (n: number) => '0x' + n.toString(16).toUpperCase()

// One instruction at a time. The timer arrives just after the load completes.
const exceptions: Demo = {
  title: '处理完事件，程序从哪里继续？',
  how: '改变事件和代码偏移。假设中断后仍调度原进程，系统调用会正常返回，SIGSEGV 采用默认动作。',
  controls: [select('事件', ['缺页', '系统调用', '时钟中断', '非法访问']), num('相对 0x4000 的偏移（字节）', 16, 0, 255, 'offset')],
  presets: [
    { label: '缺页后重试', params: { mode: '缺页', offset: '16' } },
    { label: '跨过两字节', params: { mode: '系统调用', offset: '31' } },
    { label: '异步中断', params: { mode: '时钟中断', offset: '254' } },
    { label: '无法修复', params: { mode: '非法访问', offset: '32' } },
  ],
  build({ mode, offset }) {
    const call = mode === '系统调用', timer = mode === '时钟中断', bad = mode === '非法访问'
    const pc = 0x4000 + Number(offset), bytes = call ? 2 : 3, next = pc + bytes
    const saved = timer || call ? next : pc
    const insn = call ? 'syscall' : 'mov (%rax), %rcx'
    const entry = call ? '系统调用入口' : timer ? '时钟处理程序' : '缺页处理程序'
    const frames: Frame[] = []
    function show(title: string, text: string, state: string, resume: number | null, userPC: number | null) {
      const active = userPC === pc ? [0] : userPC === next ? [1] : []
      frames.push({ title, text,
        fig: trace([
          row('用户代码', [hex(pc), hex(next)], active),
          row('控制权', state, [0], userPC === null ? 'amber' : 'teal'),
          row('保存地址', resume === null ? '—' : hex(resume), resume === null ? [] : [0], 'violet'),
        ], `${insn} · ${bytes} 字节`, `顺序后继 = ${hex(pc)} + ${bytes} = ${hex(next)}`),
        data: { pc, bytes, next, resume, userPC, state },
      })
    }
    show('定位当前指令', `代码起点为 0x4000，向后数 ${offset} 字节是 ${hex(pc)}。这条指令长 ${bytes} 字节。`, '用户态', null, pc)
    show('保存返回位置', call ? '程序主动执行 syscall。硬件为正常返回保留了下一条指令的地址。'
      : timer ? '加载已经完成，此时收到外部时钟中断。恢复时应继续尚未执行的下一条指令。'
      : '加载未能完成，CPU 触发同步缺页故障，保留正在执行的指令地址，以便内核修复后重试。', '内核态', saved, null)
    show('内核判断原因', call ? 'Linux 在 x86-64 上为 syscall 设置专用入口。内核根据系统调用号选择服务，这里执行 getpid。'
      : timer ? '内核更新计时信息。本次无须切换进程，准备恢复被打断的用户上下文。'
      : bad ? '这个数据地址不属于可读映射，无法满足访问请求。内核准备给当前进程递送 SIGSEGV。'
      : '读取权限合法，只是数据页尚未驻留。内核准备物理页并更新映射，再恢复用户上下文。', entry, saved, null)
    if (bad) {
      show('默认动作终止进程', '虽然保留了故障指令地址，进程仍会因 SIGSEGV 的默认动作而终止，用户代码没有恢复执行。', '进程终止', saved, null)
    } else {
      show(saved === pc ? '重试原指令' : '继续下一条', `恢复用户 PC = ${hex(saved)}。${saved === pc ? '上次失败的加载现在可以重新执行。' : '上一条指令已完成，无须重复执行。'}`, '用户态', saved, saved)
      if (saved === pc) show('这次加载完成', `重试成功后，PC 才按顺序前进 ${bytes} 字节，到达 ${hex(next)}。`, '用户态', saved, next)
    }
    return frames
  },
}

const processes: Demo = {
  title: '把一个核心分给两个进程',
  how: '单核轮转调度，A 先运行。每步 A 对自己的 x 加 1，B 对自己的 x 减 1。切换开销忽略不计。',
  controls: [select('时间片', ['1 步', '2 步', '3 步']), num('A 的总步数', 3, 2, 5, 'a'), num('B 的总步数', 3, 2, 5, 'b')],
  presets: [
    { label: '逐步交替', params: { mode: '1 步', a: '3', b: '3' } },
    { label: 'B 先结束', params: { mode: '2 步', a: '5', b: '2' } },
    { label: 'A 一次完成', params: { mode: '3 步', a: '3', b: '4' } },
  ],
  build({ mode, a, b }) {
    const quantum = parseInt(mode), targets = [Number(a), Number(b)], done = [0, 0]
    const who = ['A', 'B'], history: string[] = [], frames: Frame[] = []
    let cpu = 0, switches = 0
    const finished = (i: number) => done[i] === targets[i]
    function show(title: string, text: string) {
      const value = [10 + done[0], 10 - done[1]]
      const rows = who.map((name, i) => row('进程 ' + name, [
        finished(i) ? '已完成' : cpu === i ? '运行' : '就绪', `x=${value[i]}`, `${done[i]}/${targets[i]}`,
      ], cpu === i ? [0, 1, 2] : [], i ? 'violet' : 'blue'))
      for (let start = 0; start < targets[0] + targets[1]; start += 5) {
        const cells = range(Math.min(5, targets[0] + targets[1] - start)).map(j => history[start + j] ?? '·')
        const mark = history.length - 1 - start
        rows.push(row(`第 ${start + 1} 步起`, cells, mark >= 0 && mark < cells.length ? [mark] : [], 'teal'))
      }
      frames.push({ title, text,
        fig: trace(rows, `单核 · 每片最多 ${quantum} 步`, `已执行 ${history.length} 步 · 进程切换 ${switches} 次`),
        data: { cpu: who[cpu] ?? null, switches, xA: value[0], xB: value[1], history: history.join('') },
      })
    }
    show('两个相同的初值', 'A 和 B 的私有变量 x 都从 10 开始。即使虚拟地址相同，它们也可以映射到不同的存储位置。')
    while (cpu >= 0) {
      for (let i = 0; i < quantum && !finished(cpu); i++) {
        history.push(who[cpu])
        done[cpu]++
        show(`${who[cpu]} 完成第 ${done[cpu]} 步`, `${who[cpu]} 的 x ${cpu ? '减' : '加'} 1，变为 ${10 + (cpu ? -1 : 1) * done[cpu]}。${finished(cpu) ? '它已完成全部工作。' : '另一个进程的 x 保持原值。'}`)
      }
      const other = 1 - cpu
      if (!finished(other)) {
        const previous = cpu
        switches++
        cpu = other
        show(`把核心交给 ${who[cpu]}`, `${who[previous]} ${finished(previous) ? '已完成' : '的时间片已用完，内核保存它的上下文'}。内核切换地址空间和寄存器，${who[cpu]} 从自己的第 ${done[cpu] + 1} 步开始。`)
      } else if (finished(cpu)) cpu = -1
    }
    show('分别读出结果', `A 的 x = 10 + ${a} = ${10 + Number(a)}，B 的 x = 10 − ${b} = ${10 - Number(b)}。改变时间片会影响交错顺序，两个私有结果不受影响。`)
    return frames
  },
}

const reads: Demo = {
  title: 'read 返回后，缓冲区填了多少？',
  how: '从阻塞字节流读取指定长度。每次成功最多取一小段，第一次成功后还可能遇到文件尾或 I/O 错误。',
  controls: [select('读取情境', ['短读', '信号打断', '提前结束', '读取失败']), num('目标字节数', 8, 4, 12), num('每次最多读入（字节）', 3, 1, 3, 'chunk')],
  presets: [
    { label: '三次读满', params: { mode: '短读', n: '8', chunk: '3' } },
    { label: '先被打断', params: { mode: '信号打断', n: '7', chunk: '2' } },
    { label: '只剩两字节', params: { mode: '提前结束', n: '10', chunk: '2' } },
    { label: '中途报错', params: { mode: '读取失败', n: '6', chunk: '3' } },
  ],
  build({ mode, n, chunk }) {
    const target = Number(n), limit = Number(chunk), frames: Frame[] = []
    let used = 0, calls = 0
    function show(title: string, text: string, ret: number | null, err = '', status = '读取中') {
      const fresh = Math.max(0, ret ?? 0)
      frames.push({ title, text, fig: {
        kind: 'memory', title: `读入缓冲区 · 每格 1 字节 · ${used}/${target}`,
        slots: range(target).map(i => ({ label: i < used ? String.fromCharCode(65 + i) : '·', tone: i < used ? 'teal' : 'gray', hot: i < used && i >= used - fresh })),
        side: [
          row('返回值', ret === null ? '—' : String(ret), ret === null ? [] : [0], ret === -1 ? 'rose' : 'blue'),
          row('错误码', err || '无需查看', err ? [0] : [], 'amber'),
          row('尚缺', `${target - used} B`, [0], 'violet'),
        ], footer: `read 调用 ${calls} 次 · ${status}`,
      }, data: { used, calls, ret, err, status, remaining: target - used } })
    }
    show('申请缓冲区', `目标为 ${target} 字节。每次 read 都把尚缺的字节数作为请求长度，本例每次最多返回 ${limit} 字节。`, null)
    while (used < target) {
      calls++
      if (mode === '信号打断' && calls === 1) {
        show('尚未传输就被打断', '本次调用没有自动重启，read 返回 −1 且 errno 为 EINTR。偏移保持不变，继续尝试同一段。', -1, 'EINTR')
      } else if (used > 0 && (mode === '提前结束' || mode === '读取失败')) {
        const eof = mode === '提前结束'
        show(eof ? '读到文件尾' : '发现 I/O 错误', eof ? '请求长度仍大于零，read 却返回 0，表示字节流结束。无须根据 errno 判断。' : 'read 返回 −1，立刻检查 errno 得到 EIO。本例向上层报告错误，保留之前读入的数据。', eof ? 0 : -1, eof ? '' : 'EIO', eof ? '文件尾' : '失败')
        break
      } else {
        const requested = target - used, received = Math.min(requested, limit)
        used += received
        show(`第 ${calls} 次调用读入 ${received} 字节`, `请求 ${requested} 字节，实际返回 ${received}。${received < requested ? '这是成功的短读，下一次从缓冲区偏移 ' + used + ' 处继续。' : '最后一段恰好补足请求。'}`, received)
      }
    }
    const last = frames[frames.length - 1].data!
    const status = used === target ? '读满' : String(last.status)
    show(`结束 · ${status}`, `总计调用 ${calls} 次，得到 ${used} 字节有效数据。${used === target ? '缓冲区已满，停止调用。' : '余下 ' + (target - used) + ' 字节不能当成已读内容。'}`, null, '', status)
    return frames
  },
}

type ProcessState = {
  phase: 'start' | 'fork' | 'wait' | 'exec' | 'exit' | 'reap'
  parent: '运行' | '就绪' | '等待'
  child: '未创建' | '就绪' | '运行' | '僵死' | '已回收'
  image: '—' | 'shell' | 'worker'
  exitCode: number | null
  waitCode: number | null
}

const lifecycle: Demo = {
  title: '从 fork 到 waitpid',
  how: '观察单核上的一次前台命令。可切换父子先后顺序和 execve 结果。加载失败时子进程按本例约定调用 _exit(127)。',
  controls: [select('调度顺序', ['父先等待', '子先退出']), select('execve', ['成功', '失败'], 'exec'), num('worker 退出码', 7, 0, 255, 'code')],
  presets: [
    { label: '父先等待', params: { mode: '父先等待', exec: '成功', code: '7' } },
    { label: '子先退出', params: { mode: '子先退出', exec: '成功', code: '0' } },
    { label: '加载失败', params: { mode: '子先退出', exec: '失败', code: '9' } },
  ],
  build({ mode, exec, code }) {
    const waitFirst = mode === '父先等待', loaded = exec === '成功'
    const state: ProcessState = { phase: 'start', parent: '运行', child: '未创建', image: '—', exitCode: null, waitCode: null }
    const frames: Frame[] = []
    function show(phase: ProcessState['phase'], patch: Partial<ProcessState>, title: string, text: string) {
      Object.assign(state, patch, { phase })
      const { parent, child, image, exitCode, waitCode } = state
      frames.push({ title, text, data: { ...state },
        fig: trace([
          row('父 40', ['shell', parent], [1], 'blue'),
          row('子 41', [image, child], phase === 'exec' ? [0] : [1], child === '僵死' ? 'amber' : 'violet'),
          row('退出码', exitCode === null ? '—' : String(exitCode), phase === 'exit' ? [0] : [], 'teal'),
          row('父读到', waitCode === null ? '—' : String(waitCode), phase === 'reap' ? [0] : [], 'teal'),
        ], '进程映像与状态', waitCode === null ? '父进程尚未收取退出状态' : `waitpid 返回 41 · WEXITSTATUS = ${waitCode}`),
      })
    }
    show('start', {}, '只有一个 shell', '父进程 PID 为 40。它要启动一个前台任务，并在取得子进程的终止状态后再读取下一条命令。')
    show('fork', { parent: waitFirst ? '运行' : '就绪', child: waitFirst ? '就绪' : '运行', image: 'shell' },
      '一次调用，两条控制流', `fork 成功。父进程得到子 PID 41，子进程得到 0。子进程也运行 shell 的代码，此次先调度${waitFirst ? '父' : '子'}进程。`)
    if (waitFirst) show('wait', { parent: '等待', child: '运行' }, '父进程先调用 waitpid', '子进程尚未终止，没有状态可以收取。父进程阻塞，内核把核心交给子进程。')
    show('exec', { image: loaded ? 'worker' : 'shell' }, loaded ? '替换程序映像' : '加载失败，返回原代码',
      loaded ? 'execve 成功，PID 41 保持不变，子进程从 worker 的入口开始执行。原 shell 在调用之后的指令不会再运行。'
        : '本例中找不到可执行文件，execve 返回 −1。子进程仍在 shell 的错误分支，将按约定调用 _exit(127)。')
    const status = loaded ? Number(code) : 127
    show('exit', { child: '僵死', parent: '就绪', image: '—', exitCode: status },
      '子进程终止，状态留下', `子进程以 ${status} 正常退出，内核释放其用户地址空间，保留 PID 和终止状态。${waitFirst ? '等待中的父进程被唤醒。' : '父进程还没有调用 waitpid。'}`)
    if (!waitFirst) show('wait', { parent: '运行' }, '父进程现在才等待', '父进程调用 waitpid(41, &s, 0)。PID 41 的终止状态已经可取，这次不用阻塞。')
    show('reap', { parent: '运行', child: '已回收', waitCode: status }, '父进程回收子进程',
      `waitpid 的返回值是 41。WIFEXITED(s) 为真，WEXITSTATUS(s) 得到 ${status}。内核可以释放子进程的剩余记录。`)
    return frames
  },
}

type SignalPhase = 'start' | 'block' | 'send' | 'unblock' | 'enter' | 'return'

const signals: Demo = {
  title: '同一种信号发了几次，处理了几次？',
  how: '单线程 Linux 进程已为 SIGUSR1 安装处理程序，使用默认的同类信号屏蔽规则。选择发送时机并改变发送次数。',
  controls: [select('发送时机', ['先阻塞', '逐次处理', '处理中再发']), num('SIGUSR1 发送次数', 4, 2, 6)],
  presets: [
    { label: '阻塞期间连发', params: { mode: '先阻塞', n: '4' } },
    { label: '逐次等到返回', params: { mode: '逐次处理', n: '4' } },
    { label: '首次处理时连发', params: { mode: '处理中再发', n: '5' } },
  ],
  build({ mode, n }) {
    const total = Number(n), frames: Frame[] = []
    let sent = 0, pending = false, blocked = false, handling = false, handled = 0, merged = 0
    function show(phase: SignalPhase, title: string, text: string) {
      const bit = (v: boolean) => v ? '1' : '0'
      const deliverable = pending && !blocked
      frames.push({ title, text,
        fig: trace([
          row('发送', range(total).map(i => i < sent ? '↑' : '·'), phase === 'send' ? [sent - 1] : []),
          row('待处理位', bit(pending), pending ? [0] : [], 'violet'),
          row('阻塞位', bit(blocked), blocked ? [0] : [], 'amber'),
          row('执行中', handling ? '处理程序' : '主程序', [0], 'teal'),
        ], `SIGUSR1 · ${deliverable ? '可以递送' : pending ? '等待解除阻塞' : '没有待处理信号'}`,
        `已发送 ${sent} 次 · 进入处理程序 ${handled} 次 · 合并 ${merged} 次`),
        data: { phase, sent, pending, blocked, handling, handled, merged },
      })
    }
    function send() {
      const duplicate = pending
      sent++
      if (duplicate) merged++
      pending = true
      show('send', `第 ${sent} 次发送`, duplicate ? 'SIGUSR1 已有一个实例待处理。同类标准信号再次到达，待处理位仍是 1，没有新增排队项。'
        : blocked ? '待处理位从 0 变为 1。当前屏蔽字阻止递送，已到达的信号留在待处理集合中。'
        : '待处理位从 0 变为 1。阻塞位为 0，内核在下一个递送检查点就能调用处理程序。')
    }
    function enter() {
      pending = false
      handling = blocked = true
      handled++
      show('enter', `第 ${handled} 次进入处理程序`, '内核取走一个待处理的 SIGUSR1，清除相应位。处理程序运行期间，同类信号自动加入阻塞集合。')
    }
    function leave() {
      handling = blocked = false
      show('return', '恢复原来的屏蔽字', pending ? '第一次处理期间又有信号到达。恢复原屏蔽字后，内核可再次递送 SIGUSR1。'
        : sent < total ? '处理程序已经返回，待处理位和阻塞位都为 0。下一次发送会重新置位。'
        : `共发送 ${sent} 次，进入处理程序 ${handled} 次，合并 ${merged} 次。这里统计的是标准信号。`)
    }
    show('start', '安装处理程序', '只观察 SIGUSR1 这一位，起初既未阻塞，也没有待处理的信号。发送者和接收者按选定的顺序运行。')
    if (mode === '先阻塞') {
      blocked = true
      show('block', '主程序阻塞 SIGUSR1', '保存原屏蔽字，再用 SIG_BLOCK 加入 SIGUSR1。此后仍能收到发送请求，内核暂缓调用处理程序。')
      while (sent < total) send()
      blocked = false
      show('unblock', '主程序恢复屏蔽字', '恢复屏蔽字使阻塞位变为 0。内核检查待处理集合与未阻塞集合的交集，决定下一步递送什么。')
      enter()
      leave()
    } else {
      while (sent < total) {
        send()
        enter()
        if (mode === '处理中再发') while (sent < total) send()
        leave()
        if (pending) {
          enter()
          leave()
        }
      }
    }
    return frames
  },
}

const unwind: Demo = {
  title: 'longjmp 跨过了哪些返回点？',
  how: 'main 保存环境，f1 到 fN 逐层调用。每层都在正常返回前记一次账。比较跳转与逐层返回对记账次数的影响。',
  controls: [select('离开方式', ['非本地跳转', '逐层返回']), num('嵌套调用层数', 3, 2, 5, 'depth'), num('传给 longjmp 的值', 0, 0, 9, 'value')],
  presets: [
    { label: '跳回时传零', params: { mode: '非本地跳转', depth: '3', value: '0' } },
    { label: '带错误码跳回', params: { mode: '非本地跳转', depth: '5', value: '4' } },
    { label: '正常退出', params: { mode: '逐层返回', depth: '4', value: '0' } },
  ],
  build({ mode, depth, value }) {
    const count = Number(depth), frames: Frame[] = []
    const stack = ['main']
    let recorded = 0, result: number | null = null
    function show(title: string, text: string, branch?: string) {
      frames.push({ title, text, fig: {
        kind: 'memory', title: '调用栈 · 上方为当前栈顶', vertical: true,
        slots: [...stack].reverse().map((label, i) => ({ label, hot: i === 0, tone: label === 'main' ? 'teal' : 'blue' })),
        side: [
          row('环境', result === null ? '未保存' : 'main', result !== null ? [0] : [], 'teal'),
          row('setjmp', result === null ? '—' : String(result), result === null ? [] : [0], 'violet'),
          row('已记账', `${recorded} 次`, recorded || branch ? [0] : [], 'amber'),
        ], footer: branch ? `${branch} · 完成 ${recorded} 次记账 · 跳过 ${count - recorded} 次`
          : `活动栈帧 ${stack.length} 个 · 只统计 f1 至 f${count} 的记账操作`,
      }, data: { stack: [...stack], result, recorded, branch: branch ?? null } })
    }
    show('在 main 内准备环境', 'main 的调用一直有效。每层函数在正常返回前都会执行一个记账操作，本例用全局计数记录次数。')
    result = 0
    show('首次执行 setjmp', '保存足以恢复此处控制流的执行环境。setjmp 直接返回 0，main 进入正常分支。')
    for (let i = 1; i <= count; i++) {
      const from = stack[stack.length - 1]
      stack.push('f' + i)
      show(`进入 f${i}`, `${from} 调用 f${i}，新增一层栈帧。${i === count ? '已经到达最深层。' : '这层还没有走到返回前的记账语句。'}`)
    }
    if (mode === '非本地跳转') {
      result = Number(value) || 1
      stack.splice(1)
      show('直接跳回 main', `f${count} 调用 longjmp(env, ${value})。${value === '0' ? '参数 0 按规则变成 1，' : ''}先前的 setjmp 这次表现为返回 ${result}。`)
      show('执行恢复分支', `中间 ${count} 层的正常返回路径全部跳过，记账次数为 0。需要释放的资源必须另行处理。`, '恢复分支')
    } else {
      while (stack.length > 1) {
        const from = stack.pop()
        recorded++
        show(`${from} 记账并返回`, `执行一次记账，再回到 ${stack[stack.length - 1]} 的调用点之后。已有 ${recorded} 层正常返回。`)
      }
      show('执行完正常分支', `每层都执行了返回前的语句，共记账 ${recorded} 次。setjmp 只返回过一次，值为 0。`, '正常分支')
    }
    return frames
  },
}

const sampling: Demo = {
  title: '从进程快照读出 CPU 占用',
  how: '把 400 ms 分为四段。单线程进程只有运行和等待 I/O 两种状态。对照每段 CPU 时间的增量与段末前一瞬的状态。',
  controls: [select('运行时机', ['先运行', '先等待', '分两段']), num('总 CPU 时间（ms）', 135, 1, 399, 'ms')],
  presets: [
    { label: '先算后等', params: { mode: '先运行', ms: '135' } },
    { label: '先等后算', params: { mode: '先等待', ms: '135' } },
    { label: '首尾各运行一段', params: { mode: '分两段', ms: '250' } },
  ],
  build({ mode, ms }) {
    const duration = Number(ms)
    const first = mode === '先运行' ? duration : mode === '先等待' ? 0 : Math.floor(duration / 2)
    const last = duration - first
    const frames: Frame[] = [], rows: string[][] = []
    let elapsed = 0, cpu = 0
    function show(title: string, text: string, delta: number, state: string, summary = false) {
      const data = rows.map(r => [...r])
      if (!data.length) data.push(['0', '0', '—', '—', '—'])
      if (summary) data.push(['全程', String(cpu), String(cpu), `${cpu / 4}%`, '—'])
      frames.push({ title, text,
        fig: table(['时刻', '累计', '增量', '%CPU', '状态'], data, data.length - 1,
          'PID 42 · 时间单位 ms · 每 100 ms 采样',
          summary ? `全程占用率 = ${cpu} ms ÷ 400 ms × 100% = ${cpu / 4}%` : 'R 运行或就绪 · S 可中断睡眠 · 按单核计算'),
        data: { elapsed, cpu, delta, state, windowMs: summary ? 400 : Math.min(elapsed, 100), average: elapsed ? 100 * cpu / elapsed : null },
      })
    }
    show('记录计时起点', `监测开始时将累计 CPU 时间的相对值设为 0。进程先运行 ${first} ms，再等待 ${400 - duration} ms，最后运行 ${last} ms。`, 0, '—')
    for (elapsed = 100; elapsed <= 400; elapsed += 100) {
      const previous = cpu
      cpu = Math.min(elapsed, first) + Math.max(0, elapsed - (400 - last))
      const delta = cpu - previous
      const state = elapsed <= first || elapsed > 400 - last ? 'R' : 'S'
      rows.push([String(elapsed), String(cpu), String(delta), `${delta}%`, state])
      show(`第 ${elapsed / 100} 个采样窗口`, `CPU 时间增加 ${cpu} − ${previous} = ${delta} ms，占这 100 ms 的 ${delta}%。窗口结束前一瞬，进程${state === 'S' ? '正在等待 I/O' : '正在运行'}。`, delta, state)
    }
    elapsed = 400
    show('拉长观察窗口', `四段共用 CPU ${cpu} ms，整个窗口的占用率为 ${cpu} ÷ 400 × 100% = ${cpu / 4}%。ps 的一次状态快照无法还原完整的运行历史。`, cpu, '—', true)
    return frames
  },
}

export const demos: Record<string, Demo> = {
  '8.1': exceptions,
  '8.2': processes,
  '8.3': reads,
  '8.4': lifecycle,
  '8.5': signals,
  '8.6': unwind,
  '8.7': sampling,
}

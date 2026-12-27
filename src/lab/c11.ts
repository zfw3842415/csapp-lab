import { ensure, input, num, range, row, select, table, trace } from './model'
import type { Demo, Frame } from './model'

const bytes = (s:string) => new TextEncoder().encode(s).length
const hex = (x:number) => x.toString(16).toUpperCase().padStart(2, '0')
const ipv4Octets = (ip:string) => ip.split('.').map(octet => hex(Number(octet)))
const netPort = (port:number) => [hex(port >> 8), hex(port & 255)]

const transactions:Demo = {
  title:'一次往返能取回几项结果？',
  how:'调整单程时延和每项处理时间。连接已建立，收齐响应后才发下一个请求，忽略排队和报文大小。',
  controls:[select('请求方式', ['逐项请求', '合并请求']), num('项目数', 3, 2, 5), num('单程时延（ms）', 12, 1, 60, 'delay'), num('每项处理（ms）', 4, 1, 20, 'cost')],
  presets:[
    {label:'三次往返', params:{mode:'逐项请求', n:'3', delay:'12', cost:'4'}},
    {label:'同样工作合为一次', params:{mode:'合并请求', n:'3', delay:'12', cost:'4'}},
    {label:'计算耗时更长', params:{mode:'逐项请求', n:'4', delay:'2', cost:'18'}},
  ],
  build:({mode, n, delay, cost}) => {
    const total = +n, perRequest = mode === '逐项请求' ? 1 : total
    const rounds = total / perRequest
    const frames:Frame[] = []
    let now = 0, ready = 0, transit = 0, work = 0
    const draw = (turn:number, event:number, title:string, text:string) => {
      const state = ['发出请求', '收到请求', '发出响应', '收到响应'][event]
      const next = turn * 4
      frames.push({
        title, text, label:state, data:{turn, event, now, ready, transit, work},
        fig:{
          kind:'graph', caption:`第 ${turn + 1} / ${rounds} 次事务 · 已取回 ${ready} / ${total} 项 · 时刻 ${now} ms`,
          nodes:[
            {id:'ask', label:'客户发出', x:20, y:20, note:`${perRequest} 项`, active:event === 0, done:event > 0, jump:next},
            {id:'read', label:'服务端收到', x:80, y:20, active:event === 1, done:event > 1, jump:next+1},
            {id:'reply', label:'服务端发回', x:80, y:77, active:event === 2, done:event > 2, jump:next+2},
            {id:'get', label:'客户收到', x:20, y:77, note:`累计 ${ready} 项`, active:event === 3, jump:next+3},
          ],
          edges:[
            {from:'ask', to:'read', label:`去程 ${delay} ms`, active:event === 1},
            {from:'read', to:'reply', label:`${perRequest} × ${cost} ms`, active:event === 2},
            {from:'reply', to:'get', label:`回程 ${delay} ms`, active:event === 3},
          ],
          footer:`累计用时 · 传输 ${transit} ms + 处理 ${work} ms = ${now} ms`,
        },
      })
    }
    for (const r of range(rounds)) {
      draw(r, 0, `发出第 ${r+1} 个请求`, `客户端还缺 ${total-ready} 项结果，本次请求包含 ${perRequest} 项。服务端在收到请求后依次处理这些项目。`)
      now += +delay
      transit += +delay
      draw(r, 1, '服务端收到请求', `请求在路上用了 ${delay} ms。客户端正在等响应，服务端才开始做本次计算。`)
      work += perRequest * +cost
      now += perRequest * +cost
      draw(r, 2, '计算完成，发回结果', `这次计算用时 ${perRequest} × ${cost} = ${perRequest * +cost} ms。结果已生成，客户端还需要等一个单程。`)
      now += +delay
      transit += +delay
      ready += perRequest
      draw(r, 3, ready === total ? '最后一项到达' : '本次事务完成', ready === total
        ? `${total} 项计算共用 ${work} ms。${rounds} 次往返又花去 ${transit} ms，总计 ${now} ms。合并请求只能减少这里的往返次数。`
        : `客户端在第 ${now} ms 取到结果，随后才能发下一次请求。还剩 ${total-ready} 项。`)
    }
    return frames
  },
}

const routes = ['同一局域网', '经 1 台路由器', '经 2 台路由器']
type NetPhase = 'app'|'tcp'|'ip'|'link'|'router'|'receive'|'deliver'

const networks:Demo = {
  title:'看同一段数据跨过多个局域网',
  how:'每段链路都是以太网。IPv4 与 TCP 均无选项，无地址转换、分片或重传。只累计本次数据帧，含帧校验序列，忽略前导码和帧间隔。',
  controls:[select('路径', routes, 'mode', routes[1]), num('应用数据（B）', 120, 16, 1460, 'bytes')],
  presets:[
    {label:'直接交付', params:{mode:routes[0], bytes:'120'}},
    {label:'跨一台路由器', params:{mode:routes[1], bytes:'120'}},
    {label:'刚好装入 1500 B', params:{mode:routes[2], bytes:'1460'}},
  ],
  build:v => {
    const routers = routes.indexOf(v.mode), payload = +v.bytes
    const tcpBytes = payload + 20, ipBytes = tcpBytes + 20, frameBytes = ipBytes + 18
    const dstIp = routers ? '198.51.100.2' : '192.0.2.2'
    let hop = 0, sent = 0
    const frames:Frame[] = []
    const pair = () => [hop === 0 ? 'A' : `R${hop}右`, hop === routers ? 'B' : `R${hop+1}左`]
    const draw = (phase:NetPhase, title:string, text:string) => {
      const [srcMac, dstMac] = pair(), ttl = 64 - hop
      const tcp = ['TCP 20', `数据 ${payload}`], ip = ['IP 20', ...tcp]
      const parts = phase === 'link' ? ['帧头 14', ...ip, 'FCS 4'] :
        phase === 'app' || phase === 'deliver' ? tcp.slice(1) :
        phase === 'tcp' || phase === 'receive' ? tcp : ip
      frames.push({
        title, text, label:phase === 'link' ? `链路 ${hop+1}` : title,
        data:{routers, payload, tcpBytes, ipBytes, frameBytes, phase, hop, ttl, sent, srcMac, dstMac, dstIp},
        fig:trace([
          row('封装 / B', parts, phase === 'link' ? [0, 4] : [0]),
          row('IP 端点', ['192.0.2.1', '→', dstIp], phase === 'ip' ? [0, 2] : [], 'teal'),
          row('本跳接口', [srcMac, '→', dstMac], phase === 'link' ? [0, 2] : [], 'violet'),
          row('TTL', [phase === 'app' || phase === 'tcp' ? '待封装' : String(ttl)], phase === 'router' ? [0] : [], 'amber'),
        ], 'A 传给 B · 用接口名称代替 MAC 地址', `已累计发送 ${sent} B 数据帧`),
      })
    }
    draw('app', '应用交给 TCP', `A 要向 B 交付 ${payload} B。假设 TCP 连接已经建立，这些数据装进同一个段。`)
    draw('tcp', '先封装 TCP 段', `TCP 首部占 20 B，记录端口、序号等信息。段长为 ${payload} + 20 = ${tcpBytes} B。`)
    draw('ip', '再封装 IPv4 数据报', `IP 首部再占 20 B，数据报共 ${ipBytes} B。目的 IP 始终是 B 的 ${dstIp}，初始 TTL 为 64。`)
    for (hop = 0; hop <= routers; hop++) {
      const [src, dst] = pair()
      if (hop > 0) {
        draw('router', `R${hop} 拆下旧帧头和帧尾`, `路由器按目的 IP 查表，在转发前把 TTL 从 ${65-hop} 减到 ${64-hop}，更新 IPv4 首部校验和。下一跳用 ${src} 接口发出。`)
      }
      sent += frameBytes
      draw('link', `第 ${hop+1} 段链路 · ${src} → ${dst}`, `以太网在 ${ipBytes} B 数据报外加 14 B 帧头和 4 B 校验序列，本帧共 ${frameBytes} B。目的 MAC 对应 ${dst}。`)
    }
    hop = routers
    draw('receive', 'B 接收并拆封', `B 核对帧校验序列和目的地址，IP 层把 ${tcpBytes} B 的段交给 TCP。到达时的 TTL 为 ${64-routers}。`)
    draw('deliver', '应用读到原来的数据', `共经过 ${routers+1} 段链路，累计 ${routers+1} × ${frameBytes} = ${sent} B。TCP 去掉首部，交给应用的仍是 ${payload} B。`)
    return frames
  },
}

const internet:Demo = {
  title:'两条 TCP 连接能否同时存在？',
  how:'本地表给同一域名配置了两个 IPv4 地址。改变第二组端点，在同一网络环境下比较两条 TCP 连接。',
  controls:[select('第二组端点', ['换客户端口', '换服务地址', '原样重复']), num('首个客户端口', 50001, 1024, 65534, 'port')],
  presets:[
    {label:'同一服务的两个客户套接字', params:{mode:'换客户端口', port:'50001'}},
    {label:'跨过字节边界', params:{mode:'换客户端口', port:'4095'}},
    {label:'同名的另一台主机', params:{mode:'换服务地址', port:'50001'}},
    {label:'四项都相同', params:{mode:'原样重复', port:'50001'}},
  ],
  build:({mode, port}) => {
    const hosts = ['192.0.2.20', '192.0.2.21'], client = '198.51.100.8'
    const first = [client, port, hosts[0], '8080']
    const other = [client, String(+port + Number(mode === '换客户端口')), hosts[Number(mode === '换服务地址')], '8080']
    const changed = first.flatMap((value, i) => value === other[i] ? [] : [i])
    const head = ['连接', '客户 IP', '客户端口', '服务 IP', '服务端口']
    const fields = ['客户 IP', '客户端口', '服务 IP', '服务端口']
    const distinct = changed.length > 0
    return [
      {title:'在本地表中查找域名', label:'域名', text:'lab.example 在模拟表里有两条 A 记录，每条记录给出一个 IPv4 地址。建立一条 TCP 连接时要先选定一个地址。', data:{hosts},
        fig:trace([row('域名', 'lab.example', [0]), row('记录 A', hosts, [0,1], 'teal'), row('服务端口', '8080')], '本地解析结果 · 不发出查询')},
      {title:'把点分十进制拆成四个字节', label:'IPv4', text:`先选 ${hosts[0]}。网络字节序把高位字节放在前面，十进制 192 是十六进制 C0，末尾 20 是 14。`,
        fig:trace([row('十进制', hosts[0].split('.'), [0, 3]), row('十六进制', ipv4Octets(hosts[0]), [0, 3], 'teal'), row('候选二', ipv4Octets(hosts[1]), [3], 'violet')], 'IPv4 地址 · 32 位'), data:{octets:ipv4Octets(hosts[0])}},
      {title:'端口按网络字节序存放', label:'端口', text:`将端口 ${port} 写成两个字节，先放高 8 位，再放低 8 位。服务端口 8080 的字节为 1F 90。两个端口都占 16 位。`,
        fig:trace([row('客户端口', netPort(+port), [0, 1]), row('服务端口', netPort(8080), [0, 1], 'teal')], '网络序 · 左高右低 · 十六进制', `${Math.floor(+port/256)} × 256 + ${+port%256} = ${port}`),
        data:{portBytes:netPort(+port)}},
      {title:'记下已建立的连接', label:'连接一', text:'把双方的 IP 地址和端口依次写下。同一台服务器的多个客户端可以共享服务端口。',
        fig:table(head, [['已建立', ...first]], 0, '连接一 · TCP 四元组'), data:{first}},
      {title:'逐项比较第二组端点', label:'比较', text:distinct
        ? `${fields[changed[0]]} 从 ${first[changed[0]]} 变为 ${other[changed[0]]}。两个四元组不同，可以区分这两条连接。`
        : '协议相同，四个字段也完全一样。内核会把它们识别为同一条连接，不能同时表示两条独立连接。',
        fig:table(head, [['已建立', ...first], ['候选', ...other]], undefined, distinct ? '四元组可以区分' : '四元组重合',
          `第二组客户端口 · ${netPort(+other[1]).join(' ')}`, changed.map(i => [1, i+1])),
        data:{first, other, distinct, changed}},
    ]
  },
}

type SocketPhase = 'socket'|'bind'|'listen'|'connect'|'accept'|'echo'|'close'

const sockets:Demo = {
  title:'监听描述符与已连接描述符',
  how:'客户依次完成连接，再由服务端接收。队列足够长，描述符 0、1、2 已占用。假设没有其他文件操作，选择是否同时保留多个已连接套接字。',
  controls:[select('处理方式', ['逐个处理', '同时保留']), num('客户数', 2, 2, 4)],
  presets:[
    {label:'复用同一编号', params:{mode:'逐个处理', n:'2'}},
    {label:'三个客户同时保留', params:{mode:'同时保留', n:'3'}},
    {label:'四个客户依次服务', params:{mode:'逐个处理', n:'4'}},
  ],
  build:({mode, n:count}) => {
    const n = +count, port = 8080, socket = 3
    const clients = range(n).map(i => i+1)
    const pending:number[] = [], closed:number[] = [], open:{client:number, fd:number}[] = []
    const frames:Frame[] = []
    const draw = (phase:SocketPhase, current:number, title:string, text:string) => {
      const state = phase === 'socket' ? '未绑定' : phase === 'bind' ? '已绑定' : '监听中'
      const data = clients.map(client => {
        const fd = open.find(c => c.client === client)?.fd
        const status = fd != null ? (phase === 'echo' && current === client ? '回送' : '已接收') :
          closed.includes(client) ? '已关闭' : pending.includes(client) ? '排队' : '待连接'
        return [`C${client}`, String(50000+client), status, fd != null ? String(fd) : '—']
      })
      frames.push({
        title, text, label:current ? `C${current} · ${phase}` : phase,
        data:{phase, socket, port, n, current, pending:[...pending], open:[...open], closed:[...closed]},
        fig:table(['客户', '源端口', '状态', '服务端 fd'], data, current ? current-1 : undefined,
          `服务端 fd 3 · ${state}${phase === 'socket' ? '' : ' · 端口 8080'}`,
          `待接收 ${pending.length} · 已接收且仍打开 ${open.length} · 已关闭 ${closed.length}`),
      })
    }
    draw('socket', 0, '创建 TCP 套接字', '服务端调用 socket，取得最低的可用描述符 3。此时还没有绑定本地服务地址。')
    draw('bind', 0, '绑定服务地址', 'bind 将描述符 3 对应的套接字绑定到本地服务端口 8080。端口属于网络端点，描述符只在当前进程中有意义。')
    draw('listen', 0, '开始监听', 'listen 让套接字进入被动监听状态。客户可以发起连接，服务端稍后通过 accept 取出已完成的连接。')
    for (const client of clients) {
      pending.push(client)
      draw('connect', client, `C${client} 完成连接`, `客户端从端口 ${50000+client} 连接到服务端口 8080。此时内核里有 ${pending.length} 条连接等待 accept，服务端进程还没有拿到它们的描述符。`)
    }
    const accept = () => {
      const client = pending.shift()!
      let fd = socket + 1
      while (open.some(c => c.fd === fd)) fd++
      open.push({client, fd})
      draw('accept', client, `accept 为 C${client} 返回 fd ${fd}`, `从队首取出 C${client} 的连接。最低空闲编号是 ${fd}，监听描述符 3 仍保持开放。队列还剩 ${pending.length} 条。`)
    }
    const serve = () => {
      const {client, fd} = open[0]
      draw('echo', client, `通过 fd ${fd} 回送一行`, `C${client} 发来 ASCII 文本“C${client}”和一个换行符。服务端从 fd ${fd} 读到 3 B，再向同一描述符写回这 3 B。`)
      closed.push(client)
      open.shift()
      draw('close', client, `释放 fd ${fd}`, `C${client} 发完数据并关闭发送方向，服务端读到 EOF 后关闭 fd ${fd}。这个编号可再次分配，fd 3 继续等待其他连接。`)
    }
    while (pending.length) {
      accept()
      if (mode === '逐个处理') serve()
    }
    while (open.length) serve()
    return frames
  },
}

const web:Demo = {
  title:'HTTP 响应到底发了多少字节？',
  how:'在本地模拟 HTTP/1.1 文本响应。用 GET 或 HEAD 请求同一份内容，观察首部声明与实际正文长度。正文按 UTF-8 编码，不另加换行。',
  controls:[
    select('方法', ['GET', 'HEAD']),
    select('资源', ['/note.txt', '/missing.txt'], 'path'),
    input('note.txt 的内容', '你好，Web!', '最多 20 个 UTF-16 码元。缺失资源使用固定错误正文。', 'source', 20),
  ],
  presets:[
    {label:'中英混排', params:{mode:'GET', path:'/note.txt', source:'你好，Web!'}},
    {label:'只要首部', params:{mode:'HEAD', path:'/note.txt', source:'你好，Web!'}},
    {label:'空文件', params:{mode:'GET', path:'/note.txt', source:''}},
    {label:'资源不存在', params:{mode:'GET', path:'/missing.txt', source:'OK'}},
  ],
  build:({mode, path, source}) => {
    ensure(source.length <= 20, '请将正文缩短到 20 个 UTF-16 码元以内。')
    const found = path === '/note.txt', content = found ? source : 'Not Found'
    const status = found ? '200 OK' : '404 Not Found'
    const length = bytes(content), actual = mode === 'HEAD' ? 0 : length
    const request = [`${mode} ${path} HTTP/1.1`, 'Host: lab.example', 'Connection: close']
    const headers = [`HTTP/1.1 ${status}`, 'Content-Type: text/plain; charset=utf-8', `Content-Length: ${length}`, 'Connection: close']
    const wire = (lines:string[]) => lines.join('\r\n') + '\r\n\r\n'
    const headerBytes = bytes(wire(headers)), requestBytes = bytes(wire(request))
    const packet = (lines:string[], caption:string, footer:string) => table(
      ['报文行', '字节数（含 CRLF）'],
      [...lines.map(line => [line, String(bytes(line)+2)]), ['空行', '2']], lines.length, caption, footer)
    return [
      {title:'写下请求行', label:'请求行', text:`客户端用 ${mode} 请求 ${path}，请求行按方法、目标和 HTTP 版本排列。这里没有请求正文。`,
        fig:trace([row('方法', mode, [0]), row('资源', path, [0], 'teal'), row('版本', 'HTTP/1.1')], '客户端 · 本地构造报文'), data:{mode, path}},
      {title:'用空行结束请求首部', label:'请求首部', text:`每一行末尾的 CRLF 占 2 B。最后还有一个只含 CRLF 的空行。算上请求行，客户端共写出 ${requestBytes} B。`,
        fig:packet(request, '客户端 → 服务端', `请求合计 ${requestBytes} B`), data:{request:wire(request), requestBytes}},
      {title:found ? '选中本地文本' : '生成错误页', label:'资源', text:found
        ? `服务器找到了 note.txt。按 Unicode 码点数有 ${[...content].length} 个，编码成 UTF-8 则占 ${length} B。长度字段以字节为单位。`
        : '资源表中没有该路径。服务端返回 404，本例将错误说明 Not Found 编码为 9 B 文本。',
        fig:trace([row('状态', status, [0]), row('内容', content || '（空文件）', [0], 'teal'), row('UTF-8', `${length} B`, [0], 'violet')], '服务端 · 如果用 GET 将发送的内容'), data:{status, content, length}},
      {title:'生成响应状态行和首部', label:'响应首部', text:`状态行、各首部行和末尾空行共 ${headerBytes} B。此处 Content-Length 填 ${length}，指明对同一请求使用 GET 时的正文字节数。`,
        fig:packet(headers, '服务端 → 客户端 · 正文之前', `状态行和首部共 ${headerBytes} B`), data:{headerBytes, headers:wire(headers), length}},
      {title:mode === 'HEAD' ? '空行之后结束响应' : '计算响应总长度', label:'收尾', text:mode === 'HEAD'
        ? `HEAD 响应没有正文，即使声明的长度为 ${length}。本例响应只发了 ${headerBytes} B。`
        : `GET 实际发出 ${actual} B 正文，响应合计 ${headerBytes} + ${actual} = ${headerBytes+actual} B。这里未计入请求和底层协议开销。`,
        fig:table(['响应部分', '实际发送'], [['状态行及首部', `${headerBytes} B`], ['正文', `${actual} B`], ['合计', `${headerBytes+actual} B`]], 1,
          `${mode} · ${status}`, `Content-Length: ${length}`),
        data:{status, length, actual, headerBytes, total:headerBytes+actual, body:mode === 'HEAD' ? '' : content}},
    ]
  },
}

// Closed set of imaginary resources. No user-controlled path, file access or executable.
const tinyFiles:Record<string,{read:boolean, execute:boolean, contents:string}> = {
  './home.html':{read:true, execute:false, contents:'<p>Hi</p>'},
  './private.txt':{read:false, execute:false, contents:''},
  './cgi-bin/sum':{read:false, execute:true, contents:''},
}
const targets = ['/', '/cgi-bin/sum?8&9', '/cgi-bin/sum?120&30', '/missing.txt', '/private.txt']
const tiny:Demo = {
  title:'沿着 TINY 的分支处理一次请求',
  how:'切换请求方法和内存中的虚构资源。观察 GET 的资源分类、权限检查与响应者。模型只演示控制流，不执行程序或读取磁盘。',
  controls:[select('请求方法', ['GET', 'POST']), select('请求目标', targets, 'uri')],
  presets:[
    {label:'首页文件', params:{mode:'GET', uri:targets[0]}},
    {label:'CGI 求和', params:{mode:'GET', uri:targets[1]}},
    {label:'无读权限', params:{mode:'GET', uri:targets[4]}},
    {label:'方法检查在先', params:{mode:'POST', uri:targets[3]}},
  ],
  build:({mode, uri}) => {
    ensure(targets.includes(uri), '请选择内置的资源。')
    const frames:Frame[] = [], log:string[][] = []
    const draw = (label:string, value:string, title:string, text:string, data:Record<string,unknown> = {}) => {
      log.push([label, value])
      frames.push({title, text, label, data,
        fig:table(['处理阶段', '本次结果'], [...log], log.length-1, `${mode} ${uri} HTTP/1.0`, 'TINY · 单进程依次处理请求，动态内容由子进程生成')})
    }
    draw('接收', 'fd 4', '主循环接收客户', '假设 fd 3 用于监听，accept 返回 fd 4。主循环把这个已连接描述符交给请求处理函数。')
    draw('请求行', mode, '先识别请求方法', `读取第一行，得到方法 ${mode}、目标 ${uri} 和版本 HTTP/1.0。这个教学服务器只实现了 GET。`)
    const finish = (status:number, why:string, payload?:string, owner = '主进程') => {
      const length = payload === undefined ? undefined : bytes(payload)
      draw('响应', `${status} · ${owner}写正文`, owner === '子进程' ? 'CGI 写出内容首部与正文' : `发出 ${status} 响应`, why, {status, owner, length, payload})
      draw('收尾', '关闭 fd 4', '回到接收循环', `${owner === '子进程' ? '父进程等子进程退出并回收它。' : ''}主进程关闭 fd 4，保留监听描述符 3，再接收下一位客户。上一次响应状态码为 ${status}。`, {status, owner, length, payload, listening:true})
      return frames
    }
    if (mode !== 'GET') return finish(501, '方法检查直接返回 501。即使目标文件不存在，也不会进入本次资源查找。')
    const dynamic = uri.includes('cgi-bin')
    const [path, query] = uri.split('?')
    const file = path === '/' ? './home.html' : '.'+path
    draw('资源映射', file, dynamic ? '分开程序路径与参数' : '查找静态资源',
      dynamic ? `读完请求首部，把问号前的路径映射到 ${file}，问号后的 ${query} 留作查询字符串。`
        : `读完请求首部。${path === '/' ? '根目录请求补上默认文件名 home.html。' : ''}本次在模拟文件表中查找 ${file}。`, {file, dynamic, query})
    const entry = tinyFiles[file]
    if (!entry) return finish(404, '模拟文件表中没有该项，无法取得资源元数据，直接返回 404。')
    const allowed = dynamic ? entry.execute : entry.read
    draw('权限检查', `${dynamic ? '执行' : '读取'} · ${allowed ? '允许' : '拒绝'}`, '检查资源类型与权限',
      `内置文件都是普通文件。TINY 对${dynamic ? '动态程序检查所有者执行位' : '静态内容检查所有者读位'}，此处该位${allowed ? '已设置' : '未设置'}。`, {allowed, dynamic})
    if (!allowed) return finish(403, '资源存在，但教学服务器的权限检查没有通过。本次由主进程发出 403 错误响应。')
    if (!dynamic) {
      const size = bytes(entry.contents)
      draw('静态路径', `${size} B`, '准备静态响应', `文件内容是 ${entry.contents}，共 ${size} B。主进程根据扩展名选择 text/html，根据文件大小填写 Content-Length。`)
      return finish(200, `在原书模型中，主进程映射该文件，将 ${size} B 正文写到 fd 4，再解除映射。`, entry.contents)
    }
    const numbers = query.split('&').map(Number)
    const sum = numbers.reduce((a, b) => a+b, 0)
    draw('CGI 参数', query, '把连接交给 CGI 子进程', `父进程先发 200 状态行，再创建子进程。子进程把 QUERY_STRING 设为 ${query}，并把标准输出重定向到 fd 4。`, {query})
    const body = String(sum)
    return finish(200, `CGI 计算 ${numbers.join(' + ')} = ${sum}，写出内容首部、空行和 ${bytes(body)} B 的纯数字正文。状态行已由父进程发送。`, body, '子进程')
  },
}

export const demos:Record<string, Demo> = {
  '11.1':transactions,
  '11.2':networks,
  '11.3':internet,
  '11.4':sockets,
  '11.5':web,
  '11.6':tiny,
}

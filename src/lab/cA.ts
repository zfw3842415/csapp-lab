import {type Demo, type Frame, step, trace, row, select, num} from './model'

const channels: Demo={
  title:'同一次失败，去哪里取错误码？',
  how:'刻意保留上次的 errno。比较 Unix 系统调用、线程接口和地址查询在成功与失败时的返回方式。',
  controls:[select('接口',['文件','线程','解析']),select('调用结果',['失败','成功'],'state'),select('上次的 errno',['ENOENT','EBADF','0'],'prior')],
  presets:[
    {label:'旧值还在',params:{mode:'文件',state:'成功',prior:'EBADF'}},
    {label:'线程资源紧张',params:{mode:'线程',state:'失败',prior:'ENOENT'}},
    {label:'解析失败',params:{mode:'解析',state:'失败',prior:'0'}}
  ],
  build({mode,state,prior}){
    const file=mode==='文件',gai=mode==='解析',fail=state==='失败'
    const call=file?'open':gai?'getaddrinfo':'pthread_create'
    const err=file?'EACCES':gai?'EAI_NONAME':'EAGAIN'
    const out=fail?(file?'−1':err):(file?'3':'0')
    const slot=fail&&file?err:prior
    const ok=file?'描述符为 3':gai?'得到地址链表':'新线程已创建'
    const rule=file?'rc == −1':'rc ≠ 0'
    const action=fail?(gai?'gai_strerror':'strerror'):ok
    const steps=[
      ['保留上次的值','准备调用 '+call+'。设 errno 的初值为 '+prior+'。先判断本次调用约定，再决定它是否有用。'],
      ['读取返回值',call+' 返回 '+out+'。'+(file?'文件描述符只在成功时有效。':'这个接口使用零表示成功，非零结果直接表达错误。')],
      ['检查失败条件','条件 '+rule+' '+(fail?'成立。'+(file?'立即保存 errno。':'记录返回码，不取旧的 errno。'):'不成立。成功时即使 errno 仍有旧值也不应报告失败。')],
      [fail?'解释错误':'取出结果',fail?'将 '+err+' 传给 '+action+'，本次失败的原因是'+(file?'访问权限不足。':gai?'指定的名称或服务不存在。':'暂时没有足够的资源创建线程。'):ok+'。后续代码要履行这个接口约定的清理责任。']
    ]
    return steps.map(([title,text],i)=>step(title,text,trace([
      row('调用',call,i===0?[0]:[]),
      row('返回值',i?out:'待定',i===1||i===2&&!file?[0]:[],fail?'amber':'teal'),
      row('errno',i?slot:prior,i===2&&file&&fail?[0]:[],'amber'),
      row('判断',i>=2?rule:'—',i===2?[0]:[]),
      row('处理',i===3?action:'—',i===3?[0]:[],fail?'amber':'teal')
    ],'调用前后',i===3&&fail?action+'('+err+')':undefined),title))
  }
}
const retry:Demo={
  title:'一次读取需要几次调用？',
  how:'正数请求量，普通阻塞文件。只在 read 返回 −1 且 errno 等于 EINTR 时重试。',
  controls:[select('最终结果',['短计数','读满','文件末尾','失败']),num('中断次数',2,0,4,'interrupts'),num('请求字节数',8,4,32,'want')],
  presets:[
    {label:'中断后得到 3 字节',params:{mode:'短计数',interrupts:'2',want:'8'}},
    {label:'立即到达末尾',params:{mode:'文件末尾',interrupts:'0',want:'16'}},
    {label:'不可重试',params:{mode:'失败',interrupts:'1',want:'8'}}
  ],
  build({mode,interrupts,want}){
    const n=+interrupts,count=+want
    const result=mode==='短计数'?3:mode==='读满'?count:mode==='文件末尾'?0:-1
    const frames:Frame[]=[],path:string[]=[]
    const add=(title:string,text:string,last=false)=>{
      frames.push(step(title,text,trace([
        row('请求',[count+' B'],!path.length?[0]:[]),
        row('read',path.length?[...path]:['待调用'],path.length&&!last?[path.length-1]:[],'amber'),
        row('交付',[(last?Math.max(0,result):0)+' B'],last?[0]:[],'teal'),
        row('返回',last?String(result):'等待',last?[0]:[],result>=0?'blue':'rose')
      ],'read_once',path.length?'实际调用 '+path.length+' 次':'只重试 EINTR'),title))
    }
    add('进入包装器','准备读取 '+count+' 字节。约定仅在未取得数据且被信号打断时重试。')
    for(let k=0;k<n;k++){
      path.push('EINTR')
      add('第 '+(k+1)+' 次被打断','返回 −1 且 errno 为 EINTR。这次没有交付数据，仍从原来的缓冲区起点请求 '+count+' 字节。')
    }
    path.push(result<0?'EIO':String(result))
    add('检查本次结果',result<0?'返回 −1 且 errno 为 EIO。继续尝试需要另行制定恢复策略。':result===0?'正数长度的 read 返回零，普通文件已没有剩余数据。':'读取成功，这一次实际取得 '+result+' 字节。'+(result<count?'短计数也属于成功。':'已达到请求长度。'))
    add('退出包装器','共调用 '+path.length+' 次，向调用者返回 '+result+'。'+(result<0?'保留 errno 给调用者。':result>0&&result<count?'要想读满，调用者还需处理剩下的 '+(count-result)+' 字节。':'本次操作结束。'),true)
    return frames
  }
}
export const demos:Record<string,Demo>={'A.1':channels,'A.2':retry}

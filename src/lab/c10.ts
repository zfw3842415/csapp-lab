import { num, range, row, select, table, trace, type Demo, type Figure, type Frame } from './model'

const show = (s:string) => s.replaceAll('\n','↵').replaceAll('\0','\\0')
const cells = (s:string) => s ? Array.from(s,show) : ['∅']
const span = (start:number,length:number) => range(length).map(i=>start+i)
const frame = (title:string,text:string,fig:Figure,data:Record<string,unknown>):Frame => ({title,text,fig,data})

const unixIO:Demo = {
  title:'下一次 read 从哪一字节开始？',
  how:'选择第一次读取的长度，再决定是否移动普通文件的偏移量。每个字母占 1 字节。',
  controls:[select('再次读取前',['顺序读','回到开头','跳到末尾']),num('首次读取字节数',2,1,4)],
  presets:[
    {label:'只剩一个字节',params:{mode:'顺序读',n:'4'}},
    {label:'读三字节再回头',params:{mode:'回到开头',n:'3'}},
    {label:'定位到 EOF',params:{mode:'跳到末尾',n:'1'}},
  ],
  build({mode,n}){
    const source='ORBIT', frames:Frame[]=[]
    let pos=0, result=''
    function snap(title:string,text:string,closed=false){
      frames.push(frame(title,text,trace([
        row('位置',['0','1','2','3','4','5'],closed?[]:[pos]),
        row('文件',[...source,'EOF'],closed?[]:[pos],'teal'),
        row('上次读出',cells(result),range(result.length),'violet'),
        row('描述符',closed?'已关闭':'fd 3',[],'gray'),
      ],closed?'文件内容仍在':'高亮处是下一次读取的起点',closed?'已释放描述符':`偏移量 ${pos} B · 文件大小 ${source.length} B`),
      {pos:closed?null:pos,result,closed}))
    }
    function read(count:number){
      const start=pos
      result=source.slice(pos,pos+count)
      pos+=result.length
      snap(`read 请求 ${count} 字节`,result
        ? `从偏移 ${start} 读到 ${result}，返回 ${result.length}。偏移量只增加实际读到的字节数。`
        : '当前位置已在文件末尾。这次请求长度大于零，read 返回 0，偏移量保持不变。')
    }
    snap('打开普通文件','文件里只有 ORBIT 五个字节。假设进程仅占用三个标准描述符，open 返回 3，初始偏移为 0。')
    read(+n)
    if(mode==='顺序读') snap('沿用当前位置',`省略 lseek。下一次 read 将从偏移 ${pos} 继续。`)
    else{
      pos=mode==='回到开头'?0:source.length
      snap('显式定位',`lseek(3, 0, ${pos?'SEEK_END':'SEEK_SET'}) 将偏移改为 ${pos}，没有复制任何字节。`)
    }
    read(2)
    snap('关闭描述符','close(3) 移除这个引用。已复制到用户缓冲区的字节仍然有效。',true)
    return frames
  },
}

const paths:Demo={
  title:'沿目录项查找路径',
  how:'在没有符号链接的示例目录树里逐段查找。分别改变路径与进程的工作目录。',
  controls:[select('路径',['src/a.c','../wu/src','/dev/tty','./lost']),select('工作目录',['/home/li','/home/wu','/'],'cwd')],
  presets:[
    {label:'访问同级目录',params:{mode:'../wu/src',cwd:'/home/li'}},
    {label:'从根目录查设备',params:{mode:'/dev/tty',cwd:'/home/wu'}},
    {label:'找不到名称',params:{mode:'./lost',cwd:'/home/li'}},
  ],
  build({mode,cwd}){
    const entries:Record<string,string>={
      '/':'目录','/home':'目录','/home/li':'目录','/home/wu':'目录','/dev':'目录',
      '/home/li/src':'目录','/home/wu/src':'目录','/dev/tty':'字符设备',
      '/home/li/src/a.c':'普通文件','/home/wu/src/a.c':'普通文件',
    }
    const parts=mode.split('/').filter(Boolean), absolute=mode.startsWith('/'), frames:Frame[]=[]
    let current='', tried='', index=-1
    function snap(title:string,text:string){
      const names=Object.keys(entries).filter(p=>p!=='/' && (p.slice(0,p.lastIndexOf('/'))||'/')===current)
        .map(p=>p.split('/').at(-1)!)
      frames.push(frame(title,text,trace([
        row('工作目录',cwd,[],'gray'),
        row('路径分量',parts,index<0?[]:[index],'blue'),
        row('当前对象',current||'待选择',current?[0]:[],'teal'),
        row('子项',names.length?names:['—'],[],'violet'),
      ],`查找 ${mode}`,tried?`找不到 ${tried}`:(entries[current]||'先确定起点')),
      {current,kind:entries[current]??'',tried,index}))
    }
    snap('拆开路径',`进程当前位于 ${cwd}。先观察路径的首字符，再依次解析 ${parts.length} 个分量。`)
    current=absolute?'/':cwd
    snap('确定查找起点',absolute?'开头的斜杠指定根目录，工作目录在这次查找中不起作用。':`相对路径从工作目录 ${cwd} 出发。`)
    for(const [i,part] of parts.entries()){
      index=i
      const next=part==='.'?current:part==='..'?(current.slice(0,current.lastIndexOf('/'))||'/'):(current==='/'?'':current)+'/'+part
      if(!entries[next]){
        tried=next
        snap('没有匹配的目录项',`${current} 下没有名为 ${part} 的目录项。剩余分量无法继续解析。`)
        break
      }
      current=next
      snap(`处理 ${part}`,part==='.'?'点号指向当前目录，位置保持不变。':part==='..'
        ? `沿上级目录项到达 ${current}。根目录的上级仍是根目录。`
        : `找到 ${part}，它在示例中对应${entries[current]} ${current}。`)
    }
    snap(tried?'返回 ENOENT':'确定最终对象',tried?'这条路径在给定的树里不存在。查找失败不会自动创建目录项。':`${mode} 指向${entries[current]} ${current}。整个查找没有更改工作目录。`)
    return frames
  },
}

const creation:Demo={
  title:'新文件会得到哪个编号和哪些权限？',
  how:'假设文件尚不存在，父目录没有默认 ACL。按八进制设置创建模式和 umask。',
  controls:[select('先释放',['关闭 1','关闭 3','保留全部']),select('请求权限',['0666','0777','0600'],'bits'),select('umask',['0022','0027','0077','0000'],'mask')],
  presets:[
    {label:'复用标准输出编号',params:{mode:'关闭 1',bits:'0666',mask:'0027'}},
    {label:'仅限所有者',params:{mode:'保留全部',bits:'0777',mask:'0077'}},
    {label:'不增加权限',params:{mode:'关闭 3',bits:'0600',mask:'0000'}},
  ],
  build({mode,bits,mask}){
    const slots=['输入','输出','错误','旧文件','空'], frames:Frame[]=[]
    const released=mode==='关闭 1'?1:mode==='关闭 3'?3:-1
    const digits=(x:number)=>x.toString(8).padStart(4,'0')
    const allowed=0o777 & ~parseInt(mask,8), final=allowed & parseInt(bits,8)
    function snap(title:string,text:string,hot=-1,created=false){
      const mark=hot<0?[]:[hot]
      frames.push(frame(title,text,trace([
        row('编号',range(slots.length).map(String),mark),
        row('用途',[...slots],mark,'teal'),
        row('请求与掩码',[bits,mask],[],'gray'),
        row('实际权限',created?digits(final):'待创建',created?[0]:[],'violet'),
      ],'描述符表 · 从编号 0 开始找空位','三个低位八进制数字分别表示所有者、组、其他人'),
      {slots:[...slots],hot,permissions:created?digits(final):null}))
    }
    snap('查看描述符表','编号 0 至 3 已占用。编号属于进程，数值可以在关闭后重复使用。')
    if(released>=0) slots[released]='空'
    snap(released<0?'保留现有引用':`close(${released})`,released<0?'不关闭任何描述符，原来的四项都要保留。':`移除编号 ${released} 的引用，留下一个可复用的空位。`,released)
    const fd=slots.indexOf('空')
    snap('寻找最低空位',`open 使用 O_CREAT | O_WRONLY。当前可用的最小编号为 ${fd}。`,fd)
    slots[fd]='新文件'
    snap('计算新文件权限',`umask 清除对应位，留下 ${digits(allowed)}。将它与 ${bits} 按位相与得到 ${digits(final)}，open 成功返回 ${fd}。`,fd,true)
    slots[fd]='空'
    snap('关闭新文件',`close(${fd}) 释放编号，文件和创建时确定的 ${digits(final)} 权限仍然存在。`,fd,true)
    return frames
  },
}

const counts:Demo={
  title:'短计数后从哪里继续？',
  how:'假设没有出错，每次系统调用最多传输指定字节数。读端只有 ABCDE，写端有足量输入。',
  controls:[select('方向',['read','write']),num('目标字节数',5,1,6),num('单次传输上限',2,1,4,'cap')],
  presets:[
    {label:'提前遇到 EOF',params:{mode:'read',n:'6',cap:'3'}},
    {label:'一次写不完',params:{mode:'write',n:'5',cap:'2'}},
    {label:'恰好读满',params:{mode:'read',n:'4',cap:'4'}},
  ],
  build({mode,n,cap}){
    const reading=mode==='read', source=reading?'ABCDE':'ABCDEF'.slice(0,+n), frames:Frame[]=[]
    let done=0, rc:number|null=null, calls=0
    function snap(title:string,text:string){
      const part=rc??0
      frames.push(frame(title,text,trace([
        row(reading?'文件':'用户区',cells(source),span(done-part,part)),
        row(reading?'用户区':'已写入',range(+n).map(i=>i<done?source[i]:'·'),span(done-part,part),'teal'),
        row('实际返回',rc===null?'—':String(rc),rc===null?[]:[0],'amber'),
        row('还需传输',String(+n-done),[0],'violet'),
      ],`目标 ${n} B · 单次最多 ${cap} B`,`已完成 ${done} B · 调用 ${calls} 次`),
      {done,rc,calls,left:+n-done,result:source.slice(0,done)}))
    }
    snap('分清请求与返回',`目标是${reading?'读出':'写入'} ${n} 字节。模型限制单次最多传输 ${cap} 字节。`)
    snap('准备缓冲区',reading?'文件中只有 5 字节。每次把读到的内容接在用户缓冲区已有数据之后。':'从用户区的第一个字节开始写。发生短写后，下一次只提交尚未写出的尾部。')
    while(done<+n){
      const request=+n-done
      rc=Math.min(request,+cap,source.length-done)
      calls++
      done+=rc
      snap(`${mode} 请求 ${request}，返回 ${rc}`,rc
        ? `本次传输 ${source.slice(done-rc,done)}，指针前进 ${rc} 字节。还差 ${+n-done} 字节。`
        : '请求长度大于零，但已到文件尾。保留之前读到的内容，结束循环。')
      if(!rc) break
    }
    snap(done===+n?'达到目标':'到达文件末尾',`实际完成 ${done} 字节，共调用 ${calls} 次 ${mode}。${done===+n?'已无剩余请求。':'返回 0 的那次没有复制数据。'}`)
    return frames
  },
}

const rio:Demo={
  title:'跟踪 RIO 的重试、预读和返回值',
  how:'↵ 占 1 字节。输入流为 AB↵CD，定长写的源为 ABCDEF。按行读取时 n 是容器总长度 maxlen。',
  controls:[select('调用',['按行读','定长读','定长写']),num('n 或 maxlen',6,2,6),num('单次传输上限',4,1,5,'cap'),select('中断',['首轮 EINTR','无中断'],'interrupt')],
  presets:[
    {label:'留下下一行开头',params:{mode:'按行读',n:'6',cap:'5',interrupt:'无中断'}},
    {label:'换行前已满',params:{mode:'按行读',n:'3',cap:'4',interrupt:'无中断'}},
    {label:'提前到达 EOF',params:{mode:'定长读',n:'6',cap:'2',interrupt:'首轮 EINTR'}},
    {label:'分次完成写入',params:{mode:'定长写',n:'5',cap:'2',interrupt:'首轮 EINTR'}},
  ],
  build({mode,n,cap,interrupt}){
    const line=mode==='按行读', write=mode==='定长写', name=line?'rio_readlineb':write?'rio_writen':'rio_readn'
    const source=write?'ABCDEF'.slice(0,+n):'AB\nCD', limit=+n-Number(line), frames:Frame[]=[]
    let pos=0, pending='', delivered='', calls=0
    function snap(title:string,text:string,returned=false){
      const target=delivered+(returned && line?'\0':'')
      frames.push(frame(title,text,trace([
        row(write?'待写':'未读',cells(source.slice(pos)),pos<source.length?[0]:[]),
        row('RIO 缓冲',line?cells(pending):'未使用',pending?[0]:[],'amber'),
        row(write?'写出':'交给应用',cells(target),target?[target.length-1]:[],'teal'),
        row('累计字节',String(delivered.length),[0],'violet'),
      ],`${name} · ${line?'maxlen':'n'} = ${n}`,`底层${write?'写':'读'} ${calls} 次 · ↵ 代表换行符`),
      {pos,pending,delivered,calls,rc:returned?delivered.length:null,terminated:line && returned}))
    }
    snap(`调用 ${name}`,line?`rio_readinitb 已绑定空缓冲区。容器长 ${n}，须留 1 字节给结尾的空字符。`:`目标 ${n} 字节，每次底层调用最多传输 ${cap} 字节。`)
    snap('检查剩余空间',line?`这次最多交付 ${limit} 字节，遇到换行可提前结束。`:`从偏移 0 开始。首次向底层请求 ${n} 字节。`)
    if(interrupt==='首轮 EINTR'){
      calls++
      snap('中断后重试','本次底层调用返回 −1，errno 为 EINTR，没有传输任何字节。保留原指针和剩余长度再试。')
    }
    while(delivered.length<limit){
      if(!pending){
        calls++
        const amount=Math.min(+cap,line?source.length:limit-delivered.length)
        const chunk=source.slice(pos,pos+amount)
        if(!chunk){
          snap('底层读到 EOF','read 返回 0。把已经取得的字节数交给调用者。')
          break
        }
        pos+=chunk.length
        if(line){
          pending=chunk
          snap(`预读 ${pending.length} 字节`,`RIO 内部缓冲区装入 ${show(pending)}。一次 read 可以跨过换行符，应用暂时还没拿到这些字节。`)
        }else{
          delivered+=chunk
          snap(`${write?'写出':'读入'} ${chunk.length} 字节`,`指针前进 ${chunk.length} 字节。剩余量等于 ${limit} − ${delivered.length} = ${limit-delivered.length}。`)
          continue
        }
      }
      const byte=pending[0]
      delivered+=byte
      pending=pending.slice(1)
      snap(`复制 ${show(byte)}`,`从内部缓冲区取 1 字节，未取走的还有 ${pending.length} 字节。${byte==='\n'?'换行符计入本次结果，停止取字节。':''}`)
      if(byte==='\n') break
    }
    const why=delivered.endsWith('\n')?'已读到换行符。':'已达到 maxlen − 1。'
    snap(`返回 ${delivered.length}`,line
      ? `${why}补上 \\0，它不计入返回值。内部还留有 ${pending.length} 字节，可供下次带缓冲的读取使用。`
      : `本次实际${write?'写入':'读出'} ${delivered.length} 字节。${delivered.length<limit?'提前到达 EOF，结果小于请求量。':'累计传输量已达到目标。'}`,true)
    return frames
  },
}

const metadata:Demo={
  title:'路径变了，stat 与 fstat 还指向同一个对象吗？',
  how:'先用 fd 3 打开 report。模拟另一个进程替换或移除这个名字，再决定查询哪个对象。',
  controls:[select('名称变化',['替换文件','移除名称','原样保留']),select('查询方式',['stat','fstat'],'api'),num('原文件大小',12,1,32,'size')],
  presets:[
    {label:'新名字指向另一对象',params:{mode:'替换文件',api:'stat',size:'14'}},
    {label:'仍持有原对象',params:{mode:'替换文件',api:'fstat',size:'14'}},
    {label:'名称消失',params:{mode:'移除名称',api:'stat',size:'7'}},
  ],
  build({mode,api,size}){
    const oldFile={ino:41,bytes:+size,bits:0o640}, newFile={ino:52,bytes:48,bits:0o004}
    const frames:Frame[]=[]
    let path:typeof oldFile|null=oldFile, chosen:typeof oldFile|null|undefined
    function snap(title:string,text:string,decoded=false){
      const details=chosen ? [`#${chosen.ino}`,`${chosen.bytes} B`,'0'+chosen.bits.toString(8).padStart(3,'0')] : [chosen===null?'ENOENT':'待查询']
      frames.push(frame(title,text,trace([
        row('report',path?`#${path.ino}`:'已移除',api==='stat'?[0]:[]),
        row('fd 3',`#${oldFile.ino}`,api==='fstat'?[0]:[],'violet'),
        row('查询结果',details,chosen?[0,1,2]:[],chosen?'teal':'amber'),
        row('所有者读位',decoded && chosen?(chosen.bits & 0o400?'1':'0'):'—',decoded && chosen?[0]:[],'gray'),
      ],`${api==='stat'?'stat("report", &s)':'fstat(3, &s)'}`,'结果依次为 inode 号、字节数、八进制权限'),
      {path:path?.ino??null,fd:oldFile.ino,chosen:chosen??null,ownerRead:decoded && chosen?Boolean(chosen.bits & 0o400):null}))
    }
    snap('用名字打开文件',`同一文件系统里，report 和 fd 3 都能找到普通文件 #41，大小为 ${size} 字节，权限为 0640。`)
    if(mode==='替换文件') path=newFile
    if(mode==='移除名称') path=null
    snap(mode,!path?'report 已被移除。仍打开的 fd 3 让原对象继续存在。':path===oldFile?'目录项和描述符保持不变。':'另一个进程把 48 字节、权限 0004 的新文件 #52 重命名为 report。fd 3 仍引用 #41。')
    chosen=api==='stat'?path:oldFile
    snap(`按${api==='stat'?'路径':'描述符'}查找`,chosen?`${api} 找到普通文件 #${chosen.ino}，st_size 为 ${chosen.bytes} 字节。`:'stat 重新解析路径，已经找不到 report，返回 −1，errno 为 ENOENT。')
    snap(chosen?'检查所有者读位':'停止使用结果',chosen
      ? `S_ISREG(st_mode) 为真。将 st_mode 与 0400 按位相与，所有者读位${chosen.bits & 0o400?'已设置':'未设置'}。这项检查只说明一个模式位的状态。`
      : '查询失败后不能把结果缓冲区当作有效元数据。此时仍可用 fstat(3, &s) 查询原文件。',true)
    return frames
  },
}

const directory:Demo={
  title:'逐项读取目录，辨认结束和出错',
  how:'示例固定了目录项顺序。试着保留隐藏文件，或模拟第四次 readdir 出错。',
  controls:[select('筛选规则',['跳过 . 和 ..','跳过点开头','保留全部']),select('读取过程',['正常结束','中途出错'],'io')],
  presets:[
    {label:'保留隐藏文件',params:{mode:'跳过 . 和 ..',io:'正常结束'}},
    {label:'只看普通名称',params:{mode:'跳过点开头',io:'正常结束'}},
    {label:'第四次失败',params:{mode:'保留全部',io:'中途出错'}},
  ],
  build({mode,io}){
    const names=['.','..','.env','src','note'], inos=[42,20,43,44,45], out:string[]=[], frames:Frame[]=[]
    const error=io==='中途出错', count=error?3:names.length
    let i=-1, errno='0'
    function snap(title:string,text:string,closed=false){
      const valid=i>=0 && i<count
      frames.push(frame(title,text,trace([
        row('目录流',closed?'已关闭':names,valid?[i]:[]),
        row('本次返回',closed || i<0?'—':valid?[names[i],`#${inos[i]}`]:'NULL',valid?[0,1]:[],'amber'),
        row('保留',out.length?[...out]:['∅'],out.length?[out.length-1]:[],'teal'),
        row('errno',closed?'—':errno,errno==='0'||closed?[]:[0],'rose'),
      ],mode,'目录项次序由文件系统决定，这里只演示一种次序'),
      {i,errno,out:[...out],closed}))
    }
    snap('opendir 打开目录流','目录中有五个条目，含代表本目录和上级目录的两个特殊名称。每次调用 readdir 前先清零 errno。')
    for(i=0;i<count;i++){
      const name=names[i]
      const keep=mode==='跳过 . 和 ..'?name!=='.' && name!=='..':mode==='跳过点开头'?!name.startsWith('.'):true
      if(keep) out.push(name)
      snap(`读到 ${name}`,`d_ino 为 ${inos[i]}。${keep?'在下一次读取前复制名称，保留在结果中。':'名称符合跳过条件，继续取下一项。'}`)
    }
    errno=error?'EIO':'0'
    snap('readdir 返回 NULL',error?'本次读取前已清零 errno，返回后它变为 EIO。这里只得到部分目录项。':'本次读取前已清零 errno，返回后仍为 0，目录已正常读完。')
    snap('closedir 释放目录流',`${error?'读取中途出错':'正常结束'}，保留 ${out.length} 个名称。已复制的名称可以继续使用。`,true)
    return frames
  },
}

type Descriptor={owner:'P'|'C';fd:number;file:'A'|'B'|'T'}
type OpenFile={id:Descriptor['file'];target:'data'|'log'|'tty';offset:number}
const descriptorName=(d:Descriptor)=>d.owner+d.fd

// Every frame owns a snapshot. Two descriptor rows can share one open-file entry.
function fileScene(content:string,fds:Descriptor[],objects:OpenFile[]){
  const state={content,tty:'',fds,objects}
  const frames:Frame[]=[]
  const lookup=(d:Descriptor)=>objects.find(f=>f.id===d.file)!
  function snap(title:string,text:string,active:string,result:string){
    const files=objects.map(f=>({...f,refs:fds.filter(d=>d.file===f.id).length})).filter(f=>f.refs)
    const rows=fds.map(d=>{
      const f=files.find(o=>o.id===d.file)!
      return [descriptorName(d),f.id,f.target,f.target==='tty'?'—':String(f.offset),String(f.refs)]
    })
    const focus=fds.findIndex(d=>descriptorName(d)===active)
    frames.push(frame(title,text,table(['描述符','表项','对象','偏移','引用数'],rows,focus<0?undefined:focus,title,
      `文件 ${state.content||'∅'} · 终端 ${state.tty||'∅'} · 本步 ${result}`),
      {fds:fds.map(d=>({...d})),files,content:state.content,tty:state.tty,active,result}))
  }
  return {state,frames,lookup,snap}
}

const sharing:Demo={
  title:'两个描述符，几个文件偏移量？',
  how:'只画出与普通文件有关的描述符。固定 P 先读，再让第二个描述符读取，排除调度顺序的影响。',
  controls:[select('获得第二个描述符',['再次 open','dup','fork']),num('P3 先读字节数',2,1,4),num('第二次读字节数',3,1,4,'m')],
  presets:[
    {label:'同名文件再次打开',params:{mode:'再次 open',n:'2',m:'3'}},
    {label:'进程内共享进度',params:{mode:'dup',n:'2',m:'3'}},
    {label:'父子正好读完',params:{mode:'fork',n:'4',m:'4'}},
  ],
  build({mode,n,m}){
    const first:Descriptor={owner:'P',fd:3,file:'A'}
    const {state,frames,lookup,snap}=fileScene('ABCDEFGH',[first],[{id:'A',target:'data',offset:0}])
    snap('第一次 open','P3 表示进程 P 的描述符 3。它指向打开文件表项 A，偏移量为 0。','P3','open')
    const child=mode==='fork', separate=mode==='再次 open'
    const second:Descriptor={owner:child?'C':'P',fd:child?3:4,file:separate?'B':'A'}
    if(separate) state.objects.push({id:'B',target:'data',offset:0})
    state.fds.push(second)
    const name=descriptorName(second)
    snap(mode,separate?'同一路径再次打开，得到指向同一文件的表项 B。A、B 各有自己的偏移量。'
      :child?'子进程 C 继承描述符 3。父子各有一张描述符表，两行都引用 A。':'dup(3) 得到描述符 4。P3 和 P4 都指向 A，引用数变为 2。',name,separate?'open':mode)
    function read(d:Descriptor,count:number){
      const f=lookup(d), from=f.offset
      const bytes=state.content.slice(from,from+count)
      f.offset+=bytes.length
      snap(`${descriptorName(d)} 读 ${count} 字节`,bytes
        ? `沿引用找到 ${f.id}，从偏移 ${from} 取出 ${bytes}。${f.id} 的偏移变为 ${f.offset}。`
        : `表项 ${f.id} 的偏移已到 ${from}，本次返回 0。`,descriptorName(d),bytes||'EOF')
    }
    read(first,+n)
    read(second,+m)
    state.fds.shift()
    snap('P 关闭描述符 3',separate?`A 的最后一个引用消失。${name} 继续使用 B。`:`A 仍有 ${name} 这一个引用，偏移量保持为 ${lookup(second).offset}。`,'P3','close')
    read(second,1)
    return frames
  },
}

const redirect:Demo={
  title:'改接一个描述符，跟踪两次写入',
  how:'假设 1、2 原先引用同一终端表项 T。用追加模式打开日志，观察关闭临时描述符后的去向。',
  controls:[select('重定向目标',['标准输出','标准错误','不重定向']),select('日志起点',['空文件','已有 X'],'begin')],
  presets:[
    {label:'只保存 OK',params:{mode:'标准输出',begin:'空文件'}},
    {label:'在 X 后追加错误',params:{mode:'标准错误',begin:'已有 X'}},
    {label:'都留在终端',params:{mode:'不重定向',begin:'已有 X'}},
  ],
  build({mode,begin}){
    const {state,frames,lookup,snap}=fileScene(begin==='已有 X'?'X':'',
      [{owner:'P',fd:1,file:'T'},{owner:'P',fd:2,file:'T'}],[{id:'T',target:'tty',offset:0}])
    snap('输出和错误都去终端','P1 是标准输出，P2 是标准错误。示例中二者最初共用终端表项 T。','','终端')
    state.fds.push({owner:'P',fd:3,file:'A'})
    state.objects.push({id:'A',target:'log',offset:0})
    snap('以 O_APPEND 打开日志',`open 返回临时描述符 3。日志目前有 ${state.content.length} 字节，写入时会先定位到末尾。`,'P3','open')
    const target=mode==='标准输出'?1:mode==='标准错误'?2:0
    if(target){
      state.fds.find(d=>d.fd===target)!.file='A'
      snap(`dup2(3, ${target})`,`内核原子地替换目标描述符的引用。${target} 和 3 现在都指向日志表项 A。`,'P'+target,'dup2')
    }else snap('跳过 dup2','没有任何标准描述符改道，打开日志这一步本身不会重定向输出。','','跳过')
    state.fds.pop()
    snap('关闭临时描述符',target?`close(3) 后，描述符 ${target} 仍引用 A，后续可以继续写日志。`:'日志表项的最后一个引用消失，文件内容保留。','P3','close')
    for(const [fd,data] of [[1,'OK'],[2,'!']] as const){
      const file=lookup(state.fds.find(d=>d.fd===fd)!)
      if(file.target==='tty') state.tty+=data
      else{
        state.content+=data
        file.offset=state.content.length
      }
      snap(`向 ${fd} 写入 ${data}`,file.target==='tty'
        ? `描述符 ${fd} 指向 T，终端收到 ${data.length} 字节。日志没有变化。`
        : `描述符 ${fd} 指向 A。在日志末尾追加 ${data} 后，文件大小和偏移量均为 ${file.offset} 字节。`,'P'+fd,data)
    }
    return frames
  },
}

const stdio:Demo={
  title:'缓冲区里的字符何时交给内核？',
  how:'模拟逐个 fputc 写入 HI↵OK，再调用 fflush。简化为每次刷新用一次成功的 write，缓冲区一满就刷新。',
  controls:[select('输出方式',['行缓冲','全缓冲','无缓冲']),num('缓冲区容量',4,2,6,'cap')],
  presets:[
    {label:'换行即刷新',params:{mode:'行缓冲',cap:'5'}},
    {label:'写满再刷新',params:{mode:'全缓冲',cap:'4'}},
    {label:'直接写出',params:{mode:'无缓冲',cap:'4'}},
  ],
  build({mode,cap}){
    const source='HI\nOK', frames:Frame[]=[]
    let sent=0, buffer='', kernel='', calls=0
    function snap(title:string,text:string){
      frames.push(frame(title,text,trace([
        row('待写入',cells(source.slice(sent)),sent<source.length?[0]:[]),
        row('流缓冲区',mode==='无缓冲'?'未启用':range(+cap).map(i=>buffer[i]?show(buffer[i]):'·'),range(buffer.length),'amber'),
        row('内核已收',cells(kernel),range(kernel.length),'teal'),
        row('write 次数',String(calls),[0],'violet'),
      ],`${mode} · ↵ 占 1 字节`,'模型假设每批数据恰好一次 write 完成'),
      {sent,buffer,kernel,calls}))
    }
    function flush(){
      if(!buffer) return
      kernel+=buffer
      buffer=''
      calls++
    }
    snap('依次写入 HI↵OK',mode==='无缓冲'?'本例每次 fputc 都立即交给内核。':`缓冲区容量为 ${cap} 字节。每次 fputc 先将一个字符放进流缓冲区。`)
    for(const c of source){
      sent++
      buffer+=c
      const reason=mode==='无缓冲'?'无缓冲直接提交':mode==='行缓冲' && c==='\n'?'写入了换行符':buffer.length===+cap?'缓冲区已满':''
      const size=buffer.length
      if(reason) flush()
      snap(`fputc 写入 ${show(c)}`,reason?`${reason}，本次向内核提交 ${size} 字节。`:`字符暂存在流中，已有 ${size} 字节等待刷新。${c==='\n'?'全缓冲不会单因换行而刷新。':''}`)
    }
    const left=buffer.length
    flush()
    snap('显式调用 fflush',`${left?'提交余下的 '+left+' 字节。':'缓冲区没有待提交的字节。'}共调用 ${calls} 次 write。刷新到内核并不保证数据已经持久化。`)
    return frames
  },
}

const chooseIO:Demo={
  title:'同一条流，读完首行后怎样取得正文？',
  how:'输入为 H↵ 和一段已知长度的正文，发送方随后关闭写端。切换接口，对比字节顺序和底层 read 次数。',
  controls:[select('读取方式',['同一 RIO','混用 read','逐字节读']),num('正文字节数',4,1,4),num('底层每次最多读取',5,1,6,'cap')],
  presets:[
    {label:'连续使用缓冲区',params:{mode:'同一 RIO',n:'4',cap:'5'}},
    {label:'预读的正文去哪了',params:{mode:'混用 read',n:'4',cap:'5'}},
    {label:'恰好只读一行',params:{mode:'混用 read',n:'3',cap:'2'}},
    {label:'每次只读一字节',params:{mode:'逐字节读',n:'4',cap:'6'}},
  ],
  build({mode,n,cap}){
    const body='ABCD'.slice(0,+n), src='H\n'+body, frames:Frame[]=[]
    const single=mode==='逐字节读', bypass=mode==='混用 read'
    let pos=0, buf='', header='', output='', calls=0
    function snap(title:string,text:string){
      frames.push(frame(title,text,trace([
        row('内核待交付',cells(src.slice(pos)),pos<src.length?[0]:[]),
        row('RIO 未取',single?'未使用':cells(buf),buf?[0]:[],'amber'),
        row('首行',cells(header),[],'violet'),
        row('正文',cells(output),range(output.length),'teal'),
      ],`${mode} · 目标正文 ${n} B`,`底层 read 已调用 ${calls} 次 · ↵ 表示换行`),
      {pos,buf,header,output,calls}))
    }
    function read(request:number){
      calls++
      const bytes=src.slice(pos,pos+Math.min(request,+cap))
      pos+=bytes.length
      return bytes
    }
    snap('准备读取一条消息',`首行是 H 加换行符，正文为 ${body}。模拟底层 read 每次最多提供 ${cap} 字节。`)
    while(!header.endsWith('\n')){
      const chunk=read(single?1:src.length)
      const lineEnd=chunk.indexOf('\n')
      const part=lineEnd<0?chunk:chunk.slice(0,lineEnd+1)
      header+=part
      buf=chunk.slice(part.length)
      snap(header.endsWith('\n')?'首行结束':'继续读首行',`底层取到 ${show(chunk)}，本次交付 ${show(part)}。${buf?'另有 '+buf.length+' 字节预读到了 RIO 缓冲区。':'没有剩余预读字节。'}`)
    }
    if(single) snap('继续逐字节读取','每次直接请求 1 字节。没有预读，但请求数量随字节数增长。')
    else if(bypass) snap('改用底层 read','直接从内核接着取数据，绕过了同一输入流的 RIO 缓冲区。')
    else{
      output=buf
      buf=''
      snap('用同一 rio_t 调用 rio_readnb',`先交付缓冲区里的 ${output.length} 字节，还需向底层取得 ${body.length-output.length} 字节。`)
    }
    while(output.length<body.length){
      const chunk=read(single?1:body.length-output.length)
      if(!chunk){
        snap('底层返回 0','发送端已结束，内核没有更多字节可交付。')
        break
      }
      output+=chunk
      snap(`取到 ${chunk}`,`本次再交付 ${chunk.length} 字节，应用累计收到 ${output.length} 字节正文。`)
    }
    snap(output===body?'正文完整':'正文缺少开头',output===body
      ? `共调用 ${calls} 次 read，得到完整的 ${body}。${bypass?'这次恰好没有多读，改变传输上限再试。':''}`
      : `正文只取到 ${output.length} 字节。另有 ${show(buf)} 留在 RIO 缓冲区，底层 read 看不见它们。`)
    return frames
  },
}

export const demos:Record<string,Demo>={
  '10.1':unixIO,'10.2':paths,'10.3':creation,'10.4':counts,'10.5':rio,'10.6':metadata,
  '10.7':directory,'10.8':sharing,'10.9':redirect,'10.10':stdio,'10.11':chooseIO,
}

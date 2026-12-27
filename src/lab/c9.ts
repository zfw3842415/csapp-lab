import {num, range, row, select, step, table, trace, type Demo, type Frame, type Row} from './model'

const hex = (n: number, width = 2) => '0x' + n.toString(16).toUpperCase().padStart(width, '0')
const bits = (n: number, width: number) => n.toString(2).padStart(width, '0')
const mark = (yes: boolean, ...cols: number[]) => yes ? cols : []

const addressing: Demo = {
  title: '同一个地址，两条读路径',
  how: '切换寻址方式。这里有 256 B 物理内存，虚拟页和物理页都为 16 B。',
  controls: [select('寻址方式', ['虚拟寻址','物理寻址']), num('CPU 给出的地址', 77, 0, 255, 'address')],
  presets: [
    {label:'翻译第 4 页',params:{mode:'虚拟寻址',address:'77'}},
    {label:'直接访问 77',params:{mode:'物理寻址',address:'77'}},
    {label:'最后一个字节',params:{mode:'虚拟寻址',address:'255'}},
  ],
  build({mode,address}) {
    const addr=+address, virtual=mode==='虚拟寻址'
    const vpn=addr>>4, offset=addr&15, ppn=(5*vpn+3)%16
    const pa=virtual ? ppn*16+offset : addr, byte=(13*pa+7)%256
    const stages = [
      ['CPU 发出读请求',`指令要读 1 B，给出的 8 位地址为 ${bits(addr,8)}，即十进制 ${addr}。`],
      virtual ? ['查页号映射',`把高 4 位当作虚拟页号 ${vpn}，低 4 位是页内偏移 ${offset}。在本例页表里，虚拟页 ${vpn} 对应物理页 ${ppn}。`]
        : ['地址直接生效',`此时数值 ${addr} 已经用来标识物理内存中的字节，路径上无需查询页表。`],
      ['定位物理字节', virtual ? `页起点是 ${ppn*16}。保留原来的页内偏移，物理地址为 ${ppn} × 16 + ${offset} = ${pa}。` : `物理地址仍为 ${pa}，也可以将它写成 ${hex(pa)}。`],
      ['把数据送回 CPU',`假设地址 x 处保存 (13x + 7) mod 256。代入物理地址 ${pa}，读到数值 ${byte}，即 ${hex(byte)}。`],
    ]
    return stages.map(([title,text],i)=>({
      ...step(title,text,trace([
        row('CPU',[addr+'',hex(addr)],mark(i===0,0,1)),
        row('MMU', i===0 ? ['待处理'] : virtual ? ['V'+vpn,'→','P'+ppn,'+'+offset] : ['直通'], mark(i===1,0),'violet'),
        row('物理地址',i>=2 ? [pa+'',hex(pa)] : ['?'],mark(i===2,0,1),'teal'),
        row('返回值',i===3 ? [byte+'',hex(byte)] : ['?'],mark(i===3,0,1),'amber'),
      ],mode,'V 表示虚拟页，P 表示物理页'),['发出','寻址','定位','取数'][i]),
      data:{pa:i>=2?pa:null,byte:i===3?byte:null}
    }))
  }
}

const spaces: Demo = {
  title: '地址的个数与内存的容量',
  how: '每个地址对应 1 B，物理地址比虚拟地址少 2 位。假设有一个进程，页大小为 16 B，页面之间不共享。',
  controls: [select('虚拟地址宽度',['8 位','12 位','16 位']),num('已分配的虚拟页数',8,1,12,'pages')],
  presets:[
    {label:'页框不够用',params:{mode:'8 位',pages:'8'}},
    {label:'稀疏空间',params:{mode:'12 位',pages:'3'}},
    {label:'扩大地址宽度',params:{mode:'16 位',pages:'8'}},
  ],
  build({mode,pages}){
    const n=parseInt(mode),m=n-2,virtual=2**n,physical=2**m,frames=physical/16
    const resident=Math.min(+pages,frames),absent=+pages-resident
    const stages=[
      ['从零开始编号',`${n} 位地址共有 2^${n} 种取值。每个地址对应一个字节，从 0 开始编号，用总数减一就得到最大地址。`],
      ['圈出虚拟范围',`共有 ${virtual} 个虚拟地址，范围是 0 到 ${virtual-1}。其中只为此进程分配了 ${pages} 页，共 ${+pages*16} B。`],
      ['计算页框数',`物理地址只有 ${m} 位，可寻址 ${physical} B。若整段都可用，它能放下 ${physical} ÷ 16 = ${frames} 个页框。`],
      ['尽量装入已分配的页',`最多同时驻留 ${resident} 页。`+(absent ? `余下 ${absent} 页仍有虚拟地址，需要时再调入。` : `这些页能全部装入，还剩 ${frames-resident} 个空闲页框。`)],
    ]
    return stages.map(([title,text],i)=>({
      ...step(title,text,table(['地址空间','位数','容量 / B','页数'],[
        ['虚拟',n+'',i>=1?virtual+'':'?',i>=1?virtual/16+'':'?'],
        ['物理',m+'',i>=2?physical+'':'?',i>=2?frames+'':'?'],
        ['已分配','—',+pages*16+'',pages],
        ['可驻留','—',i===3?resident*16+'':'?',i===3?resident+'':'?'],
      ],[0,0,1,3][i],'每页 16 B',i===3?(absent?`至少 ${absent} 页不在物理内存中`:'已分配的页都能装入'):'物理地址宽度比虚拟地址少 2 位')),
      data:{virtual,physical,resident,absent},
    }))
  }
}

const orders: Record<string,string[]> = {
  '局部重复':['读0','读1','读0','读1','读0','读1'],
  '轮流跨页':['读0','读1','读2','读0','读1','读2'],
  '脏页换出':['写0','读1','读2','读3','读0','读1'],
}
const paging: Demo = {
  title: '工作集能装进几个页框',
  how: '从空内存开始。每次缺页优先填空位，否则淘汰最久没访问的页（LRU）。本模型只在换出脏页时写回。',
  controls:[select('访问模式',Object.keys(orders)),num('可用页框数',2,2,4,'slots')],
  presets:[
    {label:'两页够用',params:{mode:'局部重复',slots:'2'}},
    {label:'相差一个页框',params:{mode:'轮流跨页',slots:'2'}},
    {label:'三页都能装下',params:{mode:'轮流跨页',slots:'3'}},
    {label:'跟踪写回',params:{mode:'脏页换出',slots:'3'}},
  ],
  build({mode,slots}){
    const refs=orders[mode], memory=range(+slots).map(()=>-1), lru:number[]=[], dirty=new Set<number>()
    let faults=0,writes=0
    const snapshot=(index:number,pos:number,title:string,text:string,evicted=-1):Frame=>({
      ...step(title,text,trace([
        row('请求',refs,mark(index>=0,index)),
        row('页框',memory.map(n=>n<0?'空':`V${n}${dirty.has(n)?'*':''}`),mark(pos>=0,pos),'teal'),
        row('旧 → 新',lru.length?lru.map(v=>'V'+v):['空'],mark(lru.length>0,lru.length-1),'violet'),
        row('统计',[`缺页 ${faults}`,`命中 ${index+1-faults}`,`写回 ${writes}`],[],'amber'),
      ],'按最近一次访问的先后次序淘汰','V 后是页号，星号标出修改过的页'),index<0?'初始':refs[index]),
      data:{memory:[...memory],lru:[...lru],dirty:[...dirty],faults,writes,evicted,hits:index+1-faults}
    })
    const result=[snapshot(-1,-1,'清空页框',`当前有 ${slots} 个空页框。六次请求都指向已分配的虚拟页，读和写都算一次访问。`)]
    for(const [i,ref] of refs.entries()){
      const page=+ref.slice(1),write=ref.startsWith('写')
      let pos=memory.indexOf(page),victim=-1
      const hit=pos>=0
      let text=''
      if(hit){
        text=`V${page} 已在页框 ${pos}，直接访问，并把它移到最近使用的一端。`
        lru.splice(lru.indexOf(page),1)
      }else{
        faults++
        pos=memory.indexOf(-1)
        if(pos<0){
          victim=lru.shift()!
          pos=memory.indexOf(victim)
          const changed=dirty.delete(victim)
          if(changed) writes++
          text=`V${victim} 最久未用，${changed?'先写回修改，再腾出':'可直接腾出'}页框 ${pos}，调入 V${page}。`
        }else text=`V${page} 还未驻留，调入空页框 ${pos}。这次无需淘汰。`
        memory[pos]=page
      }
      lru.push(page)
      if(write){dirty.add(page);text+='写操作将此页标为脏页。'}
      if(i===refs.length-1) text+=`六次访问共缺页 ${faults} 次。`
      result.push(snapshot(i,pos,`${ref} · ${hit?'页命中':'缺页'}`,text,victim))
    }
    return result
  }
}

const sharing: Demo = {
  title:'同一个虚拟地址，两个进程',
  how:'两进程都访问虚拟页 3，每页 64 B。比较独立映射与共享映射。模型约定 A 写完后，B 再读。',
  controls:[select('映射方式',['各自私有','共享一页']),num('页内偏移',13,0,63,'offset'),num('A 写入的字节',91,0,255,'value')],
  presets:[
    {label:'分开的数据',params:{mode:'各自私有',offset:'13',value:'91'}},
    {label:'同一页框',params:{mode:'共享一页',offset:'13',value:'91'}},
    {label:'页尾写入',params:{mode:'共享一页',offset:'63',value:'255'}},
  ],
  build({mode,offset,value}){
    const shared=mode==='共享一页',vpn=3,va=vpn*64+(+offset)
    const a=2,b=shared?a:6,pa=a*64+(+offset),pb=b*64+(+offset)
    const bytes=new Map([[pa,7],[pb,7]])
    const snapshot=(i:number,title:string,text:string):Frame=>({
      ...step(title,text,table(['进程','虚拟地址','页框','物理地址','值'],[
        ['A',va+'',i>=1?'P'+a:'?',i>=1?pa+'':'?',i>=1?bytes.get(pa)+'':'?'],
        ['B',va+'',i>=3?'P'+b:'?',i>=3?pb+'':'?',i>=4?bytes.get(pb)+'':'?'],
      ],i===0?undefined:i<3?0:1,'两份页表分别翻译','两处初值均为 7，地址按字节编号')),
      data:{va,pa,pb,av:bytes.get(pa),bv:bytes.get(pb)}
    })
    const result=[
      snapshot(0,'先算虚拟地址',`A 与 B 各自用虚拟地址 ${va}，即第 3 页偏移 ${offset}。CPU 在切换进程时也会切换翻译上下文。`),
      snapshot(1,'使用 A 的页表',`A 的虚拟页 3 映射到 P2，对应物理地址 2 × 64 + ${offset} = ${pa}。`),
    ]
    bytes.set(pa,+value)
    result.push(
      snapshot(2,'A 完成写入',`把物理地址 ${pa} 处的字节写为 ${value}。相同的虚拟地址能否看到这次写入，取决于 B 的映射。`),
      snapshot(3,'切换到 B 的页表',`B 将虚拟页 3 映射到 P${b}，所以同一偏移对应物理地址 ${pb}。`),
      snapshot(4,'B 读出字节',shared?`两次访问落在同一物理字节上，B 读到 A 写入的 ${value}。`:`两个地址相差 ${pb-pa} B。A 的写入没有改变 B 的私有页，B 仍读到 7。`),
    )
    return result
  }
}

type Permission = {mapped:boolean;user:boolean;flags:string}
const policies:Record<string,Permission>={
  '代码页':{mapped:true,user:true,flags:'RX'},
  '数据页':{mapped:true,user:true,flags:'RW'},
  '内核页':{mapped:true,user:false,flags:'RW'},
  '未映射':{mapped:false,user:false,flags:''},
}
const protection: Demo = {
  title:'一次用户态访问要过哪些检查',
  how:'使用简化的区域与页权限。所有已映射页面均驻留，R 代表读，W 代表写，X 代表取指。',
  controls:[select('操作',['读','写','取指']),select('目标区域',Object.keys(policies),'region')],
  presets:[
    {label:'读取代码',params:{mode:'读',region:'代码页'}},
    {label:'更新数据',params:{mode:'写',region:'数据页'}},
    {label:'内核专用',params:{mode:'读',region:'内核页'}},
    {label:'没有区域',params:{mode:'取指',region:'未映射'}},
  ],
  build({mode,region}){
    const {mapped,user,flags}=policies[region],flag=mode==='读'?'R':mode==='写'?'W':'X'
    const allowed=mapped&&user&&flags.includes(flag)
    const verdict=!mapped?'地址未映射':!user?'限内核访问':!allowed?`缺少 ${flag} 权限`:'允许访问'
    const stages=[
      ['确认访问类型',`用户态发起一次${mode}操作。根据操作类型，本次需要检查 ${flag} 权限。图中按逻辑条件拆解检查。`],
      ['确认映射',mapped?`目标在${region}内。此处已有有效映射，接着看特权级。`:'目标地址没有合法映射，不能交给用户进程访问。后续权限检查跳过。'],
      ['检查特权级',!mapped?'此处没有对应的页权限可用。':user?'这页允许用户态访问，接下来核对操作是否在允许集合内。':'该页只允许内核态使用，即使页上写着 RW，用户态也不能读写。'],
      ['核对操作权限',user?`该页标志为 ${flags}，其中${allowed?'包含':'没有'}本次所需的 ${flag}。`:'前一项已经不满足，本次不再根据读写或执行标志授权。'],
      [verdict,allowed?'硬件可继续完成请求。即便两个进程映射了相同页框，它们的权限也可以不同。':`${verdict}，请求不会生效。本例没有可修复的缺页或写时复制，内核向进程报告访问错误。`],
    ]
    return stages.map(([title,text],i)=>({
      ...step(title,text,{kind:'flow',active:i,blocks:[
        ['用户态',mode+' '+flag],
        ['映射',i<1?'待查':mapped?'有效':'无'],
        ['特权级',i<2?'待查':!mapped?'跳过':user?'通过':'拒绝'],
        ['页权限',i<3?'待查':user?flags:'跳过'],
        ['结果',i<4?'待定':allowed?'允许':'拒绝'],
      ],value:region, sub:'用户态 · '+mode}),
      data:{allowed,flag,verdict},
    }))
  }
}

// 12-bit VA, 64-byte pages. A direct-mapped four-entry TLB is separate from the data cache.
const translation: Demo = {
  title:'从 12 位虚拟地址走到缓存组',
  how:'教学模型采用 64 B 的页和两级页表。TLB 有 4 组，每组 1 项。物理寻址的数据缓存也有 4 组，每块 16 B。三种初始状态共享同一目标映射。',
  controls:[select('初始状态',['TLB 命中','查页表','缺页'],'mode','查页表'),num('虚拟页号 VPN',21,0,63,'vpn'),num('页内偏移 VPO',45,0,63,'offset')],
  presets:[
    {label:'翻译已缓存',params:{mode:'TLB 命中',vpn:'21',offset:'45'}},
    {label:'走两级页表',params:{mode:'查页表',vpn:'21',offset:'45'}},
    {label:'调页再重试',params:{mode:'缺页',vpn:'21',offset:'45'}},
    {label:'页尾与块尾',params:{mode:'查页表',vpn:'63',offset:'63'}},
  ],
  build(values){
    const vpn=+values.vpn,offset=+values.offset,va=64*vpn+offset
    const tlbi=vpn%4, tlbt=vpn>>2,l1=vpn>>3,l2=vpn%8
    const ppn=(vpn*5+3)%16,pa=ppn*64+offset
    const co=pa%16,ci=(pa>>4)%4,ct=pa>>6
    const hit=values.mode==='TLB 命中',fault=values.mode==='缺页'
    const data={va,vpn,offset,tlbi,tlbt,l1,l2,ppn,pa,ci,co,ct,hit,fault}
    const frames:Frame[]=[]
    function add(phase:string,title:string,text:string,detail?:Row){
      const translated=hit&&phase==='tlb'||!fault&&phase==='l2'||['retry','pa','cache'].includes(phase)
      const addressed=['pa','cache'].includes(phase)
      const rows=[
        row('虚拟地址',phase==='va'?[hex(va,3)]:[bits(vpn,6),bits(offset,6)],phase==='va'?[0]:mark(phase==='split',0,1)),
        ...(detail?[detail]:[]),
        row('物理地址',[translated?bits(ppn,4):'?',addressed?bits(offset,6):'待拼接'],phase==='pa'?[0,1]:mark(translated&&!addressed,0),'teal'),
        row('数据缓存',phase==='cache'?[`标记 ${ct}`,`组 ${ci}`,`偏移 ${co}`]:['待寻址'],mark(phase==='cache',0,1,2),'amber'),
      ]
      frames.push({...step(title,text,trace(rows,'页号翻译与页内偏移','页大小 64 B · 数据块大小 16 B'),title),data:{phase,...data}})
    }
    add('va','发出读请求',`CPU 读虚拟地址 ${hex(va,3)}，即十进制 ${va}。先找出它属于哪一页，页内还有多少字节的偏移。`)
    add('split','拆开地址',`64 = 2⁶，低 6 位给出偏移 ${offset}，高 6 位给出虚拟页号 ${vpn}。TLB 只需查找页号。`)
    add('tlb',hit?'TLB 命中':'TLB 未命中',`VPN 低 2 位选第 ${tlbi} 组，高 4 位给出标记 ${tlbt}。`+(hit?`表项有效且标记相符，直接得到物理页号 ${ppn}。`:'没有匹配的有效表项，转入页表查询。此时还不能断定缺页。'),
      row('TLB',[`组 ${tlbi}`,`标记 ${tlbt}`,hit?'命中':'未命中'],[0,1,2],'violet'))
    if(!hit){
      add('l1','查第一级',`将 6 位 VPN 按 3 位一段重分。高 3 位 ${bits(l1,3)} 选根表的第 ${l1} 项，从中取得下一级表的基址。`,
        row('两级索引',[bits(l1,3),bits(l2,3)],[0],'violet'))
      add('l2','查第二级',`低 3 位 ${bits(l2,3)} 选第二级的第 ${l2} 项。`+(fault?'合法页面不在内存中，触发缺页异常。':`页面驻留，取出物理页号 ${ppn}，并缓存这条翻译。`),
        row('两级索引',[bits(l1,3),bits(l2,3)],[1],'violet'))
      if(fault){
        add('fault','内核调入页面','内核确认访问合法，从后备存储把目标页读入一个空闲页框，更新页表。图中省略等待期间的进程调度。',
          row('处理缺页',['检查','读入','更新'],[1,2],'amber'))
        add('retry','重试原指令',`这次页表查询找到有效映射，物理页号为 ${ppn}。把对应项填入 TLB 第 ${tlbi} 组，页内偏移仍是 ${offset}。`,
          row('再查页表',['V'+vpn,'→','P'+ppn],[2],'violet'))
      }
    }
    add('pa','拼接物理地址',`用 4 位物理页号替换 6 位虚拟页号，低 6 位原样保留。物理地址为 ${ppn} × 64 + ${offset} = ${pa}，即 ${hex(pa,3)}。`)
    add('cache','定位数据缓存',`低 4 位选块内字节 ${co}，再往上 2 位选第 ${ci} 组，剩下的标记为 ${ct}。是否命中还要看组内的有效位和标记。`)
    return frames
  }
}

const linux:Demo = {
  title:'沿四级页表寻找一个字节',
  how:'采用书中 Core i7 的四级分页模型。使用低半区的 48 位虚拟地址，页大小 4 KiB，表项 8 B。假定 TLB 未命中，当前区域可读写。',
  controls:[select('目标页',['常驻页','文件缺页','匿名页首次写']),num('末级表索引',5,0,511,'index'),num('页内偏移',24,0,4095,'offset')],
  presets:[
    {label:'已在内存中',params:{mode:'常驻页',index:'5',offset:'24'}},
    {label:'文件按需调入',params:{mode:'文件缺页',index:'511',offset:'4095'}},
    {label:'按需清零',params:{mode:'匿名页首次写',index:'0',offset:'0'}},
  ],
  build({mode,index,offset}){
    const indices=[1,2,3,+index],bases=[0x1000,0x3000,0x7000,0x9000]
    const va=indices.reduce((addr,index)=>addr*512+index,0)*4096+(+offset)
    const resident=mode==='常驻页',file=mode==='文件缺页',pageBase=0x24000,pa=pageBase+(+offset)
    const entries=bases.map((base,i)=>base+8*indices[i])
    const frames:Frame[]=[]
    function show(level:number,title:string,text:string,valid:boolean,phase:string){
      const data=bases.map((base,i)=>[
        ['L4','L3','L2','L1'][i],indices[i]+'',i<=level?hex(base):'?',i<=level?hex(entries[i]):'?',
        i>level?'?':i<3?hex(bases[i+1]):valid?hex(pageBase):'未驻留',
      ])
      const note=phase==='pa'?`物理地址 ${hex(pa)}`:`页内偏移 ${hex(+offset,3)} · 共 12 位`
      frames.push({...step(title,text,table(['层','索引','表基址','表项地址','指向'],data,level>=0?level:undefined,`虚拟地址 ${hex(va,12)}`,note)),
        data:{va,indices,entries,valid,pa:phase==='pa'?pa:null,phase}})
    }
    show(-1,'划出五段',`虚拟地址从高到低分成 9、9、9、9、12 位。四个索引依次是 ${indices.join('、')}，每个索引都能在 512 个表项中选一个。`,false,'split')
    for(let i=0;i<4;i++){
      const dest=i<3?`该项指向基址 ${hex(bases[i+1])} 的下一级表。`:resident?'末级项给出物理页基址 0x24000。':'末级项未标记为驻留，处理器报告缺页。'
      show(i,`查 L${4-i} 表`,`${i===0?'从 CR3 取得根表基址。':''}${hex(bases[i])} + ${indices[i]} × 8 = ${hex(entries[i])}。${dest}`,i===3&&resident,`level${4-i}`)
    }
    if(!resident){
      show(3,'内核检查区域',file?'该地址位于允许读取的文件映射。内核按区域起点和映射偏移确定文件中的页面，先查看页缓存。':'该地址位于可写的匿名区域。这是对该页的第一次写，内核可以提供一个初值全零的私有页。',false,'region')
      show(3,'更新末级项',file?'设页缓存未命中。文件内容读入物理页后，内核将末级表项指向 0x24000，设置权限和驻留位。':'内核准备好清零的物理页，建立到 0x24000 的可写映射。此处无须从文件读取内容。',true,'fill')
    }
    show(3,'落在物理页内',`${resident?'页表遍历成功。':'重试原指令，遍历成功。'}保留低 12 位偏移，0x24000 + ${hex(+offset,3)} = ${hex(pa)}。`,true,'pa')
    return frames
  }
}

const mapping: Demo = {
  title:'fork 后，子进程写哪一页',
  how:'观察同一文件映射的四个页面。只比较一个偏移处的字节，初值依次为 10、11、12、13。约定父进程在子进程写完后再读。',
  controls:[select('映射类型',['私有映射','共享映射']),num('子进程修改的页号',2,0,3,'page'),num('新字节值',80,0,255,'value')],
  presets:[
    {label:'私有写时复制',params:{mode:'私有映射',page:'2',value:'80'}},
    {label:'共享写入',params:{mode:'共享映射',page:'2',value:'80'}},
    {label:'第一页清零',params:{mode:'私有映射',page:'0',value:'0'}},
  ],
  build({mode,page,value}){
    const shared=mode==='共享映射',p=+page,physical=[10,11,12,13]
    const parent=[0,1,2,3],child=[...parent]
    const snapshot=(i:number,title:string,text:string):Frame=>{
      const live=i>0&&i<5
      const mapped=new Set(live?[...parent,...child]:parent).size
      return {
        ...step(title,text,trace([
          row('父页框',parent.map(x=>'P'+x),[p]),
          row('父读值',parent.map(x=>String(physical[x])),mark(i===4,p),'teal'),
          row('子页框',live?child.map(x=>'P'+x):[i===0?'尚未创建':'已解除'],mark(live,p),'violet'),
          row('子读值',live?child.map(x=>String(physical[x])):['—'],mark(i===3,p),'amber'),
        ],`${mode} · 共映射到 ${mapped} 个不同页框`,'从左到右依次是虚拟页 0、1、2、3')),
        data:{parent:[...parent],child:live?[...child]:[],mapped,physical:[...physical],pv:physical[parent[p]],cv:live?physical[child[p]]:null},
      }
    }
    const frames=[
      snapshot(0,'建立文件映射','父进程建立可读写映射。为便于跟踪，假设四页都已读入物理内存。每一列代表文件里的一页。'),
      snapshot(1,'fork 复制映射',shared?'父子都通过共享映射指向文件页，写入可以相互可见。':'此刻父子共享页框。私有映射采用写时复制，写入前要先取得私有副本。'),
    ]
    if(!shared)child[p]=physical.push(physical[parent[p]])-1
    frames.push(snapshot(2,shared?'保留共享页框':'复制目标页',shared?`子进程仍将访问 P${p}，不产生私有副本。`:`子进程写虚拟页 ${p} 时触发写时复制。只复制 P${p} 到 P4，并修改子进程这一项映射。`))
    physical[child[p]]=+value
    frames.push(snapshot(3,'完成写操作',`子进程把 P${child[p]} 上的目标字节写为 ${value}。其余三页依旧共用。`))
    frames.push(snapshot(4,'父进程再读',shared?`父进程从共享页读到 ${value}。对另一个进程可见和已经持久化到磁盘是两件事。`:`父进程仍从原来的 P${p} 读到 ${physical[p]}。对子进程私有副本的修改不会写回文件。`))
    frames.push(snapshot(5,'子进程解除映射','子进程对这段地址调用 munmap。父进程的映射仍然有效，图中只统计这两段映射仍引用的页框。'))
    return frames
  }
}

type Block = {start:number; size:number; name:'空闲'|'A'|'B'|'C'}
const allocator: Demo = {
  title:'从空闲块中切出一段堆',
  how:'按地址从低到高遍历隐式链表。每块头、尾各 4 B，按 8 B 对齐，最小块 16 B。先申请 C，再释放 A 并立即合并。地址从首块头部算起。',
  controls:[select('放置策略',['首次适配','最佳适配']),num('C 的有效载荷 / B',24,1,72,'size')],
  presets:[
    {label:'先用低地址',params:{mode:'首次适配',size:'24'}},
    {label:'寻找最小余量',params:{mode:'最佳适配',size:'24'}},
    {label:'不能单独成块',params:{mode:'首次适配',size:'48'}},
    {label:'扩展堆',params:{mode:'最佳适配',size:'65'}},
  ],
  build({mode,size}){
    const request=+size,need=Math.max(16,Math.ceil((request+8)/8)*8)
    const blocks:Block[]=[
      {name:'空闲',start:0,size:64},{name:'A',start:64,size:24},
      {name:'空闲',start:88,size:40},{name:'B',start:128,size:16},
      {name:'空闲',start:144,size:48},
    ]
    const frames:Frame[]=[]
    let candidate=-1
    const add=(phase:string,title:string,text:string,hot:number[]=[])=>{
      const total=blocks.reduce((a,b)=>a+b.size,0)
      const free=blocks.filter(b=>b.name==='空闲').map(b=>b.size)
      const largest=Math.max(0,...free)
      frames.push({
        ...step(title,text,{
          kind:'memory',title:`堆 · ${total} B`,
          slots:blocks.map(({name,size},i)=>({
            label:name+' '+size, length:size, hot:hot.includes(i),
            tone:name==='空闲'?'gray':name==='C'?'teal':name==='A'?'blue':'violet',
          })),
          footer:`最大空闲块 ${largest} B · 总空闲 ${free.reduce((a,b)=>a+b,0)} B`,
          side:[row('申请',request+' B'),row('所需块',phase==='start'?'?':need+' B'),row('候选',candidate===-1?'—':'@'+blocks[candidate].start)],
        },title),
        data:{phase,blocks:blocks.map(b=>({...b})),hot,candidate,need,request,total,largest},
      })
    }
    add('start','观察初始堆',`五块共 192 B。现在为 C 申请 ${request} B 有效载荷。图中数字是含头、尾在内的整块大小。`)
    add('align','计算块大小',`加上 8 B 头尾标记得到 ${request+8} B，向上对齐到 8 B 的倍数，并确保至少 16 B，实际需要 ${need} B。`)
    for(const [i,b] of blocks.entries()){
      if(b.name!=='空闲') continue
      const fits=b.size>=need
      const better=fits&&(candidate===-1||b.size<blocks[candidate].size)
      if(better)candidate=i
      const stop=fits&&(mode==='首次适配'||b.size===need)
      const result=!fits?'空间不足。':stop?'已满足停止条件，选中它。':better?'把它记为当前最小的可用块。':'已有更小的可用块，保留原候选。'
      add('scan',`检查偏移 ${b.start}`,`跳过已分配块，比较空闲块 ${b.size} B 与所需的 ${need} B。${result}`,[i])
      if(stop)break
    }
    if(candidate===-1){
      // The last block is always free before C is placed. Extend by one 64-byte chunk.
      candidate=blocks.length-1
      blocks[candidate].size+=64
      add('grow','扩展堆尾','总空闲量足够，但没有单块能装下 C。本模型向系统再申请连续的 64 B，与末尾 48 B 合成 112 B。',[candidate])
    }
    const old=blocks[candidate],remaining=old.size-need
    const split=remaining>=16,used=split?need:old.size
    const replacement:Block[]=[{name:'C',start:old.start,size:used}]
    if(split)replacement.push({name:'空闲',start:old.start+used,size:remaining})
    const chosen=candidate
    blocks.splice(chosen,1,...replacement)
    candidate=-1
    add('place',split?'分割空闲块':'整块分给 C',
      `从偏移 ${old.start} 开始，C 占 ${used} B。`+
      (split?`余下 ${remaining} B 足以形成独立空闲块。`:remaining?`原本会剩 ${remaining} B，小于最小块，只能留在 C 内部。`:'大小恰好相等，无剩余。'),
      split?[chosen,chosen+1]:[chosen])
    const a=blocks.findIndex(b=>b.name==='A')
    blocks[a].name='空闲'
    const left=blocks[a-1]?.name==='空闲'?a-1:a,right=blocks[a+1]?.name==='空闲'?a+1:a
    add('free','把 A 标为空闲',`在偏移 64 释放 24 B。边界标记显示，左邻块${left<a?'空闲':'已占用'}，右邻块${right>a?'空闲':'已占用'}。`,[a])
    const sizes=blocks.slice(left,right+1).map(b=>b.size)
    const combined=sizes.reduce((sum,n)=>sum+n,0)
    blocks.splice(left,sizes.length,{name:'空闲',start:blocks[left].start,size:combined})
    add('merge',sizes.length===1?'保留独立空闲块':'合并相邻空闲块',
      sizes.length===1?'A 两侧都已分配，释放的 24 B 保持独立。':`${sizes.join(' + ')} = ${combined} B。更新合并区两端的标记，原边界不再划分块。`,
      [left])
    return frames
  }
}

const collection:Demo={
  title:'哪些对象还能从根到达',
  how:'每块大小为 16 B。实线表示指针，虚线表示一个数值恰好像指向 E 的地址。切换根和识别方式，比较这一轮能回收的字节数。',
  controls:[select('识别方式',['精确识别','保守识别']),select('真实根指针',['指向 A','指向 A 和 D','无'],'roots')],
  presets:[
    {label:'孤立的环',params:{mode:'精确识别',roots:'指向 A'}},
    {label:'可能的指针',params:{mode:'保守识别',roots:'指向 A'}},
    {label:'额外的根',params:{mode:'精确识别',roots:'指向 A 和 D'}},
    {label:'移除根',params:{mode:'精确识别',roots:'无'}},
  ],
  build({mode,roots}){
    const ids=['A','B','C','D','E','F']
    const direct=roots==='无'?[]:roots==='指向 A'?['A']:['A','D']
    const conservative=mode==='保守识别'
    const edges:Record<string,string[]>={R:conservative?[...direct,'E']:direct,A:['B','C'],B:[],C:['A'],D:['E'],E:['D'],F:[]}
    const positions:Record<string,[number,number]>={R:[8,50],A:[35,24],B:[68,10],C:[68,39],D:[35,76],E:[68,76],F:[92,50]}
    const marked=new Set<string>(),freed=new Set<string>()
    const result:Frame[]=[]
    const show=(title:string,text:string,active:string,phase:string)=>{
      const done=phase==='reset'
      result.push({
        ...step(title,text,{
          kind:'graph',
          nodes:Object.entries(positions).map(([id,[x,y]])=>({
            id,x,y,label:id==='R'?'根':id,active:id===active,shape:id==='R'?'rect':'circle',
            note:id==='R'?'':freed.has(id)?'空闲':done?'保留':marked.has(id)?'已标记':'',
            tone:id==='R'?'blue':freed.has(id)?'gray':marked.has(id)||done?'teal':'amber',
          })),
          edges:Object.entries(edges).flatMap(([from,to])=>to.map(id=>({
            from,to:id,active:from===active,dashed:from==='R'&&id==='E',
            bend:edges[id]?.includes(from)?0.26:0,
          }))).filter(edge=>!freed.has(edge.from)&&!freed.has(edge.to)),
          caption:mode+' · '+roots,footer:`标记 ${marked.size} 块 · 已回收 ${freed.size*16} B`,
        },title),
        data:{phase,marked:[...marked],freed:[...freed],bytes:freed.size*16},
      })
    }
    show('从根开始','暂时停止修改引用关系。六个对象共占 96 B，标记位都已清零。先看根里保存了哪些值。','R','start')
    const queue=[...edges.R]
    show('扫描根集合',conservative?'根里另有一个整数，看起来像 E 的地址。保守识别把它也当作可能的引用。':'已知哪些字段确实是指针，根里的普通整数不参与遍历。','R','roots')
    while(queue.length){
      const id=queue.shift()!
      if(marked.has(id))continue
      marked.add(id)
      const next=edges[id].filter(n=>!marked.has(n)&&!queue.includes(n))
      queue.push(...next)
      show(`标记 ${id}`,`沿指针到达 ${id}。`+(next.length?`把 ${next.join('、')} 放入待查队列。`:'没有新的对象需要加入。')+'已标记对象不会重复展开。',id,'mark')
    }
    const dead=ids.filter(id=>!marked.has(id))
    show('遍历结束',`共标记 ${marked.size} 块。检查整个堆，${dead.join('、')} 没有标记。即便对象互相引用，也得有从根出发的路径才能被保留。`,'','sweep')
    for(const id of dead){
      freed.add(id)
      show(`回收 ${id}`,`将 ${id} 的 16 B 交回分配器。累计回收 ${freed.size} 块，共 ${freed.size*16} B。`,id,'free')
    }
    marked.clear()
    show('清除保留块的标记',`为下一轮收集复位。还保留 ${ids.length-freed.size} 块，占 ${(ids.length-freed.size)*16} B。`+(conservative&&!direct.includes('D')?'本轮有两个对象因保守判断被额外保留。':''),'','reset')
    return result
  }
}

const strings:Demo={
  title:'安全地追加一段文本',
  how:'缓冲区容量为 8 B，已有 4 个单字节字符。容量上限 16 B，始终为结尾的空字符预留 1 B。模拟追加及扩容失败时的处理。',
  controls:[select('扩容条件',['可扩容','分配失败','固定容量']),num('追加的单字节字符数',6,1,16,'count')],
  presets:[
    {label:'刚好装满',params:{mode:'固定容量',count:'3'}},
    {label:'申请新空间',params:{mode:'可扩容',count:'6'}},
    {label:'保留原串',params:{mode:'分配失败',count:'6'}},
    {label:'超出上限',params:{mode:'可扩容',count:'12'}},
  ],
  build({mode,count}){
    const add=+count,limit=mode==='固定容量'?8:16
    let length=4,capacity=8
    const frames:Frame[]=[]
    const show=(phase:string,title:string,text:string,accepted:boolean|null=null)=>{
      const remaining=capacity-length-1
      const labels=range(16).map(i=>i>=capacity?'—':i<4?'原':i<length?'新':i===length?'NUL':'空')
      frames.push({
        ...step(title,text,{
          kind:'matrix',w:4,h:4,labels,visited:range(length),
          active:phase==='commit'?range(add+1).map(i=>i+4):phase==='grow'?range(8).map(i=>i+8):[length],
          title:'每格 1 B，按行从左往右',caption:`长度 ${length} · 容量 ${capacity} B · 可追加 ${remaining} B`,
          footer:'NUL 是结尾空字符，横线是尚未分配的空间',
        },title),
        data:{phase,length,capacity,limit,accepted,remaining},
      })
    }
    show('start','确认原串完整',`目前有 4 个字符和 1 个结尾空字符。计划再追加 ${add} 个单字节字符。本次允许的总容量上限为 ${limit} B。`)
    show('check','先用减法检查上限',`已知原串连同结尾不超过上限。先算 ${limit} − 4 − 1 = ${limit-5}，用追加量和它比较，可在计算总长度前排除超限请求。`)
    if(add>limit-5){
      show('limit','追加量超限',`${add} 大于 ${limit-5}，无法完整存入。跳过扩容和写入。`)
      show('reject','返回容量不足','缓冲区仍由原指针持有，原串及结尾都没有变化。调用方可据返回状态调整输入。',false)
      return frames
    }
    const needed=5+add
    show('need','核对当前容量',`4 + ${add} + 1 = ${needed} B。`+(needed<=capacity?'当前容量已经足够。':'当前容量为 8 B，需要扩容。'))
    if(needed>capacity){
      if(mode==='分配失败'){
        show('reject','保留原有指针','realloc 返回空指针。用临时指针接收结果，失败时保持原来的指针、长度与容量，返回失败。',false)
        return frames
      }
      capacity=16
      show('grow','成功扩容','用临时指针接收 realloc 的结果。确认成功后才更新指针与容量，新空间仍需在读取前写入。')
    }
    length+=add
    show('commit','更新字符串',`写入 ${add} 个字符，再把空字符放到下标 ${length}。新长度为 ${length}，占用 ${length+1} B。`,true)
    return frames
  }
}

export const demos:Record<string,Demo>={
  '9.1':addressing,'9.2':spaces,'9.3':paging,'9.4':sharing,'9.5':protection,'9.6':translation,
  '9.7':linux,'9.8':mapping,'9.9':allocator,'9.10':collection,'9.11':strings,
}

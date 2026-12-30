import {ReadingMusic} from './ReadingMusic'
import {CourseSwitcher, ShelfLink} from './CourseSwitcher'
import {ProjectLinks} from './Credits'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, ChevronDown, ChevronRight, CircleCheck, FlaskConical, LibraryBig, ListChecks, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Settings2, Sun, type LucideIcon } from 'lucide-react'
import { chapters, getChapter, keyForTopic, sections, summaries, type Section, type Chapter } from '@/course'
import { go, type Area, type Book } from '@/lib/useBook'
import { cn } from '@/lib/utils'
import { Logo, ProgressBar, Tool, Pane } from './Common'
import { registry } from '@/lab'
import {AnimatePresence,motion} from 'motion/react'

const tabs:[Area,string,LucideIcon][]=[['learn','课程学习',BookOpen],['labs','实验室',FlaskConical],['practice','练习',ListChecks],['library','我的学习',LibraryBig]]
export function Header({book,toggle,collapsed,search,settings}:{book:Book;toggle:()=>void;collapsed:boolean;search:()=>void;settings:()=>void}){
  const {route,update,dark}=book
  const [reading,hideTabs]=useState(false)
  const inLesson=route.area==='learn'||(route.area==='labs'&&['demo','workbench'].includes(route.anchor))
  useEffect(()=>{
    if(inLesson){hideTabs(false);return}
    let last=window.scrollY
    hideTabs(false)
    const onScroll=()=>{
      const now=window.scrollY
      if(now<55||now<last-9){hideTabs(false);last=now}
      else if(now>last+28){hideTabs(true);last=now}
    }
    window.addEventListener('scroll',onScroll,{passive:true})
    return ()=>window.removeEventListener('scroll',onScroll)
  },[route,inLesson])
  return <header className={cn('app-header',reading&&'on-page',inLesson&&'lesson-bar')}>
    <div className="brand-area">
      <Tool label="打开目录" className="mobile-menu" onClick={toggle}><Menu/></Tool>
      <div className="cs-trail">
        <ShelfLink/>
        <a href="#/home" className="brand" aria-label="深入理解计算机系统，返回首页"><Logo/><b>CS:APP</b><span>第 3 版</span></a>
      </div>
      {collapsed&&<Tool label="展开目录" className="show-toc" onClick={toggle}><PanelLeftOpen/></Tool>}
    </div>
    <nav className="nav-tabs" aria-label="主导航">{tabs.map(([id,label,Icon])=><a key={id} href={'#/'+id+(id==='learn'?'/'+book.data.last:'')} aria-current={route.area===id?'page':undefined}>{route.area===id&&<motion.i className="nav-glass" layoutId="main-tab-lens" transition={book.reduced?{duration:0}:{type:'spring',stiffness:410,damping:36,mass:.95}}/>}<Icon size={18}/><span>{label}</span></a>)}</nav>
    <div className="header-actions">
        <ReadingMusic/>
        <CourseSwitcher current="csapp-lab"/>
      <button className="search-launch" onClick={search} aria-label="搜索章节和知识点"><Search size={17}/><span>搜索知识点</span><kbd>{/Mac|iPhone|iPad/i.test(navigator.platform)?'⌘ K':'Ctrl K'}</kbd></button>
      <Tool label={dark?'切换到浅色':'切换到深色'} onClick={()=>update({theme:dark?'light':'dark'})}>{dark?<Sun/>:<Moon/>}</Tool>
      <Tool label="阅读设置" onClick={settings}><Settings2/></Tool>
    </div>
  </header>
}
function ChapterRow({book,chapter,open,toggle,close}:{book:Book;chapter:Chapter;open:boolean;toggle:()=>void;close:()=>void}){
  const cid=chapter.id
  const selected=getChapter(book.route.id)===chapter&&book.route.area==='learn'
  const review=selected&&book.route.anchor==='review'&&!!summaries[cid]?.summary
  const done=chapter.sections.every(s=>book.data.done.includes(s.id))
  const n=Number.isNaN(+cid)?cid:cid.padStart(2,'0')
  return <div className={cn('chapter-row',selected&&'in-chapter',open&&'opened')}>
    <button className="chapter-trigger" aria-expanded={open} title={chapter.title} onClick={toggle}>
      <span className="chapter-no">{done?<CircleCheck size={17}/>:n}</span>
      <span className="chapter-title">{chapter.short}</span><ChevronRight className="disclose" size={15}/>
    </button>
    <AnimatePresence initial={false}>{open&&<motion.div key="toc" initial={{height:0,opacity:.25}} animate={{height:'auto',opacity:1}} exit={{height:0,opacity:0}} transition={{height:{duration:book.reduced?0:.31,ease:[.22,1,.36,1]},opacity:{duration:book.reduced?0:.2}}} className="contents-wrap"><div className="chapter-contents">
      {chapter.sections.map(s=><a key={s.id} href={'#/learn/'+s.id} onClick={close} aria-current={book.route.id===s.id&&selected&&!review?'page':undefined} className={cn(book.data.done.includes(s.id)&&'studied')}>
        <span className="toc-indicator">{book.data.done.includes(s.id)&&<Check size={11} strokeWidth={3}/>}</span>
        <span className="section-no">{s.id}</span>
        <span>{s.title}</span>
      </a>)}
      {summaries[cid]?.summary&&<a className="chapter-summary-link" href={'#/learn/'+chapter.sections.at(-1)!.id+'/review'} aria-current={review?'page':undefined} onClick={close}><span className="toc-indicator"/><span className="section-no">{summaries[cid].summary![0]}</span>本章回顾</a>}
    </div></motion.div>}</AnimatePresence>
  </div>
}

export function Sidebar({book,hide,closeMobile}:{book:Book;hide:()=>void;closeMobile:()=>void}){
  const cid=getChapter(book.route.id).id
  const [open,setOpen]=useState([cid])
  const scroller=useRef<HTMLElement>(null)
  useEffect(()=>{
    setOpen(p=>p.includes(cid)?p:[cid])
    const region=scroller.current
    if(book.route.area!=='learn'||!region)return
    // Reveal on navigation only. An exiting chapter may briefly contain the old link.
    const reveal=()=>{
      const current=region.querySelector('.in-chapter [aria-current="page"]')
      if(!current||!region.clientHeight)return
      const box=region.getBoundingClientRect(), pos=current.getBoundingClientRect()
      if(pos.top<box.top+3||pos.bottom>box.bottom-8)region.scrollTop+=pos.top-box.top-76
    }
    // The second pass accounts for the height animation. Give the user priority
    // if they start browsing before that animation settles.
    const inputs=['wheel','pointerdown','keydown','click']
    const frame=requestAnimationFrame(reveal)
    const end=setTimeout(()=>{reveal();cancel()},335)
    const cancel=()=>{
      cancelAnimationFrame(frame)
      clearTimeout(end)
      for(const event of inputs)region.removeEventListener(event,cancel)
    }
    for(const event of inputs)region.addEventListener(event,cancel,{passive:true})
    return cancel
  },[cid,book.route.id,book.route.area,book.route.anchor==='review'])
  const {done}=book.data
  return <div className="sidebar-content">
    <div className="toc-head"><span>章节目录</span><Tool label="收起目录" className="side-close" onClick={hide}><PanelLeftClose/></Tool></div>
    <nav className="drawer-tabs" aria-label="主导航">
      {tabs.map(([id,label,Icon])=><a key={id} href={'#/'+id+(id==='learn'?'/'+book.data.last:'')}
        aria-current={book.route.area===id?'page':undefined} onClick={closeMobile}>
        <Icon size={18}/>{label}
      </a>)}
    </nav>
    <nav className="chapter-list" aria-label="课程目录" ref={scroller}>
      {chapters.map(c=><ChapterRow chapter={c} book={book} key={c.id} open={open.includes(c.id)} close={closeMobile}
        toggle={()=>setOpen(p=>p.includes(c.id)?p.filter(s=>s!==c.id):[...p,c.id])}/>)}
    </nav>
    <button className="course-progress" onClick={()=>{closeMobile();go('library')}}>
      <span><span>学习进度</span><span className="progress-readout">{done.length} / {sections.length} 节</span></span>
      <ProgressBar done={done.length} total={sections.length}/>
    </button>
    <ProjectLinks/>
  </div>
}

type Hit={id:string;key:string;name:string;description:string;anchor:string;score:number;page:number}
const ascii=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[\s·\-‐]/g,'')
const keywords:Record<string,string>={
  '1.1':'bit byte ASCII 上下文 字节 位串 编码',
  '1.2':'compiler GCC 预处理 编译 汇编 链接', '1.4':'DMA 总线 CPU', '1.9':'Amdahl 加速比 并发 并行 抽象',
  '2.1':'big endian little endian 大端 小端 字节序 布尔 位运算 移位 十六进制',
  '2.2':'two’s complement 补码 截断 类型转换 无符号 扩展','2.3':'overflow 溢出 整数运算',
  '2.4':'float double IEEE 754 浮点数 NaN 舍入 阶码 尾数',
  '3.2':'assembly 汇编 x86-64 objdump 反汇编', '3.4':'寄存器 movq %rax 寻址 %rsp',
  '3.5':'lea 算术运算','3.6':'条件码 跳转 分支 switch 循环','3.7':'stack 栈帧 递归 call ret 过程调用 参数',
  '3.8':'数组 数组寻址 指针运算', '3.9':'结构体 联合体 数据对齐 struct union','3.10':'指针 栈保护 GDB','3.11':'SSE AVX SIMD',
  '4.1':'Y86-64 指令集 ISA 寄存器 工作台','4.2':'HCL 电路 时钟','4.3':'SEQ 单周期 CPU',
  '4.4':'pipeline 吞吐量 流水线 延迟','4.5':'PIPE 冒险 转发 暂停 气泡 分支预测',
  '5.2':'CPE 每元素周期数','5.7':'指令级并行 延迟界限 吞吐量界限','5.8':'循环展开 loop unrolling','5.9':'多累积变量 重新结合','5.14':'profiling 性能瓶颈',
  '6.1':'SRAM DRAM SSD 磁盘','6.2':'locality 时间局部性 空间局部性','6.4':'cache 缓存 组相联 不命中 直接映射 LRU 写回',
  '6.5':'cache 矩阵 遍历','6.6':'memory mountain 存储器山 矩阵乘法 分块 缓存',
  '7.2':'static linker 链接器', '7.4':'ELF 目标文件','7.6':'强符号 弱符号 符号解析','7.7':'relocation 重定位','7.10':'动态链接 动态库','7.12':'PLT GOT PIC 位置无关代码',
  '8.1':'ECF 异常 中断 故障','8.2':'process 进程 上下文切换','8.4':'fork waitpid execve 进程控制 僵尸进程','8.5':'signal 信号 SIGCHLD','8.6':'setjmp longjmp',
  '9.3':'页表 缺页 PTE','9.6':'MMU TLB VPN PPN 地址翻译','9.8':'mmap 写时复制 COW','9.9':'malloc free heap 堆 碎片 边界标记 分配器','9.10':'GC mark sweep 垃圾回收',
  '10.1':'Unix I/O 系统调用','10.5':'RIO 短计数 缓冲区','10.8':'文件描述符 共享文件 fd','10.9':'dup2 重定向',
  '11.2':'局域网 以太网 路由','11.3':'IP DNS TCP 地址 域名','11.4':'socket connect bind listen accept 套接字','11.5':'Web HTTP GET CGI','11.6':'TINY 服务器',
  '12.2':'select IO 多路复用 事件驱动','12.3':'pthread 线程','12.5':'semaphore mutex 信号量 互斥 同步 生产者 消费者','12.7':'线程安全 可重入 竞争 死锁 deadlock',
  'A.1':'errno POSIX GAI 错误处理','A.2':'wrapper 包装函数'
}
function indexSection(s:Section){
  const chapter=getChapter(s.id)
  const records=[{key:s.id,name:s.title,page:s.page,body:[s.lead,s.example.code,...s.quiz.map(q=>q[0]),keywords[s.id]??'',registry[s.id]?.title??'',s.example.title,s.example.explain].join(' '),anchor:''},
    ...s.topics.map(t=>({key:t[0],name:t[1],page:t[2],body:t[3]+t[4],anchor:keyForTopic(t[0])}))]
  const m=summaries[chapter.id]
  if(chapter.sections.at(-1)===s){
    if(m?.summary)records.push({key:m.summary[0],name:chapter.title+' · 本章总结',page:m.summary[1],body:m.takeaways.join(' '),anchor:'review'})
    if(m?.references)records.push({key:chapter.id+'·参考',name:chapter.title+' · 参考文献',page:m.references[1],body:m.reading,anchor:'review'})
  }

  return records.map(it=>({...it,id:s.id,term:ascii(it.name),content:ascii(it.body),description:chapter.title+' · 第 '+it.page+' 页'}))
}
const searchIndex=sections.flatMap(indexSection)
export function findHits(query:string):Hit[]{
  const q=ascii(query.toUpperCase().replace(/^([AB])\s+(?=\d)/,'$1.'))
  if(!q)return []
  return searchIndex.map(r=>({...r,score:ascii(r.key)===q?0:r.term===q?1:r.term.startsWith(q)?2:ascii(r.key).startsWith(q+'.')?3:r.term.includes(q)?4:ascii(keywords[r.id]??'').includes(q)&&!r.anchor?5:r.content.includes(q)?6:99})).filter(h=>h.score<99).sort((a,b)=>a.score-b.score).slice(0,80)
}
export function SearchBox({recent,close}:{recent:readonly string[];close:()=>void}){
  const [query,change]=useState('')
  const [choice,select]=useState(0)
  const hits=useMemo(()=>findHits(query),[query])
  const active=hits[choice]
  const empty=!!query.trim()&&!hits.length
  const listId=useId()
  const optionId=(hit:Hit)=>listId+'-'+hit.id+'-'+hit.key+'-'+hit.anchor
  const input=useRef<HTMLInputElement>(null)
  const results=useRef<HTMLDivElement>(null)
  const search=(value:string)=>{change(value);select(0)}
  const choose=(h:Hit)=>{go('learn',h.id,h.anchor);close()}
  useLayoutEffect(()=>{
    const list=results.current
    if(!list)return
    if(choice===0)list.scrollTop=0
    else list.children[choice]?.scrollIntoView({block:'nearest'})
  },[choice,query])
  return <Pane open className="search-dialog" title="搜索课程" close={close} hideHeading>
    <div className="search-field">
      <Search size={21} aria-hidden/>
      <input ref={input} type="search" role="combobox" placeholder="输入章节、知识点或术语" aria-label="搜索内容"
        aria-autocomplete="list" aria-expanded={!!hits.length} aria-controls={listId}
        aria-activedescendant={active?optionId(active):undefined} aria-describedby={listId+'-help'}
        autoComplete="off" autoFocus value={query} onChange={e=>search(e.target.value)} onKeyDown={e=>{
          if(e.nativeEvent.isComposing||e.nativeEvent.keyCode===229||!active||e.ctrlKey||e.metaKey||e.altKey)return
          if(e.key==='Enter'){e.preventDefault();choose(active)}
          if(e.key==='ArrowDown'||e.key==='ArrowUp'){
            e.preventDefault()
            select((choice+(e.key==='ArrowDown'?1:-1)+hits.length)%hits.length)
          }
        }}/>
      <span id={listId+'-help'} className="sr-only">用上下方向键选择搜索结果，按回车打开。</span>
    </div>
    {!query.trim()&&<div className="search-start">
      <h3>常用知识点</h3>
      <div className="chips">{['补码','IEEE 754','栈帧','Y86-64','缓存','TLB','套接字','死锁'].map(k=><button key={k} onClick={()=>{search(k);input.current?.focus({preventScroll:true})}}>{k}</button>)}</div>
      {recent.length>0&&<><h3>最近学习</h3>
      {recent.slice(0,4).map(id=><button key={id} className="recent-link" onClick={()=>{go('learn',id);close()}}><BookOpen size={17}/>{id}　{getChapter(id).sections.find(s=>s.id===id)?.title}</button>)}</>}
    </div>}
    <div id={listId} hidden={!hits.length} className={hits.length?'search-results':undefined} ref={results} role="listbox" aria-label="搜索结果">
      {hits.map((r,i)=><button key={optionId(r)} id={optionId(r)} role="option" tabIndex={-1}
        aria-selected={i===choice} onFocus={()=>select(i)} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(r)}>
        <span>{r.key}</span><div><b>{r.name}</b><small>{r.description}</small></div><ChevronRight size={16} aria-hidden/>
      </button>)}
    </div>
    <div className={empty?'empty-small':'sr-only'} role="status">
      {empty?'没有找到“'+query+'”。可以换用章节号或更短的术语。':hits.length?'显示 '+hits.length+' 条搜索结果。':''}
    </div>
  </Pane>
}

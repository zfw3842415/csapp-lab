// The printed contents, independent of the PDF's incomplete electronic outline.
export type Chapter = { id:string; title:string; short:string; page:number; end:number; sections:Section[] }
export type Topic = [id:string,title:string,page:number,text:string,example:string]
export type Question = [question:string,options:string[],reason:string]
export type Section = {
  id:string;title:string;page:number;lead:string;topics:Topic[]
  example:{title:string;code:string;explain:string}
  quiz:Question[]
}
export type Summary = {
  summary?:[string,number];references?:[string,number];homework?:number;answers?:number
  takeaways:string[];reading:string
}
export const parts = [
  {from:'1',name:'导读',title:'计算机系统漫游'},
  {from:'2',name:'第一部分',title:'程序结构和执行'},
  {from:'7',name:'第二部分',title:'在系统上运行程序'},
  {from:'10',name:'第三部分',title:'程序间的交互和通信'},
  {from:'A',name:'附录',title:'错误处理'}
]
export const plan:[string,string,string,number,number,string,number[]][]=[
  ['1','计算机系统漫游','计算机系统漫游',1,20,'信息就是位＋上下文|程序被其他程序翻译成不同的格式|了解编译系统如何工作是大有益处的|处理器读并解释储存在内存中的指令|高速缓存至关重要|存储设备形成层次结构|操作系统管理硬件|系统之间利用网络通信|重要主题',[1,3,4,5,9,9,10,14,16]],
  ['2','信息的表示和处理','信息的表示和处理',22,87,'信息存储|整数表示|整数运算|浮点数',[24,41,60,75]],
  ['3','程序的机器级表示','程序的机器级表示',109,216,'历史观点|程序编码|数据格式|访问信息|算术和逻辑操作|控制|过程|数组分配和访问|异质的数据结构|在机器级程序中将控制与数据结合起来|浮点代码',[110,113,119,119,128,135,164,176,183,192,204]],
  ['4','处理器体系结构','处理器体系结构',243,325,'Y86-64 指令集体系结构|逻辑设计和硬件控制语言 HCL|Y86-64 的顺序实现|流水线的通用原理|Y86-64 的流水线实现',[245,256,264,282,288]],
  ['5','优化程序性能','优化程序性能',341,392,'优化编译器的能力和局限性|表示程序性能|程序示例|消除循环的低效率|减少过程调用|消除不必要的内存引用|理解现代处理器|循环展开|提高并行性|优化合并代码的结果小结|一些限制因素|理解内存性能|应用：性能提高技术|确认和消除性能瓶颈',[342,345,347,350,353,354,357,366,369,377,378,382,387,388]],
  ['6','存储器层次结构','存储器层次结构',399,450,'存储技术|局部性|存储器层次结构|高速缓存存储器|编写高速缓存友好的代码|综合：高速缓存对程序性能的影响',[399,418,421,425,440,444]],
  ['7','链接','链接',464,496,'编译器驱动程序|静态链接|目标文件|可重定位目标文件|符号和符号表|符号解析|重定位|可执行目标文件|加载可执行目标文件|动态链接共享库|从应用程序中加载和链接共享库|位置无关代码|库打桩机制|处理目标文件的工具',[465,466,466,467,468,470,478,483,484,485,487,489,492,496]],
  ['8','异常控制流','异常控制流',501,550,'异常|进程|系统调用错误处理|进程控制|信号|非本地跳转|操作进程的工具',[502,508,512,513,526,546,550]],
  ['9','虚拟内存','虚拟内存',559,613,'物理和虚拟寻址|地址空间|虚拟内存作为缓存的工具|虚拟内存作为内存管理的工具|虚拟内存作为内存保护的工具|地址翻译|案例研究：Intel Core i7/Linux 内存系统|内存映射|动态内存分配|垃圾收集|C 程序中常见的与内存有关的错误',[560,560,561,565,567,567,576,582,587,605,609]],
  ['10','系统级 I/O','系统级 I/O',622,640,'Unix I/O|文件|打开和关闭文件|读和写文件|用 RIO 包健壮地读写|读取文件元数据|读取目录内容|共享文件|I/O 重定向|标准 I/O|综合：我该使用哪些 I/O 函数？',[622,623,624,625,626,632,633,634,637,638,638]],
  ['11','网络编程','网络编程',642,678,'客户端-服务器编程模型|网络|全球 IP 因特网|套接字接口|Web 服务器|综合：TINY Web 服务器',[642,643,646,652,665,671]],
  ['12','并发编程','并发编程',681,722,'基于进程的并发编程|基于 I/O 多路复用的并发编程|基于线程的并发编程|多线程程序中的共享变量|用信号量同步线程|使用线程提高并行性|其他并发问题',[682,684,691,696,698,710,716]],
  ['A','错误处理','错误处理',729,732,'Unix 系统中的错误处理|错误处理包装函数',[729,731]],
]
export const chapterOf = (id:string)=>id.split('.')[0]
export const chapterNumber = (id:string)=>id==='A'?'附录 A':'第 '+id+' 章'
// The scan goes directly from printed page 619 to the third part divider, p.621.
export const pdfPage = (n:number)=> n<=619 ? n+36 : Math.max(621,n)+35
export const printedPage = (pdf:number)=>pdf<37||pdf>772?0:pdf-(pdf<=655?36:35)
export const outline=plan.map(([id,title,short,page,end,labels,pages])=>({
  id,title,short,page,end,
  sections:labels.split('|').map((title,i)=>({title,id:id+'.'+(i+1),page:pages[i]}))
}))
export const sectionCount=outline.reduce((total,c)=>total+c.sections.length,0)

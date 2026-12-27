# 课程、数据与素材来源

## 课程范围

本项目依据 Randal E. Bryant、David R. O’Hallaron 著，龚奕利、贺莲译，机械工业出版社《深入理解计算机系统》原书第 3 版中文版的目录、概念和页码组织。各节用独立的文字、数字、示例程序、自测和图解讲解相应主题。

[教材配套网站](https://csapp.cs.cmu.edu/3e/home.html)提供原作者的课程资料及勘误入口。[Web Asides](https://csapp.cs.cmu.edu/3e/waside.html) 是课外扩展阅读。项目由 [George](https://github.com/zfw3842415) 制作，属于独立学习工具，与教材作者、出版社和学校无隶属关系。公开仓库及公开下载版不附原书 PDF。

章节起始页、分节次序和章末导航见 [outline.ts](src/course/outline.ts) 及 [notes](src/course/notes)。章节各自的 `meta-*.json` 包含总结、延伸阅读及适用的作业和习题答案位置。读者可以在浏览器中选取自己的 PDF。页面索引基于 775 页扫描版，印刷 1–619 页加 36 得 PDF 页码，印刷 621–737 页加 35。未单列的印刷第 620 页跳至第三部分扉页。

## 存储器山

[教材作者的存储器山图集](https://csappbook.blogspot.com/2017/05/a-gallery-of-memory-mountains.html)启发了通过工作集与步长解释局部性的实验。本站的曲面、投影、网格、剖面和测量数据均由本项目生成。

- [测量函数](src/cover/probe.ts) 分配 `Float64Array`，用八个累加器分组读取数据，处理最后不足一组的元素。每个元素占 8 B，工作集由 8 KiB 增长到 64 MiB，中间交替采集 2 的幂和其 1.5 倍，共 27 种范围。步长为 1–16 个元素，共 432 个测量点。
- 有效读取速率等于访问元素数乘以 8 B 再除以计时的纳秒数，数值单位为十进制 GB/s。一次跨越较大步长的访问可能触发整行搬运。有效数据速率和硬件总线流量是不同指标。
- [示例数据](src/cover/data.json) 用 [sample.mjs](scripts/sample.mjs) 在 Node.js 中启动五个独立进程分轮采集。每一轮预热后，各点进行九次计时，按读速率取中位数。最后将五轮对应位置的中位数作为展示值。可运行 `npm run sample --silent` 获得一轮本机数据。
- 浏览器的可选本机实验采用 Web Worker，每个点预热后计时五次取中位数。结果可下载为 CSV。刷新页面后回到示例数据。JavaScript 引擎、计时精度、预取、其他程序占用和设备温度均会影响测量。请把图形用于比较访问模式，避免据此推断精确的缓存容量。
- [几何与插值](src/cover/surface.ts) 将两轴的采样点按索引等距排布。平滑模式使用可分离的 1∶2∶1 加权核和限制斜率的三次插值。关闭平滑可查看经过原始采样点的曲面。读数、CSV 和[剖面](src/cover/slice.ts)始终取自测量表。第一条缓存行的示意假设行长 64 B、数组首地址按行对齐。
- [绘制代码](src/cover/render.ts) 利用 WebGL 2 渲染，并提供 Canvas 2D 回退。拖动会改变真实三维投影，选点会更新工作集与步长。用户启用减弱动态效果时，省去入场和惯性运动。

## 其他模型的适用范围

- 第 2 章用小位宽示例方便逐位核算。浮点操作图使用 1 位符号、3 位阶码和 4 位小数的教学格式。知识讲解另述 IEEE 754 单精度与双精度。
- 第 3 章以 x86-64 为主。第 4 章采用教学指令集 Y86-64，工作台独立实现汇编、解码、顺序执行和回退。扩展指令 `iaddq` 独立标记。流水线教学图使用小型受控指令序列。
- 第 5、6 章的周期与未命中模型用于比较同一组假设下的设计，真实测量单列在存储器山中。
- 第 7 章区分旧式公共符号规则和现代工具链默认值，参看 [GCC 10 移植说明](https://gcc.gnu.org/gcc-10/porting_to.html)。动态加载的语义可对照 [dlopen(3)](https://man7.org/linux/man-pages/man3/dlopen.3.html) 和 [dlsym(3)](https://man7.org/linux/man-pages/man3/dlsym.3.html)。
- 异常、进程、内存、文件、网络和并发实验在浏览器内计算状态变化。实验不会启动真实进程、访问系统文件或向示例中的服务器发包。成本与延迟参数供推演使用。

## 视觉与交互

- [Well-Kept Secrets](https://well-kept-secrets.vercel.app/) 的分段阅读方式和 [Mechanical Watch](https://ciechanow.ski/mechanical-watch/) 的直接操控图解是设计参考。
- [Apple 的 Motion 指南](https://developer.apple.com/design/human-interface-guidelines/motion)、[Designing Fluid Interfaces](https://developer.apple.com/videos/play/wwdc2018/803/) 与 [Material Design 的可访问设计](https://m3.material.io/foundations/accessible-design/overview) 用于参考运动、焦点、触控反馈和减弱动态效果的设计。本站不代表这些组织，也未获得官方认证。
- 课程沿用作者 [编译原理交互课程](https://github.com/zfw3842415/dragon-book-lab) 的学习记录、导航和播放器框架，为本书重做了图解、内容、实验和阅读器适配。每个实验都从输入参数计算帧，状态与标注同步更新。首页图标、实验缩略图和专属示意图见 [cover](src/cover)、[visuals](src/visuals) 与 [LabTools](src/components/LabTools.tsx)。
- 交互组件使用 [shadcn/ui](https://ui.shadcn.com/docs/components/carousel)、[Radix](https://www.radix-ui.com/)、[Sonner](https://github.com/emilkowalski/sonner)、[Embla Carousel](https://github.com/davidjerleke/embla-carousel) 和 [Motion](https://motion.dev/)。通用图标使用 [Lucide](https://lucide.dev/)，GitHub 标志指向[项目源码](https://github.com/zfw3842415/csapp-lab)，见 [GitHub 标志规范](https://brand.github.com/foundations/logo)。
- 拉丁字体为 Inter 与 JetBrains Mono，中文使用设备字体。阅读器使用 [PDF.js](https://github.com/mozilla/pdf.js)、OpenJPEG 和随 PDF.js 分发的部分 CMap。对应许可见 [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt)。

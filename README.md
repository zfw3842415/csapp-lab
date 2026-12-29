# 深入理解计算机系统 · CS:APP Lab

[打开交互课程](https://zfw3842415.github.io/csapp-lab/) · [Y86-64 工作台](https://zfw3842415.github.io/csapp-lab/#/labs/4.1/workbench) · [存储器山](https://zfw3842415.github.io/csapp-lab/#/mountain) · [实验室](https://zfw3842415.github.io/csapp-lab/#/labs) · [随堂练习](https://zfw3842415.github.io/csapp-lab/#/practice)

在页头点击九点图标可切换课程，或回到 [CS Labs 课程书架](https://zfw3842415.github.io/cs-labs/) 搜索四门课程的小节与实验。

由 [George · @zfw3842415](https://github.com/zfw3842415) 制作。课程按《深入理解计算机系统》原书第 3 版中文版的章节与印刷页码组织，使用独立编写的中文讲解、算例、程序和可操作图解。

## 从一个问题开始

- [同一个字节怎么变成了负数？](https://zfw3842415.github.io/csapp-lab/#/learn/1.1) 拨动最高位，在无符号和补码之间切换。观察原来的 65 怎样变成 193 和 −63。
- [一条指令在哪一拍停了下来？](https://zfw3842415.github.io/csapp-lab/#/learn/4.5) 先看加载后立即使用的情形，再插入一条独立指令，比较五级流水线。
- [程序为什么会慢在取数上？](https://zfw3842415.github.io/csapp-lab/#/mountain) 在山面上选取读数，切换剖面方向。固定工作集为 64 MiB，分别试步长 1 和 8。
- [同一个虚拟地址会读到什么？](https://zfw3842415.github.io/csapp-lab/#/learn/9.6) 顺着 TLB、页表和缓存，逐段检查地址。
- [两次加一为什么只多了一个？](https://zfw3842415.github.io/csapp-lab/#/learn/12.5) 交换两个线程读写的先后，观察加锁前后共享计数器的变化。

## 课程范围

全书 12 章与附录 A 编成 107 节。目录下的 267 个三级小节各有一个知识点，另有 50 个未再细分的教学小节，共 317 个知识点。每节都可调整实验输入、逐步查看状态、尝试预测、阅读案例并自测。另有各章小结、延伸阅读与原书练习页码。

| 章节 | 入口 | 可以动手做的事 |
| --- | --- | --- |
| 1 | [计算机系统漫游](https://zfw3842415.github.io/csapp-lab/#/learn/1.1) | 翻转位、跟踪程序翻译、比较缓存命中与网络往返 |
| 2 | [信息的表示和处理](https://zfw3842415.github.io/csapp-lab/#/learn/2.1) | 检查字节序、整数溢出和浮点舍入 |
| 3 | [程序的机器级表示](https://zfw3842415.github.io/csapp-lab/#/learn/3.1) | 解读机器码，观察调用栈、数组寻址和结构体对齐 |
| 4 | [处理器体系结构](https://zfw3842415.github.io/csapp-lab/#/learn/4.1) | 改写 Y86-64，跟踪条件码、数据通路和流水线 |
| 5 | [优化程序性能](https://zfw3842415.github.io/csapp-lab/#/learn/5.1) | 改变循环展开和依赖链，比较估算的每元素周期数 |
| 6 | [存储器层次结构](https://zfw3842415.github.io/csapp-lab/#/learn/6.1) | 改变组相联度、访问序列和矩阵循环顺序 |
| 7 | [链接](https://zfw3842415.github.io/csapp-lab/#/learn/7.1) | 解析符号、选择归档成员、逐字节观察重定位 |
| 8 | [异常控制流](https://zfw3842415.github.io/csapp-lab/#/learn/8.1) | 跟踪进程创建、信号递送和非本地跳转 |
| 9 | [虚拟内存](https://zfw3842415.github.io/csapp-lab/#/learn/9.1) | 翻译地址、检查权限、分配和合并堆块 |
| 10 | [系统级 I/O](https://zfw3842415.github.io/csapp-lab/#/learn/10.1) | 跟踪短计数、共享偏移量和重定向 |
| 11 | [网络编程](https://zfw3842415.github.io/csapp-lab/#/learn/11.1) | 合并往返、拆解套接字地址、核算 HTTP 报文字节数 |
| 12 | [并发编程](https://zfw3842415.github.io/csapp-lab/#/learn/12.1) | 改变调度、观察竞争、分析锁等待与并行加速 |
| A | [错误处理](https://zfw3842415.github.io/csapp-lab/#/learn/A.1) | 分辨返回值与错误码，观察中断后的重试 |

107 道预测任务与 334 道自测题使用本项目编写的题目和解析。357 个实验预设可直接切换。课程保留 12 章小结和作业、参考文献、练习题答案的原书入口，公开版不收录原书扫描页或完整题库。

## 使用要点

- 用 **Ctrl / ⌘ K** 搜索章节和术语。带有进度的浏览器可以从首页继续上次学习。
- 在实验中拖动时间轴、点选图中元素，或打开“调整输入”改动参数。可切换全屏、深浅色、减弱动态效果与播放速度。
- 工作台有 5 个样例，支持 27 个基础助记符及第 4 章的练习扩展 `iaddq`。模拟内存 64 KiB，单次运行上限 10,000 步，可回退最近 2,048 步。编辑后的程序可下载为 `.ys` 文件。工作台执行的是指令集模拟，流水线时序另见第 4 章图解。
- 存储器山在首次打开时展示预先采集的数据。点击“在此设备测量”才会启动独立线程并分配 64 MiB 数组，测量过程可中止。本机数据只在当前页面，刷新前可以下载 CSV。图示速率只计算程序实际读取的字节。
- 进度、笔记、收藏和答题记录保存在当前浏览器。建议在“我的学习”中导出 JSON 备份，跨设备、跨浏览器或在离线版之间移动时可导入。合并时优先保留本机已有的有效答案和非空笔记。
- 选择“原书”可打开本机的同版 PDF。书页在本地解析，课程不上传所选文件。阅读器按 775 页扫描版校准，印刷第 1 页对应 PDF 第 37 页。该版本从印刷第 619 页跳至第 621 页，后者对应 PDF 第 656 页。其他排版可用 PDF 页码直接定位。

## 离线使用

在课程首页底部点“下载离线版”，将单文件 `offline.html` 保存到设备后，用现代浏览器打开即可。脚本、样式、字体和原书阅读所需的解码器均已内嵌。部分浏览器会限制本地文件的持久存储，建议定期导出记录。

## 本地开发

建议使用 Node.js 22.12 或更新的 22.x 和 npm 10。前端采用 React、TypeScript、Vite、shadcn/ui、Radix、Motion、Sonner 和 Embla Carousel。无需服务器端数据库。

```sh
npm ci
npm run dev
```

```sh
npm test
npm run test:visuals
npm run build
npm run check:release
npm run preview
```

- `npm test` 校验章节、输入边界、实验重放、汇编与执行、进度合并、图形数学及页码映射。
- `npm run test:visuals` 在服务端渲染各节的默认输入、全部预设和完整预测序列，检查空图、异常数值和意外回退。触摸操作与实际排版仍需浏览器验收。
- `npm run build` 生成网页及单文件离线版。公开站点只发布 `dist/` 中的文件，GitHub Pages 从 `gh-pages` 分支的根目录提供服务。入口使用相对资源路径与哈希路由。
- `npm run check:release` 读取 Git 跟踪的源码与静态产物。新增文件应先加入 Git 索引再检查。校验项包括私有文件、意外的大文件、原书内容、站点资源、目录和离线解码器。
- `npm run sample --silent` 产生一份新的存储器山测量表，详情见[数据与来源](SOURCES.md)。

如果你持有可供个人使用的同版教材，可以先构建，再在本机生成个人对照版。输出放在 Git 忽略目录，勿发布含书文件。

```sh
node scripts/offline.mjs --pdf "/path/to/book.pdf" --out tmp/offline/with-book.html
```

## 项目结构

| 目录 | 内容 |
| --- | --- |
| `src/course/` | 目录、页码、知识讲解、样例、题目与预测任务 |
| `src/lab/` | 根据输入重算实验帧与状态 |
| `src/visuals/` | 分节动画、交互探针、实验缩略图 |
| `src/cover/` | 首屏、存储器山测量、立体曲面与剖面 |
| `src/machine/` | 汇编、指令解码、可逆执行与示例 |
| `src/components/` | 学习页、练习、阅读器、搜索和工作台 |
| `tests/` | 数值、数据、协议、运行与学习记录测试 |

[项目作者](https://github.com/zfw3842415) · [参考与素材](SOURCES.md) · [第三方声明](THIRD_PARTY_NOTICES.txt)

## 阅读配乐

顶栏的音符按钮打开配乐面板。点一首曲目开始循环，再点一次暂停。收起面板或切换章节不会中断播放。支持静音、音量调节和 15、30、60 分钟定时暂停。全新页面默认安静，音量和静音偏好仅保存在本机。当前标签页会记住暂停的位置。

《纸上微光》《窗边》《夜航》用 OpenAI Sound 为 CS Labs 创作，经过响度匹配和循环接缝处理。在线版只在点播时加载所选音轨。离线 HTML 包含三首曲目，断网也能播放。构建时根据 src/reading-tracks.json 校验音轨内容。

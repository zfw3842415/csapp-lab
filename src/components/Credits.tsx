import {ArrowUpRight,BookOpen,CodeXml,Download,UserRound} from 'lucide-react'
import '@/styles/credits.css'
export const author='George'
export const profile='https://github.com/zfw3842415'
export const repository=profile+'/csapp-lab'
const online='https://zfw3842415.github.io/csapp-lab/'
const newTab={target:'_blank',rel:'noopener noreferrer'}
export function ProjectLinks(){
  return <div className="project-links">
    <a href={profile} {...newTab} aria-label="项目作者 George 的 GitHub 主页"><UserRound/>{author}</a>
    <a href={repository} {...newTab} aria-label="在 GitHub 查看项目源码"><CodeXml/>项目源码<ArrowUpRight/></a>
  </div>
}
export function ProjectFooter(){
  const single=!!document.querySelector('meta[name="course-edition"]')
  return <footer className="course-credits content-width">
    <div className="credits-top">
      <span>项目作者　<a href={profile} {...newTab}>{author} <span>@zfw3842415</span></a></span>
      <div>
        <a href={repository} {...newTab}><CodeXml/>GitHub 源码<ArrowUpRight/></a>
        {single?<a href={online} {...newTab}>访问在线版<ArrowUpRight/></a>:
          import.meta.env.PROD&&<a href="./offline.html" download="深入理解计算机系统-交互课程.html"><Download/>下载离线版</a>}
      </div>
    </div>
    <div className="credits-book">
      <span><BookOpen/>《深入理解计算机系统》原书第 3 版</span>
      <span>Randal E. Bryant、David R. O’Hallaron 著</span>
      <span>龚奕利、贺莲 译</span>
    </div>
  </footer>
}
export function Sources(){
  return <details className="course-sources">
    <summary>作者、项目与参考资料</summary>
    <p>本交互课程由 <a href={profile} {...newTab}>George · @zfw3842415</a> 制作。<a href={repository} {...newTab}>在 GitHub 查看项目源码</a></p>
    <p>课程按机械工业出版社《深入理解计算机系统》原书第 3 版的章节和页码组织。原著作者为 Randal E. Bryant、David R. O’Hallaron，中文版由龚奕利、贺莲翻译。</p>
    <p>讲义、示例、图解和自测用于辅助学习。公开版不附原书文件，所选 PDF 由浏览器在本地读取。</p>
    <p><a href="https://csapp.cs.cmu.edu/3e/home.html" {...newTab}>教材配套网站</a> · <a href={repository+'/blob/main/SOURCES.md'} {...newTab}>设计参考与素材来源</a></p>
  </details>
}

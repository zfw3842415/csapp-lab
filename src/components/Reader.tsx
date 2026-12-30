import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from './ui/select'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {ShelfLink} from './CourseSwitcher'
import { BookOpen, ChevronLeft, ChevronRight, FileText, LoaderCircle, Minus, Plus, Upload } from 'lucide-react'
import {chapterNumber, outline, parts, pdfPage, printedPage} from '@/course/outline'
import {Button} from './ui/button'
import {Pane,Tool} from './Common'
import {getDocument, OPS, PDFWorker, type PDFDocumentProxy, type PDFPageProxy, type RenderTask} from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerText from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?raw'
import openJpeg from 'pdfjs-dist/wasm/openjpeg.wasm?url&inline'
import gb from 'pdfjs-dist/cmaps/UniGB-UCS2-H.bcmap?url&inline'
import gbk from 'pdfjs-dist/cmaps/GBK-EUC-H.bcmap?url&inline'
import adobeGb from 'pdfjs-dist/cmaps/Adobe-GB1-UCS2.bcmap?url&inline'
import jis from 'pdfjs-dist/cmaps/UniJIS-UCS2-H.bcmap?url&inline'
import adobeJis from 'pdfjs-dist/cmaps/Adobe-Japan1-UCS2.bcmap?url&inline'

const totalPages=775, lastPrinted=737
const clampPage=(page:number)=>Math.max(1,Math.min(totalPages,page))

// Store navigation in PDF order, including unnumbered leaves and the part dividers.
// Sections on the same page stay individually selectable.
type Place={id:string;title:string;pdf:number}
function leaf(pdf:number,title:string):Place{return {id:'pdf-'+pdf,title,pdf}}
const contents=[
  {label:'书前',items:[
    leaf(1,'封面'),leaf(2,'作者简介'),leaf(3,'扉页'),leaf(4,'版权页'),leaf(5,'出版者的话'),
    leaf(7,'中文版序一'),leaf(10,'中文版序二'),leaf(12,'译者序'),leaf(13,'前言'),
    leaf(28,'关于作者'),leaf(30,'目录'),
  ]},
  ...outline.map(ch=>{
    const label=chapterNumber(ch.id)+'　'+ch.title
    const items:Place[]=[]
    const part=parts.find(v=>v.from===ch.id&&v.name.endsWith('部分'))
    if(part)items.push(leaf(pdfPage(ch.page-1),part.name+'　'+part.title))
    if(ch.page<ch.sections[0].page)items.push(leaf(pdfPage(ch.page),label))
    for(const s of ch.sections)items.push({id:s.id,title:s.id+'　'+s.title,pdf:pdfPage(s.page)})
    return {label,items}
  }),
  {label:'书末',items:[
    leaf(pdfPage(733),'参考文献'),leaf(773,'推荐阅读'),leaf(774,'如何使用本书'),leaf(775,'封底'),
  ]},
]
const places=contents.flatMap(g=>g.items)
function activePlace(pdf:number,choice:string){
  return places.find(place=>place.id===choice&&place.pdf===pdf)
    ??places.filter(place=>place.pdf<=pdf).at(-1)!
}

// The active document and any replacement belong to this tab, not a particular
// opening of the dialog. Only publish a new document after validating it.
type Source={pdf:PDFDocumentProxy|null; opening:boolean; error:string}
let source:Source={pdf:null,opening:false,error:''}
let generation=0
const listeners=new Set<()=>void>()
function subscribe(notify:()=>void){
  listeners.add(notify)
  return ()=>{listeners.delete(notify)}
}
function publish(next:Source){
  source=next
  listeners.forEach(notify=>notify())
}
const snapshot=()=>source
function clearFileError(){
  if(source.error)publish({...source,error:''})
}
async function release(item?:{destroy:()=>Promise<void>}|null){
  try{await item?.destroy()}catch{/* A superseded task may already be closed. */}
}

// The OpenJPEG decoder caches its message handler per worker. Isolate a new
// import so a cancelled or rejected file cannot break the current document.
type BookJob={ready:Promise<PDFDocumentProxy|null>;dispose:()=>void}
let current:BookJob|undefined,pending:BookJob|undefined
function openBook(bytes:Uint8Array):BookJob{
  const url=URL.createObjectURL(new Blob([workerText],{type:'text/javascript'}))
  const revoke=()=>URL.revokeObjectURL(url)
  let port:Worker|undefined,worker:PDFWorker|undefined
  const terminate=()=>{
    revoke()
    worker?.destroy()
    port?.terminate()
  }
  try{
    port=new Worker(url,{type:'module'})
    port.addEventListener('message',revoke,{once:true})
    worker=PDFWorker.create({port})
    const task=getDocument({
      data:bytes,worker,useWasm:true,useWorkerFetch:false,BinaryDataFactory:LocalAssets,
      useSystemFonts:true,disableFontFace:true,stopAtErrors:true,enableXfa:false,
    })
    // destroy() can run before the worker has replied to its first message.
    // In that case the library's loading promise never settles on its own.
    let cancel!:()=>void
    const cancelled=new Promise<null>(resolve=>{cancel=()=>resolve(null)})
    const job={ready:Promise.race([task.promise,cancelled]),dispose:()=>{
      cancel()
      void release(task).finally(terminate)
    }}
    port.addEventListener('error',()=>{
      cancel()
      terminate()
      const error='PDF 阅读器已停止，请重新选择原书。'
      if(pending===job){
        ++generation
        pending=undefined
        publish({...source,opening:false,error})
      }else if(current===job){
        current=undefined
        publish({...source,pdf:null,error})
      }
    },{once:true})
    return job
  }catch(error){terminate();throw error}
}

// This edition stores a JPEG 2000 scan and invisible OCR on each page.
// PDF.js asks for both GB and JIS mappings even though we only paint the scan.
// Resolve everything locally, including when the course runs under file://.
const assets=new Map([
  ['wasmUrl/openjpeg.wasm',openJpeg],
  ['cMapUrl/UniGB-UCS2-H.bcmap',gb],
  ['cMapUrl/GBK-EUC-H.bcmap',gbk],
  ['cMapUrl/Adobe-GB1-UCS2.bcmap',adobeGb],
  ['cMapUrl/UniJIS-UCS2-H.bcmap',jis],
  ['cMapUrl/Adobe-Japan1-UCS2.bcmap',adobeJis],
])
function bytesFromBase64(encoded:string){
  // Decoding in aligned blocks avoids a second book-sized string allocation.
  const padding=encoded.endsWith('==')?2:encoded.endsWith('=')?1:0
  const bytes=new Uint8Array(encoded.length*3/4-padding)
  const block=256*1024
  for(let pos=0;pos<encoded.length;pos+=block){
    const decoded=atob(encoded.slice(pos,pos+block))
    const start=pos*3/4
    for(let i=0;i<decoded.length;i++)bytes[start+i]=decoded.charCodeAt(i)
  }
  return bytes
}
class LocalAssets{
  async fetch({kind,filename}:{kind:string;filename:string}){
    const url=assets.get(kind+'/'+filename)
    if(!url?.startsWith('data:'))throw new Error('此 PDF 使用了其他解码资源。')
    return bytesFromBase64(url.slice(url.indexOf(',')+1))
  }
}
function localPdf(){
  const encoded=document.getElementById('local-book')?.textContent?.trim()
  return encoded?bytesFromBase64(encoded):null
}

// The scan comes first. Its trailing OCR layer uses text mode 3 (invisible)
// and contains NUL glyphs that some canvases reject even during measurement.
// PDF.js can optimise text runs differently for inspection and rendering, so
// stop at the layer boundary instead of relying on individual glyph indices.
async function scanFilter(page:PDFPageProxy){
  const {fnArray,argsArray}=await page.getOperatorList()
  const start=fnArray.indexOf(OPS.beginText)
  const image=fnArray.indexOf(OPS.paintImageXObject)
  if(image<0||image>=start)return undefined
  let invisible=false
  for(let i=start;i<fnArray.length;i++){
    const op=fnArray[i]
    if(op===OPS.setTextRenderingMode)invisible=argsArray[i][0]===3
    if(op===OPS.paintImageXObject||op===OPS.showText&&!invisible)return undefined
  }
  return (index:number)=>index<start
}

class BookError extends Error{}
async function attach(file?:File){
  if(!file&&(source.pdf||source.opening))return
  const id=++generation
  pending?.dispose()
  pending=undefined
  publish({...source,opening:true,error:''})
  try{
    if(file&&!file.name.toLowerCase().endsWith('.pdf'))throw new BookError('请选择 PDF 文件。')
    if(file&&file.size>1.2e8)throw new BookError('请选择不超过 120 MB 的 PDF 文件。')
    const bytes=file?new Uint8Array(await file.arrayBuffer()):localPdf()
    if(id!==generation)return
    if(!bytes){publish({...source,opening:false});return}
    const job=openBook(bytes)
    pending=job
    const pdf=await job.ready
    if(id!==generation)return
    if(!pdf)return
    if(pdf.numPages!==totalPages)throw new BookError('这份 PDF 有 '+pdf.numPages+' 页。请选择原书第 3 版的 775 页中文扫描版。')
    pending=undefined
    current?.dispose()
    current=job
    publish({pdf,opening:false,error:''})
  }catch(error){
    if(id!==generation)return
    pending?.dispose()
    pending=undefined
    publish({...source,opening:false,error:error instanceof BookError?error.message:'无法打开 PDF。请确认是未加密且完整的原书。'})
  }
}

function PageField({label,page,max,jump}:{label:string;page:number;max:number;jump:(n:number)=>void}){
  const [draft,edit]=useState<string|null>(null)
  const field=draft??(page?String(page):'')
  return <form onSubmit={e=>{
    e.preventDefault()
    const next=Number(field)
    if(Number.isInteger(next)&&next>=1&&next<=max)jump(next)
    edit(null)
  }}>
    <label>{label}<input type="number" inputMode="numeric" enterKeyHint="go" required min={1} max={max}
      aria-label={'跳转到'+label+'页码'} title={'输入 1–'+max+'，按回车跳转'}
      value={field} placeholder="—" onFocus={e=>e.currentTarget.select()}
      onChange={e=>edit(e.target.value)} onBlur={()=>edit(null)}/>
    </label>
  </form>
}

export default function Reader({initial,close}:{initial:number;close:()=>void}){
  const {pdf,opening,error}=useSyncExternalStore(subscribe,snapshot,snapshot)
  const [p,setP]=useState(()=>clampPage(pdfPage(initial)))
  const [choice,choose]=useState(()=>globalThis.location?.hash.match(/^#\/?learn\/([^/]+)/)?.[1]??'')
  const [zoom,scale]=useState(100)
  const [attempt,retry]=useState(0)
  const input=useRef<HTMLInputElement>(null),paper=useRef<HTMLCanvasElement>(null),viewer=useRef<HTMLDivElement>(null)
  const printed=printedPage(p),place=activePlace(p,choice)
  const pageName=printed?'印刷第 '+printed+' 页':place.title
  // A unique request hides stale bitmaps even during A → B → A. Scaling within
  // the same raster width is instantaneous and keeps the current scroll position.
  const width=Math.min(2600,1520*Math.max(1,zoom/100))
  const request=useMemo(()=>({pdf,p,width,attempt}),[pdf,p,width,attempt])
  const [result,finish]=useState<{request:typeof request;failed:boolean}|null>(null)
  const done=result?.request===request, failed=done&&result.failed
  const waiting=opening||!!pdf&&!done
  const goto=(next:number,id?:string)=>{
    const n=clampPage(next)
    if(id)choose(id)
    if(n===p&&failed)retry(v=>v+1)
    setP(n)
    clearFileError()
    viewer.current?.scrollTo(0,0)
  }
  useEffect(()=>{void attach()},[])
  useEffect(()=>{viewer.current?.scrollTo(0,0)},[pdf])
  useEffect(()=>{
    const {pdf,p,width}=request
    if(!pdf||!paper.current)return
    const canvas=paper.current
    let stop=false,task:RenderTask|undefined
    const render=async()=>{
      let page:PDFPageProxy|undefined
      try{
        page=await pdf.getPage(p)
        if(stop)return
        const operationsFilter=await scanFilter(page)
        if(stop)return
        const base=page.getViewport({scale:1})
        const viewport=page.getViewport({scale:Math.min(width/base.width,4800/base.height)})
        canvas.width=Math.ceil(viewport.width)
        canvas.height=Math.ceil(viewport.height)
        task=page.render({canvas,viewport,operationsFilter})
        await task.promise
        if(!stop)finish({request,failed:false})
      }catch{
        if(!stop)finish({request,failed:true})
      }finally{
        // Do not retain hundreds of decoded full-page images during a long read.
        page?.cleanup()
      }
    }
    void render()
    return ()=>{stop=true;task?.cancel()}
  },[request])
  return <Pane className="reader-pane" open title="原书对照" description="在本机浏览《深入理解计算机系统》原书第 3 版" close={close} hideHeading>
    <div className="reader-head">
      <ShelfLink/>
      <div><FileText size={19}/><strong>原书对照</strong>
        <span aria-live="polite" aria-atomic="true">{pageName} · PDF {p} / {totalPages}</span>
      </div>
      {pdf&&<Tool label="重新选择原书" onClick={()=>input.current?.click()}><Upload/></Tool>}
    </div>
    <input aria-label="选择本地 PDF" ref={input} type="file" hidden accept=".pdf,application/pdf" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void attach(file)}}/>
    <div className="reader-body" ref={viewer} tabIndex={pdf?0:undefined}
      role="region" aria-label={pdf?'原书扫描页，适宽时可用左右方向键翻页':'选择原书'}
      onKeyDown={e=>{
        if(!pdf||zoom>100||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey)return
        if(e.key==='ArrowLeft'&&p>1){e.preventDefault();goto(p-1)}
        if(e.key==='ArrowRight'&&p<totalPages){e.preventDefault();goto(p+1)}
      }}>
      {pdf?<div className="paper" aria-busy={waiting} style={{width:zoom+'%'}}>
        <canvas ref={paper} aria-hidden={waiting||failed} aria-label={pageName+'，PDF 第 '+p+' 页'}/>
      </div>:
      <div className="import-pdf">
        {!waiting&&<><BookOpen size={42} strokeWidth={1.4}/><h2>打开本机的原书</h2>
          <p>选择《深入理解计算机系统》原书第 3 版的 775 页中文扫描版 PDF，阅读器会定位到{pageName}。</p>
          <Button onClick={()=>input.current?.click()}><Upload/>选择 PDF</Button>
          <small>文件只在当前标签页中读取，不会上传。刷新后需重新选择。</small>
        </>}
      </div>}
      {waiting&&<div className="reader-loading" role="status"><LoaderCircle className="spin" size={22}/>正在读取…
        {!pdf&&<Button type="button" variant="ghost" size="sm" onClick={()=>input.current?.click()}>另选 PDF</Button>}
      </div>}
    </div>
    {error?<div className="reader-issue" role="alert">
      <span>{error}{pdf&&' 当前仍使用之前的原书。'}</span>
      <Button type="button" size="sm" variant="ghost" onClick={clearFileError}>关闭提示</Button>
    </div>:failed&&!opening?<div className="reader-issue" role="alert">
      <span>未能显示 PDF 第 {p} 页，请重试或重新选择原书。</span>
      <Button type="button" size="sm" variant="outline" onClick={()=>retry(v=>v+1)}>重试渲染</Button>
    </div>:pdf&&p===pdfPage(621)&&<div className="reader-note" role="status">扫描版未单列印刷第 620 页，当前是第三部分扉页（第 621 页）。</div>}
    {pdf&&<div className="reader-foot">
      <div className="select-wrap">
        <Select value={place.id} onValueChange={id => {
            const next = places.find(item => item.id === id)
            if (next) goto(next.pdf, next.id)
          }}>
          <SelectTrigger className="choice" aria-label="跳转到小节">
            <SelectValue placeholder="跳转到小节"/>
          </SelectTrigger>
          <SelectContent className="section-options" aria-label="跳转到小节">
            {contents.map(group => (
              <SelectGroup key={group.label}>
                <SelectLabel>{group.label}</SelectLabel>
                {group.items.map(item => (
                  <SelectItem key={item.id} value={item.id}>{item.title}</SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="reader-paging">
        <Tool label="上一页" onClick={()=>goto(p-1)} disabled={p===1}><ChevronLeft/></Tool>
        <PageField label="印刷" page={printed} max={lastPrinted} jump={n=>goto(pdfPage(n))}/>
        <PageField label="PDF" page={p} max={totalPages} jump={n=>goto(n)}/>
        <Tool label="下一页" onClick={()=>goto(p+1)} disabled={p===totalPages}><ChevronRight/></Tool>
      </div>
      <div className="reader-scales">
        <Tool label="缩小" disabled={zoom<=60} onClick={()=>scale(z=>Math.max(60,z-20))}><Minus/></Tool>
        <button type="button" title="恢复适宽" aria-label={'恢复适宽，当前 '+zoom+'%'} className="reader-zoom" onClick={()=>scale(100)}>{zoom}%</button>
        <Tool label="放大" disabled={zoom>=240} onClick={()=>scale(z=>Math.min(240,z+20))}><Plus/></Tool>
      </div>
    </div>}
  </Pane>
}

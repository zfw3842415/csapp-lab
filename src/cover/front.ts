import {plot} from './render'
import {createSlice} from './slice'
import {clamp,lastX,lastY} from './surface'
import {spans,strides,measure,sizeText} from './probe'
import sample from './data.json'

const by=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const front=by('front'),wait=by('cover-wait'),read=by<HTMLAnchorElement>('cover-read')
const holder=by('mount-view'),pin=by('mount-probe'),label=by('mount-rate')
const span=by<HTMLInputElement>('span'),stride=by<HTMLInputElement>('stride')
const smoothing=by<HTMLInputElement>('smoothing')
const night=matchMedia('(prefers-color-scheme: dark)'),still=matchMedia('(prefers-reduced-motion: reduce)')
const origin={x:17,y:6,yaw:.644,pitch:.46}
const v={...origin,intro:1,raw:0,dark:false}
let reduced=false,loaded=false,expanded=false,df=0,rotation=0,phase=0
let renderer:ReturnType<typeof plot>|undefined
let data=sample,own:number[][]|undefined
const sectionLine=createSlice((x,y)=>{cancelView();pick(x,y)})
const dprQuery=matchMedia('(min-resolution: 2dppx)')
function render(){
  if(df||front.hidden||document.hidden)return
  df=requestAnimationFrame(()=>{
    df=0
    if(front.hidden||!holder.clientWidth)return
    renderer??=plot(by('mount-shadow'),by('mountain'),data,render)
    const p=renderer.draw(v)
    if(!p)return
    const half=label.offsetWidth*.5+3
    const delta=clamp(p.x,half,holder.clientWidth-half)-p.x
    pin.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0)'
    if(label.style.left!==delta+'px')label.style.left=delta+'px'
    pin.style.opacity=v.intro>.85?'1':'0'
  })
}
function pick(x:number,y:number){
  v.x=clamp(Math.round(x),0,lastX);v.y=clamp(Math.round(y),0,lastY)
  span.value=String(v.x);stride.value=String(v.y+1)
  span.style.setProperty('--p',v.x/lastX*100+'%')
  stride.style.setProperty('--p',v.y/lastY*100+'%')
  const bytes=sizeText(spans[v.x]),n=v.y+1
  by('span-value').textContent=bytes
  by('stride-value').textContent=n+' × 8 B'
  const speed=data[v.x][v.y].toFixed(2)+' GB/s'
  span.setAttribute('aria-valuetext',bytes+'，读速率 '+speed)
  stride.setAttribute('aria-valuetext',n+' 个元素，间隔 '+n*8+' 字节，读速率 '+speed)
  label.textContent=speed
  holder.setAttribute('aria-label','存储器山，工作集 '+bytes+'，步长 '+n+'，读取速率 '+speed+'。拖动或用方向键旋转，点按取样，双击复位。')
  if(expanded)sectionLine(v.x,v.y,data,own)
  by('mount-readout').textContent=(data===sample?'示例':'本机')+' · '+speed
  render()
}
function cancelView(){
  cancelAnimationFrame(rotation)
  v.intro=1;render()
}
function restore(first=false){
  cancelAnimationFrame(rotation)
  const from=Math.atan2(Math.sin(v.yaw-origin.yaw),Math.cos(v.yaw-origin.yaw))
  const pitch=v.pitch-origin.pitch
  const start=performance.now(),duration=first?1280:620
  function tick(now:number){
    const u=reduced?1:clamp((now-start)/duration,0,1)
    const ease=1-(1-u)**4*(1+4*u)
    v.yaw=origin.yaw+(first?-.41:from)*(1-ease)
    v.pitch=origin.pitch+(first?.24:pitch)*(1-ease)
    v.intro=first?.12+.88*ease:1
    render()
    if(u<1)rotation=requestAnimationFrame(tick)
  }
  tick(start)
}
function finishMotion(){
  cancelView();cancelAnimationFrame(phase)
  v.raw=smoothing.checked?0:1
}
by('mount-reset').addEventListener('click',()=>{finishMotion();smoothing.checked=true;v.raw=0;pick(origin.x,origin.y);restore()})
span.addEventListener('input',()=>{cancelView();pick(+span.value,v.y)})
stride.addEventListener('input',()=>{cancelView();pick(v.x,+stride.value-1)})
smoothing.addEventListener('change',()=>{
  cancelAnimationFrame(phase)
  const from=v.raw,to=smoothing.checked?0:1,start=performance.now()
  const tick=(now:number)=>{
    const t=reduced?1:clamp((now-start)/380,0,1)
    v.raw=from+(to-from)*t*t*(3-2*t)
    render()
    if(t<1)phase=requestAnimationFrame(tick)
  }
  tick(start)
})
let drag:{id:number;x:number;y:number;angle:number;pitch:number;last:number;velocity:number;moved:boolean}|undefined
holder.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return
  cancelView()
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,angle:v.yaw,pitch:v.pitch,last:e.timeStamp,velocity:0,moved:false}
  holder.setPointerCapture(e.pointerId)
})
holder.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  if(!drag.moved&&Math.hypot(dx,dy)<4)return
  drag.moved=true
  const before=v.yaw
  v.yaw=drag.angle+dx*4.5/holder.clientWidth
  v.pitch=clamp(drag.pitch+dy*2/holder.clientHeight,.18,1.47)
  drag.velocity=drag.velocity*.39+.61*clamp((v.yaw-before)/Math.max(7,e.timeStamp-drag.last),-.009,.009)
  drag.last=e.timeStamp
  render()
})
holder.addEventListener('pointerup',e=>{
  if(!drag||drag.id!==e.pointerId)return
  const d=drag;drag=undefined
  if(!d.moved){
    const r=holder.getBoundingClientRect()
    const point=renderer?.pick(e.clientX-r.left,e.clientY-r.top,v.raw)
    if(point)pick(...point)
  }else if(!reduced&&e.timeStamp-d.last<90){
    let start=performance.now()
    const coast=(now:number)=>{
      const dt=clamp(now-start,0,42);start=now
      d.velocity*=Math.exp(-dt/142);v.yaw+=dt*d.velocity
      render()
      if(Math.abs(d.velocity)>.00008)rotation=requestAnimationFrame(coast)
    }
    rotation=requestAnimationFrame(coast)
  }
})
holder.addEventListener('lostpointercapture',()=>{drag=undefined})
holder.addEventListener('dblclick',()=>restore())
holder.addEventListener('keydown',e=>{
  if(!/^(Arrow(Left|Right|Down|Up)|Enter|Home)$/.test(e.key))return
  cancelView();e.preventDefault()
  if(e.key==='Home'||e.key==='Enter')restore()
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')v.yaw+=e.key==='ArrowLeft'?-.14:.14
  else v.pitch=clamp(v.pitch+(e.key==='ArrowUp'?.1:-.1),.18,1.47)
  render()
})

const progress=by<HTMLProgressElement>('sweep'),report=by('measurement'),run=by('measure')
const result=front.querySelector<HTMLElement>('.measure-result')!
let thread:Worker|undefined,handle=''
function stop(note:string){
  thread?.terminate();thread=undefined
  if(handle){URL.revokeObjectURL(handle);handle=''}
  progress.hidden=true;report.textContent=note
  run.textContent=own?'重新测量':'在此设备测量'
  result.hidden=!own
}
function apply(rows:number[][]){
  data=rows
  by('switch-data').textContent=data===sample?'切换到本机':'切换到示例'
  renderer?.setData(rows);pick(v.x,v.y)
}
run.addEventListener('click',()=>{
  if(thread){stop('测量已停止，图中保留上一次完整数据。');return}
  result.hidden=true;progress.value=0;progress.hidden=false
  run.textContent='停止测量';report.textContent='正在准备 64 MiB 的数组…'
  const fail=()=>stop('当前浏览器无法运行本地测量，仍可探索示例数据。')
  try{
    const code='self.onmessage=({data})=>{const sum=('+measure.toString()+')((row,current)=>self.postMessage({row,current}),data[0],data[1],5,1.6);self.postMessage({sum})}'
    handle=URL.createObjectURL(new Blob([code],{type:'text/javascript'}))
    thread=new Worker(handle)
    const table:number[][]=[]
    thread.onmessage=({data:event})=>{
      if(event.row){
        table.push(event.row)
        progress.value=event.current
        report.textContent='已测量 '+event.current+' / '+spans.length+' 组 · '+sizeText(spans[event.current-1])+'，请保持窗口在前台。'
      }else if(event.sum&&table.length===spans.length&&table.every(row=>row.length===strides.length&&row.every(n=>Number.isFinite(n)&&n>=0))){
        own=table;apply(own);stop('已完成 432 个采样点。测量结果保存在当前页面中，刷新前可下载为 CSV。')
      }else fail()
    }
    thread.onerror=fail
    thread.postMessage([spans,strides])
  }catch{fail()}
})
by('switch-data').addEventListener('click',()=>{if(own)apply(data===sample?own:sample)})
by('save-data').addEventListener('click',()=>{
  if(!own)return
  const rows=['bytes,'+strides.map(s=>'stride_'+s+'_GBps').join(','),...own.map((row,i)=>[spans[i],...row].join(','))]
  const url=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv'}))
  const a=document.createElement('a')
  a.href=url;a.download='csapp-memory-mountain.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
})

let indexPending=false
function showIndex(){
  by('cover-course').focus({preventScroll:true})
  by('cover-directory').scrollIntoView({block:'start',behavior:reduced?'instant':'smooth'})
}
const searchButton=by('cover-search')
const cancel=wait.querySelector('button')!
const message=wait.querySelector<HTMLElement>('[role="status"]')!
let retryTimer=0
function stopWaiting(){
  clearTimeout(retryTimer)
  wait.hidden=true
  by('cover-retry').hidden=true
}
function dropSearch(){
  delete searchButton.dataset.queued
  searchButton.removeAttribute('aria-busy')
}
function showLoading(title:string,isSearch=false){
  const failed=document.documentElement.hasAttribute('data-course-failed')
  clearTimeout(retryTimer)
  wait.hidden=false
  cancel.textContent=isSearch?'取消':'留在首页'
  by('cover-retry').hidden=!failed
  wait.classList.toggle('loading',!failed)
  message.textContent=failed?'资源未能加载，请检查网络。':'正在打开'+title+'…'
  if(!failed)retryTimer=window.setTimeout(()=>{
    if(wait.hidden)return
    message.textContent='仍在加载'+title+'，可以继续浏览或重试。'
    by('cover-retry').hidden=false
  },12000)
}
searchButton.addEventListener('click',()=>{
  if(!document.documentElement.hasAttribute('data-app-ready')){
    if(searchButton.dataset.queued){dropSearch();stopWaiting();return}
    searchButton.setAttribute('aria-busy','true')
    searchButton.dataset.queued='yes'
    showLoading('搜索',true)
  }else window.dispatchEvent(new Event('course-search'))
})
window.addEventListener('keydown',e=>{
  if(front.hidden||e.isComposing)return
  if(e.key==='Escape'&&!wait.hidden){cancel.click();return}
  if(!(e.metaKey||e.ctrlKey)||e.key.toLowerCase()!=='k')return
  e.preventDefault()
  searchButton.click()
})
by('cover-index').addEventListener('click',()=>{
  if(searchButton.dataset.queued){dropSearch();stopWaiting()}
  if(expanded){indexPending=true;location.hash='#/home'}
  else showIndex()
})
function preferences(){
  let stored:{theme?:string;reduced?:boolean;last?:string;recent?:string[];done?:string[]}={}
  try{stored=JSON.parse(localStorage.getItem('csapp-study-v1')||'{}')??{}}catch{/* local files can disallow storage */}
  v.dark=stored.theme==='dark'||stored.theme!=='light'&&night.matches
  reduced=!!stored.reduced||still.matches
  front.classList.toggle('front-night',v.dark)
  document.documentElement.classList.toggle('dark',v.dark)
  document.documentElement.classList.toggle('reduce',reduced)
  front.classList.toggle('front-still',reduced)
  if(reduced)finishMotion()
  const last=typeof stored.last==='string'&&/^(?:A|\d{1,2})\.\d{1,2}$/.test(stored.last)?stored.last:'1.1'
  const link=front.querySelector<HTMLAnchorElement>('.cover-chapters a[href="#/learn/'+last+'"]')
  const done=new Set(Array.isArray(stored.done)?stored.done:[])
  for(const group of front.querySelectorAll<HTMLDetailsElement>('.cover-chapters details')){
    let count=0
    const list=group.querySelectorAll<HTMLAnchorElement>('a:not(.cover-review)')
    for(const item of list){
      const id=item.hash.split('/')[2]
      const complete=done.has(id)
      item.classList.toggle('covered',complete)
      if(complete){count++;item.setAttribute('aria-label',item.textContent+'，已完成')}
      else item.removeAttribute('aria-label')
    }
    group.querySelector('small')!.textContent=count?count+' / '+list.length+' 已完成':list.length+' 节'
  }
  const seen=link&&(last!=='1.1'||Number(stored.recent?.length)>0||Number(stored.done?.length)>0)
  read.href=seen?link.href:'#/learn/1.1'
  read.querySelector('span')!.textContent=seen?'继续学习':'开始学习'
  by('cover-last').textContent=seen?'上次学到 '+link.textContent?.trim().replace(/\s+/g,' '):''
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',v.dark?'#0d0f12':'#ffffff')
  render()
}
function navigate(){
  const link=location.hash
  const home=!link||link==='#/'||link==='#/home'||link==='#/mountain'
  const ready=document.documentElement.hasAttribute('data-app-ready')
  const wasHidden=front.hidden
  const wasExpanded=expanded
  expanded=link==='#/mountain'
  front.classList.toggle('expanded',expanded)
  front.querySelector('.cover-intro')!.setAttribute('aria-labelledby',expanded?'mount-title':'cover-title')
  if(!expanded&&thread)stop('已离开测量页，测量已停止。')
  front.hidden=!home&&ready
  if(front.hidden){dropSearch();finishMotion();stopWaiting();return}
  preferences()
  if(home){
    document.title=expanded?'存储器山 · 深入理解计算机系统':'深入理解计算机系统 · CS:APP 交互课程'
    if(searchButton.dataset.queued&&!ready)showLoading('搜索',true)
    else stopWaiting()
    if(indexPending){indexPending=false;requestAnimationFrame(showIndex)}
    else if(wasHidden||wasExpanded!==expanded)window.scrollTo({top:0,behavior:'instant'})
  }else{
    dropSearch()
    const [,where,id]=link.split('/')
    const name=where==='labs'?'实验室':where==='practice'?'练习':where==='library'?'我的学习':where==='learn'&&/^(A|\d+)\.\d+$/.test(id)?'第 '+id+' 节':'课程'
    showLoading(name)
  }
  if(expanded&&loaded)sectionLine(v.x,v.y,data,own)
  if(!loaded){loaded=true;pick(origin.x,origin.y);restore(true)}
  else render()
}
if(document.querySelector('meta[name="course-edition"]'))by('cover-download').hidden=true
cancel.addEventListener('click',()=>{
  if(searchButton.dataset.queued){dropSearch();stopWaiting();searchButton.focus({preventScroll:true});return}
  location.hash='#/home'
})
by('cover-retry').addEventListener('click',()=>location.reload())
window.addEventListener('hashchange',()=>{dropSearch();navigate()})
window.addEventListener('course-ready',navigate)
window.addEventListener('course-load-error',navigate)
window.addEventListener('storage',e=>{if(!front.hidden&&(!e.key||e.key==='csapp-study-v1'))preferences()})
window.addEventListener('pagehide',()=>{if(thread)stop('测量已停止。')})
for(const m of [night,still,dprQuery])m.addEventListener('change',()=>{if(!front.hidden)preferences()})
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishMotion();else render()})
new ResizeObserver(render).observe(holder)
navigate()

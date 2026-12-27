import {sizeText,spans,strides} from './probe'
import sample from './data.json'

export const useful=(stride:number)=>Array.from({length:8},(_,i)=>i%stride===0)
export function crossSection(values:number[][],alongSize:boolean,i:number,j:number){
  return alongSize?values.map(row=>row[j]):values[i]
}

const elem=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
const ns='http://www.w3.org/2000/svg'
function tag(name:string,attrs:Record<string,number|string>,body?:string){
  const node=document.createElementNS(ns,name)
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value))
  if(body)node.textContent=body
  return node
}

/** Track a row / column of the untouched measurements, never the smoothed heights. */
export function createSlice(choose:(i:number,j:number)=>void){
  const plot=elem('slice-plot'),svg=plot.querySelector('svg')!
  const axis=elem<HTMLInputElement>('slice-index')
  const changeStride=elem('slice-stride'),changeSize=elem('slice-span')
  const bytes=Array.from({length:8},(_,i)=>{
    const el=document.createElement('span')
    el.textContent=String(i);elem('slice-bytes').append(el);return el
  })
  let alongSize=false,x=0,y=0,data=sample,measured:number[][]|undefined
  function update(){
    const w=plot.clientWidth,h=plot.clientHeight
    if(!w||!h)return
    const first=alongSize?x:y, label=(j:number)=>alongSize?sizeText(spans[j]):'步长 '+strides[j]
    const row=crossSection(data,alongSize,x,y)
    const second=measured?crossSection(data===sample?measured:sample,alongSize,x,y):undefined
    const fixed=alongSize?'步长 '+(y+1):'工作集 '+sizeText(spans[x])
    const now=row[first].toFixed(2)+' GB/s'
    axis.max=String(row.length-1);axis.value=String(first)
    axis.setAttribute('aria-valuetext',label(first)+'，'+now+'，固定'+fixed)
    axis.setAttribute('aria-label',alongSize?'沿工作集方向选点':'沿步长方向选点')
    elem('slice-fixed').textContent='固定'+fixed
    const from=data===sample?'示例':'本机',other=data===sample?'本机':'示例'
    const legend=elem('slice-legend')
    legend.textContent=from
    if(second){
      const hint=document.createElement('span')
      hint.textContent=other;legend.append(hint)
    }
    elem('slice-reading').textContent=label(first)+' · '+from+' '+now+(second?'　'+other+' '+second[first].toFixed(2)+' GB/s':'')
    const use=useful(y+1)
    bytes.forEach((el,i)=>el.classList.toggle('is-read',use[i]))
    const n=use.filter(Boolean).length
    elem('slice-fraction').textContent='步长为 '+(y+1)+'，读了 '+n+' 个元素。首行的 '+n*8+' B 被用到，利用率为 '+n/8*100+'%。'
    const max=Math.max(.01,...row,...(second??[]))
    const step=max>=12?4:max>=6?2:max>=3?1:max>=1?.5:.1
    const top=Math.max(step,Math.ceil(max/step)*step)
    const left=36,right=w-26,bottom=h-28,roof=19
    const px=(i:number)=>left+(right-left)*i/(row.length-1)
    const py=(v:number)=>bottom-(bottom-roof)*v/top
    const points=(a:number[])=>a.map((v,i)=>px(i).toFixed(2)+','+py(v).toFixed(2)).join(' ')
    const content=document.createDocumentFragment()
    const add=(name:string,attrs:Record<string,number|string>,text?:string)=>content.append(tag(name,attrs,text))
    svg.setAttribute('viewBox','0 0 '+w+' '+h)
    for(let k=0;k<=4;k++){
      const u=k*top/4
      add('path',{d:'M'+left+' '+py(u)+'H'+right,stroke:'var(--hair)',fill:'none'})
      add('text',{x:left-10,y:py(u)+4,'text-anchor':'end'},String(+u.toFixed(2)))
    }
    const ticks=alongSize?(w>475?[0,6,12,18,24,26]:[0,8,16,26]):(w>400?[0,3,7,11,15]:[0,4,9,15])
    for(const t of ticks)add('text',{x:px(t),y:h-6,'text-anchor':'middle'},alongSize?sizeText(spans[t]):String(t+1))
    if(second)add('polyline',{points:points(second),fill:'none',stroke:'var(--mute)','stroke-dasharray':'4 5','stroke-width':1.5})
    add('polygon',{points:left+','+bottom+' '+points(row)+' '+right+','+bottom,fill:'var(--blue)','fill-opacity':.055})
    add('polyline',{points:points(row),fill:'none',stroke:'var(--blue)','stroke-width':2.3,'stroke-linecap':'round','stroke-linejoin':'round'})
    row.forEach((v,i)=>add('circle',{cx:px(i),cy:py(v),r:2.35,fill:'var(--blue)'}))
    add('path',{d:'M'+px(first)+' '+roof+'V'+bottom,stroke:'var(--blue)','stroke-opacity':.65,'stroke-dasharray':'2.5 3'})
    add('circle',{cx:px(first),cy:py(row[first]),r:5.25,fill:'var(--blue)',stroke:'var(--paper)','stroke-width':2.5})
    svg.replaceChildren(content)
  }
  axis.oninput=()=>choose(alongSize?Number(axis.value):x,alongSize?y:Number(axis.value))
  for(const btn of [changeStride,changeSize])btn.onclick=()=>{
    alongSize=btn===changeSize
    for(const b of [changeStride,changeSize])b.setAttribute('aria-pressed',String(btn===b))
    update()
  }
  new ResizeObserver(update).observe(plot)
  return (i:number,j:number,table:number[][],own?:number[][])=>{
    x=i;y=j;data=table;measured=own;update()
  }
}

// Row i is a working-set size. Column j is a stride of j+1 elements.
import {spans,strides} from './probe'
export const lastX=spans.length-1,lastY=strides.length-1
export const wide=2.38,deep=1.70,rise=.91
export type Surface = ReturnType<typeof makeSurface>
export type Camera = ReturnType<typeof camera>
export const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi))
const blend=(a:number,b:number,t:number)=>a+(b-a)*t

// Slope-limited cubic interpolation: a measured peak never turns into an overshoot.
function cubic(p:number,a:number,b:number,q:number,t:number){
  const slope=(x:number,y:number)=>x*y<=0?0:2*x*y/(x+y)
  return a+(b-a)*t*t*(3-2*t)+t*(1-t)*((1-t)*slope(a-p,b-a)-t*slope(b-a,q-b))
}
export function terrain(data:number[][],x:number,y:number){
  const i=Math.floor(x),j=Math.floor(y)
  const line=(r:number)=>{
    const z=data[clamp(r,0,lastX)]
    const v=(c:number)=>z[clamp(c,0,lastY)]
    return cubic(v(j-1),v(j),v(j+1),v(j+2),y-j)
  }
  return cubic(line(i-1),line(i),line(i+1),line(i+2),x-i)
}
export function makeSurface(data:number[][],samples=5){
  const nx=lastX*samples,ny=lastY*samples
  const high=Math.max(...data.flat(),.01)
  // The default overview suppresses clock jitter in the geometry, retaining
  // the measured numbers in the readout. At each vertex the smoothing kernel
  // is separable (1, 2, 1) / 4. The unfiltered heightfield is also available.
  const smooth=data.map((row,i)=>row.map((v,j)=>{
    const tap=(u:number,w:number)=>data[clamp(u,0,lastX)][clamp(w,0,lastY)]
    return (4*v+2*(tap(i-1,j)+tap(i+1,j)+tap(i,j-1)+tap(i,j+1))+
      tap(i-1,j-1)+tap(i-1,j+1)+tap(i+1,j-1)+tap(i+1,j+1))/16
  }))
  const id=(x:number,y:number)=>y*(nx+1)+x
  const verts=new Float32Array((nx+1)*(ny+1)*6)
  for(let y=0;y<=ny;y++)for(let x=0;x<=nx;x++){
    const k=id(x,y)*6
    verts[k]=x/samples;verts[k+1]=y/samples
    verts[k+2]=terrain(smooth,x/samples,y/samples)/high
    verts[k+3]=terrain(data,x/samples,y/samples)/high
    verts[k+4]=0;verts[k+5]=1
  }
  const faces:number[]=[]
  for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
    const a=id(x,y),b=id(x,y+1)
    faces.push(a,a+1,b,b,b+1,a+1)
  }
  // A rolled rim along the four sides keeps the sheet visible nearly edge-on.
  const border:number[]=[]
  for(let i=0;i<nx;i++)border.push(id(i,0))
  for(let i=0;i<ny;i++)border.push(id(nx,i))
  for(let i=nx;i>0;i--)border.push(id(i,ny))
  for(let i=ny;i>0;i--)border.push(id(0,i))
  const all=[...verts]
  const b=all.length/6
  border.forEach((index,i)=>{
    const k=index*6
    for(const lift of [0,-.024])all.push(verts[k],verts[k+1],verts[k+2],verts[k+3],lift,0)
    const a=b+i*2,c=b+(i+1)%border.length*2
    faces.push(a,c,a+1,a+1,c,c+1)
  })
  const value=(x:number,y:number,raw:number)=>blend(terrain(smooth,x,y),terrain(data,x,y),raw)/high
  return {data,smooth,high,vertices:new Float32Array(all),indices:new Uint16Array(faces),nx,ny,id,samples,value}
}

export function camera(yaw:number,pitch:number,width:number,height:number){
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch)
  const dx=Math.abs(c)*wide+Math.abs(s)*deep
  const dy=(Math.abs(s)*wide+Math.abs(c)*deep)*b+rise*a
  const scale=Math.min(width*.96/dx,height*.90/dy,width*.378)
  const x0=width*.5,y0=height*.49+rise*a*scale*.5
  const project=(i:number,j:number,v:number)=>{
    const x=(i/lastX-.5)*wide,y=(j/lastY-.5)*deep
    const z=v*rise,depth=x*s+y*c
    return {x:x0+(x*c-y*s)*scale,y:y0+(depth*b-z*a)*scale,d:depth*a+z*b}
  }
  return {c,s,a,b,width,height,scale,x0,y0,project}
}

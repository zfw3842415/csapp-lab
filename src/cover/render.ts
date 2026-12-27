import {camera,makeSurface,type Surface,type Camera,wide,deep,rise,lastX,lastY,clamp} from './surface'

const vertex=`#version 300 es
layout(location=0) in vec4 p;
layout(location=1) in vec2 trim;
uniform vec4 turn;
uniform vec4 fit;
uniform vec2 phase;
out vec3 pos;
out vec2 grid;
out float top;
out float high;
void main(){
  grid=p.xy;
  vec2 xy=(p.xy/vec2(${lastX}.,${lastY}.)-.5)*vec2(${wide},${deep});
  float x=dot(xy,vec2(turn.x,-turn.y));
  float d=dot(xy,turn.yx);
  high=mix(p.z,p.w,phase.y);
  float z=high*${rise}*phase.x+trim.x;
  pos=vec3(x,z*turn.z-d*turn.w,d*turn.z+z*turn.w);
  gl_Position=vec4(pos.xy*fit.xy+fit.zw,-pos.z*.28,1.);
  top=trim.y;
}`
const fragment=`#version 300 es
precision highp float;
in vec3 pos;
in vec2 grid;
in float top;
in float high;
uniform vec2 marker;
uniform float ratio;
out vec4 color;
float stroke(float d,float halfWidth){
  return 1.-smoothstep(max(0.,halfWidth-.55),halfWidth+.55,d);
}
void main(){
  vec3 n=normalize(cross(dFdx(pos),dFdy(pos)));
  vec3 v=normalize(vec3(-pos.xy*.105,1.));
  vec3 r=reflect(-v,n);
  float sun=max(0.,dot(n,normalize(vec3(-.54,.76,.50))));
  float sky=clamp(n.y*.5+.5,0.,1.);
  float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
  float k=clamp(high*.85+.075*pos.y-.055*pos.x+.06*sky,0.,1.);
  vec3 low=vec3(.026,.057,.35);
  vec3 mid=vec3(.015,.265,.91);
  vec3 upper=vec3(.042,.632,1.);
  vec3 cobalt=mix(low,mid,smoothstep(.0,.43,k));
  cobalt=mix(cobalt,upper,smoothstep(.46,.87,k));
  cobalt=mix(cobalt,vec3(.42,.96,1.),smoothstep(.73,1.04,k));
  vec3 col=cobalt*vec3(.40+.62*sun,.34+.71*sun,.60+.5*sun);
  float reflection=pow(max(dot(r,normalize(vec3(-.52,.83,-.26))),0.),13.);
  float panel=pow(max(dot(r,normalize(vec3(.56,.77,.39))),0.),24.);
  float sheen=pow(max(0.,1.-abs(dot(r,vec3(.76,.53,.07))-.48)),30.);
  col+=vec3(.51,.76,.88)*(.46*reflection+.52*panel+.17*sheen+.24*rim);
  vec2 aa=max(fwidth(grid),vec2(.0002));
  vec2 cell=abs(fract(grid-.5)-.5)/aa;
  vec2 fine=abs(fract(grid*2.-.5)-.5)/(aa*2.);
  float net=max(stroke(cell.x,ratio*.35),stroke(cell.y,ratio*.35));
  float hair=max(stroke(fine.x,ratio*.165),stroke(fine.y,ratio*.165));
  vec2 guide=abs(grid-marker)/aa;
  float focus=max(stroke(guide.x,ratio*.68),stroke(guide.y,ratio*.68));
  col=mix(col,vec3(.01,.128,.425),.21*net);
  col=mix(col,vec3(.73,.957,1.),.21*hair);
  col=mix(col,vec3(.99),.89*focus);
  if(top<.5)col=mix(vec3(.014,.063,.24),cobalt,.23+.24*sky+.19*net);
  color=vec4(col,1.);
}`

type View={yaw:number;pitch:number;intro:number;raw:number;x:number;y:number;dark:boolean}
function gpu(canvas:HTMLCanvasElement){
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:true,powerPreference:'low-power',depth:true})
  if(!gl)return
  const prog=gl.createProgram()!
  for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const){
    const shader=gl.createShader(type)!
    gl.shaderSource(shader,code);gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader)??'shader')
    gl.attachShader(prog,shader);gl.deleteShader(shader)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog)??'program')
  gl.useProgram(prog)
  const uniform=(key:string)=>gl.getUniformLocation(prog,key)
  const turn=uniform('turn'),fit=uniform('fit'),phase=uniform('phase'),marker=uniform('marker'),ratio=uniform('ratio')
  const attr=gl.createBuffer(),ind=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,attr)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ind)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,24,0)
  gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,2,gl.FLOAT,false,24,16)
  gl.enable(gl.DEPTH_TEST)
  let mesh:Surface|undefined
  return (m:Surface,c:Camera,v:View,dpr:number)=>{
    if(gl.isContextLost())throw Error('lost')
    if(mesh!==m){
      gl.bufferData(gl.ARRAY_BUFFER,m.vertices,gl.STATIC_DRAW)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,m.indices,gl.STATIC_DRAW);mesh=m
    }
    gl.viewport(0,0,canvas.width,canvas.height)
    gl.clear(gl.DEPTH_BUFFER_BIT|gl.COLOR_BUFFER_BIT)
    gl.uniform4f(turn,c.c,c.s,c.a,c.b)
    gl.uniform4f(fit,2*c.scale/c.width,2*c.scale/c.height,2*c.x0/c.width-1,1-2*c.y0/c.height)
    gl.uniform2f(phase,v.intro,v.raw)
    gl.uniform2f(marker,v.x,v.y)
    gl.uniform1f(ratio,dpr)
    gl.drawElements(gl.TRIANGLES,m.indices.length,gl.UNSIGNED_SHORT,0)
  }
}
function contact(ctx:CanvasRenderingContext2D,c:Camera,dark:boolean){
  const center=c.project(lastX*.60,lastY*.58,-.08)
  ctx.save()
  const r=c.scale
  ctx.translate(center.x,center.y)
  ctx.rotate(Math.atan2(c.b*c.s,c.c));ctx.scale(r*1.32,r*c.b*.99)
  const light=ctx.createRadialGradient(0,0,0,0,0,1)
  light.addColorStop(0,dark?'#000b':'#17328743')
  light.addColorStop(.52,dark?'#0007':'#4266aa22')
  light.addColorStop(1,dark?'#0000':'#6385ce00')
  ctx.fillStyle=light
  ctx.fillRect(-1,-1,2,2)
  ctx.restore()
}
// The same perspective and numeric field for devices without WebGL2.
function software(ctx:CanvasRenderingContext2D,m:Surface,c:Camera,v:View){
  const pts:{x:number;y:number;d:number;val:number}[]=[]
  const step=m.samples===5?1:2
  for(let j=0;j<=lastY*step;j++)for(let i=0;i<=lastX*step;i++){
    const x=i/step,y=j/step,val=m.value(x,y,v.raw)
    pts.push({...c.project(x,y,val*v.intro),val})
  }
  const order:number[]=[]
  const w=lastX*step+1
  for(let j=0;j<lastY*step;j++)for(let i=0;i<w-1;i++)order.push(j*w+i)
  order.sort((x,y)=>pts[x].d-pts[y].d)
  for(const n of order){
    const a=pts[n],b=pts[n+1],d=pts[n+w],e=pts[n+w+1]
    const h=(a.val+b.val+d.val+e.val)*.25
    const sun=clamp((a.val-e.val)*2,-.3,.23)
    const tint='hsl('+(232-h*35)+' 94% '+(24+33*h+sun*59)+'%)'
    ctx.beginPath()
    ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(e.x,e.y);ctx.lineTo(d.x,d.y);ctx.closePath()
    ctx.lineWidth=1;ctx.strokeStyle=tint;ctx.stroke();ctx.fillStyle=tint;ctx.fill()
    ctx.lineWidth=.55;ctx.strokeStyle='rgba(193,237,255,.55)';ctx.stroke()
    const row=n%w===v.x*step,col=Math.floor(n/w)===v.y*step
    if(row||col){
      ctx.strokeStyle='#fff';ctx.lineWidth=1.1;ctx.beginPath();ctx.moveTo(a.x,a.y)
      ctx.lineTo(row?d.x:b.x,row?d.y:b.y);ctx.stroke()
    }
  }
}
export function plot(ground:HTMLCanvasElement,canvas:HTMLCanvasElement,data:number[][],redraw:()=>void){
  const ctx=ground.getContext('2d')!
  let paint:ReturnType<typeof gpu>
  try{paint=gpu(canvas)}catch{paint=undefined}
  let m=makeSurface(data,paint?5:2)
  const restore=()=>{
    try{paint=gpu(canvas)}catch{paint=undefined}
    m=makeSurface(m.data,paint?5:2)
    canvas.hidden=!paint;redraw()
  }
  canvas.hidden=!paint
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();paint=undefined;canvas.hidden=true;redraw()})
  canvas.addEventListener('webglcontextrestored',restore)
  let cam:Camera|undefined
  return {
    setData(rows:number[][]){m=makeSurface(rows,paint?5:2)},
    draw(v:View){
      const w=ground.clientWidth,h=ground.clientHeight
      if(w<2||h<2)return
      const ratio=clamp(devicePixelRatio,1.55,2.5)
      for(const el of [ground,canvas]){
        if(el.width!==Math.round(w*ratio))el.width=Math.round(w*ratio)
        if(el.height!==Math.round(h*ratio))el.height=Math.round(h*ratio)
      }
      const c=cam=camera(v.yaw,v.pitch,w,h)
      ctx.setTransform(ratio,0,0,ratio,0,0)
      ctx.clearRect(0,0,w,h)
      contact(ctx,c,v.dark)
      if(paint){
        try{paint(m,c,v,ratio)}catch{paint=undefined;canvas.hidden=true}
      }
      if(!paint)software(ctx,m,c,v)
      return c.project(v.x,v.y,m.value(v.x,v.y,v.raw)*v.intro)
    },
    pick(x:number,y:number,raw:number){
      if(!cam)return
      let best=Infinity,point:[number,number]|undefined
      for(let i=0;i<=lastX;i++)for(let j=0;j<=lastY;j++){
        const p=cam.project(i,j,m.value(i,j,raw))
        const score=(p.x-x)**2+(p.y-y)**2-3*p.d
        if(score<best){best=score;point=[i,j]}
      }
      return best<Math.max(28,cam.width/17)**2?point:undefined
    }
  }
}

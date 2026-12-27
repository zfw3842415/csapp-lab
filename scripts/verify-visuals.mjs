// Exercise the same registry, import.meta.glob mapping and optional controls as the app.
import {createServer} from 'vite'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {strict as assert} from 'node:assert'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const vite=await createServer({root,appType:'custom',logLevel:'error',optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null,ws:false}})
try{
  const [{Stage},{sections},{registry,defaults},{inquiries}]=await Promise.all(
    ['/src/visuals/Stage.tsx','/src/course/index.ts','/src/lab/index.ts','/src/course/inquiry.ts'].map(path=>vite.ssrLoadModule(path)))
  const noop=()=>{}
  const use=new Map()
  let visits=0,steps=0,alternate=0
  for(const {id} of sections){
    const d=registry[id],q=inquiries[id]
    const scenarios=[{},...(d.presets??[]).map(e=>e.params),q.params]
    for(const [pos,input] of scenarios.entries()){
      const values={...defaults(d),...input},frames=d.build(values)
      const locked=pos===scenarios.length-1
      visits++
      for(const [index,frame] of frames.entries()){
        const where=[id,pos,index].join(' / ')
        const props={id,index,frames,fig:frame.fig,values,previous:Math.max(0,index-1),playing:index>0,
          reduced:locked,speed:locked?2:1,jump:noop,pause:noop,change:noop,tune:locked?undefined:noop}
        const html=renderToStaticMarkup(createElement(Stage,props))
        assert.ok(html.length>25,'Blank stage in '+where)
        assert.doesNotMatch(html,/\b(?:undefined|null)px|(?:width|height|left|right|top|bottom|cx|cy|d|x|y|r|points|viewBox)[=:]"?[^";<>]{0,160}(?:Infinity|NaN)/,'Invalid dimension in '+where)
        const key=html.match(/class="([^" ]+)/)?.[1]??'unknown'
        if(!use.has(key))use.set(key,new Set())
        use.get(key).add(id)
        if(locked)alternate++
        steps++
      }
    }
  }
  console.log(sections.length+' lessons / '+visits+' scenarios / '+steps+' rendered frames ('+alternate+' with input disabled).')
  console.log([...use].map(([key,ids])=>key+' '+ids.size).join(' · '))
  for(const view of ['unknown','scene'])assert.equal(use.has(view),false,'A registered exercise fell back to the generic stage.')
}finally{await vite.close()}

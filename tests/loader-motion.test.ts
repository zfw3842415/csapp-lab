import assert from 'node:assert/strict'
import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'
import {demos} from '../src/lab/c7'

test('7.13 每次载入调用点都重启路径，静止帧和减弱动态效果下隐藏标记',async t=>{
  const vite=await createServer({
    root:fileURLToPath(new URL('../',import.meta.url)),configFile:false,appType:'custom',
    optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,hmr:false,watch:null,ws:false}
  })
  t.after(()=>vite.close())
  const {default:Loader,CallMarker}=await vite.ssrLoadModule('/src/visuals/Loader.tsx') as typeof import('../src/visuals/Loader')
  let starts=0
  const node={beginElement(){starts++}}
  for(const speed of [1,2,3]){
    const marker=CallMarker({path:'M0,0H100',c:'blue',speed})
    const motion=marker.props.children.props
    assert.equal(motion.begin,'indefinite')
    assert.equal(motion.dur,.5/Math.sqrt(speed)+'s')
    motion.ref(node)
    motion.ref(null)
  }
  assert.equal(starts,3)
  const id='7.13',demo=demos[id],noop=()=>{}
  for(const {params:values} of demo.presets!){
    const frames=demo.build(values)
    for(const index of [1,2,3,2,1])for(const reduced of [false,true]){
      const render=(previous:number)=>renderToStaticMarkup(createElement(Loader,{
        id,frames,values,index,previous,reduced,playing:true,speed:1,fig:frames[index].fig,
        jump:noop,pause:noop,change:noop,fallback:null
      }))
      assert.equal(render(index-1).match(/<animateMotion begin="indefinite"/g)?.length??0,reduced?0:1)
      assert.doesNotMatch(render(index),/<animateMotion/)
    }
  }
})

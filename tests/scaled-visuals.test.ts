import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {after, before, test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {createElement, type ComponentType} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer, type ViteDevServer} from 'vite'
import {demos as c3} from '../src/lab/c3'
import {demos as c9} from '../src/lab/c9'
import {demos as c11} from '../src/lab/c11'
import {demos as c12} from '../src/lab/c12'
import type {VisualProps} from '../src/visuals/types'

const demos = {...c3, ...c9, ...c11, ...c12}
const root = fileURLToPath(new URL('../', import.meta.url))
let vite: ViteDevServer
before(async () => {
  vite = await createServer({
    root, configFile:false, appType:'custom', resolve:{alias:{'@':root+'src'}},
    optimizeDeps:{noDiscovery:true}, server:{middlewareMode:true, hmr:false, watch:null, ws:false},
  })
})
after(() => vite?.close())

async function render(name:string, id:string, index:number, preset=0) {
  const View: ComponentType<VisualProps> = (await vite.ssrLoadModule('/src/visuals/'+name+'.tsx')).default
  const values = demos[id].presets![preset].params
  const frames = demos[id].build(values)
  const noop = () => {}
  return [false,true].map(reduced => renderToStaticMarkup(createElement(View, {
    id, frames, values, index, fig:frames[index].fig, previous:index-1, reduced,
    playing:false, speed:1, jump:noop, pause:noop, change:noop, tune:noop, fallback:null,
  })))
}

test('横向拉伸后，低字节连线和 MMU 连线仍能覆盖完整路径', async () => {
  for (const html of await render('Instructions','3.2',3)) {
    const wires = html.match(/<svg class="ix3-wires".*?<\/svg>/)![0]
    assert.match(wires,/d="M450 0 C450 35 150 33 150 68" class="ix3-path"/)
    assert.doesNotMatch(wires,/pathLength|stroke-dasharray/i)
  }
  for (const html of await render('Pages','9.1',1)) {
    const wire = html.match(/<path [^>]*d="M0 72 C42 72 58 120 100 120"[^>]*>/)![0]
    assert.doesNotMatch(wire,/pathLength|stroke-dasharray/i)
  }
})

test('TINY 的接收和方法之间有一条连续的高亮线，各请求分支均如此', async () => {
  for (const preset of c11['11.6'].presets!.keys()) {
    for (const html of await render('Web','11.6',1,preset)) {
      const paths = html.match(/<path [^>]*data-lit="true"[^>]*>/g) ?? []
      assert.equal(paths.length,1)
      assert.match(paths[0],/d="M12.5 13H37.5"/)
      assert.doesNotMatch(paths[0],/pathLength|stroke-dasharray/i)
    }
  }
})

test('窄时间轴上的两位刻度和末尾换行标记各自保持单行', async () => {
  const css = readFileSync(root+'src/visuals/Threads.css','utf8')
  assert.match(css,/\.th-tick span\s*\{[^}]*white-space:\s*nowrap/)
  assert.match(css,/\.th-packet\s*\{[^}]*white-space:\s*nowrap/)
  for (const [id,label] of [['12.1','10'],['12.6','12']]) {
    for (const html of await render('Threads',id,1))
      assert.ok(html.includes('style="left:100%"><span>'+label+'</span>'))
  }
  for (const html of await render('Threads','12.2',1))
    assert.match(html,/class="th-packet"[^>]*left:100%[^>]*><i><\/i>i↵/)
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {demos} from '../src/lab/c9'
import {Address} from '../src/visuals/Systems/Address'
import type {Plate} from '../src/visuals/Systems'

const demo = demos['9.6']
const noop = () => {}

function render(p: Plate) {
  return renderToStaticMarkup(createElement(Address,p))
}

test('地址翻译图在窄屏与宽屏上都按高位到低位排列，物理地址逐段揭示', () => {
  for (const {params:values} of demo.presets!) {
    const frames = demo.build(values)
    for (const [index,{fig}] of frames.entries()) {
      assert.equal(fig.kind,'trace')
      const [page,offset] = fig.rows.find(row=>row.label==='物理地址')!.cells
      const expected = (page==='?'?'····':page)+(offset==='待拼接'?'······':offset)
      const binary = (+values.vpn*64 + +values.offset).toString(2).padStart(12,'0')
      for (const width of [313,860]) {
        const props: Plate = {
          id:'9.6',frames,fig,index,previous:index,values,width,playing:false,speed:1,
          reduced:true,tune:noop,jump:noop,pause:noop,change:noop,fallback:null,
        }
        const html = render(props)
        assert.ok(html.includes('data-stacked="'+(width===313)+'"'))
        const buttons = [...html.matchAll(/<button [^>]*>/g)].map(match=>match[0])
        assert.equal(buttons.length,12)
        buttons.forEach((button,i)=>{
          assert.ok(button.includes('翻转虚拟地址第 '+(11-i)+' 位'))
          assert.ok(button.includes('aria-pressed="'+(binary[i]==='1')+'"'))
        })
        const prediction = render({...props,tune:undefined})
        assert.doesNotMatch(prediction,/<button/)
        for (const view of [html,prediction]) {
          const rows = [...view.matchAll(/<div class="syx-bits syx-physical"[^>]*>(.*?)<\/div>/g)]
          const bits = rows.map(row=>[...row[1].matchAll(/<b[^>]*>([01·])<\/b>/g)].map(bit=>bit[1]).join(''))
          assert.deepEqual(bits,[expected.slice(0,4),expected.slice(4)])
          assert.doesNotMatch(view,/<circle/)
        }
      }
    }
  }
})

import assert from 'node:assert/strict'
import test from 'node:test'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {demos} from '../src/lab/c2'
import {Gates} from '../src/visuals/Bits/Arithmetic'

test('掩码电路从低位开始，图下注释与高亮位号、分组算式一致', () => {
  const demo = demos['2.1']
  const noop = () => {}
  for (const {params: values} of demo.presets!) {
    const frames = demo.build(values)
    for (const [index, {fig}] of frames.entries()) {
      assert.equal(fig.kind, 'trace')
      const html = renderToStaticMarkup(createElement(Gates, {
        id: '2.1', frames, values, fig, index, previous: index, playing: false, speed: 1,
        reduced: true, jump: noop, change: noop, pause: noop, tune: noop, fallback: null,
      }))
      const hot = [...html.matchAll(/data-hot="true"[^>]*><span>(\d)<\/span>/g)].map(m => m[1])
      const label = html.match(/class="bl-detail">第 (\d)、(\d) 位/)
      if (index === 0) {
        assert.deepEqual(hot, [])
        assert.equal(label, null)
        continue
      }
      const pair = ['1、0', '3、2', '5、4', '7、6'][index - 1]
      assert.equal(hot.join('、'), pair)
      assert.equal(label?.slice(1).join('、'), pair)
      assert.ok(html.includes('<span class="bl-gates-pair">' + fig.footer!.replace('&', '&amp;') + '</span>'))
    }
  }
})

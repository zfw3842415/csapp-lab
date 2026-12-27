import test from 'node:test'
import assert from 'node:assert/strict'
import {chapters,outline,sections,allTopics,allQuestions,summaries,printedPage,pdfPage} from '../src/course'
import {defaults,registry,type Values} from '../src/lab'
import {inquiries} from '../src/course/inquiry'
import {shuffledOrder} from '../src/lib/order'

// Counts per numbered lesson in the Chinese edition. Zero denotes an undivided section.
const subheads=[
  [0,0,0,2,0,0,4,0,3],[9,8,8,6],[0,3,0,4,5,8,6,5,3,5,7],
  [6,5,4,4,10],[0,0,0,0,0,0,3,0,2,0,2,2,0,2],[4,3,2,7,0,3],
  [0,0,0,0,0,3,2,0,0,0,0,0,3,0],[3,5,0,6,7,0,0],[0,0,6,0,0,4,2,4,14,3,10],
  [0,0,0,0,2,0,0,0,0,0,0],[0,0,3,9,4,0],[2,2,8,3,5,0,5],[4,3]
]
test('12 章及附录 A 的 107 节、全部三级标题、页码和章末导航对应',()=>{
  assert.equal(chapters.length,13)
  assert.equal(sections.length,107)
  assert.equal(allTopics.length,317)
  assert.equal(new Set(allTopics.map(t=>t[0])).size,317)
  assert.equal(allTopics.filter(t=>t[0].split('.').length===3).length,267)
  for(const [i,c] of chapters.entries()){
    assert.equal(c.sections.length,subheads[i].length)
    assert.deepEqual(c.sections.map(({id,title,page})=>({id,title,page})),outline[i].sections)
    let previous=c.page
    for(const [j,s] of c.sections.entries()){
      const n=subheads[i][j]
      assert.equal(s.topics.length,n||1,s.id)
      assert.ok(s.lead.trim().length>0&&s.page>=previous,s.id)
      assert.ok(Object.values(s.example).every(v=>v.trim()),s.id)
      for(const [k,[id,title,page,body,example]] of s.topics.entries()){
        assert.equal(id,n?s.id+'.'+(k+1):s.id)
        assert.ok(page>=s.page&&page>=previous&&page<=c.end,id+' page '+page)
        assert.ok(title&&body.length>=65&&example.length>=30,id)
        previous=page
      }
    }
    const sum=summaries[c.id]
    assert.ok(sum.reading&&sum.takeaways.length>=2,c.id)
    if(c.id!=='A'){
      assert.deepEqual(sum.summary,[c.id+'.'+(c.sections.length+1),c.end])
      const next=chapters[i+1].page
      assert.ok(sum.answers!>=c.end&&sum.answers!<next)
      assert.ok(sum.references![1]>=c.end&&sum.references![1]<next)
      if(i>0)assert.ok(sum.homework!>=c.end&&sum.homework!<next)
    }
  }
})
test('扫描页与印刷页双向映射，前置页、620 页缺口及书末分别处理',()=>{
  for(let n=1;n<=775;n++){
    if(n<37||n>772){assert.equal(printedPage(n),0);continue}
    assert.equal(pdfPage(printedPage(n)),n)
  }
  assert.deepEqual([1,619,620,621,622,729,737].map(pdfPage),[37,655,656,656,657,764,772])
  assert.equal(printedPage(656),621)
})
test('全部自测、预测和解析齐备，选项打乱可逆',()=>{
  assert.equal(new Set(allQuestions.map(({q})=>q[0])).size,allQuestions.length)
  assert.equal(allQuestions.length,334)
  for(const s of sections)assert.ok(s.quiz.length>=2)
  for(const {key,q:[question,answers,why]} of allQuestions){
    assert.equal(new Set(answers).size,3,key)
    assert.ok(question&&why&&answers.every(a=>a.trim()))
    const order=shuffledOrder(answers.length,key)
    assert.deepEqual(order,shuffledOrder(answers.length,key))
    assert.deepEqual([...order].sort(),[0,1,2])
  }
  const ids=sections.map(s=>s.id).sort()
  assert.deepEqual(Object.keys(registry).sort(),ids)
  assert.deepEqual(Object.keys(inquiries).sort(),ids)
  for(const id of ids){
    const q=inquiries[id]
    const d=registry[id]
    const frames=d.build({...defaults(d),...q.params})
    assert.ok(q.task&&q.why&&q.watch,id)
    assert.equal(new Set(q.options).size,3,id)
    assert.ok(q.start>=0&&q.start<q.end&&q.end<frames.length,id)
  }
})
test('每节的默认值、预设和预测输入均在控件范围内，输出可重放',()=>{
  let cases=0
  for(const s of sections){
    const d=registry[s.id],initial=defaults(d)
    assert.equal(Object.keys(initial).length,(d.controls??[]).length)
    const inspect=(v:Values)=>{
      const vals={...initial,...v}
      assert.deepEqual(Object.keys(vals),Object.keys(initial))
      for(const c of d.controls??[]){
        const val=vals[c.key]
        if(c.values)assert.ok(c.values.includes(val),s.id)
        if(c.maxLength)assert.ok(val.length<=c.maxLength)
        if(c.kind==='number')assert.ok(+val>=c.min!&&+val<=c.max!)
      }
      const frames=d.build(vals)
      assert.ok(frames.length>=2&&frames.length<500,s.id)
      assert.deepEqual(d.build({...initial,...v}),frames,s.id)
      for(const f of frames){
        assert.ok(f.title&&f.text&&f.fig.kind)
        JSON.stringify(f,(_,value)=>{
          if(typeof value==='number')assert.ok(Number.isFinite(value),s.id)
          if(typeof value==='string')assert.doesNotMatch(value,/\bundefined\b/,s.id)
          return value
        })
        const a=f.fig
        if(a.kind==='graph'){
          const ids=new Set(a.nodes.map(n=>n.id))
          assert.equal(ids.size,a.nodes.length,s.id)
          assert.ok(a.edges.every(e=>ids.has(e.from)&&ids.has(e.to)),s.id)
        }
        if(a.kind==='flow')assert.ok(a.active>=0&&a.active<a.blocks.length,s.id)
      }
    }
    inspect(initial)
    for(const p of d.presets??[]){inspect(p.params);cases++}
    inspect(inquiries[s.id].params)
  }
  assert.ok(cases>=350)
})

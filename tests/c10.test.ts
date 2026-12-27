import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {demos} from '../src/lab/c10'
import {defaults,type Values} from '../src/lab/model'

type Prediction={start:number;end:number;params:Values;options:string[]}
const predictions:Record<string,Prediction>=JSON.parse(readFileSync(new URL('../src/course/inquiries/10.json',import.meta.url),'utf8'))
function run(section:number,patch:Values={}){
  const demo=demos['10.'+section]
  return demo.build({...defaults(demo),...patch}).map(f=>f.data!)
}
const end=(section:number,patch:Values={})=>run(section,patch).at(-1)!

test('10 • each prediction ends on the state used by its explanation',()=>{
  const outcomes=Object.keys(demos).map(id=>{
    const {params,end}=predictions[id]
    return demos[id].build(params)[end].data!
  })
  assert.equal(outcomes[0].result,'T')
  assert.equal(outcomes[1].current,'/home/wu/src')
  assert.equal(outcomes[2].permissions,'0640')
  assert.equal(outcomes[2].hot,1)
  assert.deepEqual([outcomes[3].calls,outcomes[3].done,outcomes[3].rc],[3,5,0])
  assert.deepEqual([outcomes[4].rc,outcomes[4].pending],[3,'CD'])
  assert.deepEqual(outcomes[5].chosen,{ino:41,bits:0o640,bytes:14})
  assert.deepEqual([outcomes[6].out,outcomes[6].errno],[['.env'],'EIO'])
  assert.equal(outcomes[7].result,'DE')
  assert.deepEqual([outcomes[8].content,outcomes[8].tty],['X!','OK'])
  assert.equal(outcomes[9].buffer,'K')
  assert.deepEqual([outcomes[10].output,outcomes[10].buf],['D','ABC'])
})

test('10 • every control combination, preset and challenge yields a usable timeline',()=>{
  assert.equal(Object.keys(demos).length,11)
  assert.deepEqual(Object.keys(predictions),Object.keys(demos))
  for(const [id,demo] of Object.entries(demos)){
    let domain:Values[]=[{}]
    for(const c of demo.controls!){
      const choices=c.values??Array.from({length:c.max!-c.min!+1},(_,i)=>String(i+c.min!))
      domain=domain.flatMap(v=>choices.map(choice=>({...v,[c.key]:choice})))
    }
    const inquiry=predictions[id]
    assert.ok(demo.presets!.length>=2)
    for(const v of [defaults(demo),...demo.presets!.map(p=>p.params),inquiry.params]){
      assert.ok(domain.some(x=>Object.keys(x).length===Object.keys(v).length && Object.keys(x).every(k=>x[k]===v[k])),id)
    }
    assert.ok(inquiry.start>=0 && inquiry.start<inquiry.end && inquiry.end<demo.build(inquiry.params).length,id)
    assert.equal(new Set(inquiry.options).size,3)
    for(const v of domain){
      const frames=demo.build(v)
      assert.ok(frames.length>=4,id)
      for(const {fig,title,text} of frames){
        assert.ok(title && text)
        assert.doesNotMatch(JSON.stringify(fig),/undefined|NaN/)
        if(fig.kind==='trace') for(const r of fig.rows){
          assert.ok(r.cells.length>0 && r.cells.length<8,id)
          for(const k of r.mark??[]) assert.ok(k>=0 && k<r.cells.length,id)
        }
        if(fig.kind==='table'){
          assert.ok(fig.head.length<=6)
          for(const r of fig.data) assert.equal(r.length,fig.head.length)
        }
      }
    }
  }
})

test('10.1–2 • positioning, file ends, absolute and relative paths',()=>{
  assert.deepEqual(run(1,{n:'4'})[3],{pos:5,result:'T',closed:false})
  assert.deepEqual(run(1,{mode:'跳到末尾'})[3],{pos:5,result:'',closed:false})
  assert.equal(run(1,{mode:'回到开头'})[3].result,'OR')
  assert.equal(end(2,{mode:'../wu/src'}).current,'/home/wu/src')
  assert.equal(end(2,{mode:'/dev/tty',cwd:'/home/wu'}).kind,'字符设备')
  assert.equal(end(2,{cwd:'/'}).tried,'/src')
  assert.equal(end(2,{mode:'./lost'}).tried,'/home/li/lost')
})

test('10.3 • lowest free descriptor and permission clearing',()=>{
  const created=run(3,{mask:'0027'})
  assert.equal(created[3].hot,1)
  assert.equal(created[3].permissions,'0640')
  assert.deepEqual(created[3].slots,['输入','新文件','错误','旧文件','空'])
  assert.deepEqual(created[4].slots,['输入','空','错误','旧文件','空'])
  assert.equal(end(3,{mode:'保留全部',bits:'0600'}).hot,4)
  assert.equal(end(3,{bits:'0600'}).permissions,'0600')
})

test('10.4 • short transfers advance only by the actual count',()=>{
  const r=run(4,{mode:'read',n:'6',cap:'3'})
  assert.deepEqual(r.slice(2,5).map(s=>s.rc),[3,2,0])
  assert.deepEqual(r.at(-1),{rc:0,calls:3,done:5,left:1,result:'ABCDE'})
  assert.deepEqual(end(4,{mode:'write',n:'6',cap:'4'}),{rc:2,calls:2,done:6,left:0,result:'ABCDEF'})
})

test('10.5 • line terminator, read-ahead, bounded reads, EINTR and early EOF',()=>{
  const line=run(5,{cap:'5'})
  assert.equal(line[2].calls,1)
  assert.equal(line[2].pos,0)
  assert.deepEqual(line.at(-1),{pos:5,pending:'CD',delivered:'AB\n',rc:3,calls:2,terminated:true})
  assert.deepEqual(end(5,{n:'3',cap:'4',interrupt:'无中断'}),{pos:4,pending:'\nC',delivered:'AB',rc:2,calls:1,terminated:true})
  assert.deepEqual(end(5,{mode:'定长读',n:'6',cap:'2'}),{pos:5,pending:'',delivered:'AB\nCD',rc:5,calls:5,terminated:false})
  assert.deepEqual(end(5,{mode:'定长写',n:'6',cap:'2'}),{pos:6,pending:'',delivered:'ABCDEF',rc:6,calls:4,terminated:false})
})

test('10.6–7 • paths may be rebound and NULL may mean a directory error',()=>{
  assert.equal(end(6).ownerRead,false)
  assert.deepEqual(end(6,{api:'fstat'}).chosen,{ino:41,bits:0o640,bytes:12})
  assert.equal(end(6,{api:'stat',mode:'移除名称'}).chosen,null)
  assert.equal(end(6,{api:'fstat',mode:'移除名称'}).ownerRead,true)
  assert.deepEqual(end(7).out,['.env','src','note'])
  assert.deepEqual(end(7,{mode:'跳过点开头'}).out,['src','note'])
  assert.equal(end(7).errno,'0')
  assert.equal(end(7,{io:'中途出错'}).errno,'EIO')
  assert.deepEqual(end(7,{io:'中途出错'}).out,['.env'])
})

test('10.8 • dup and fork share an open file description, separate opens do not',()=>{
  for(const mode of ['dup','fork','再次 open']){
    const r=run(8,{mode,n:'3',m:'2'})
    const shared=mode!=='再次 open'
    assert.deepEqual(r[0].files,[{id:'A',target:'data',offset:0,refs:1}])
    assert.equal(r[3].result,shared?'DE':'AB')
    assert.equal(r[3].active,mode==='fork'?'C3':'P4')
    assert.deepEqual(r[3].files,shared?[{id:'A',target:'data',offset:5,refs:2}]:
      [{id:'A',target:'data',offset:3,refs:1},{id:'B',target:'data',offset:2,refs:1}])
    assert.equal(r[5].result,shared?'F':'C')
    assert.deepEqual(r[5].files,[{id:shared?'A':'B',target:'data',offset:shared?6:3,refs:1}])
  }
  assert.equal(end(8,{mode:'fork',n:'4',m:'4'}).result,'EOF')
})

test('10.9 • the new destination remains usable when the temporary fd closes',()=>{
  const err=run(9,{mode:'标准错误',begin:'已有 X'})
  assert.deepEqual(err[2].files,[{id:'T',target:'tty',offset:0,refs:1},{id:'A',target:'log',offset:0,refs:2}])
  assert.deepEqual(err[5].files,[{id:'T',target:'tty',offset:0,refs:1},{id:'A',target:'log',offset:2,refs:1}])
  assert.equal(err[5].content,'X!')
  assert.equal(err[5].tty,'OK')
  assert.equal(end(9).content,'OK')
  assert.equal(end(9).tty,'!')
  assert.equal(end(9,{mode:'不重定向'}).tty,'OK!')
  assert.equal(end(9,{mode:'不重定向',begin:'已有 X'}).content,'X')
})

test('10.10 • flush boundaries depend on the selected buffering policy',()=>{
  const full=run(10,{mode:'全缓冲',cap:'4'})
  assert.equal(full[3].buffer,'HI\n')
  assert.equal(full[5].kernel,'HI\nO')
  assert.equal(full[5].buffer,'K')
  assert.equal(full[6].kernel,'HI\nOK')
  assert.equal(run(10)[3].kernel,'HI\n')
  assert.equal(end(10,{mode:'无缓冲'}).calls,5)
})

test('10.11 • bypassing the RIO buffer loses exactly the prefetched prefix',()=>{
  for(let n=1;n<=4;n++) for(let cap=1;cap<=6;cap++){
    const params={n:String(n),cap:String(cap)}
    const body='ABCD'.slice(0,n)
    const mixed=end(11,{...params,mode:'混用 read'})
    assert.equal(mixed.buf,body.slice(0,Math.max(0,cap-2)))
    assert.equal(mixed.output,body.slice(Math.max(0,cap-2)))
    assert.equal(end(11,params).output,body)
    assert.equal(end(11,params).calls,Math.ceil((n+2)/cap))
    assert.equal(end(11,{...params,mode:'逐字节读'}).calls,n+2)
  }
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { demos } from '../src/lab/c9'
import { defaults, type Frame, type Values } from '../src/lab/model'

type Inquiry = { params: Values; start: number; end: number; options: string[] }
type Block = { start: number; size: number; name: string }
const tasks = JSON.parse(readFileSync(new URL('../src/course/inquiries/9.json', import.meta.url),'utf8')) as Record<string, Inquiry>
const run = (id:string,patch:Values={}) => demos[id].build({...defaults(demos[id]),...patch})
function state(frames:Frame[], index = -1) {
  const data = frames.at(index)?.data
  assert.ok(data)
  return data
}
function reveal(id:string) {
  const q=tasks[id]
  return state(run(id,q.params),q.end)
}

test('9 · each lesson has distinct, fully specified presets and a bounded prediction window',()=>{
  const ids=Array.from({length:11},(_,i)=>'9.'+(i+1))
  assert.deepEqual(Object.keys(demos),ids)
  assert.deepEqual(Object.keys(tasks),ids)
  for(const id of ids){
    const d=demos[id],q=tasks[id]
    const presets=d.presets!.map(p=>p.params)
    const first=defaults(d)
    assert.ok(new Set(presets.map(p=>JSON.stringify(p))).size>=2)
    for(const params of [first,...presets,q.params]){
      assert.deepEqual(Object.keys(params).sort(),Object.keys(first).sort())
      for(const c of d.controls!){
        if(c.values) assert.ok(c.values.includes(params[c.key]))
        if(c.kind==='number'){
          const n=Number(params[c.key])
          assert.ok(Number.isInteger(n)&&n>=c.min!&&n<=c.max!)
        }
      }
      const frames=d.build(params)
      assert.ok(frames.length>=4)
      assert.doesNotMatch(JSON.stringify(frames),/NaN|undefined|Infinity/)
      for(const f of frames){
        assert.ok(f.title&&f.text&&f.data&&f.fig)
        if(f.fig.kind==='trace') for(const r of f.fig.rows){
          assert.ok(r.cells.length<8)
          for(const i of r.mark??[])assert.ok(i>=0&&i<r.cells.length)
        }
        if(f.fig.kind==='table')assert.ok(f.fig.head.length<=6)
      }
    }
    assert.ok(q.start>=0&&q.start<q.end&&q.end<d.build(q.params).length)
    assert.equal(new Set(q.options).size,3)
  }
})

test('9.1–9.2 · address translation preserves the byte offset and address width bounds physical capacity',()=>{
  const translated=new Set<number>()
  for(let n=0;n<256;n++){
    const address=String(n)
    const physical=state(run('9.1',{mode:'物理寻址',address}))
    const virtual=state(run('9.1',{mode:'虚拟寻址',address}))
    assert.equal(physical.pa,n)
    const pa=Number(virtual.pa)
    assert.equal(pa%16,n%16)
    assert.equal(virtual.byte,(pa*13+7)%256)
    translated.add(pa)
  }
  assert.equal(translated.size,256)
  assert.equal(reveal('9.1').pa,125)
  for(const width of [8,12,16]){
    for(let pages=1;pages<=12;pages++){
      const s=state(run('9.2',{mode:width+' 位',pages:String(pages)}))
      assert.equal(s.physical,2**(width-2))
      assert.equal(s.virtual,2**width)
      assert.equal(s.resident,Math.min(pages,2**(width-6)))
      assert.equal(Number(s.resident)+Number(s.absent),pages)
    }
  }
  assert.equal(reveal('9.2').absent,5)
})

test('9.3 · locality, LRU replacement and dirty writebacks are independent counters',()=>{
  assert.equal(state(run('9.3')).faults,2)
  assert.equal(state(run('9.3',{mode:'轮流跨页',slots:'2'})).faults,6)
  assert.equal(state(run('9.3',{mode:'轮流跨页',slots:'3'})).faults,3)
  for(const mode of ['局部重复','轮流跨页','脏页换出']) for(const slots of ['2','3','4']){
    const frames=run('9.3',{mode,slots})
    for(const [i,f] of frames.entries()){
      const s=f.data!
      const memory=(s.memory as number[]).filter(x=>x>=0)
      assert.equal(Number(s.hits)+Number(s.faults),i)
      assert.deepEqual(new Set(memory),new Set(s.lru as number[]))
      assert.equal(memory.length,new Set(memory).size)
      assert.ok((s.dirty as number[]).every(n=>memory.includes(n)))
    }
    assert.equal(state(frames).writes,mode==='脏页换出'&&+slots<4?1:0)
  }
  assert.equal(reveal('9.3').evicted,0)
  assert.equal(reveal('9.3').writes,1)
})

test('9.4–9.5 · mapping identity and access permissions are separate checks',()=>{
  for(const offset of ['0','63'])for(const value of ['0','255']){
    const a=state(run('9.4',{mode:'共享一页',offset,value}))
    const b=state(run('9.4',{mode:'各自私有',offset,value}))
    assert.equal(a.pa,a.pb)
    assert.equal(a.bv,+value)
    assert.notEqual(b.pa,b.pb)
    assert.equal(b.bv,7)
  }
  assert.equal(reveal('9.4').pb,397)
  for(const region of ['数据页','代码页','未映射','内核页']){
    for(const mode of ['读','写','取指']){
      const d=state(run('9.5',{mode,region}))
      const expected=region==='数据页'?mode!=='取指':region==='代码页'?mode!=='写':false
      assert.equal(d.allowed,expected)
    }
  }
  assert.equal(reveal('9.5').verdict,'缺少 W 权限')
})

test('9.6 · all page indices and offset boundaries round-trip through the TLB, page table, and cache',()=>{
  for(let vpn=0;vpn<64;vpn++)for(const offset of ['0','15','16','31','32','47','48','63']){
    const page={vpn:String(vpn),offset}
    const fast=run('9.6',{...page,mode:'TLB 命中'})
    const walk=run('9.6',{...page,mode:'查页表'})
    const fault=run('9.6',{...page,mode:'缺页'})
    assert.deepEqual(fast.map(f=>f.data!.phase),['va','split','tlb','pa','cache'])
    assert.deepEqual(walk.map(f=>f.data!.phase),['va','split','tlb','l1','l2','pa','cache'])
    assert.deepEqual(fault.map(f=>f.data!.phase),['va','split','tlb','l1','l2','fault','retry','pa','cache'])
    const d=state(walk)
    assert.equal(d.pa,state(fast).pa)
    assert.equal(d.pa,state(fault).pa)
    assert.equal(Number(d.tlbt)*4+Number(d.tlbi),vpn)
    assert.equal(Number(d.l1)*8+Number(d.l2),vpn)
    assert.equal(d.va,vpn*64+Number(offset))
    assert.equal(d.pa,Number(d.ppn)*64+Number(offset))
    assert.equal(d.pa,Number(d.ct)*64+Number(d.ci)*16+Number(d.co))
  }
  assert.equal(reveal('9.6').pa,813)
  assert.equal(reveal('9.6').ci,2)
})

test('9.7 · four-level walk computes table entries in bytes and retries only nonresident pages',()=>{
  for(const mode of ['常驻页','文件缺页','匿名页首次写'])for(const index of ['0','5','511']){
    const f=run('9.7',{mode,index,offset:'4095'})
    const d=state(f)
    assert.deepEqual(d.entries,[0x1008,0x3010,0x7018,0x9000+(+index)*8])
    assert.equal(d.va,2**39+2*2**30+3*2**21+(+index)*4096+4095)
    assert.equal(state(f,4).valid,mode==='常驻页')
    assert.equal(d.valid,true)
    assert.equal(d.pa,0x24fff)
    assert.equal(f.length,mode==='常驻页'?6:8)
  }
  assert.equal((reveal('9.7').entries as number[])[3],0x9ff8)
})

test('9.8 · a private write copies only the touched page, and unmap only removes the child view',()=>{
  for(const mode of ['共享映射','私有映射'])for(let i=0;i<4;i++){
    const frames=run('9.8',{mode,page:String(i),value:'0'})
    const before=state(frames,1),after=state(frames,4)
    assert.deepEqual(before.parent,before.child)
    assert.equal(before.mapped,4)
    assert.equal(after.mapped,mode==='共享映射'?4:5)
    assert.equal(after.cv,0)
    assert.equal(after.pv,mode==='共享映射'?0:10+i)
    assert.equal((after.child as number[]).filter((v,j)=>v!==j).length,mode==='共享映射'?0:1)
    assert.equal(state(frames).mapped,4)
    assert.deepEqual(state(frames).child,[])
    assert.deepEqual(state(frames).parent,[0,1,2,3])
  }
  assert.equal(reveal('9.8').pv,12)
  assert.equal(reveal('9.8').mapped,5)
})

test('9.9 · every strategy and request conserves heap bytes, alignment, and a coalesced free list',()=>{
  for(const mode of ['首次适配','最佳适配'])for(let n=1;n<=72;n++){
    const frames=run('9.9',{mode,size:String(n)})
    const need=Math.ceil((n+8)/8)*8
    for(const frame of frames){
      const s=frame.data!,blocks=s.blocks as Block[]
      assert.equal(s.need,need)
      let end=0
      for(const b of blocks){
        assert.equal(b.start,end)
        assert.equal(b.size%8,0)
        assert.ok(b.size>=16)
        end+=b.size
      }
      assert.equal(end,s.total)
      assert.ok((s.hot as number[]).every(i=>i>=0&&i<blocks.length))
      if(s.candidate!==-1){
        const candidate=blocks[Number(s.candidate)]
        assert.ok(candidate.name==='空闲'&&candidate.size>=need)
      }
    }
    const final=state(frames),blocks=final.blocks as Block[]
    assert.equal(final.total,need>64?256:192)
    assert.ok(blocks.every((b,i)=>b.name!=='空闲'||blocks[i+1]?.name!=='空闲'))
    assert.ok(!blocks.some(b=>b.name==='A'))
    const c=blocks.find(b=>b.name==='C')!
    assert.ok(c.size>=need&&c.size-need<16)
    assert.equal(c.start,need>64?144:mode==='首次适配'?0:need<=40?88:need<=48?144:0)
    assert.equal(frames.some(f=>f.data!.phase==='grow'),need>64)
  }
  assert.equal(reveal('9.9').largest,96)
  assert.equal(state(run('9.9',{mode:'最佳适配',size:'24'})).largest,88)
})

test('9.10 · reachability terminates on cycles and conservative roots may retain extra blocks',()=>{
  for(const [roots,accurate,conservative] of [['指向 A',48,16],['指向 A 和 D',16,16],['无',96,64]] as const){
    for(const mode of ['精确识别','保守识别']){
      const f=run('9.10',{roots,mode}),last=state(f)
      assert.equal(last.bytes,mode==='精确识别'?accurate:conservative)
      assert.deepEqual(last.marked,[])
      assert.equal(f.filter(frame=>frame.data!.phase==='mark').length,6-Number(last.bytes)/16)
    }
  }
  assert.deepEqual(reveal('9.10').freed,['F'])
})

test('9.11 · append includes a terminator and preserves the original allocation on failure',()=>{
  for(const mode of ['可扩容','固定容量','分配失败'])for(let count=1;count<=16;count++){
    const frames=run('9.11',{mode,count:String(count)})
    const ok=count<=3||mode==='可扩容'&&count<=11
    const last=state(frames)
    assert.equal(last.accepted,ok)
    assert.equal(last.length,ok?4+count:4)
    assert.equal(last.capacity,ok&&count>3?16:8)
    for(const {fig,data} of frames){
      assert.equal(fig.kind,'matrix')
      assert.equal(fig.labels?.indexOf('NUL'),data!.length)
      assert.equal(fig.labels?.filter(s=>s==='NUL').length,1)
      assert.equal(fig.labels?.filter(s=>s!=='—').length,data!.capacity)
      assert.ok(Number(data!.remaining)>=0)
    }
  }
  assert.equal(reveal('9.11').length,4)
  assert.equal(reveal('9.11').capacity,8)
})

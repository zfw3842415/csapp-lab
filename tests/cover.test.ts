import test from 'node:test'
import assert from 'node:assert/strict'
import {measure,spans,strides,sizeText} from '../src/cover/probe'
import {makeSurface,camera,lastX,lastY,terrain} from '../src/cover/surface'
import {crossSection,useful} from '../src/cover/slice'
import data from '../src/cover/data.json'

test('存储器山的 432 个实测值、两个正交剖面及首行有效数据',()=>{
  assert.equal(spans.length,27)
  assert.equal(sizeText(spans[0]),'8 KiB')
  assert.equal(sizeText(spans[26]),'64 MiB')
  assert.equal(data.flat().length,432)
  assert.deepEqual(strides.map(s=>useful(s).filter(Boolean).length),[8,4,3,2,2,2,2,1,1,1,1,1,1,1,1,1])
  for(const [i,row] of data.entries()){
    assert.equal(row.length,16)
    for(const [j,v] of row.entries()){
      assert.ok(Number.isFinite(v)&&v>0)
      assert.equal(v,crossSection(data,true,i,j)[i])
      assert.equal(v,crossSection(data,false,i,j)[j])
      assert.equal(terrain(data,i,j),v)
    }
  }
})
test('曲面索引、平滑边界及绕任一角度旋转后的画布范围',()=>{
  for(const samples of [2,5]){
    const m=makeSurface(data,samples)
    assert.ok(m.vertices.length/6<65536&&m.indices.length%3===0)
    assert.ok(m.indices.every(k=>k<m.vertices.length/6))
    for(let i=0;i<=lastX;i++)for(let j=0;j<=lastY;j++){
      const k=m.id(i*samples,j*samples)*6
      assert.equal(m.vertices[k],i);assert.equal(m.vertices[k+1],j)
      assert.ok(Math.abs(m.vertices[k+3]-data[i][j]/m.high)<1e-6)
      assert.ok(m.value(i,j,0)>=0&&m.value(i,j,0)<=1)
      for(let yaw=0;yaw<2*Math.PI;yaw+=.42)for(const pitch of [.18,.46,1.47]){
        const cam=camera(yaw,pitch,350,220)
        const {x,y}=cam.project(i,j,m.value(i,j,1))
        assert.ok(x>=0&&x<350&&y>=0&&y<220)
      }
    }
  }
})
test('小规模读取循环跨越非整步长尾部，返回有限校验值与逐行结果',()=>{
  const rows:number[][]=[]
  const checksum=measure((row,i,total)=>{
    rows.push(row)
    assert.equal(i,rows.length)
    assert.equal(total,2)
  },[8192,12288],[1,3,8,11,16],3,.04)
  assert.ok(Number.isFinite(checksum)&&checksum>0)
  assert.ok(rows.length===2&&rows.every(r=>r.length===5&&r.every(v=>Number.isFinite(v)&&v>0)))
})

/**
 * Measure useful bytes read per nanosecond (decimal GB/s). This self-contained
 * function also runs in an isolated, disposable browser worker on explicit opt-in.
 * One row is the byte span of the array, one column the step in 8-byte doubles.
 */
export function measure(
  send:(row:number[],current:number,total:number)=>void,
  sizes:number[], steps:number[], repeats:number, targetMs:number
){
  const memory=new Float64Array(Math.max(...sizes)/8)
  for(let i=0;i<memory.length;i++)memory[i]=(i%1021)*.5+1
  let checksum=0
  function scan(n:number,step:number,times:number){
    let a=0,b=0,c=0,d=0,e=0,f=0,g=0,h=0
    const hop=8*step,limit=n-7*step
    for(let k=0;k<times;k++){
      let i=0
      for(;i<limit;i+=hop){
        a+=memory[i];b+=memory[i+step];c+=memory[i+2*step];d+=memory[i+3*step]
        e+=memory[i+4*step];f+=memory[i+5*step];g+=memory[i+6*step];h+=memory[i+7*step]
      }
      for(;i<n;i+=step)a+=memory[i]
    }
    return a+b+c+d+e+f+g+h
  }
  for(let i=0;i<160;i++)checksum+=scan(Math.min(32768+i,memory.length),i%16+1,4)
  // Traverse larger working sets last. Rotate the stride order on each row.
  let costPerRead=0.5
  for(let r=0;r<sizes.length;r++){
    const n=sizes[r]/8
    const row:number[]=[]
    for(let j=0;j<steps.length;j++){
      const col=(j+r*5)%steps.length
      const step=steps[col],count=Math.ceil(n/step)
      let times=Math.max(1,Math.round(targetMs*1e6/(count*costPerRead)))
      checksum+=scan(n,step,1)
      const observations:number[]=[]
      for(let k=0;k<repeats;k++){
        const start=performance.now()
        const v=scan(n,step,times)
        const elapsed=Math.max(.01,performance.now()-start)
        checksum+=v
        costPerRead=elapsed*1e6/(count*times)
        observations.push(8/costPerRead)
        times=Math.max(1,Math.min(250000,Math.round(times*Math.max(.25,Math.min(4,targetMs/elapsed)))))
      }
      observations.sort((a,b)=>a-b)
      row[col]=Math.round(observations[Math.floor(repeats/2)]*100)/100
    }
    send(row,r+1,sizes.length)
  }
  return checksum
}

export const spans=Array.from({length:27},(_,i)=>8192*2**Math.floor(i/2)*(i%2?1.5:1))
export const strides=Array.from({length:16},(_,i)=>i+1)
export const sizeText=(x:number)=>x>=1048576?x/1048576+' MiB':x/1024+' KiB'

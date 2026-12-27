// Recreate a measurement in a fresh Node process. Do not rewrite the shipped table.
import {measure,spans,strides} from '../src/cover/probe.ts'
const rows=[]
const hash=measure((row)=>rows.push(row),spans,strides,9,2.2)
if(!Number.isFinite(hash)||!hash)throw Error("Measurement failed")
console.log(JSON.stringify(rows))

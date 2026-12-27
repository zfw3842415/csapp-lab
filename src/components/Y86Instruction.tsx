import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { REGISTERS, condition, predicates, type Decoded, type Flags } from '../machine'

export const addr = (n: bigint | number) => '0x' + n.toString(16).padStart(4, '0')
export const byte = (n: number) => n.toString(16).padStart(2, '0')
export const signed = (n: bigint) => BigInt.asIntN(64, n).toString()
export const word = (n: bigint) => '0x' + n.toString(16).padStart(16, '0')

// The four valid instruction sizes imply exactly which fields follow icode:ifun.
function unpack({ bytes, mnemonic }: Decoded, flags: Flags) {
  const op = bytes[0] >> 4, fn = bytes[0] & 15
  const fields = [{
    name: '指令',
    value: `icode = ${op.toString(16)}，ifun = ${fn.toString(16)}，对应 ${mnemonic}`,
    data: bytes.slice(0, 1),
  }]
  if (bytes.length === 2 || bytes.length === 10) {
    const register = (n: number) => n === 15 ? 'F（无）' : n.toString(16) + '（' + REGISTERS[n] + '）'
    fields.push({
      name: '寄存器',
      value: 'rA = ' + register(bytes[1] >> 4) + '，rB = ' + register(bytes[1] & 15),
      data: bytes.slice(1, 2),
    })
  }
  if (bytes.length >= 9) {
    const data = bytes.slice(-8)
    const value = data.reduceRight((n, b) => n * 256n + BigInt(b), 0n)
    fields.push({
      name: op === 3 || op === 0xc ? '立即数' : op === 4 || op === 5 ? '位移' : '目标地址',
      value: `小端序，低位字节在前。按${op === 7 || op === 8 ? '地址读作 ' + addr(value) : '有符号数读作 ' + signed(value)}`,
      data,
    })
  }
  const test = (op === 7 || op === 2) && fn
    ? predicates[fn] + '，条件' + (condition(fn, flags) ? '成立' : '不成立') : ''
  const destination = op === 0xc ? REGISTERS[bytes[1] & 15] : undefined
  return { fields, test, destination }
}

type Props = {
  pc: bigint
  instruction: Decoded | null
  flags: Flags
  stopped: boolean
  changed: boolean
}

export function Y86Instruction({ pc, instruction, flags, stopped, changed }: Props) {
  const [expanded, expand] = useState(false)
  const id = useId()
  if (!instruction) {
    return <div className="y86-decode y86-no-op">
      <code>PC {addr(pc)}</code><span>此处无法译码</span>
    </div>
  }
  const { fields, test, destination } = unpack(instruction, flags)
  return <div className="y86-decode">
    <button className="y86-encoding" type="button" aria-expanded={expanded} aria-controls={id}
      aria-label={(expanded ? '收起' : '展开') + '指令编码详解，PC ' + addr(pc) + '，' + instruction.text + '，' + instruction.bytes.map(byte).join(' ')}
      onClick={() => expand(!expanded)}>
      <span className="y86-next">
        <code>PC {addr(pc)}</code>
        <span>{stopped ? '已停止' : '待执行'}</span>
        <code>{instruction.text}</code>
      </span>
      <span className="y86-octets">
        {fields.map((field, i) => <code className={'y86-field-' + i} key={i}>{field.data.map(byte).join(' ')}</code>)}
      </span>
      <ChevronDown size={16}/>
    </button>
    <div className="y86-explanation" hidden={!expanded} id={id}>
      {fields.map((field, i) => <p key={i}><b className={'y86-field-' + i}>{field.name}</b><span>{field.value}</span></p>)}
      {test && <p><b>条件</b><span>{test}</span></p>}
      {destination && <p><b>练习扩展</b><span>{destination} ← {destination} + 立即数，保留低 64 位，更新 ZF、SF、OF。</span></p>}
      {changed && <p className="y86-warning">这里的指令已被程序改写。上方按当前内存译码，机器码列表保留汇编时的内容。</p>}
    </div>
  </div>
}

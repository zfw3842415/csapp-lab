import type { Decoded, Flags } from './types'

export const MEMORY_SIZE = 1 << 16
export const REGISTERS: readonly string[] = Object.freeze([
  '%rax', '%rcx', '%rdx', '%rbx', '%rsp', '%rbp', '%rsi', '%rdi',
  '%r8', '%r9', '%r10', '%r11', '%r12', '%r13', '%r14',
])
export const RSP = 4
export const NONE = 15
export const word = (n: bigint) => BigInt.asUintN(64, n)
export const signed = (n: bigint) => BigInt.asIntN(64, n)
export const hex = (n: number | bigint) => '0x' + n.toString(16)

const sizes = { none: 1, pair: 2, immediate: 10, store: 10, load: 10, target: 9, single: 2 }
type Form = keyof typeof sizes

function family(start: number, form: Form, ...names: string[]) {
  return names.map((mnemonic, offset) => ({ mnemonic, opcode: start + offset, form, size: sizes[form] }))
}

// One encoding table drives both assembler passes and fetch. A byte outside
// this table is invalid even if its high nibble is a known icode.
const base = [
  ...family(0x00, 'none', 'halt'),
  ...family(0x10, 'none', 'nop'),
  ...family(0x20, 'pair', 'rrmovq', 'cmovle', 'cmovl', 'cmove', 'cmovne', 'cmovge', 'cmovg'),
  ...family(0x30, 'immediate', 'irmovq'),
  ...family(0x40, 'store', 'rmmovq'),
  ...family(0x50, 'load', 'mrmovq'),
  ...family(0x60, 'pair', 'addq', 'subq', 'andq', 'xorq'),
  ...family(0x70, 'target', 'jmp', 'jle', 'jl', 'je', 'jne', 'jge', 'jg'),
  ...family(0x80, 'target', 'call'),
  ...family(0x90, 'none', 'ret'),
  ...family(0xa0, 'single', 'pushq'),
  ...family(0xb0, 'single', 'popq'),
]
// Chapter 4 extension. Like irmovq, iaddq encodes F:rB and an eight-byte V.
const extensions = family(0xc0, 'immediate', 'iaddq')
const isa = [...base, ...extensions]

export type Encoding = typeof isa[number]
export const BASE_MNEMONICS: readonly string[] = Object.freeze(base.map(item => item.mnemonic))
export const EXTENSION_MNEMONICS: readonly string[] = Object.freeze(extensions.map(item => item.mnemonic))
export const MNEMONICS: readonly string[] = Object.freeze([...BASE_MNEMONICS, ...EXTENSION_MNEMONICS])
export const byName = new Map(isa.map(item => [item.mnemonic, item]))
const byOpcode = new Map(isa.map(item => [item.opcode, item]))

export const predicates: readonly string[] = Object.freeze([
  '', 'ZF = 1 或 SF ≠ OF', 'SF ≠ OF', 'ZF = 1', 'ZF = 0', 'SF = OF', 'SF = OF 且 ZF = 0',
])

/** Both jXX and cmovXX use the same signed predicates. */
export function condition(fn: number, { zf, sf, of }: Flags) {
  const less = sf !== of
  return [true, less || zf, less, zf, !zf, !less, !less && !zf][fn]
}

export interface Instruction extends Decoded {
  opcode: number
  ra: number
  rb: number
  constant: bigint
}

type Fetch =
  | { ok: true; instruction: Instruction }
  | { ok: false; status: 'ADR' | 'INS'; mnemonic: string; bytes: number[]; description: string }

/** Read the current bytes, including any code modified by a prior store. */
export function fetch(view: DataView, address: bigint): Fetch {
  const size = view.byteLength
  if (address < 0n || address >= BigInt(size)) {
    return { ok: false, status: 'ADR', mnemonic: '?', bytes: [], description: `取指地址 ${hex(address)} 超出了内存范围。` }
  }
  const pc = Number(address)
  const opcode = view.getUint8(pc)
  const spec = byOpcode.get(opcode)
  if (!spec) {
    return { ok: false, status: 'INS', mnemonic: '?', bytes: [opcode], description: `${hex(pc)} 处的指令字节 ${hex(opcode)} 无效。` }
  }
  const { mnemonic, form } = spec
  const bytes = Array.from(new Uint8Array(view.buffer, view.byteOffset + pc, Math.min(size - pc, spec.size)))
  if (bytes.length < spec.size) {
    return { ok: false, status: 'ADR', mnemonic, bytes, description: `${mnemonic} 需要 ${spec.size} 字节，从 ${hex(pc)} 起只剩 ${bytes.length} 字节。` }
  }

  let ra = NONE
  let rb = NONE
  if (form !== 'none' && form !== 'target') {
    ra = bytes[1] >> 4
    rb = bytes[1] & 15
    if ((ra === NONE) !== (form === 'immediate') || (rb === NONE) !== (form === 'single')) {
      return { ok: false, status: 'INS', mnemonic, bytes, description: `${mnemonic} 的寄存器字节 ${hex(bytes[1])} 无效，请检查 rA 和 rB 的编码。` }
    }
  }
  const constant = spec.size >= 9 ? view.getBigUint64(pc + spec.size - 8, true) : 0n
  const a = REGISTERS[ra]
  const b = REGISTERS[rb]
  const mem = `${constant === 0n ? '' : signed(constant)}(${b})`
  let text = mnemonic
  switch (form) {
    case 'pair': text += ` ${a}, ${b}`; break
    case 'single': text += ` ${a}`; break
    case 'immediate': text += ` $${signed(constant)}, ${b}`; break
    case 'store': text += ` ${a}, ${mem}`; break
    case 'load': text += ` ${mem}, ${a}`; break
    case 'target': text += ` ${hex(constant)}`; break
  }
  return { ok: true, instruction: { opcode, mnemonic, ra, rb, constant, text, bytes } }
}

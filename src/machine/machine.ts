import { condition, fetch, hex, MEMORY_SIZE, predicates, REGISTERS, RSP, signed, word, type Instruction } from './isa'
import type { Decoded, Flags, Program, Status, Step, StopReason } from './types'

export const HISTORY_LIMIT = 2_048
export const MAX_RUN = 10_000
const CAPACITY = HISTORY_LIMIT + 1 // The prior step remains visible after the oldest available undo.
const INITIAL_FLAGS: Flags = Object.freeze({ zf: true, sf: false, of: false })

/** Instruction-level Y86-64 model. Addresses are calculated modulo 2^64, then
 * checked against the physical image before a read, write or instruction fetch.
 * The supplied assembly never runs as host code.
 */
export class Machine {
  readonly memory: Uint8Array
  private readonly view: DataView
  private readonly file = new Array<bigint>(REGISTERS.length).fill(0n)
  private readonly history: (Step | undefined)[] = []
  private floor = 0
  private resumeAt: bigint | null = null
  private address = 0n

  status: Status = 'AOK'
  error = ''
  steps = 0
  cc: Flags = INITIAL_FLAGS

  constructor(readonly program: Program) {
    this.memory = program.bytes.slice()
    this.view = new DataView(this.memory.buffer)
  }

  get regs(): readonly bigint[] { return this.file }
  /** Numeric index for the 64 KiB image. Use pc64 for an arbitrary jump target. */
  get pc() { return Number(this.address) }
  get pc64() { return this.address }
  get canUndo() { return this.steps > this.floor }
  get last() { return this.history[this.steps % CAPACITY] ?? null }

  reset() {
    this.address = 0n
    this.memory.set(this.program.bytes)
    this.file.fill(0n)
    this.cc = INITIAL_FLAGS
    this.status = 'AOK'
    this.error = ''
    this.steps = this.floor = this.history.length = 0
    this.resumeAt = null
  }

  /** Reads may be unaligned. No partial words or silent zero padding. */
  readWord(address: number): bigint | null {
    return Number.isSafeInteger(address) && address >= 0 && address <= MEMORY_SIZE - 8
      ? this.view.getBigUint64(address, true)
      : null
  }

  decode(pc = this.pc): Decoded | null {
    if (!Number.isSafeInteger(pc)) return null
    const result = fetch(this.view, BigInt(pc))
    if (!result.ok) return null
    const { mnemonic, text, bytes } = result.instruction
    return { mnemonic, text, bytes }
  }

  /** Pause before a breakpoint. Continuing skips that one check, including
   * for a self-loop, so both single-step playback and full runs can use run().
   */
  run(breakpoints: ReadonlySet<number> = new Set(), limit = 1_000): StopReason {
    let remaining = Number.isNaN(limit) ? 0 : Math.min(MAX_RUN, Math.trunc(limit))
    while (this.status === 'AOK') {
      if (breakpoints.has(this.pc) && this.resumeAt !== this.address) {
        this.resumeAt = this.address
        return 'breakpoint'
      }
      if (remaining <= 0) return 'limit'
      this.step()
      remaining--
    }
    return 'stopped'
  }

  /** A failed instruction also gets a trace entry, with no partial writes. */
  step(): Step | null {
    if (this.status !== 'AOK') return null
    this.resumeAt = null
    const result = fetch(this.view, this.address)
    const { mnemonic, bytes } = result.ok ? result.instruction : result
    const delta: Step = {
      pc: this.pc, pc64: this.address, nextPc: this.pc, nextPc64: this.address,
      mnemonic, bytes, beforeCC: this.cc, registers: [], description: '',
    }
    if (!result.ok) {
      this.status = result.status
      this.error = delta.description = result.description
    } else {
      this.execute(result.instruction, delta)
    }
    for (const reg of delta.registers) this.file[reg.index] = reg.after
    const access = delta.access
    if (access?.kind === 'write') this.view.setBigUint64(access.address, access.after, true)
    this.address = delta.nextPc64
    delta.nextPc = this.pc
    this.steps++
    this.history[this.steps % CAPACITY] = delta
    this.floor = Math.max(this.floor, this.steps - HISTORY_LIMIT)
    return delta
  }

  /** Only the changed registers and one possible eight-byte store need undo. */
  undo(): boolean {
    const delta = this.last
    if (!this.canUndo || !delta) return false
    for (const reg of delta.registers) this.file[reg.index] = reg.before
    const access = delta.access
    if (access?.kind === 'write') this.view.setBigUint64(access.address, access.before, true)
    this.address = delta.pc64
    this.cc = delta.beforeCC
    this.status = 'AOK'
    this.error = ''
    this.resumeAt = null
    this.history[this.steps % CAPACITY] = undefined
    this.steps--
    return true
  }

  private execute({ opcode, ra, rb, constant, bytes }: Instruction, delta: Step) {
    const code = opcode >> 4
    const fn = opcode & 15
    const fallthrough = this.address + BigInt(bytes.length)
    let next = fallthrough
    const a = this.file[ra]
    const b = this.file[rb]
    const sp = this.file[RSP]

    const writeReg = (index: number, after: bigint) => {
      const before = this.file[index]
      if (before !== after) delta.registers.push({ index, before, after })
    }
    const addressFault = (address: bigint) => {
      this.status = 'ADR'
      this.error = delta.description = `从 ${hex(address)} 访问 8 字节会越界。有效字节地址为 0x0 至 ${hex(MEMORY_SIZE - 1)}。`
    }

    switch (code) {
      case 0:
        this.status = 'HLT'
        delta.description = `处理器停机，PC 保留在 ${hex(this.address)}。`
        return
      case 1:
        delta.description = `空操作，PC 前进到 ${hex(next)}。`
        break
      case 2: {
        const move = condition(fn, this.cc)
        if (fn) delta.taken = move
        if (move) writeReg(rb, a)
        const effect = move ? `将 ${REGISTERS[ra]} 的值 ${signed(a)} 送入 ${REGISTERS[rb]}。` : `${REGISTERS[rb]} 保持不变。`
        delta.description = fn ? `条件“${predicates[fn]}”${move ? '成立' : '不成立'}，${effect}` : effect
        break
      }
      case 3:
        writeReg(rb, constant)
        delta.description = `把立即数 ${signed(constant)} 写入 ${REGISTERS[rb]}。`
        break
      case 4:
      case 5: {
        const address = word(b + constant)
        const before = this.readWord(Number(address))
        if (before === null) return addressFault(address)
        const at = Number(address)
        if (code === 4) {
          delta.access = { kind: 'write', address: at, before, after: a }
          delta.description = `将 ${REGISTERS[ra]} 的值 ${signed(a)} 按小端序写入 ${hex(at)} 起的 8 字节。`
        } else {
          delta.access = { kind: 'read', address: at, before, after: before }
          writeReg(ra, before)
          delta.description = `从 ${hex(at)} 起读出 8 字节，将 ${signed(before)} 写入 ${REGISTERS[ra]}。`
        }
        break
      }
      case 6:
      case 12: {
        const left = signed(b)
        // iaddq is the same ALU add (ifun = 0) with valC in place of valA.
        const right = signed(code === 12 ? constant : a)
        // First compute without truncation so comparing with the signed result
        // detects both positive and negative overflow without using JS numbers.
        const raw = fn === 0 ? left + right : fn === 1 ? left - right : fn === 2 ? left & right : left ^ right
        const result = signed(raw)
        this.cc = { zf: result === 0n, sf: result < 0n, of: raw !== result }
        writeReg(rb, word(result))
        const op = ['+', '−', '&', '⊕'][fn]
        const rhs = right < 0n ? `(${right})` : right.toString()
        const detail = this.cc.of ? `，有符号运算溢出，截取低 64 位后得到 ${result}` : ` = ${result}`
        delta.description = `${REGISTERS[rb]} ← ${left} ${op} ${rhs}${detail}。更新 ZF、SF、OF。`
        break
      }
      case 7: {
        const jump = condition(fn, this.cc)
        if (fn) delta.taken = jump
        if (jump) next = constant
        delta.description = fn
          ? `条件“${predicates[fn]}”${jump ? '成立，跳转到' : '不成立，顺序执行到'} ${hex(next)}。`
          : `无条件跳转到 ${hex(next)}。`
        break
      }
      case 8:
      case 10: {
        const address = word(sp - 8n)
        const before = this.readWord(Number(address))
        if (before === null) return addressFault(address)
        // pushq %rsp stores the old value of %rsp.
        const after = code === 8 ? fallthrough : a
        delta.access = { kind: 'write', address: Number(address), before, after }
        writeReg(RSP, address)
        if (code === 8) {
          next = constant
          delta.description = `把返回地址 ${hex(after)} 压到 ${hex(address)}，转到 ${hex(next)}。`
        } else {
          delta.description = `%rsp 减 8 到 ${hex(address)}，压入 ${REGISTERS[ra]} 原值 ${signed(after)}。`
        }
        break
      }
      case 9:
      case 11: {
        const before = this.readWord(Number(sp))
        if (before === null) return addressFault(sp)
        delta.access = { kind: 'read', address: Number(sp), before, after: before }
        // The memory result has priority over the increment for popq %rsp.
        if (code === 9 || ra !== RSP) writeReg(RSP, sp + 8n)
        if (code === 9) {
          next = before
          delta.description = `从 ${hex(sp)} 取回返回地址 ${hex(next)}，%rsp 加 8。`
        } else {
          writeReg(ra, before)
          delta.description = ra === RSP
            ? `栈顶值 ${hex(before)} 覆盖 %rsp 加 8 的结果。`
            : `把栈顶值 ${signed(before)} 弹到 ${REGISTERS[ra]}，%rsp 加 8。`
        }
        break
      }
    }
    delta.nextPc64 = next
  }
}

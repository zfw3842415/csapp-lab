/** Source lines start at 1. Byte addresses start at 0. */
export interface Diagnostic {
  line: number
  message: string
}

export interface Listing {
  line: number
  address: number
  bytes: number[]
  text: string
  kind: 'instruction' | 'data'
}

export interface Program {
  source: string
  labels: ReadonlyMap<string, number>
  listing: Listing[]
  /** Zero-filled initial memory image. Each Machine owns its own working copy. */
  bytes: Uint8Array
}

export type Assembly =
  | { ok: true; program: Program }
  | { ok: false; errors: Diagnostic[] }

export interface Flags {
  readonly zf: boolean
  readonly sf: boolean
  readonly of: boolean
}

export type Status = 'AOK' | 'HLT' | 'ADR' | 'INS'
export type StopReason = 'breakpoint' | 'stopped' | 'limit'

export interface RegisterChange {
  index: number
  before: bigint
  after: bigint
}

export interface Access {
  kind: 'read' | 'write'
  address: number
  before: bigint
  after: bigint
}

export interface Decoded {
  mnemonic: string
  bytes: number[]
  text: string
}

/** One reversible instruction, including a failed fetch or a halt.
 * Words are unsigned bit patterns. Use BigInt.asIntN(64, word) for signed display.
 */
export interface Step {
  pc: number
  nextPc: number
  /** Exact addresses even when a jump leaves the simulated address space. */
  pc64: bigint
  nextPc64: bigint
  mnemonic: string
  bytes: number[]
  beforeCC: Flags
  registers: RegisterChange[]
  access?: Access
  taken?: boolean
  description: string
}

export interface Sample {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly source: string
  readonly watch: number
}

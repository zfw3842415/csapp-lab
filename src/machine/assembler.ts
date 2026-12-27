import { byName, hex, MEMORY_SIZE, NONE, REGISTERS, type Encoding } from './isa'
import type { Assembly, Diagnostic, Listing } from './types'

export const MAX_SOURCE = 65_536
export const MAX_LINES = 2_048
const MAX_ERRORS = 32
const widths = new Map([['.quad', 8], ['.long', 4], ['.word', 2], ['.byte', 1]])
export const DIRECTIVES: readonly string[] = Object.freeze(['.pos', '.align', ...widths.keys()])

interface Statement {
  line: number
  text: string
  address: number
  args: string[]
  spec?: Encoding
  width: number
}

class SourceError extends Error {}

function literal(token: string): bigint {
  const match = /^([+-]?)(0x[0-9a-f]+|0b[01]+|[0-9]+)$/i.exec(token)
  if (!match) throw new SourceError(`“${token}”不是整数。可用十进制、0x 十六进制或 0b 二进制。`)
  if (match[2].length > 66) throw new SourceError('数值过长，请使用 64 位以内的整数。')
  const magnitude = BigInt(match[2])
  return match[1] === '-' ? -magnitude : magnitude
}

/** Single integer or a symbolic address with an optional constant offset. */
function value(token: string, labels: ReadonlyMap<string, number>): bigint {
  const match = /^([a-z_.][\w.]*)(?:\s*([+-])\s*(\S+))?$/i.exec(token)
  if (!match) return literal(token)
  const addr = labels.get(match[1])
  if (addr === undefined) throw new SourceError(`未定义标签“${match[1]}”。标签区分大小写。`)
  return BigInt(addr) + (match[2] ? literal(match[2] + match[3]) : 0n)
}

function emit(bytes: number[], n: bigint, width = 8) {
  const bits = width * 8
  if (n < -(1n << BigInt(bits - 1)) || n >= (1n << BigInt(bits))) {
    throw new SourceError(`${n} 超出 ${bits} 位范围，负数按补码表示。`)
  }
  // Arithmetic right shift also sign-extends negative displacements.
  for (let i = 0; i < width; i++, n >>= 8n) bytes.push(Number(n & 255n))
}

function reg(token: string) {
  const index = REGISTERS.indexOf(token.toLowerCase())
  if (index < 0) throw new SourceError(`无效寄存器“${token}”。请使用 %rax 至 %r14 中的 Y86-64 寄存器。`)
  return index
}

function encode({ spec, width, args }: Statement, labels: ReadonlyMap<string, number>) {
  const bytes: number[] = []
  if (!spec) {
    for (const token of args) emit(bytes, value(token, labels), width)
    return bytes
  }
  const { form, opcode, mnemonic } = spec
  const count = form === 'none' ? 0 : form === 'target' || form === 'single' ? 1 : 2
  if (args.length !== count || args.some(token => !token)) {
    throw new SourceError(`${mnemonic} 需要 ${count} 个操作数。${count === 2 ? '两个操作数之间用英文逗号分隔。' : ''}`)
  }
  bytes.push(opcode)
  const [a, b] = args
  switch (form) {
    case 'none': break
    case 'single':
      bytes.push((reg(a) << 4) | NONE)
      break
    case 'pair':
      bytes.push((reg(a) << 4) | reg(b))
      break
    case 'target':
      emit(bytes, value(a, labels))
      break
    case 'immediate':
      bytes.push((NONE << 4) | reg(b))
      emit(bytes, value(a.replace(/^\$\s*/, ''), labels))
      break
    case 'load':
    case 'store': {
      const [operand, register] = form === 'load' ? [a, b] : [b, a]
      const match = /^([^()]*)\(\s*(%\w+)\s*\)$/.exec(operand)
      if (!match) throw new SourceError(`${mnemonic} 的内存操作数“${operand}”应写成 8(%rdi) 或 (%rdi) 这样的形式。`)
      bytes.push((reg(register) << 4) | reg(match[2]))
      emit(bytes, value(match[1].trim() || '0', labels))
      break
    }
  }
  return bytes
}

/** Two passes. First reserve non-overlapping byte ranges, then resolve symbols
 * and emit bytes. Malformed input never returns a partially executable image.
 */
export function assemble(source: string): Assembly {
  if (source.length > MAX_SOURCE) return { ok: false, errors: [{ line: 1, message: `源码请控制在 ${MAX_SOURCE} 个字符以内。` }] }
  const lines = source.split(/\r\n?|\n/)
  if (lines.length > MAX_LINES) return { ok: false, errors: [{ line: MAX_LINES + 1, message: `源码最多支持 ${MAX_LINES} 行。` }] }
  const errors: Diagnostic[] = []
  const statements: Statement[] = []
  const labels = new Map<string, number>()
  const owners = new Uint16Array(MEMORY_SIZE)
  let cursor = 0

  function record(line: number, error: unknown) {
    if (!(error instanceof SourceError)) throw error
    errors.push({ line, message: error.message })
  }

  for (let i = 0; i < lines.length && errors.length < MAX_ERRORS; i++) {
    const line = i + 1
    let text = lines[i].split('#', 1)[0].trim()
    try {
      const label = /^([a-z_.][\w.]*)\s*:/i.exec(text)
      if (label) {
        const name = label[1]
        if (labels.has(name)) throw new SourceError(`标签“${name}”重复定义。`)
        labels.set(name, cursor)
        text = text.slice(label[0].length).trim()
      }
      if (!text) continue
      if (text.includes(':')) throw new SourceError('每行可定义一个标签。请用字母、下划线或点开头，结尾用英文冒号。')
      const op = text.split(/\s+/, 1)[0].toLowerCase()
      const rest = text.slice(op.length).trim()
      if (op === '.pos' || op === '.align') {
        const n = Number(literal(rest))
        // The first address past the image is useful as an empty stack pointer.
        const min = op === '.align' ? 1 : 0
        if (n < min || n > MEMORY_SIZE) throw new SourceError(`${op} 的参数应在 ${min} 到 ${MEMORY_SIZE} 之间。`)
        const next = op === '.pos' ? n : Math.ceil(cursor / n) * n
        if (next > MEMORY_SIZE) throw new SourceError('对齐后超出了内存范围。')
        cursor = next
        continue
      }
      const spec = byName.get(op)
      const width = widths.get(op) ?? 0
      if (!spec && !width) throw new SourceError(`未识别的 Y86-64 指令或伪指令“${op}”。`)
      const args = rest ? rest.split(',').map(arg => arg.trim()) : []
      if (width && (!args.length || args.some(arg => !arg))) throw new SourceError(`${op} 后要写一个或多个用逗号分隔的值。`)
      const length = spec?.size ?? width * args.length
      const end = cursor + length
      if (end > MEMORY_SIZE) throw new SourceError(`从 ${hex(cursor)} 写入 ${length} 字节会超出内存范围。`)
      for (let at = cursor; at < end; at++) {
        if (owners[at]) throw new SourceError(`地址 ${hex(at)} 已由第 ${owners[at]} 行占用，请检查 .pos。`)
      }
      owners.fill(line, cursor, end)
      statements.push({ line, text, address: cursor, args, spec, width })
      cursor = end
    } catch (error) {
      record(line, error)
    }
  }

  if (!errors.length && !statements.length) errors.push({ line: 1, message: '源码为空，请先输入指令或数据。' })
  const listing: Listing[] = []
  const bytes = new Uint8Array(MEMORY_SIZE)
  for (const statement of statements) {
    if (errors.length >= MAX_ERRORS) break
    const { line, address, text, spec } = statement
    try {
      const data = encode(statement, labels)
      bytes.set(data, address)
      listing.push({ line, address, text, kind: spec ? 'instruction' : 'data', bytes: data })
    } catch (error) {
      record(line, error)
    }
  }
  if (errors.length) return { ok: false, errors: errors.sort((a, b) => a.line - b.line) }
  return { ok: true, program: { source, bytes, labels, listing } }
}

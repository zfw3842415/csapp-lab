import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import {
  assemble, BASE_MNEMONICS, EXTENSION_MNEMONICS, Machine, MAX_LINES, MAX_SOURCE,
  MEMORY_SIZE, MNEMONICS, REGISTERS,
} from '../src/machine'

function compile(source: string) {
  const result = assemble(source)
  if (!result.ok) assert.fail(JSON.stringify(result.errors))
  return result.program
}

function errors(source: string) {
  const result = assemble(source)
  if (result.ok) assert.fail(`Unexpectedly assembled ${source}`)
  return result.errors
}

test('第 4 章基础指令集的 27 个完整编码与反汇编', () => {
  // Bytes specified independently of the encoder, including both 0xf sentinels.
  const instructions = [
    ['halt', '00'], ['nop', '10'],
    ['rrmovq %r12, %r14', '20ce'], ['cmovle %rax, %rbx', '2103'],
    ['cmovl %rax, %rbx', '2203'], ['cmove %rax, %rbx', '2303'],
    ['cmovne %rax, %rbx', '2403'], ['cmovge %rax, %rbx', '2503'], ['cmovg %rax, %rbx', '2603'],
    ['irmovq $0x0123456789abcdef, %rsp', '30f4efcdab8967452301'],
    ['rmmovq %rcx, -3(%rbx)', '4013fdffffffffffffff'],
    ['mrmovq 0x1234(%rbp), %r9', '50953412000000000000'],
    ['addq %rax, %rdx', '6002'], ['subq %rax, %rdx', '6102'],
    ['andq %rax, %rdx', '6202'], ['xorq %rax, %rdx', '6302'],
    ['jmp 0x201', '700102000000000000'], ['jle 0x201', '710102000000000000'],
    ['jl 0x201', '720102000000000000'], ['je 0x201', '730102000000000000'],
    ['jne 0x201', '740102000000000000'], ['jge 0x201', '750102000000000000'],
    ['jg 0x201', '760102000000000000'], ['call 0x201', '800102000000000000'],
    ['ret', '90'], ['pushq %rdi', 'a07f'], ['popq %rsi', 'b06f'],
  ]
  assert.deepEqual(BASE_MNEMONICS, instructions.map(([text]) => text.split(' ')[0]))
  const program = compile(instructions.map(([text]) => text).join('\n'))
  const m = new Machine(program)
  let pc = 0
  for (const [i, [text, hex]] of instructions.entries()) {
    const row = program.listing[i]
    assert.deepEqual([row.address, row.line, row.kind, row.text], [pc, i + 1, 'instruction', text])
    const expected = [...Buffer.from(hex, 'hex')]
    assert.deepEqual(row.bytes, expected)
    const decoded = m.decode(pc)
    assert.ok(decoded)
    assert.deepEqual(decoded.bytes, expected)
    assert.deepEqual(compile(decoded.text).listing[0].bytes, expected)
    pc += expected.length
  }
  assert.equal(m.steps, 0)
  assert.equal(m.decode(-1), null)
  assert.equal(m.decode(MEMORY_SIZE), null)
  assert.equal(m.decode(1.5), null)
})

test('扩展 iaddq 的编码为 C0 F:rB 和 8 字节小端常数', () => {
  assert.deepEqual(EXTENSION_MNEMONICS, ['iaddq'])
  assert.deepEqual(MNEMONICS, [...BASE_MNEMONICS, 'iaddq'])
  const p = compile(`IADDQ $0x0123456789abcdef, %r14
iaddq $-2, %rsp
iaddq $end+8, %rax
end: halt`)
  assert.deepEqual(p.listing.map(row => row.address), [0, 10, 20, 30])
  assert.deepEqual(p.listing[0].bytes, [0xc0, 0xfe, 0xef, 0xcd, 0xab, 0x89, 0x67, 0x45, 0x23, 0x01])
  assert.deepEqual(p.listing[1].bytes, [0xc0, 0xf4, 0xfe, 255, 255, 255, 255, 255, 255, 255])
  assert.deepEqual(p.listing[2].bytes, [0xc0, 0xf0, 38, 0, 0, 0, 0, 0, 0, 0])
  const m = new Machine(p)
  assert.equal(m.decode(10)?.text, 'iaddq $-2, %rsp')
  for (const row of p.listing.slice(0, 3)) {
    const decoded = m.decode(row.address)
    assert.ok(decoded)
    assert.equal(decoded.mnemonic, 'iaddq')
    assert.deepEqual(compile(decoded.text).listing[0].bytes, row.bytes)
  }
})

test('寄存器号、无位移寻址与大小写', () => {
  const names = 'rax rcx rdx rbx rsp rbp rsi rdi r8 r9 r10 r11 r12 r13 r14'.split(' ').map(name => '%' + name)
  assert.deepEqual(REGISTERS, names)
  const program = compile(names.map(name => `MRMOVQ ( %RAX ), ${name}`).join('\r\n'))
  for (const [id, row] of program.listing.entries()) {
    assert.deepEqual(row.bytes, [0x50, id << 4, 0, 0, 0, 0, 0, 0, 0, 0])
  }
})

test('穷举开头两字节的 65,536 种组合，保留字段必须按要求填 F', () => {
  const m = new Machine(compile('nop'))
  const largestFn = [0, 0, 6, 0, 0, 0, 3, 6, 0, 0, 0, 0, 0]
  for (let first = 0; first < 256; first++) {
    m.memory[0] = first
    const code = first >> 4
    const legalOp = code < largestFn.length && (first & 15) <= largestFn[code]
    for (let second = 0; second < 256; second++) {
      m.memory[1] = second
      const a = second >> 4
      const b = second & 15
      let legalRegs = true
      if (code === 3 || code === 12) legalRegs = a === 15 && b < 15
      else if (code === 10 || code === 11) legalRegs = a < 15 && b === 15
      else if (code >= 2 && code <= 6) legalRegs = a < 15 && b < 15
      assert.equal(m.decode() !== null, legalOp && legalRegs)
    }
  }
})

test('前向引用、地址表达式、负值、数据宽度和对齐空隙', () => {
  const p = compile(`# 首行注释
start: jmp .L1
.align 8
data: .byte -1, 0b101, 0xff
      .word 0x102, -32768
      .long 0x78563412
      .quad .L1 - 2, start, -1
.pos 0x80
.L1:  irmovq $data + 8, %rdx # 立即数
      mrmovq data(%r8), %rdi
      halt
.pos 65536
stack:`)
  assert.deepEqual([...p.labels], [['start', 0], ['data', 16], ['.L1', 128], ['stack', 65536]])
  assert.deepEqual([...p.bytes.slice(0, 16)], [0x70, 0x80, ...Array(14).fill(0)])
  assert.deepEqual([...p.bytes.slice(16, 27)], [255, 5, 255, 2, 1, 0, 128, 0x12, 0x34, 0x56, 0x78])
  assert.deepEqual([...p.bytes.slice(27, 51)], [126, ...Array(15).fill(0), ...Array(8).fill(255)])
  assert.equal(p.listing[1].kind, 'data')
  assert.equal(p.listing[1].line, 4)
  assert.equal(p.listing[5].text, 'irmovq $data + 8, %rdx')
  assert.equal(new Machine(p).readWord(130), 24n)
  assert.equal(new Machine(p).readWord(140), 16n)
  assert.equal(p.bytes.length, MEMORY_SIZE)
})

test('无效操作数、重叠、超宽常量和越界位置均报告源行', () => {
  for (const source of [
    'irmovq $0x10000000000000000, %rax', 'irmovq $-9223372036854775809, %rdi',
    'iaddq $-9223372036854775809, %r13', 'iaddq $18446744073709551616, %rax',
    'iaddq %rax, %rbx', 'iaddq $8, %r15', 'iaddq $0', 'iaddq $0, (%rsp)',
    'irmovq $1, %r15', 'addq %rdi, %eax', 'subq %rdi %rcx', 'halt %rax', 'pushq',
    'movq $1, %rax', 'call nowhere', 'je 0x', 'mrmovq (%rax,%rsi), %rax', 'rmmovq 8, (%rax)',
    '.pos -1', '.pos 65537', '.align 0', '.align -8', '.word -32769', '.long 0x100000000',
    '.quad', '.byte 256', '.byte 1,,3', '.byte -129', '1bad: nop', '.unknown', '.quad 1.5',
    'irmovq $1+1, %rax', 'jmp Start', '.quad "abc"', 'irmovq $' + '9'.repeat(100) + ', %rax',
  ]) {
    const failure = errors('start: nop\n# 留空\n' + source)
    assert.equal(failure[0].line, 3, source)
    assert.ok(failure[0].message.length > 0)
  }
  assert.match(errors('one: nop\none: halt')[0].message, /重复/)
  assert.match(errors('irmovq $1, %rax\n.pos 9\nhalt')[0].message, /第 1 行/)
  assert.match(errors('.pos 65529\n.quad 1')[0].message, /范围/)
  assert.match(errors('.pos 65535\n.align 10')[0].message, /对齐/)
  assert.deepEqual(errors('jmp missing\nbadop\nfoo: subq').map(item => item.line), [1, 2, 3])
  assert.match(errors('# 没有可执行内容')[0].message, /空/)
})

test('边界字节可用，源码和错误数量有上限', () => {
  assert.equal(compile('.pos 65535\n.byte 0xab').bytes[65535], 0xab)
  assert.equal(compile('nop #' + 'x'.repeat(MAX_SOURCE - 5)).listing.length, 1)
  assert.match(errors('x'.repeat(MAX_SOURCE + 1))[0].message, /字符/)
  assert.match(errors('\n'.repeat(MAX_LINES))[0].message, /行/)
  assert.equal(errors('not_an_instruction\n'.repeat(300)).length, 32)
  assert.equal(compile('nop\n'.repeat(MAX_LINES - 1) + 'halt').listing.length, MAX_LINES)
})

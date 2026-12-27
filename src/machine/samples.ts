import type { Sample } from './types'

const samples: Sample[] = [
  {
    id: 'sum',
    title: '数组求和',
    description: '在 loop 设断点，观察 %rdi 每次增加 8。三个数的和保存在 %rax，并写到 0x118。',
    watch: 0x100,
    source: `irmovq data, %rdi
irmovq $3, %rcx      # 元素个数
irmovq $8, %r8       # 每项 8 字节
irmovq $1, %r9
xorq %rax, %rax
andq %rcx, %rcx
jle done
loop: mrmovq (%rdi), %rdx
      addq %rdx, %rax
      addq %r8, %rdi
      subq %r9, %rcx
      jg loop
done: irmovq result, %rdi
      rmmovq %rax, (%rdi)
      halt

.pos 0x100
data:   .quad 7, -2, 9
result: .quad 0`,
  },
  {
    id: 'swap',
    title: '调用与交换',
    description: 'swap 交换 0x100 和 0x108 的值。查看 0x2f0 附近，跟踪返回地址和暂存的 %rax。',
    watch: 0x100,
    source: `irmovq stack, %rsp
irmovq pair, %rdi
irmovq $7, %rax
call swap
halt

swap: pushq %rax
      mrmovq (%rdi), %rax
      mrmovq 8(%rdi), %rdx
      rmmovq %rax, 8(%rdi)
      rmmovq %rdx, (%rdi)
      popq %rax
      ret

.pos 0x100
pair: .quad 21, 34
.pos 0x300
stack:`,
  },
  {
    id: 'branch',
    title: '条件跳转',
    description: '把首行的 -5 改成 5 或 0，观察 jge 选择哪条路径，再看 %rax 中的绝对值。',
    watch: 0x100,
    source: `irmovq $-5, %rdi
andq %rdi, %rdi      # 检查符号和零值
jge copy
xorq %rax, %rax
subq %rdi, %rax      # 0 减去负数
jmp save
copy: rrmovq %rdi, %rax
save: irmovq result, %rdx
      rmmovq %rax, (%rdx)
      halt

.pos 0x100
result: .quad 0`,
  },
  {
    id: 'overflow',
    title: '溢出与比较',
    description: '最小有符号数减 1 后变成正数。观察 cmovl 怎样结合 SF 和 OF 判断原数是否小于 1。',
    watch: 0x100,
    source: `irmovq $0x8000000000000000, %rax
irmovq $1, %rcx
xorq %rdx, %rdx
subq %rcx, %rax
cmovl %rcx, %rdx     # 小于时写入 1
irmovq result, %rdi
rmmovq %rax, (%rdi)
rmmovq %rdx, 8(%rdi)
halt

.pos 0x100
result: .quad 0, 0`,
  },
  {
    id: 'immediate',
    title: '扩展 · 立即数加法',
    description: '单步执行两条 iaddq，比较最大有符号数加 1 和 -1 加 1 对 ZF、SF、OF 的影响。',
    watch: 0x100,
    source: `irmovq $0x7fffffffffffffff, %rax
irmovq $-1, %rdx
irmovq result, %rdi

iaddq $1, %rax       # 立即数直接参与加法
rmmovq %rax, (%rdi)
iaddq $1, %rdx       # 观察条件码怎样变化
rmmovq %rdx, 8(%rdi)
halt

.pos 0x100
result: .quad 0, -1`,
  },
]

export const SAMPLES: readonly Sample[] = Object.freeze(samples.map(sample => Object.freeze(sample)))

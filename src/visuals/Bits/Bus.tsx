import { ArrowRight } from 'lucide-react'
import type { VisualProps } from '../types'
import { cols, model } from './controls'

const labels = { cpu: '处理器', memory: '主存', disk: '磁盘', keyboard: '键盘', display: '终端' }
type Device = keyof typeof labels
type BusData = {
  command: string
  output: string
  from: Device
  to: Device
  cached: boolean
  pc: number
  moved: number
}
const points: Record<Device, [number, number]> = {
  cpu: [150, 108], memory: [450, 108],
  keyboard: [100, 191], disk: [300, 191], display: [500, 191],
}
const devices = Object.keys(labels) as Device[]
const schedule: Record<Device, number> = { cpu: 2, memory: 1, keyboard: 0, disk: 1, display: 4 }
const articles = ['命令行', '程序页', '指令', '消息', '输出', '退出状态']

function Hardware({ device, output }: { device: Device, output: string }) {
  return <svg viewBox="0 0 100 64" className="bl-hardware" aria-hidden="true" fill="none" strokeWidth="1.7"
    stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
    {device === 'cpu' ? <>
      {cols(6).map(i => <path key={i} strokeWidth="2.8" d={'M' + (32 + i * 7.2) + ' 3v58 M21 ' + (14 + i * 7.2) + 'h58'}/>)}
      <rect className="bl-housing" x="26" y="8" width="48" height="48" rx="6"/>
      <rect x="32" y="14" width="36" height="36" rx="4" fill="var(--paper)"/>
      <path d="M36 21v-3h3"/>
      <text x="50" y="36.5" fontSize="13" fill="currentColor" stroke="none">CPU</text>
    </> : device === 'keyboard' ? <>
      <path className="bl-housing" d="M13 12h74q4 0 4 5l5 30q0 6-6 6H10q-6 0-6-6l5-30q0-5 4-5Z"/>
      <path d="M5 44q0 4 5 4h80q5 0 5-4" opacity=".5"/>
      <g stroke="none" fill="currentColor">
        {cols(3).map(r => <g transform={'translate(' + (15 - r) + ' ' + (18 + 7 * r) + ')'} key={r}>
          {cols(9).map(i => <rect key={i} width={6 + .18 * r} height="4.5" rx="1" x={i * (8 + .2 * r)}/>)}
        </g>)}
        {[12, 21, 30, 73, 82].map((x, k) => <rect x={x} y="39" key={k} width={k === 2 ? 40 : 6} height="4.5" rx="1"/>)}
      </g>
    </> : device === 'memory' ? <>
      <path className="bl-housing" d="M4 11h92v9a4 4 0 0 0 0 8v19H46v-4h-5v4H4V28a4 4 0 0 0 0-8Z" transform="translate(0 3)"/>
      {cols(5).map(i => <rect x={11 + i * 16} y="20" key={i} width="13" height="20" rx="1.8" fill="currentColor" stroke="none"/>)}
      {cols(19).map(i => i === 7 || i === 8 ? null : <path key={i} d={'M' + (9 + i * 4.5) + ' 45v4'} stroke="var(--orange)" strokeWidth="2"/>)}
    </> : device === 'disk' ? <>
      <rect x="21" y="6" width="58" height="52" rx="7" className="bl-housing"/>
      <circle cx="47" cy="31" r="19" fill="var(--paper)"/>
      <circle cx="47" cy="31" r="5" fill="currentColor"/>
      <path d="M35 30a12 12 0 0 1 9-11M57 25a12 12 0 0 1 1 9" opacity=".5"/>
      <path className="bl-housing" d="m66 48-12-13 17 7a4.2 4.2 0 1 1-5 6Z"/>
      <circle cx="69" cy="45" r="1" fill="currentColor"/>
    </> : <>
      <path className="bl-housing" d="M43 47h14l3 12H40Z"/>
      <path d="M33 60h34"/>
      <rect x="9" y="4" width="82" height="45" rx="5" className="bl-housing"/>
      <rect x="13" y="8" width="74" height="35" rx="2" fill="var(--paper)" strokeWidth="1"/>
      <text x="50" y="30" fontSize="14" fill="currentColor" stroke="none">{output || '> _'}</text>
      <circle cx="50" cy="46" r="1" fill="currentColor" stroke="none"/>
    </>}
  </svg>
}

export function Bus(p: VisualProps) {
  const d = model<BusData>(p)
  const [x0, y0] = points[d.from], [x1, y1] = points[d.to]
  const reuse = d.from === d.to
  const path = 'M' + x0 + ' ' + y0 + 'V150H' + x1 + 'V' + y1
  const info: Record<Device, string> = {
    cpu: d.pc ? 'PC ' + d.pc : p.index === 5 ? '状态 0' : 'PC —',
    memory: d.cached || p.index ? '页已驻留' : '命令行',
    keyboard: d.command, disk: d.cached ? '跳过读取' : '4 KiB',
    display: p.index === 4 ? d.moved + ' B' : p.index > 4 ? '已输出' : '等待输出',
  }
  return <div className="bl-board">
    <div className="bl-path" key={p.index}>
      <span>{labels[d.from]}</span>{reuse ? <strong>复用</strong> : <><ArrowRight size={17}/><strong>{labels[d.to]}</strong></>}
      <i/>{articles[p.index]}<b>{d.moved} B</b>
    </div>
    <div className="bl-bus">
      <svg className="bl-bus-traces" viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true">
        <g fill="none" stroke="var(--bl-border)" strokeWidth="1.7">
          <path d="M80 150H520"/>
          {devices.map(id => <path key={id} d={'M' + points[id][0] + ' ' + points[id][1] + 'V150'}/>)}
        </g>
        {devices.map(id => <circle key={id} cx={points[id][0]} cy="150" r="3.3" fill="var(--edge)"/>)}
        {!reuse && <g key={p.index} fill="none" stroke="var(--blue)" strokeLinecap="round">
          <path d={path} strokeWidth="3" strokeLinejoin="round"/>
          <path d={path} className="bl-packet" pathLength="100" strokeWidth="6"/>
          <path d={'M' + (x1 - 5) + ' ' + (y1 < 150 ? y1 + 9 : y1 - 9) + 'L' + x1 + ' ' + y1 +
            'L' + (x1 + 5) + ' ' + (y1 < 150 ? y1 + 9 : y1 - 9)} strokeWidth="3"/>
        </g>}
      </svg>
      <div className="bl-bus-name">数据通路</div>
      {devices.map(id => {
        const jump = id === 'cpu' && p.index === 2 ? 3 : schedule[id]
        return <button className={'bl-device bl-device-' + id} type="button" key={id}
          data-path={id === d.to ? 'end' : id === d.from ? 'start' : undefined}
          data-reused={reuse && id === d.to || undefined}
          onClick={() => p.jump(jump)} disabled={!p.tune}
          aria-label={labels[id] + '，' + info[id] + (id === 'display' && p.index >= 4 ? '，' + d.output : '') + '。' + (p.tune ? '查看' + articles[jump] : '')}>
          <Hardware device={id} output={p.index >= 4 ? d.output : ''}/>
          <div><strong>{labels[id]}</strong><span key={info[id]}>{info[id]}</span></div>
        </button>
      })}
    </div>
  </div>
}

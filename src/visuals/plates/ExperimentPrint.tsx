import {Fragment} from 'react'
import './print.css'

const cells=(n:number,draw:(i:number)=>React.ReactNode)=>Array.from({length:n},(_,i)=><Fragment key={i}>{draw(i)}</Fragment>)
const ink='var(--ink)',blue='var(--blue)',fog='var(--strong-line)',paper='var(--paper)',sub='var(--sub)',sky='var(--blue-pale)'
function Picture({id}:{id:string}){
  switch(id){
    case '1.1':return <>
      {cells(8,i=><g transform={'translate('+(25+i*27)+',31)'}>
        <rect width="21" height="42" rx="10.5" fill={'01000001'[i]==='1'?blue:fog}/>
        <circle className={i===7?'pt-bit':''} cx="10.5" cy={'01000001'[i]==='1'?11:31} r="8" fill="white"/>
        <text x="10.5" y="63">{'01000001'[i]}</text>
      </g>)}
    </>
    case '2.4':return <>
      {cells(8,i=><g transform={'translate('+(19+i*28)+',30)'}>
        <rect width="25" height="31" rx="4" fill={i===0?'var(--purple)':i<4?blue:fog} opacity={i===0||i>3?.46:.97}/>
        <text x="12.5" y="21" fill={i&&i<4?'white':ink}>{'00111000'[i]}</text>
      </g>)}
      <path d="M20 69h24m4 0h80m4 0h107" stroke={sub}/>
      <text x="32" y="90">s</text><text x="87" y="90" fill={blue}>exp</text><text x="186" y="90">frac</text>
    </>
    case '3.7':return <>
      {['main','sum','add'].map((v,i)=><g key={v} className={i===2?'pt-rise':''}>
        <path d={'M45 '+(72-i*25)+'h108v23H45z'} fill={i===2?sky:paper} stroke={i===2?blue:fog}/>
        <text x="99" y={88-i*25} fill={i===2?blue:ink}>{v}</text>
      </g>)}
      <path d="M201 80V34h-36m6-5-6 5 6 5" fill="none" stroke={blue} strokeWidth="1.7"/>
      <text x="201" y="96" fill={blue}>%rsp</text>
    </>
    case '4.5':return <>
      {cells(3,r=>cells(5,c=><g transform={'translate('+(21+c*31+r*31)+','+(20+r*27)+')'}>
        <rect width="28" height="24" rx="4" fill={c===2?blue:paper} stroke={c===2?blue:fog}/>
        <text x="14" y="17" fill={c===2?'white':sub}>{'FDEMW'[c]}</text>
      </g>))}
      <path d="M98 44v8q0 10 11 10h5l-5-5m5 5-5 5" fill="none" stroke={ink} strokeWidth="1.8"/>
    </>
    case '6.4':return <>
      {cells(6,i=><g transform={'translate(24,'+(16+i*15)+')'}><rect width="78" height="13" rx="2" fill={[1,5].includes(i)?blue:fog}/></g>)}
      {cells(4,i=><g transform={'translate(165,'+(23+i*19)+')'}><rect width="70" height="17" rx="3" fill={i===1?sky:paper} stroke={i===1?blue:fog}/></g>)}
      <path d="M104 37Q134 37 135 56T163 51 M104 98C145 98 119 51 163 51" stroke={blue} fill="none" strokeWidth="1.6" className="pt-wave"/>
    </>
    case '8.4':return <>
      <path d="M43 59H99C132 59 109 32 147 32H211 M99 59C132 59 109 86 147 86H211" stroke={ink} fill="none" strokeWidth="1.6"/>
      <circle cx="48" cy="59" r="15" fill={ink}/><text x="48" y="64" fill={paper}>P</text>
      <circle cx="207" cy="32" r="15" fill={blue}/><text x="207" y="37" fill="white">P</text>
      <circle cx="207" cy="86" r="15" fill={sky} stroke={blue}/><text x="207" y="91" fill={blue}>C</text>
      <text x="96" y="39" fill={sub}>fork</text>
    </>
    case '9.6':return <>
      {['VPN','VPO','PPN','PPO'].map((v,i)=><g transform={'translate('+(46+i%2*83)+','+(13+Math.floor(i/2)*68)+')'} key={v}>
        <rect width="81" height="24" rx="3" fill={i%2?sky:paper} stroke={i%2?blue:fog}/>
        <text x="40" y="17" fill={i%2?blue:ink}>{v}</text>
      </g>)}
      <path d="M86 39v40m-5-5 5 5 5-5M170 39v40m-5-5 5 5 5-5" stroke={blue} fill="none" strokeWidth="1.6"/>
      <rect x="54" y="48" width="64" height="22" fill={ink} rx="4"/><text x="86" y="64" fill={paper}>TLB</text>
    </>
    case '10.9':return <>
      {cells(3,i=><g transform={'translate(46,'+(18+i*28)+')'}>
        <rect width="56" height="24" rx="4" stroke={i===1?blue:fog} fill={i===1?sky:paper}/>
        <text x="28" y="17">{i}</text>
      </g>)}
      <path d="M104 30H160M104 86C133 86 130 30 160 30" fill="none" stroke={sub}/>
      <path d="M104 58C141 58 127 83 160 83l-6-5m6 5-6 5" fill="none" stroke={blue} strokeWidth="2"/>
      <text x="185" y="34">tty</text><text x="197" y="87" fill={blue}>a.log</text>
    </>
    case '11.4':return <>
      <path d="M48 14v90m164-90v90" stroke={fog} strokeWidth="1.5"/>
      <path d="m48 24 164 23-7-6m7 6-8 4M212 63 48 86l7-6m-7 6 9 4" stroke={blue} strokeWidth="2" fill="none"/>
      <text x="130" y="24">connect</text><text x="130" y="94">accept</text>
      {cells(2,i=><circle cx={i?212:48} cy={i?47:86} r="4" fill={blue}/>)}
    </>
    default:return <>
      <path d="M52 14v85h156" stroke={sub} strokeWidth="1.2" fill="none"/>
      <rect x="108" y="39" width="44" height="36" fill="var(--red)" opacity=".25" stroke="var(--red)" rx="1"/>
      <path d="M52 99h39V27h92V15h24" strokeWidth="2.8" className="pt-wave" fill="none" stroke={blue}/>
      <circle cx="206" cy="15" r="4" fill={blue}/>
      <text x="31" y="32">T₂</text><text x="224" y="103">T₁</text>
    </>
  }
}
export default function ExperimentPrint({id}:{id:string}){
  return <svg viewBox="0 0 260 118" className="exp-ink" aria-hidden="true" fill={ink} strokeLinecap="round" strokeLinejoin="round" textAnchor="middle"><Picture id={id}/></svg>
}

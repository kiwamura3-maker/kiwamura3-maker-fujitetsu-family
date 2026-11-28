import type { CSSProperties, ReactNode, ButtonHTMLAttributes } from 'react'
import { attributeColors, cardById, rarityNames, type Effect } from '../data/catalog'
import { stations } from '../data/rail'
import { tileLabels, type Tile } from '../state'

const paths = {
  train:'M5 16V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3ZM5 12h14M12 4v8M8 19l-2 3m10-3 2 3M8.5 15.5h.01m7 .01h.01',
  compass:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm4-14-2 6-6 2 2-6 6-2Z',
  book:'M12 6c-2-2-5-3-9-2v15c4-1 7 0 9 2m0-15c2-2 5-3 9-2v15c-4-1-7 0-9 2m0-15v15',
  album:'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm0 13 5-5 3 3 4-5 4 5M8 8h.01',
  home:'m3 11 9-8 9 8m-16-1v10h14V10m-9 10v-6h4v6',
  settings:'M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM13.8 3l.65 2.1 1.6.92 2.18-.48 2.2 3.8-1.5 1.65v1.86l1.5 1.65-2.2 3.8-2.18-.48-1.6.92-.65 2.1h-4.4l-.65-2.1-1.6-.92-2.18.48-2.2-3.8 1.5-1.65v-1.86l-1.5-1.65 2.2-3.8 2.18.48 1.6-.92L9.4 3Z',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16',
  cards:'m7 7 9-2 3 13-9 2-3-13Zm-2 9-2-10 9-2m1 7 2 2-1 2-2-2z',
  chest:'M3 10a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8H3v-8Zm0 2h18m-11-1h4v4h-4zM7 6v12m10-12v12',
  wallet:'M4 6h15l-1-3L5 6m-1 0a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h16V7a1 1 0 0 0-1-1Zm16 5h-5a2 2 0 0 0 0 4h5m-4-2h.01',
  family:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2Zm14-6h1a3 3 0 0 1 3 3v3m-5-15a3 3 0 0 1 0 6',
  pin:'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-8 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  dice:'M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Zm2 5h.01m8 .01h.01m-4 4h.01m-4 4h.01m8 0h.01',
  trophy:'M8 3h8v7a4 4 0 0 1-8 0Zm0 2H3v2a4 4 0 0 0 5 4m8-6h5v2a4 4 0 0 1-5 4m-4 3v5m-5 2h10',
  quest:'M13 2 4 14h7l-1 8 10-12h-7z',
  spark:'m12 2 2.5 6.5L21 11l-6.5 2.5L12 20l-2.5-6.5L3 11l6.5-2.5L12 2ZM20 3v4m-2-2h4',
  shield:'M12 22c-5-3-8-6-8-11V5l8-3 8 3v6c0 5-3 8-8 11Zm-3-10 2 2 4-4',
  cup:'M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm13 1h3v2a3 3 0 0 1-3 3M3 21h16M8 3v2m4-2v2',
  help:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2m0 4h.01',
  heart:'M12 21 4 13a5 5 0 0 1 7-7l1 1 1-1a5 5 0 0 1 7 7l-8 8Z',
  clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-15v6l4 2',
  flag:'M5 22V3m0 2c5-4 9 4 15 0v12c-6 4-10-4-15 0',
  chevron:'m9 6 6 6-6 6', back:'m14 6-6 6 6 6', x:'m6 6 12 12M6 18 18 6',
  check:'m4 12 5 5L20 6', plus:'M12 5v14M5 12h14', minus:'M5 12h14',
  paw:'M6 11a2 2.5 0 1 0 0-5 2 2.5 0 0 0 0 5Zm5-2a2 2.5 0 1 0 0-5 2 2.5 0 0 0 0 5Zm5 1a2 2.5 0 1 0 0-5 2 2.5 0 0 0 0 5Zm4 4a2 2.5 0 1 0 0-5 2 2.5 0 0 0 0 5ZM7 18c0-3 3-6 5-6s5 3 5 6c0 4-3 2-5 2s-5 2-5-2Z',
  shop:'M4 10v11h16V10M3 10l3-6h12l3 6H3Zm6 11v-7h6v7',
  sound:'M3 9h4l5-4v14l-5-4H3Zm12 0a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12',
  mute:'M3 9h4l5-4v14l-5-4H3Zm13 0 5 6m-5 0 5-6',
  gps:'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm0-16v3m0 12v3M3 12h3m12 0h3m-9 0h.01',
  ticket:'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4V6Zm12 1v2m0 2v2m0 2v2',
  camera:'M3 7h4l2-3h6l2 3h4v13H3Zm9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  download:'M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5',
  refresh:'M20 7v5h-5m-11 5v-5h5m-4-4a8 8 0 0 1 13-2l2 3M4 15l2 3a8 8 0 0 0 13-2',
  report:'M12 15v-4m0 7h.01L2.5 21h19L12 3 2.5 21',
  bolt:'m13 2-9 12h7l-1 8 10-12h-7z',
  gear:'M5 5h14v14H5zm2-3v3m5-3v3m5-3v3M7 19v3m5-3v3m5-3v3M2 7h3m-3 5h3m-3 5h3m14-10h3m-3 5h3m-3 5h3m-13-8h6v6H9z',
  leaf:'M21 3C12 3 4 5 4 13a6 6 0 0 0 6 6c8 0 10-8 11-16ZM3 21C7 14 12 12 16 8',
  moon:'M20 15A8 8 0 0 1 9 4a9 9 0 1 0 11 11Z',
  rain:'M6 14a4 4 0 0 1 0-8 6 6 0 0 1 11-1 4.5 4.5 0 0 1 1 9m-9 2-1 4m5-4-1 4m5-4-1 4',
  search:'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 5 5',
  menu:'M4 7h16M4 12h16M4 17h16',
  next:'M5 12h14m-5-5 5 5-5 5',
  globe:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM2 12h20M12 2a15 15 0 0 1 0 20m0-20a15 15 0 0 0 0 20',
} as const
export type IconName = keyof typeof paths

export function Icon({name,size=22,className}:{name:IconName;size?:number;className?:string}) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>
}

export function Button({icon, children, variant='plain', className='', ...rest}:
  ButtonHTMLAttributes<HTMLButtonElement> & {icon?:IconName;variant?:'gold'|'navy'|'mint'|'plain'|'quiet'|'danger';children:ReactNode}) {
  return <button type="button" className={`button button--${variant} ${className}`} {...rest}>
    {icon && <Icon name={icon}/>}<span>{children}</span></button>
}

const pips: Record<number, number[][]> = {
  1:[[32,32]], 2:[[18,18],[46,46]], 3:[[18,18],[32,32],[46,46]],
  4:[[18,18],[46,18],[18,46],[46,46]], 5:[[18,18],[46,18],[32,32],[18,46],[46,46]],
  6:[[18,16],[46,16],[18,32],[46,32],[18,48],[46,48]],
}
export function Die({face=5,size=64,animated=false}:{face?:number;size?:number;animated?:boolean}) {
  return <svg className={animated?'die die--animated':'die'} width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={`出目 ${face}`}>
    <rect x="2" y="5" width="60" height="58" rx="14" fill="#cf9f3f"/>
    <rect x="2" y="1" width="60" height="57" rx="14" fill="#fff9df" stroke="#f1ce71" strokeWidth="2"/>
    {(pips[face] ?? pips[5]).map(([x,y])=><circle key={`${x},${y}`} cx={x} cy={y-2} r="4.2" fill={face===1?'#d46a54':'#223b54'}/>)}
  </svg>
}

export function StationText({id,reading=true}:{id:string;reading?:boolean}) {
  const station = stations[id]
  if (!station) return <>{id}</>
  return reading && station.name !== station.kana ? <ruby>{station.name}<rt>{station.kana}</rt></ruby> : <>{station.name}</>
}

export const tileIcons: Record<Tile,IconName> = {
  quest:'compass', plus:'plus', minus:'minus', card:'cards', snack:'cup',
  friend:'paw', shop:'shop', mystery:'help', goal:'flag',
}
export function Tile({type}:{type:Tile}) {
  return <span className={`tile tile--${type}`}><Icon name={tileIcons[type]} size={16}/>{tileLabels[type]}</span>
}
export const effectIcons: Record<Effect,IconName> = {
  dice:'dice',fixed:'pin',boost:'bolt',guard:'shield',double:'spark',reroll:'refresh',mission:'compass',
  coins:'wallet',keys:'ticket',attack:'bolt',defend:'shield',heal:'heart',train:'paw',chest:'chest',gauge:'spark',snack:'cup',
  transfer:'train',turnback:'refresh',
}

export function CardArt({id}:{id:string}) {
  const card = cardById[id]
  return <span className={`card-art rarity-${card.rarity}`} aria-label={rarityNames[card.rarity]}>
    <span className="card-art__emblem"><Icon name={effectIcons[card.effect]} size={28}/></span>
  </span>
}

const asset = (name:string) => `${import.meta.env.BASE_URL}art/${name}`
export function Portrait({index, image, name, className=''}:{index:number;image?:string;name:string;className?:string}) {
  return <img className={`portrait ${className}`} alt={name} src={image ?? asset(`portrait-${index}.webp`)} width="88" height="88"/>
}

export function Creature({kind,color,stage=1,big=false}:{kind:number;color:number;stage?:number;big?:boolean}) {
  const fill = attributeColors[color] ?? '#70a8d8'
  const ears = [
    'M18 36 19 13 36 29m24 0 17-17 1 27','M20 34 12 14 40 25m16 1 26-12-4 23',
    'M25 34Q3 3 24 7q12 4 13 24m23 0Q68 1 80 5q12 6-6 29','M24 31l3-18h16l-9 18m25 0 7-18h14L73 33',
    'M22 39 11 17l22 11m29 0 23-10-6 23','M25 33 14 21l12-4 11 12m26 2 12-13 10 8-11 11',
    'M16 41q-8-15 8-15l15 6m22-1q25-18 27 3l-10 8','M23 37Q6 20 17 12t25 19m18 0q19-30 26-14t-12 20',
    'M24 31Q15 9 32 15l10 14m15 0q9-19 18-16t-2 20','M25 35 11 23l8-5 20 9m19 2 21-13 10 7-15 11',
  ]
  return <svg className={`creature ${big?'creature--big':''}`} viewBox="0 0 96 96" aria-hidden="true"
    style={{'--creature-color':fill} as CSSProperties}>
    <defs><radialGradient id={`fur-${kind}-${color}`} cx=".35" cy=".2"><stop stopColor="#fff0c0"/><stop offset=".94" stopColor={fill}/></radialGradient></defs>
    <ellipse cx="48" cy="85" rx="30" ry="6" fill="#142b4420"/>
    {stage>1 && <path d="M24 62 11 58 17 46l15 4m38 12 14-4-6-12-14 4" fill="#f8d16b" stroke="#223b54" strokeWidth="2"/>}
    <path d={ears[kind%ears.length]} fill={fill} stroke="#223b54" strokeWidth="3" strokeLinejoin="round"/>
    <ellipse cx="48" cy="67" rx="25" ry="15" fill={fill} stroke="#223b54" strokeWidth="3"/>
    <ellipse cx="48" cy="47" rx="31" ry={kind===3?23:22} fill={`url(#fur-${kind}-${color})`} stroke="#223b54" strokeWidth="3"/>
    <circle cx={36-kind%2} cy="48" r="4" fill="#172c45"/><circle cx={60+kind%2} cy="48" r="4" fill="#172c45"/>
    <path d="M43 55q5 7 10 0" fill="none" stroke="#172c45" strokeWidth="2.3" strokeLinecap="round"/>
    <ellipse cx="29" cy="55" rx="5" ry="3" fill="#ef947f"/><ellipse cx="67" cy="55" rx="5" ry="3" fill="#ef947f"/>
    <path d={kind%3===0?'M30 31q20-12 36 0l-7 5-25-1z':kind%3===1?'m43 21 9-5 9 7-6 8-13-1z':'M41 30q7-14 14-1l-6 7z'}
      fill={kind%3===0?'#244665':'#f8d16b'} stroke="#223b54" strokeWidth="2"/>
    <path d="M30 68q18 8 36 0l-6 7H36Z" fill={stage===3?'#fce498':'#fcf5de'} stroke="#223b54" strokeWidth="1.8"/>
  </svg>
}

export function SectionTitle({icon, children, detail}:{icon:IconName;children:ReactNode;detail?:ReactNode}) {
  return <div className="section-title"><div><span className="section-icon"><Icon name={icon} size={21}/></span><h2>{children}</h2></div>{detail}</div>
}

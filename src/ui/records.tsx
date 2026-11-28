import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { attributes, bosses, cards, friends, properties, rarityNames, treasures, vehicles } from '../data/catalog'
import { commonMissions, localMissions } from '../data/missions'
import { hopCount, lineName, lines, routeDistance, stationFeatures, stationList, stationName, stations } from '../data/rail'
import { newId } from '../game'
import { achievements, journeySummary } from '../rules'
import { japanDay, journalLabels, walletTotals, type Adventure } from '../state'
import { sanitizeImage } from '../storage'
import { LegList } from './adventure'
import { useGame } from './context'
import { Tabs } from './inventory'
import { Field, StationSelect } from './settings'
import { Button, CardArt, Creature, Icon, SectionTitle, StationText } from './visuals'

const bookTabs = [
  ['stations','駅'],['lines','路線'],['trains','車両'],['cards','カード'],['friends','なかま'],
  ['bosses','ボス'],['treasures','お宝'],['property','物件'],['badges','称号'],['missions','ミッション'],
] as const
const date = (time:number) => new Date(time).toLocaleDateString('ja-JP',{year:'numeric',month:'long',day:'numeric',timeZone:'Asia/Tokyo'})
const yen = (amount:number) => `¥${amount.toLocaleString('ja-JP')}`

function StationDetails({id}:{id:string}) {
  const {save} = useGame()
  const station = stations[id]
  const visit = save.stamps[id]
  const trips = [...(save.adventure?[save.adventure]:[]),...save.albums.map(album=>album.adventure)]
  const journal = trips.flatMap(trip=>trip.journal.filter(item=>item.station===id&&['mission','treasure'].includes(item.kind)))
    .sort((a,b)=>b.at-a.at).slice(0,50)
  const photos = trips.flatMap(trip=>trip.photos.filter(photo=>photo.station===id)).slice(0,12)
  return <div className="station-details">
    <p>{stationFeatures[id] ?? (Object.keys(station.lines).length>1?'複数の登録路線が乗り入れる駅。':'各駅停車の冒険ルートに登録されている駅。')}</p>
    <div className="tag-row">{Object.entries(station.lines).map(([line,code])=><span className="line-tag" key={line}>{lineName(line)}{code?` · ${code}`:''}</span>)}</div>
    {visit?<dl className="inline-stats"><div><dt>はじめての訪問</dt><dd>{date(visit.first)}</dd></div><div><dt>さいごの訪問</dt><dd>{date(visit.last)}</dd></div>
      <div><dt>訪問回数</dt><dd>{visit.count}回</dd></div></dl>:<p className="muted">この駅でチェックインするとスタンプを集められます。</p>}
    {journal.length>0&&<h4>ミッションとお宝</h4>}{journal.length>0&&<ul className="notebook-list">{journal.map((item,i)=><li key={i}><span>{journalLabels[item.kind]}</span> {item.text}</li>)}</ul>}
    {photos.length>0&&<div className="photo-grid">{photos.map(photo=><img src={photo.src} alt={`${station.name}の冒険の写真`} key={photo.id} loading="lazy"/>)}</div>}
  </div>
}

export function BookView() {
  const {save,send,nav,busy,parent} = useGame()
  const [tab,setTab] = useState<(typeof bookTabs)[number][0]>('stations')
  const [text,setText] = useState('')
  const [visited,setVisited] = useState(false)
  const [limit,setLimit] = useState(36)
  const [category,setCategory] = useState('')
  const allMissions = [...commonMissions,...localMissions,...save.custom]
  const matching = useMemo(()=>stationList.filter(station=>(!visited||save.stamps[station.id]) &&
    (station.name.includes(text.trim())||station.kana.includes(text.trim())||
      Object.values(station.lines).some(code=>code?.toLowerCase().includes(text.trim().toLowerCase())))),
    [text,visited,save.stamps])
  return <div className="stack">
    <div className="page-heading"><h1>ぼうけん ずかん</h1><p>旅で見つけた駅、列車、宝物のきろく。</p></div>
    <Tabs options={bookTabs} active={tab} label="図鑑を選ぶ" onChange={value=>{setTab(value);setLimit(36)}}/>
    {tab==='stations'&&<section className="panel">
      <SectionTitle icon="pin" detail={<span className="pill">{Object.keys(save.stamps).length} / {stationList.length}駅</span>}>えきスタンプ</SectionTitle>
      <div className="form-grid">
        <Field name="駅名・ひらがな・駅番号で検索"><input type="search" value={text} placeholder="湘南台、しょうなんだい、SO37" onChange={e=>{setText(e.target.value);setLimit(36)}}/></Field>
        <label className="check-pill align-end"><input type="checkbox" checked={visited} onChange={e=>{setVisited(e.target.checked);setLimit(36)}}/>訪問した駅だけ</label>
      </div>
      <div className="station-index">{matching.slice(0,limit).map(station=><details key={station.id} className={save.stamps[station.id]?'stamp-row stamp-row--won':'stamp-row'}>
        <summary><span className="stamp-icon"><Icon name={save.stamps[station.id]?'ticket':'pin'} size={23}/></span>
          <strong><StationText id={station.id} reading={save.profile.kana}/></strong>
          <span className="stamp-state">{save.stamps[station.id]?'スタンプあり':'未訪問'}</span></summary>
        <StationDetails id={station.id}/>
      </details>)}</div>
      {!matching.length&&<p className="muted">条件に合う駅がありません。</p>}
      {matching.length>limit&&<Button onClick={()=>setLimit(limit+36)}>つづきを表示（残り {matching.length-limit}駅）</Button>}
    </section>}
    {tab==='lines'&&<section className="panel">
      <SectionTitle icon="map" detail={<Button icon="map" onClick={()=>nav('map')}>マップ</Button>}>ろせんの コンプリート</SectionTitle>
      <div className="index-grid">{lines.map(line=>{
        const count = line.stationIds.filter(id=>save.stamps[id]).length
        return <article key={line.id} className="index-tile"><span className="route-dot" style={{backgroundColor:line.color}}/>
          <div><h3>{line.name}</h3><p>{count} / {line.stationIds.length}駅 · {Math.floor(100*count/line.stationIds.length)}%</p>
            <progress value={count} max={line.stationIds.length}/>
            <a className="source-link" href={line.source} target="_blank" rel="noreferrer">鉄道会社の案内</a></div>
        </article>
      })}</div>
    </section>}
    {tab==='trains'&&<section className="panel">
      <SectionTitle icon="train" detail={<span className="pill">{save.vehicles.length} / {vehicles.length}</span>}>しゃりょう ずかん</SectionTitle>
      <p className="muted">安全な場所で車両を見かけたら、保護者と一緒に記録しよう。</p>
      <div className="index-grid">{vehicles.map(vehicle=><article key={vehicle.id} className="index-tile">
        <span className="section-icon"><Icon name="train"/></span><div><h3>{vehicle.name}</h3>
          <a className="source-link" href={vehicle.source} target="_blank" rel="noreferrer">鉄道会社の車両紹介</a>
          <Button icon="check" variant="mint" disabled={busy||save.vehicles.includes(vehicle.id)} onClick={()=>parent({
            title:'車両を図鑑に記録',text:`${vehicle.name}を見たことを記録します。`,label:'図鑑に記録する',pin:false,
            run:()=>{void send({type:'vehicle',id:vehicle.id})}})}>{save.vehicles.includes(vehicle.id)?'記録ずみ':'みつけた'}</Button></div>
      </article>)}</div>
    </section>}
    {tab==='cards'&&<section className="panel"><SectionTitle icon="cards" detail={<span className="pill">{save.cardDex.length} / {cards.length}</span>}>カードずかん</SectionTitle>
      <div className="index-grid">{cards.map(card=><article className={`index-tile ${save.cardDex.includes(card.id)?'':'unknown-tile'}`} key={card.id}>
        <CardArt id={card.id}/><div><small>{rarityNames[card.rarity]} · {save.cardDex.includes(card.id)?'発見':'未発見'}</small>
          <h3>{card.name}</h3><p>{card.description}</p></div></article>)}</div>
    </section>}
    {tab==='friends'&&<section className="panel">
      <SectionTitle icon="paw" detail={<span className="pill">{Object.keys(save.friends).length} / {friends.length}</span>}>なかまずかん</SectionTitle>
      <div className="index-grid">{friends.map(friend=><article className={`index-tile ${save.friends[friend.id]?'':'unknown-tile'}`} key={friend.id}>
        <Creature kind={friend.art} color={friend.attribute}/><div><h3>{friend.name}</h3>
          <small>{attributes[friend.attribute]} · {rarityNames[friend.rarity]}</small><p>{friend.forms.join(' → ')}</p></div></article>)}</div>
    </section>}
    {tab==='bosses'&&<section className="panel">
      <SectionTitle icon="bolt" detail={<span className="pill">{Object.keys(save.bosses).length} / {bosses.length}</span>}>ボスずかん</SectionTitle>
      <div className="index-grid">{bosses.map(boss=><article className={`index-tile ${save.bosses[boss.id]?'':'unknown-tile'}`} key={boss.id}>
        <Creature kind={boss.art} color={boss.weak} stage={3}/><div><span className="stars">{'★'.repeat(boss.difficulty)}</span><h3>{boss.name}</h3>
          <p>{boss.station?stationName(boss.station):boss.season===undefined?'通常の冒険':`${['春','夏','秋','冬'][boss.season]}限定`} · 弱点 {attributes[boss.weak]}</p>
          <small>{save.bosses[boss.id]?`${save.bosses[boss.id]} 勝`:'未討伐'}</small></div></article>)}</div>
    </section>}
    {tab==='treasures'&&<section className="panel">
      <SectionTitle icon="chest" detail={<span className="pill">{Object.keys(save.treasure).length} / {treasures.length}</span>}>お宝ずかん</SectionTitle>
      <div className="index-grid">{treasures.map(treasure=><article className={`index-tile ${save.treasure[treasure.id]?'':'unknown-tile'}`} key={treasure.id}>
        <span className={`section-icon rarity-${treasure.rarity}`}><Icon name="spark"/></span><div><h3>{treasure.name}</h3>
          <p>{treasure.station?stationName(treasure.station):treasure.line?lineName(treasure.line):treasure.season!==undefined?['春','夏','秋','冬'][treasure.season]:'宝箱'} · {rarityNames[treasure.rarity]}</p>
          <small>{save.treasure[treasure.id]?`${save.treasure[treasure.id]} 個`:'未発見'}</small></div></article>)}</div>
    </section>}
    {tab==='property'&&<section className="panel">
      <SectionTitle icon="shop">物件ずかん</SectionTitle><p className="muted">すべて架空のゲーム施設です。</p>
      <div className="index-grid">{properties.map(item=><article className="index-tile" key={item.id}><span className="section-icon"><Icon name="shop"/></span>
        <div><h3>{item.name}</h3><p>{stationName(item.station)} · {save.properties[item.id]?`Lv.${save.properties[item.id]}`:'未購入'}</p></div>
      </article>)}</div>
    </section>}
    {tab==='badges'&&<section className="panel">
      <SectionTitle icon="trophy" detail={<span className="pill">{save.badges.length} / {achievements(save).length}</span>}>称号・実績</SectionTitle>
      <div className="index-grid">{achievements(save).map(item=><article className={`index-tile ${item.progress>=item.goal?'badge-earned':'unknown-tile'}`} key={item.id}>
        <span className="section-icon"><Icon name="trophy"/></span><div><h3>{item.title}</h3>
          <p>{Math.min(item.progress,item.goal)} / {item.goal} {item.progress>=item.goal?'達成！':''}</p><progress value={Math.min(item.progress,item.goal)} max={item.goal}/></div></article>)}</div>
    </section>}
    {tab==='missions'&&<section className="panel">
      <SectionTitle icon="quest" detail={<span className="pill">{allMissions.length}種類</span>}>ミッションの 一覧</SectionTitle>
      <Field name="種類"><select value={category} onChange={e=>{setCategory(e.target.value);setLimit(36)}}>
        <option value="">すべて</option>{[...new Set(allMissions.map(m=>m.category))].sort().map(name=><option key={name}>{name}</option>)}</select></Field>
      <div className="index-grid">{allMissions.filter(m=>!category||m.category===category).slice(0,limit).map(mission=><article className="index-tile" key={mission.id}>
        <span className="section-icon"><Icon name="compass"/></span><div><span className="stars">{'★'.repeat(mission.difficulty)}</span><h3>{mission.title}</h3>
          <small>{mission.category}{mission.station?` · ${stationName(mission.station)}`:''} · {mission.age}歳〜</small>
          <p>{mission.text}</p></div></article>)}</div>
      {allMissions.filter(m=>!category||m.category===category).length>limit&&<Button onClick={()=>setLimit(limit+36)}>つづきを表示</Button>}
    </section>}
  </div>
}

function PhotoEditor({a,album}:{a:Adventure;album?:string}) {
  const {send,busy,notify,parent} = useGame()
  const [at,setAt] = useState(a.station)
  const [loading,setLoading] = useState(false)
  const options = [...new Set([...journeySummary(a).visited,a.station])].map(id=>stations[id])
  return <div className="photo-editor">
    {a.photos.length>0&&<div className="photo-grid">{a.photos.map(photo=><figure key={photo.id}>
      <img src={photo.src} alt={`${stationName(photo.station)}の記念写真`}/>
      <figcaption>{stationName(photo.station)} <button className="text-button no-print" type="button" onClick={()=>parent({
        title:'この写真を削除',text:'この端末のアルバムから写真を削除します。',label:'写真を削除する',
        run:()=>{void send({type:'removePhoto',id:photo.id,album})}})}>削除</button></figcaption>
    </figure>)}</div>}
    <div className="form-grid no-print">
      <Field name="写真を記録する駅"><StationSelect value={at} onChange={setAt} choices={options}/></Field>
      <label className={`upload-button align-end ${busy||loading?'upload-button--busy':''}`}><Icon name="camera" size={22}/>{loading?'画像をじゅんび中…':'写真をえらぶ'}
        <input type="file" aria-label="冒険の写真" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" disabled={busy||loading||!at||a.photos.length>=12}
          onChange={async e=>{
            const file = e.target.files?.[0]
            e.target.value=''
            if (!file) return
            setLoading(true)
            try {
              const src = await sanitizeImage(file)
              await send({type:'photo',photo:{id:newId(),station:at,src},album})
            } catch(error) { notify(error instanceof Error?error.message:'写真を保存できません。',true) }
            finally { setLoading(false) }
          }}/>
      </label>
    </div>
  </div>
}

function AlbumDetail({a,ended}:{a:Adventure;ended?:number}) {
  const {send,busy,save} = useGame()
  const [note,setNote] = useState(a.note)
  const [limit,setLimit] = useState(45)
  const [printing,setPrinting] = useState(false)
  const page = useRef<HTMLElement>(null)
  useEffect(()=>{
    if (ended===undefined) return
    let collapsed:HTMLDetailsElement[] = []
    const prepare = () => {
      flushSync(()=>setPrinting(true))
      collapsed = Array.from(page.current?.querySelectorAll<HTMLDetailsElement>('.album-section details:not([open])')??[])
      for (const detail of collapsed) detail.open = true
    }
    const reset = () => {
      for (const detail of collapsed) detail.open = false
      setPrinting(false)
    }
    window.addEventListener('beforeprint',prepare)
    window.addEventListener('afterprint',reset)
    return ()=>{
      window.removeEventListener('beforeprint',prepare)
      window.removeEventListener('afterprint',reset)
    }
  },[ended])
  const totals = walletTotals(a.ledger)
  const {stops,routes,visited} = journeySummary(a)
  const distances = a.journeys.map(j=>routeDistance(j.path))
  const km = distances.every(distance=>distance!==null)?distances.reduce((sum,distance)=>sum+(distance??0),0)/1000:null
  return <article className="panel album-page" ref={page}>
    <header className="album-cover">
      <div><div className="eyebrow"><Icon name="album" size={17}/> {date(a.began)}</div><h2>{a.config.label}</h2>
        <p>{stationName(a.config.start)} 出発 · {stationName(a.config.home)} 帰宅駅{a.returned?'（帰着しました）':''}</p></div>
      <span className="album-icon"><Icon name="train" size={40}/></span>
    </header>
    {ended!==undefined&&<div className="button-row no-print"><Button icon="download" onClick={()=>window.print()}>印刷・PDFに保存</Button></div>}
    <dl className="inline-stats album-stats"><div><dt>訪問した駅</dt><dd>{visited.length}</dd></div><div><dt>いどう駅数</dt><dd>{stops}</dd></div>
      {km!==null&&<div><dt>駅間の直線距離の合計</dt><dd>約 {km.toFixed(1)} km</dd></div>}<div><dt>ご褒美を獲得</dt><dd>{yen(totals.awarded)}</dd></div>
      <div><dt>使った円</dt><dd>{yen(totals.spent)}</dd></div></dl>
    <section className="album-section">
      <SectionTitle icon="train">旅のルート</SectionTitle>
      <div className="tag-row">{visited.map(id=><span className="pill" key={id}><StationText id={id} reading={save.profile.kana}/></span>)}</div>
      {routes.length>0 && <p>使った路線　{routes.map(lineName).join('・')}</p>}
      {a.journeys.map((j,index)=><details className="detail-panel" key={index}>
        <summary>{stationName(j.from)} から {stationName(j.to)} へ · {hopCount(j.path)}駅</summary><LegList path={j.path}/>
      </details>)}
    </section>
    <section className="album-section">
      <SectionTitle icon="spark">できごと</SectionTitle>
      <ul className="notebook-list">{(printing?a.journal:a.journal.slice(0,limit)).map((entry,index)=><li key={index}>
        <span>{journalLabels[entry.kind]}</span><strong>{stationName(entry.station)}</strong>{entry.text}</li>)}</ul>
      {a.journal.length>limit&&<Button className="no-print" onClick={()=>setLimit(limit+45)}>つづきを表示</Button>}
    </section>
    <section className="album-section"><SectionTitle icon="camera">旅の写真</SectionTitle><PhotoEditor a={a} album={ended!==undefined?a.id:undefined}/></section>
    <section className="album-section">
      <SectionTitle icon="heart">家族の感想</SectionTitle>
      <p className="print-note">{a.note || '　'}</p>
      <div className="no-print"><Field name="家族の感想（任意）"><textarea rows={3} value={note} maxLength={1800}
        onChange={e=>setNote(e.target.value)} placeholder="きょうの思い出を書こう。"/></Field>
        <Button variant="mint" icon="check" disabled={busy||note===a.note} onClick={()=>send({type:'note',note,album:ended!==undefined?a.id:undefined})}>感想を保存</Button></div>
    </section>
  </article>
}

export function AlbumsView() {
  const {save,nav,now} = useGame()
  const [selected,setSelected] = useState(save.adventure?'active':save.albums[0]?.adventure.id??'active')
  const [period,setPeriod] = useState('month')
  const currentMonth = japanDay(now).slice(0,7)
  const currentYear = currentMonth.slice(0,4)
  const group = save.albums.filter(album=>japanDay(album.adventure.began).startsWith(period==='month'?currentMonth:currentYear))
  const activity = save.albums.find(album=>album.adventure.id===selected)
  const active = selected==='active'?save.adventure:null
  return <div className="stack albums-view">
    <div className="page-heading no-print"><h1>ぼうけんアルバム</h1><p>家族でおでかけした日の 思い出。</p></div>
    <section className="panel no-print">
      <SectionTitle icon="album" detail={<span className="pill">{save.albums.length} 冊</span>}>思い出の まとめ</SectionTitle>
      <Tabs options={[['month','今月'],['year','今年']]} active={period} onChange={setPeriod} label="集計期間"/>
      <dl className="inline-stats album-stats"><div><dt>冒険</dt><dd>{group.length} 回</dd></div>
        <div><dt>いどう駅数</dt><dd>{group.reduce((sum,album)=>sum+album.adventure.moved,0)} 駅</dd></div>
        <div><dt>ミッション</dt><dd>{group.reduce((sum,album)=>sum+album.adventure.journal.filter(item=>item.kind==='mission').length,0)} 回</dd></div></dl>
      {!save.adventure&&!save.albums.length && <div className="record-empty"><Icon name="album" size={38}/><p>冒険を終えると、自動でアルバムができます。</p><Button icon="train" variant="gold" onClick={()=>nav('home')}>ぼうけんへ</Button></div>}
      {(save.adventure||save.albums.length>0)&&<Field name="旅を選ぶ"><select value={selected} onChange={e=>setSelected(e.target.value)}>
        {save.adventure&&<option value="active">現在の冒険 · {save.adventure.config.label}</option>}
        {save.albums.map(album=><option value={album.adventure.id} key={album.adventure.id}>{date(album.ended)} · {album.adventure.config.label}</option>)}
      </select></Field>}
    </section>
    {activity&&<AlbumDetail key={activity.adventure.id} a={activity.adventure} ended={activity.ended}/>}
    {active&&<AlbumDetail key={active.id} a={active}/>}
  </div>
}

import { Fragment, useMemo, useState } from 'react'
import { attributes, bossById, familyDefaults, friendById } from '../data/catalog'
import { ALL_LINES, SOTETSU_LINES, WALK, hopCount, lineById, lineName, lines, nearestStations, walkingTransfers,
  reachable, stationFeatures, stationList, stationName, stations, type Leg } from '../data/rail'
import { type Coordinates } from '../data/rail'
import { eligibleBosses } from '../game'
import { availableApproaches, festivals, minutesLeft, possibleGoals, tileAt, travelOptions } from '../rules'
import { eventLabels, modeLabels, reasons, sotetsuPreset, type Adventure, walletTotals } from '../state'
import { useGame, type Screen } from './context'
import { StationSelect, Field } from './settings'
import { Button, Creature, Die, Icon, Portrait, SectionTitle, StationText, Tile, type IconName } from './visuals'

const yen = (amount:number) => amount.toLocaleString('ja-JP')
const shortcuts: { screen:Screen; icon:IconName; name:string; note:string; color:string }[] = [
  {screen:'map',icon:'map',name:'ろせんマップ',note:'駅と のりかえ',color:'green'},
  {screen:'items',icon:'cards',name:'アイテム',note:'カード・たからばこ',color:'yellow'},
  {screen:'party',icon:'paw',name:'なかま',note:'いっしょに ぼうけん',color:'purple'},
  {screen:'wallet',icon:'wallet',name:'おさいふ',note:'ごほうびの おかね',color:'pink'},
]

function FamilyCard() {
  const {save,nav} = useGame()
  return <section className="panel family-panel">
    <SectionTitle icon="family" detail={<button className="icon-button" type="button" title="家族設定" aria-label="家族設定"
      onClick={()=>nav('parents')}><Icon name="settings" size={19}/></button>}>ぼうけんの なかま</SectionTitle>
    <div className="family-grid">{save.profile.members.map((member,index)=><div className="family-member" key={index}>
      <Portrait index={index} image={member.image} name={member.name}/>
      <strong>{member.name}</strong><span>{familyDefaults[index].role}</span>
    </div>)}</div>
    <div className="family-total"><Icon name="spark" size={17}/> かぞくチーム <strong>{yen(save.xp)} XP</strong></div>
  </section>
}

function Shortcuts() {
  const {nav,save} = useGame()
  return <div className="shortcuts">
    {shortcuts.map(tile=><button type="button" key={tile.screen} className={`shortcut shortcut--${tile.color}`} onClick={()=>nav(tile.screen)}>
      <span className="shortcut-icon"><Icon name={tile.icon} size={26}/></span>
      <span><strong>{tile.name}</strong><small>{tile.screen==='items'?`カード ${save.cards.length}まい`:tile.note}</small></span>
      <Icon name="chevron" size={17} className="shortcut-chevron"/>
    </button>)}
  </div>
}

function RouteTicket() {
  const {save,nav} = useGame()
  const config = save.last ?? sotetsuPreset
  const routes = config.lines.map(id=>lineById[id]?.name).filter(Boolean)
  return <section className="ticket-panel" aria-label="次のぼうけん">
    <div className="ticket-main">
      <div className="ticket-head"><span className="ticket-mark"><Icon name="ticket" size={22}/></span>
        <div><span className="eyebrow">しゅっぱつ きっぷ</span><h2>{config.label}</h2></div>
        <span className="ticket-mode">{modeLabels[config.mode]}</span>
      </div>
      <div className="ticket-route"><span><small>しゅっぱつ</small><strong><StationText id={config.start} reading={save.profile.kana}/></strong></span>
        <span className="ticket-rail" aria-hidden="true"><Icon name="train" size={22}/></span>
        <span><small>おうちの駅</small><strong><StationText id={config.home} reading={save.profile.kana}/></strong></span></div>
      <div className="ticket-meta"><span><Icon name="wallet" size={15}/> ごほうび予算 ¥{yen(config.budget)}</span>
        <span><Icon name="map" size={15}/> {routes.length<=3?routes.join('・'):`${routes.length}路線`}</span></div>
    </div>
    <div className="ticket-stub"><button type="button" onClick={()=>nav('setup')}><Icon name="settings" size={23}/>きっぷを<br/>へんこう</button></div>
  </section>
}

function HomeLanding() {
  const {save,send,busy,nav} = useGame()
  const preset = save.last ?? sotetsuPreset
  return <div className="home-board">
    <div className="home-primary">
      <section className="hero" aria-labelledby="hero-title">
        <img className="hero-art" src={`${import.meta.env.BASE_URL}art/rail-adventure.webp`} alt="富士山を背に、緑の丘を走る紺色の電車"/>
        <div className="hero-copy">
          <span className="hero-label"><Icon name="spark" size={16}/> 家族の鉄道冒険</span>
          <h1 id="hero-title">電車にのって、<br/>ぼうけんへ！</h1>
          <p>サイコロをふって、本物の駅へ。<br/>家族でミッションと宝さがし。</p>
          <Button className="hero-cta" icon="train" variant="gold" disabled={busy}
            onClick={()=>send({type:'start',config:preset})}>{save.last?'前回の設定で しゅっぱつ！':'相鉄線で しゅっぱつ！'}</Button>
        </div>
      </section>
      <RouteTicket/>
      <Shortcuts/>
    </div>
    <aside className="home-side">
      <FamilyCard/>
      <section className="guide-card">
        <Portrait index={4} name="" className="guide-mascot"/>
        <div><h2>てつまるの ガイド</h2>
          <p>サイコロをふって、つぎの駅へ。<br/>ついたら駅スタンプをもらおう！</p>
          <button className="guide-link" type="button" onClick={()=>nav('map')}>駅をみてみる <Icon name="chevron" size={16}/></button>
        </div>
      </section>
      <section className="mini-safety"><Icon name="shield" size={22}/><div><strong>あんぜんに ぼうけん</strong>
        <p>おとなといっしょに。ゲームの操作は安全な場所で止まってから。</p></div></section>
    </aside>
  </div>
}

export function LegList({path}:{path:Leg[]}) {
  const {save} = useGame()
  if (!path.length) return null
  return <ol className="leg-list">
    <li className="leg-origin"><span className="leg-marker"><Icon name="pin" size={16}/></span>
      <div><strong><StationText id={path[0].from} reading={save.profile.kana}/></strong><small>出発</small></div></li>
    {path.map((leg,index)=>{
      const changed = index===0 || path[index-1].line !== leg.line
      const sameLineTransfer = index>0 && (
        (leg.from==='藤沢' && leg.line==='odakyu-enoshima') ||
        (leg.from==='箱根湯本' && leg.line==='hakone-tozan'))
      const line = lineById[leg.line]
      return <Fragment key={`${leg.to}-${index}`}>
        {(changed||sameLineTransfer) && <li className="leg-change" style={{'--line-color':line?.color??'#8c799e'} as React.CSSProperties}>
          <Icon name={leg.line===WALK?'map':'train'} size={16}/>
          {index===0?'':sameLineTransfer?'列車を確認 · ':leg.line===WALK?'':'のりかえ · '}
          {lineName(leg.line)}{index>0? `（${stationName(leg.from)}）`:''}
        </li>}
        <li><span className="leg-marker" style={{'--line-color':line?.color??'#8c799e'} as React.CSSProperties}>{index===path.length-1?<Icon name="flag" size={16}/>:''}</span>
          <div><strong><StationText id={leg.to} reading={save.profile.kana}/></strong>
            <small>{index===path.length-1?'到着':stations[leg.to]?.lines[leg.line]}</small></div>
        </li>
      </Fragment>
    })}
  </ol>
}

function ArrivalCorrection({returnMode=false}:{returnMode?:boolean}) {
  const {save,send,notify,parent,busy} = useGame()
  const a = save.adventure!
  const [at,setAt] = useState('')
  const [reason,setReason] = useState<string>(reasons.at(-1)!)
  const [location,setLocation] = useState<Coordinates|null>(null)
  const [pending,setPending] = useState(false)
  const candidates = location ? nearestStations(location,save.profile.gpsRadius,availableApproaches(a)) : []
  function locate() {
    if (!navigator.geolocation) { notify('このブラウザではGPSを利用できません。駅を手動で選べます。',true); return }
    setPending(true)
    navigator.geolocation.getCurrentPosition(position=>{
      const coords:Coordinates = [position.coords.latitude,position.coords.longitude]
      setLocation(coords)
      if (!nearestStations(coords,save.profile.gpsRadius,availableApproaches(a)).length) notify('判定半径内に駅がありません。手動で選べます。')
      setPending(false)
    },()=>{notify('位置情報を取得できませんでした。駅を手動で選べます。',true);setPending(false)},
    {enableHighAccuracy:true,timeout:10_000,maximumAge:0})
  }
  return <details className="detail-panel correction">
    <summary>{returnMode?'帰宅中の駅を記録':'現在地訂正・運休・乗り過ごし'}</summary>
    <p className="muted">安全な場所に止まってから、保護者が実際の駅を選びます。訂正で駅の報酬は発生しません。</p>
    {a.config.gps && <div className="stack compact">
      <Button icon="gps" disabled={pending} onClick={locate}>{pending?'GPSを測定中…':'GPSで近くの駅を探す'}</Button>
      {candidates.length>0 && <div className="button-row">{candidates.map(({station,distance})=><Button key={station.id} onClick={()=>setAt(station.id)}>
        {station.name}（約 {Math.round(distance)} m）
      </Button>)}</div>}
    </div>}
    <div className="form-grid">
      <Field name="実際にいる駅"><StationSelect label="実際にいる駅" value={at} onChange={setAt}/></Field>
      <Field name="理由"><select value={reason} onChange={e=>setReason(e.target.value)}>{reasons.map(text=><option key={text}>{text}</option>)}</select></Field>
    </div>
    <Button icon="pin" variant="navy" disabled={!at||busy} onClick={()=>parent({title:'現在地を訂正',text:`${stationName(at)}を現在地にします。進行中の移動やイベントは取り消されます。`,label:'この駅に訂正',run:()=>{void send({type:'correct',at,reason})}})}>この駅を記録</Button>
  </details>
}

function ReturnPanel({a}:{a:Adventure}) {
  const {save,parent,send,nav,busy} = useGame()
  const [note,setNote] = useState(a.note)
  const [suggested,setSuggested] = useState(false)
  const from = reachable(a.station,ALL_LINES)
  const path = from.paths[a.config.home] ?? []
  const finish = () => parent({title:'冒険を終了',text:'今日の移動やミッションをアルバムにまとめます。',label:'アルバムをつくる',
    pin:false,run:async()=>{ if(await send({type:'finish',note})) nav('albums') }})
  return <section className="panel phase-panel return-panel">
    <SectionTitle icon="home">おうちに かえろう！</SectionTitle>
    <div className="phase-art"><Portrait index={4} name="てつまる"/></div>
    <p className="phase-lead">帰宅駅は <strong><StationText id={a.config.home} reading={save.profile.kana}/></strong>。</p>
    <p className="muted">使いやすい列車や経路で帰ろう。運行状況と停車駅は駅の案内を確認してね。</p>
    {path.length>0 && <details className="detail-panel"><summary>帰宅の経路候補（各駅停車換算・{hopCount(path)}駅）</summary><LegList path={path}/></details>}
    {a.station!==a.config.home && !path.length && <p className="notice">登録路線内の帰宅経路を表示できません。現地の案内で経路を確認してください。</p>}
    {!a.returned && path.length>0 && <label className="check-pill"><input type="checkbox" checked={suggested} onChange={e=>setSuggested(e.target.checked)}/>表示された経路で帰ったときは移動も記録する</label>}
    {!a.returned ? <Button icon="home" variant="gold" className="wide" disabled={busy} onClick={()=>parent({
      title:'帰宅駅に着きましたか？',text:`家族で ${stationName(a.config.home)} に到着したら、ラストミッションを記録します。`,label:'到着を記録',
      pin:false,run:()=>{void send({type:'home',suggested})}})}>帰宅駅についた！</Button> :
      <div className="notice notice--success"><Icon name="check"/> ラストミッション クリア！</div>}
    <ArrivalCorrection returnMode/>
    <Field name="家族の感想（任意）"><textarea rows={2} value={note} maxLength={1800} onChange={e=>setNote(e.target.value)} placeholder="今日いちばん楽しかったことは？"/></Field>
    <Button icon="album" variant={a.returned?'navy':'plain'} className="wide" disabled={busy} onClick={finish}>{a.returned?'ぼうけんアルバムを つくる':'ここで冒険を終了する'}</Button>
  </section>
}

export function BattlePanel({a}:{a:Adventure}) {
  const {save,send,busy,speak,parent,nav} = useGame()
  const battle = a.battle!
  const boss = bossById[battle.id]
  let title = boss.name
  if (battle.status==='won') title = 'みんなで しょうり！'
  if (battle.status==='lost') title = 'つぎの ぼうけんへ'
  return <section className={`panel battle-panel ${battle.status==='won'?'battle-panel--win':''}`}>
    <div className="phase-tag"><Icon name="bolt" size={15}/> ボスバトル</div>
    <div className="battle-visual" key={battle.hp} data-hit={battle.hp<boss.hp}>
      {boss.art===5 ? <Portrait index={5} name={boss.name}/> : boss.art===4 ? <Portrait index={6} name={boss.name}/> :
        <Creature kind={boss.art} color={boss.weak} stage={3} big/>}
      <div><span className="stars">{'★'.repeat(boss.difficulty)}</span><h2>{title}</h2><p>弱点 {attributes[boss.weak]} · <span>{boss.name}</span></p></div>
    </div>
    <div className="battle-gauges">
      <label>ボスのHP <strong>{battle.hp} / {boss.hp}</strong><progress value={battle.hp} max={boss.hp}/></label>
      <label>チームの体力 <strong>{battle.team} / {battle.maxTeam}</strong><progress className="mint-progress" value={battle.team} max={battle.maxTeam}/></label>
      <label>連結ゲージ <strong>{battle.gauge} / 6</strong><progress className="gold-progress" value={battle.gauge} max={6}/></label>
    </div>
    {battle.status!=='fight' ? <Button icon={battle.status==='won'?'trophy':'heart'} variant="gold" className="wide" disabled={busy} onClick={()=>send({type:'battle',move:'dismiss'})}>ぼうけんにもどる</Button> :
      battle.paused ? <Button variant="gold" icon="bolt" onClick={()=>send({type:'battle',move:'resume'})}>バトルを さいかい</Button> :
      <>
        <div className="button-row">
          <Button icon="dice" variant="gold" disabled={busy} onClick={()=>send({type:'battle',move:'dice'})}>サイコロで こうげき</Button>
          <Button icon="spark" variant="mint" disabled={busy||battle.gauge<6} onClick={()=>send({type:'battle',move:'combo'})}>ファミリー連結スペシャル</Button>
          <Button icon="cards" onClick={()=>nav('items')}>カードを使う</Button>
        </div>
        <div className="battle-family">{familyDefaults.map((member,index)=><button type="button" key={member.role} disabled={busy||battle.used.includes(index)} onClick={()=>send({type:'battle',move:index})}>
          <Portrait index={index} image={save.profile.members[index].image} name=""/><span>{member.skill}</span>
        </button>)}</div>
        {!battle.missionDone && <div className="mission-box">
          <h3>{battle.mission.title}</h3><p>{battle.mission.text}</p>
          <div className="button-row"><Button icon="sound" onClick={()=>speak(battle.mission.text)}>よみあげ</Button>
            <Button icon="check" variant="mint" onClick={()=>parent({title:'バトルミッションの確認',text:'家族でミッションを達成したら、保護者が記録します。',
              label:'クリアを記録',run:()=>{void send({type:'battle',move:'mission'})}})}>できた！</Button></div>
        </div>}
      </>}
    {battle.status==='fight' && <div className="button-row option-row">
      {!battle.paused && <Button variant="quiet" onClick={()=>send({type:'battle',move:'pause'})}>中断して保存</Button>}
      <Button variant="quiet" onClick={()=>parent({title:'バトルを終了',text:'旅を続けるか、帰宅モードに切り替えられます。',label:'バトルから離れる',pin:false,run:()=>{void send({type:'battle',move:'leave'})}})}>バトルをやめる</Button>
    </div>}
  </section>
}

const eventIcons:Record<keyof typeof eventLabels,IconName> = {
  quest:'compass', lucky:'spark',card:'cards',snack:'cup',mishap:'help',rare:'chest',
  friend:'paw',local:'map',seasonal:'leaf',boss:'bolt',
}

function EventPanel({a}:{a:Adventure}) {
  const {save,send,busy,parent,speak,nav} = useGame()
  const e = a.event!
  return <section className={`panel phase-panel event-panel event-panel--${e.type}`}>
    <div className="phase-tag"><Icon name={eventIcons[e.type]} size={17}/> {eventLabels[e.type]}</div>
    <div className="event-title">
      <div><Tile type={tileAt(a,a.station,true)}/><h2><StationText id={a.station} reading={save.profile.kana}/>に とうちゃく！</h2><p><Icon name="check" size={18}/> えきスタンプを ゲット</p></div>
      <Portrait index={e.type==='mishap'?5:4} className="arrival-mascot" name=""/>
    </div>
    {!e.claimed && <Button icon={eventIcons[e.type]} variant="navy" disabled={busy} onClick={()=>send({type:'resolveEvent'})}>イベントを たのしむ</Button>}
    <div className="mission-box">
      <div className="mission-meta"><Icon name="compass" size={18}/> {e.mission.category} <span className="stars">{'★'.repeat(e.mission.difficulty)}</span></div>
      <h3>{e.mission.title}</h3><p>{e.mission.text}</p>
      <small>安全な場所で。できないときは変えたり、スキップできるよ。</small>
      <div className="button-row option-row">
        <Button icon="sound" onClick={()=>speak(`${e.mission.title}。${e.mission.text}`)}>よみあげ</Button>
        {!e.missionDone && <Button icon="refresh" disabled={busy} onClick={()=>send({type:'changeMission'})}>ミッションをかえる</Button>}
        {e.missionDone ? <span className="positive"><Icon name="check" size={18}/> クリア！</span> :
          <Button icon="check" variant="gold" disabled={busy} onClick={()=>parent({title:'ミッションできた？',
            text:'家族で達成したら、保護者がクリアを記録してください。',label:'クリアを記録',run:()=>{void send({type:'completeMission'})}})}>ミッション できた！</Button>}
      </div>
    </div>
    <div className="button-row option-row">
      <Button icon="cards" onClick={()=>nav('items')}>カードを確認</Button>
      <Button icon="train" variant={e.missionDone?'navy':'quiet'} disabled={busy} onClick={()=>{
        if (e.missionDone&&e.claimed) { void send({type:'closeEvent'}); return }
        parent({title:'次のターンへ進む？',text:'この駅で残っているイベントやミッションをスキップします。',label:'つぎに すすむ',pin:false,
          run:()=>{void send({type:'closeEvent'})}})
      }}>{e.missionDone&&e.claimed?'つぎの ぼうけんへ':'スキップして すすむ'}</Button>
    </div>
  </section>
}

function TravelPanel({a}:{a:Adventure}) {
  const {save,send,nav,busy,notify} = useGame()
  const [early,setEarly] = useState('')
  const [gps,setGps] = useState(false)
  const [limit,setLimit] = useState(12)
  const [matches,setMatches] = useState<{id:string;distance:number}[]>([])
  const options = useMemo(()=>travelOptions(a),[a])
  const path = a.path
  const there = path?.at(-1)?.to
  const rolled = Date.now()-(a.journal.at(-1)?.at??0)<2500
  function ping() {
    if (!navigator.geolocation) { notify('GPSは使用できません。手動でチェックインしてね。',true); return }
    setGps(true)
    navigator.geolocation.getCurrentPosition(({coords})=>{
      const candidates = nearestStations([coords.latitude,coords.longitude],save.profile.gpsRadius,availableApproaches(a))
      setMatches(candidates.map(({station,distance})=>({id:station.id,distance})))
      if (!candidates.length) notify('近くの駅を特定できませんでした。手動でチェックインできます。')
      setGps(false)
    },()=>{setGps(false);notify('GPSを取得できませんでした。手動でチェックインできます。',true)},
    {enableHighAccuracy:true,timeout:10_000,maximumAge:0})
  }
  if (path&&there) return <section className="panel phase-panel">
    <div className="phase-tag"><Icon name="train" size={17}/> いどうちゅう</div>
    <div className="train-progress" aria-hidden="true"><Icon name="train" size={34}/></div>
    <h2><StationText id={there} reading={save.profile.kana}/>へ むかおう</h2>
    <p><strong>{hopCount(path)}駅</strong> · <StationText id={a.station} reading={save.profile.kana}/>から</p>
    <p className="notice">各駅停車で数えています。快速・急行・特急に乗るときは、止まる駅を駅の案内で確認してください。</p>
    <LegList path={path}/>
    <Button className="wide" icon="pin" variant="gold" disabled={busy} onClick={()=>send({type:'checkin'})}>ついた！ チェックイン</Button>
    {a.config.gps && <div className="stack compact option-row">
      <Button icon="gps" disabled={gps} onClick={ping}>{gps?'GPSを測定中…':'GPSで最寄り駅を確認'}</Button>
      {matches.map(item=><div className="gps-result" key={item.id}><span>{stationName(item.id)}（約 {Math.round(item.distance)}m）</span>
        {path.some(leg=>leg.to===item.id) && <Button variant="mint" disabled={busy} onClick={()=>send({type:'checkin',at:item.id})}>この駅にチェックイン</Button>}</div>)}
    </div>}
    {path.length>1 && <details className="detail-panel"><summary>途中の駅でおりる</summary>
      <Field name="到着した駅"><StationSelect value={early} onChange={setEarly} choices={path.slice(0,-1).map(leg=>stations[leg.to])}/></Field>
      <Button icon="pin" disabled={!early||busy} onClick={()=>send({type:'checkin',at:early})}>途中の駅にチェックイン</Button>
    </details>}
    <Button variant="quiet" onClick={()=>send({type:'cancelRoute'})}>行き先の選択にもどる</Button>
  </section>
  return <section className="panel phase-panel">
    <div className="phase-tag"><Icon name="dice" size={17}/> サイコロの けっか</div>
    <div className="roll-result">
      {a.roll!.dice.map((face,index)=><Die key={index} face={face} animated={rolled} size={58}/>)}
      <strong>{a.roll!.total}<small> 駅</small></strong>
    </div>
    <h2>どっちに すすむ？</h2>
    <p className="muted">乗る電車と、降りる駅を家族で決めよう。</p>
    {!options.length && <div className="notice notice--warning">移動範囲に行ける駅がありません。保護者が現在地や制限を見直せます。</div>}
    <div className="destination-list">
      {options.slice(0,limit).map((option,index)=><div className="destination" key={`${option.station}-${option.path[0].line}-${index}`}>
        <div className="destination-head">
          <span className="destination-mark"><Icon name="pin"/></span>
          <div><strong><StationText id={option.station} reading={save.profile.kana}/></strong>
            <span>{option.stops}駅 · {lineName(option.path[0].line)}{option.shortened?' · 終点または移動範囲まで':''}</span></div>
          <Button variant="mint" onClick={()=>send({type:'chooseRoute',option:index})} disabled={busy}>この駅へ</Button>
        </div>
        <details><summary>通る駅とのりかえ</summary><LegList path={option.path}/></details>
      </div>)}
    </div>
    {options.length>limit && <Button onClick={()=>setLimit(current=>current+12)}>ほかの行き先を見る</Button>}
    <div className="button-row option-row">{options.length>1 && <Button icon="refresh" disabled={busy} onClick={()=>send({type:'routeLottery'})}>ルーレットで決める</Button>}<Button icon="map" onClick={()=>nav('map')}>マップをみる</Button></div>
  </section>
}

function GoalPanel({a}:{a:Adventure}) {
  const {save,now,send,busy} = useGame()
  const [id,setId] = useState('')
  const options = possibleGoals(a,now).map(([station])=>stations[station])
  return <section className="panel phase-panel goal-panel">
    <div className="phase-tag"><Icon name="trophy" size={18}/> ゴール</div>
    <div className="goal-family" aria-label="家族でゴール">{save.profile.members.map((member,index)=><Portrait key={index} index={index} image={member.image} name={member.name}/>)}</div>
    <h2><StationText id={a.station} reading={save.profile.kana}/>に ゴール！</h2>
    <p>記念カードと駅スタンプを アルバムにのこしたよ。</p>
    {options.length>0 && <Field name="つぎの目的地（任意）"><StationSelect value={id} onChange={setId} choices={options}/></Field>}
    <Button icon="flag" variant="gold" disabled={busy} onClick={()=>send({type:'nextGoal',at:id||undefined})}>
      {id?'この駅を 目指す':a.config.mode==='chain'?'つぎの目的地を ひく':'自由ぼうけんを つづける'}</Button>
  </section>
}

function DicePanel({a}:{a:Adventure}) {
  const {send,busy,nav} = useGame()
  const limit = !a.relaxed && a.moved>=a.config.maxMoves
  return <section className="panel phase-panel dice-panel">
    <div className="phase-tag"><Icon name="dice" size={19}/> しゅっぱつ</div>
    <div className="dice-motif"><Die face={5} size={82}/><span className="dice-star-a"><Icon name="spark" size={29}/></span>
      <span className="dice-star-b"><Icon name="spark" size={23}/></span></div>
    <h2>サイコロを ふろう！</h2>
    <p>出た目の数だけ、電車で すすむよ。</p>
    {a.effects.nuisance>0 && <p className="notice notice--warning">ジャマモン同行中 · あと{a.effects.nuisance}回は1〜3のサイコロ</p>}
    {(a.effects.dice>1||a.effects.fixed||a.effects.extra>0) ? <div className="positive"><Icon name="cards"/> カード効果 · {a.effects.fixed?`出目 ${a.effects.fixed}`:`${a.effects.dice}個`}{a.effects.extra>0?` ＋ ${a.effects.extra}駅`:''}</div>:null}
    {limit && <p className="notice notice--warning">今日の移動駅数の上限に達しました。</p>}
    <Button icon="dice" variant="gold" disabled={busy||limit} className="wide" onClick={()=>send({type:'roll'})}>サイコロを ふる</Button>
    <Button icon="cards" variant="quiet" onClick={()=>nav('items')}>カードを つかう</Button>
  </section>
}

function ActiveAdventure({a}:{a:Adventure}) {
  const {save,nav,now,send,parent} = useGame()
  const wallet = walletTotals(a.ledger)
  const remaining = minutesLeft(a,now)
  const boss = eligibleBosses(a).find(candidate=>candidate.station===a.station) ?? eligibleBosses(a)[0]
  const bossAvailable = !a.returnMode && a.battleTurn!==a.turn && !a.battle && remaining>=10 && !a.path && !a.roll && boss
  return <div className="home-board active-board">
    <div className="home-primary">
      <section className="journey-banner">
        <div><span className="eyebrow"><Icon name="train" size={17}/> {a.config.label}</span>
          <h1><StationText id={a.station} reading={save.profile.kana}/><span> にいるよ</span></h1>
          <p>{Object.keys(stations[a.station].lines).filter(id=>availableApproaches(a).includes(id)).map(lineName).join('・') || '現在地を手動設定'}</p>
        </div>
        <div className="journey-count"><Icon name="ticket" size={24}/><strong>{a.moved}</strong><span>いどう駅数</span></div>
      </section>
      {remaining<=20&&Number.isFinite(remaining)&&!a.returnMode && <div className="notice notice--warning"><Icon name="clock"/> {remaining===0?'帰宅の予定時刻になりました。':`帰宅予定まであと ${remaining}分。`} 帰る電車を確認しよう。</div>}
      {a.goal && <div className="notice goal-notice"><Icon name="flag"/> もくてきち <strong><StationText id={a.goal} reading={save.profile.kana}/></strong></div>}
      {a.festival ? <div className="notice festival"><Icon name="spark"/> {festivals[a.festival]}</div> : null}
      {a.returnMode ? <ReturnPanel a={a}/> :
        a.battle && !a.battle.paused ? <BattlePanel a={a}/> :
        a.event ? <EventPanel a={a}/> :
        a.goalDone ? <GoalPanel a={a}/> :
        a.roll ? <TravelPanel key={`travel-${a.turn}-${a.path?.at(-1)?.to??''}`} a={a}/> : <DicePanel a={a}/>}
      {!a.returnMode && <section className="panel">
        <ArrivalCorrection/>
        <details className="detail-panel">
          <summary>保護者用の移動・天気設定</summary>
          <div className="button-row">
            <Button icon="shield" variant="plain" onClick={()=>parent({title:'移動ルールの変更',text:a.relaxed?'冒険設定の移動制限に戻します。':'路線、移動範囲、合計駅数の制限を解除します。',label:'変更する',
              run:()=>{void send({type:'relax',value:!a.relaxed})}})}>{a.relaxed?'移動制限をもどす':'移動制限を解除'}</Button>
            <Button icon="rain" variant="plain" onClick={()=>parent({title:'天気に合わせる',text:a.config.weather==='rain'?'現地の天気に合わせて選べるようにします。':'雨の日・屋根のある場所でできる遊びを優先します。',label:'変更する',run:()=>{void send({type:'weather',weather:a.config.weather==='rain'?'any':'rain'})}})}>{a.config.weather==='rain'?'雨の日モードを解除':'雨の日モード'}</Button>
          </div>
        </details>
      </section>}
      <Shortcuts/>
    </div>
    <aside className="home-side">
      <button type="button" className="wallet-preview" onClick={()=>nav('wallet')}>
        <span className="wallet-preview__icon"><Icon name="wallet" size={27}/></span>
        <span><small>いま つかえる ごほうび</small><strong>¥{yen(wallet.balance)}</strong><span>きょうの予算 ¥{yen(a.config.budget)}</span></span>
        <Icon name="chevron" size={18}/>
      </button>
      <FamilyCard/>
      {a.battle?.paused&&!a.returnMode && <BattlePanel a={a}/>}
      {bossAvailable && <section className="panel mini-boss"><Creature kind={boss.art} color={boss.weak} stage={2}/>
        <div><h3>{boss.name}</h3><Button icon="bolt" variant="quiet" onClick={()=>nav('party')}>ボスに挑戦</Button></div></section>}
      {stationFeatures[a.station] && <section className="mini-safety"><Icon name="map" size={22}/><div><strong>えきの ひみつ</strong><p>{stationFeatures[a.station]}</p></div></section>}
    </aside>
  </div>
}

export function AdventureHome() {
  const {save} = useGame()
  return save.adventure ? <ActiveAdventure a={save.adventure}/> : <HomeLanding/>
}

function SotetsuDiagram({active,where}:{active:string;where?:string}) {
  const dot = (x:number,y:number,id:string,name?:string)=>{
    const here = where===id
    return <g key={id}><circle cx={x} cy={y} r={here?9:6} fill={here?'#f1bd53':'#fffbee'} stroke="#183d59" strokeWidth={here?3:2}/>
      {name && <text x={x} y={y-12} textAnchor="middle" fontSize="13" fill="#16324c" fontWeight="700">{name}</text>}</g>
  }
  return <svg className="sotetsu-diagram" viewBox="0 0 630 178" role="img" aria-label="相鉄本線・いずみ野線・新横浜線の接続図。二俣川で湘南台方面、西谷で新横浜方面へ分岐。">
    <path d="M64 58H568" stroke="#174979" strokeWidth={active==='sotetsu-main'?9:6} strokeLinecap="round"/>
    <path d="M285 58q0 47-40 47H85q-19 0-19 31v7" stroke="#348675" strokeWidth={active==='sotetsu-izumino'?9:6} fill="none" strokeLinecap="round"/>
    <path d="M414 58q0 47 40 47h69q45 0 45 38" stroke="#6662a8" strokeWidth={active==='sotetsu-shinyokohama'?9:6} fill="none" strokeLinecap="round"/>
    {dot(64,58,'海老名','海老名')}{dot(285,58,'二俣川','二俣川')}{dot(414,58,'西谷','西谷')}{dot(568,58,'横浜','横浜')}
    {dot(66,143,'湘南台')}{dot(568,143,'新横浜')}{dot(507,105,'羽沢横浜国大')}
    <text x="85" y="151" fontSize="13" fill="#16324c" fontWeight="700">湘南台</text>
    <text x="549" y="151" textAnchor="end" fontSize="13" fill="#16324c" fontWeight="700">新横浜</text>
  </svg>
}

export function RouteMap() {
  const {save,nav} = useGame()
  const a = save.adventure
  const currentLine = a?.config.lines.find(line=>line in stations[a.station].lines)
  const [route,setRoute] = useState(()=>a?.path?.[0].line && a.path[0].line!==WALK?a.path[0].line:currentLine??a?.config.lines[0]??'sotetsu-izumino')
  const data = lineById[route]
  const station = a?.station ?? save.last?.start ?? '湘南台'
  const target = a?.path?.at(-1)?.to
  return <div className="stack">
    <div className="page-heading"><Button icon="back" variant="quiet" onClick={()=>nav('home')}>ぼうけんへ</Button><h1>ろせんマップ</h1>
      <p>いまいる駅と、のりかえできる路線をみよう。</p></div>
    <section className="panel">
      <div className="notice"><Icon name="pin"/> {a?'いまいる駅':'出発駅'} <strong><StationText id={station} reading={save.profile.kana}/></strong>
        {target && <span> · つぎの駅 <strong><StationText id={target} reading={save.profile.kana}/></strong></span>}</div>
      <Field name="路線を選ぶ"><select value={route} onChange={e=>setRoute(e.target.value)}>
        {lines.map(line=><option key={line.id} value={line.id}>{line.name}</option>)}
      </select></Field>
      {SOTETSU_LINES.includes(route) && <SotetsuDiagram active={route} where={station}/>}
      <SectionTitle icon="train" detail={<span className="pill">{data.stationIds.length}駅</span>}>{data.name}</SectionTitle>
      {data.sections.map((section,i)=><ol key={i} className="map-stations" style={{'--line-color':data.color} as React.CSSProperties}>
        {section.map(id=><li key={id} className={id===station?'map-current':id===target?'map-target':''}>
          <span className="map-station-dot">{id===station?<Icon name="pin" size={17}/>:id===target?<Icon name="flag" size={17}/>:''}</span>
          <div><strong><StationText id={id} reading={save.profile.kana}/></strong>
            <small>{stations[id].lines[route]}{id===station?' · いまここ':id===target?' · つぎの駅':''}{save.stamps[id]?' · スタンプ入手済み':''}</small></div>
          <div className="transfer-links">{Object.keys(stations[id].lines).filter(key=>key!==route).map(key=>
            <button key={key} className="line-tag" type="button" onClick={()=>setRoute(key)} style={{borderColor:lineById[key].color}}>{lineName(key)}</button>)}</div>
          {walkingTransfers.filter(pair=>pair.includes(id)).map(pair=><span key={pair.join('-')} className="line-tag">徒歩：{stationName(pair.find(key=>key!==id)!)}</span>)}
          {a&&<Tile type={tileAt(a,id)}/>}
        </li>)}
      </ol>)}
      <p className="muted">路線の駅順と接続を表示します。実際の停車駅と時刻は鉄道会社の案内を確認してください。</p>
      <a className="source-link" href={data.source} rel="noreferrer" target="_blank">鉄道会社の駅・路線情報</a>
    </section>
  </div>
}

import { useState } from 'react'
import { attributes, bossById, cardById, chestNames, friends, phases, properties, rarityNames,
  trainingItems, xpFor } from '../data/catalog'
import { availableCards, availableFriends, japanSeason } from '../data/availability'
import { stationName } from '../data/rail'
import { eligibleBosses } from '../game'
import { cardUnavailable, cashRoom, drawOdds, friendEvolution, minutesLeft, shoppingBalance, shoppingUnit } from '../rules'
import { walletTotals } from '../state'
import { useGame } from './context'
import { Field } from './settings'
import { Button, CardArt, Creature, Icon, Portrait, SectionTitle, type IconName } from './visuals'

export function Tabs<T extends string>({options,active,onChange,label}:{options:readonly (readonly [T,string])[];active:T;onChange:(id:T)=>void;label:string}) {
  return <div className="tabs" role="group" aria-label={label}>{options.map(([id,name])=>
    <button type="button" aria-pressed={id===active} className={id===active?'active':''} key={id} onClick={()=>onChange(id)}>{name}</button>)}</div>
}

const itemTabs = [['hand','カード'],['shop','ショップ'],['chest','宝箱'],['draw','無料ガチャ']] as const

export function ItemsView() {
  const {save,busy,nav,send,parent,now} = useGame()
  const a = save.adventure
  const [tab,setTab] = useState<(typeof itemTabs)[number][0]>('hand')
  const [rarity,setRarity] = useState(-1)
  const [face,setFace] = useState(6)
  const [chestArt,setChestArt] = useState(false)
  const hand = [...new Set(save.cards)]
  const location = {station:a?.station??save.last?.home??'藤沢',season:a?.season??japanSeason(now),weather:a?.config.weather??save.last?.weather??'any'}
  const money = shoppingBalance(a,save)
  const unit = shoppingUnit(a,save)
  function useCard(id:string) {
    const card = cardById[id]
    const run = async()=>{if(await send({type:'useCard',id,face}) && (card.phase==='roll'||card.phase==='battle'||card.phase==='event')) nav('home')}
    parent({title:`${card.name}をつかう？`,text:`${card.description} 使うと手持ちから1枚消費します。`,
      label:'カードを使う',pin:card.effect==='snack',run})
  }
  return <div className="stack">
    <div className="page-heading"><Button icon="back" variant="quiet" onClick={()=>nav('home')}>ぼうけんへ</Button><h1>アイテム</h1>
      <p>次の駅へ進むカードと、旅で見つけたたからばこ。</p></div>
    <Tabs options={itemTabs} active={tab} onChange={setTab} label="アイテムの種類"/>
    {tab==='hand' && <section className="panel">
      <SectionTitle icon="cards" detail={<span className="pill">{save.cards.length} / 10</span>}>てもちのカード</SectionTitle>
      {!hand.length && <p className="muted">カードは駅イベント、ミッション、宝箱などで集めよう。</p>}
      <div className="inventory-grid">{hand.map(id=>{
        const card = cardById[id]
        const blocked = cardUnavailable(id,a,save)
        const count = save.cards.filter(key=>key===id).length
        return <article className="inventory-card" key={id}>
          <CardArt id={id}/>
          <div className="inventory-content"><span className={`rarity-pill rarity-${card.rarity}`}>{rarityNames[card.rarity]} · {count}枚</span>
            <h3>{card.name}</h3><p>{card.description}</p><small>{phases[card.phase]}</small>
            {card.effect==='fixed'&&card.power===0&&!blocked && <Field name="好きな出目"><select value={face} onChange={e=>setFace(Number(e.target.value))}>
              {[1,2,3,4,5,6].map(n=><option key={n} value={n}>{n}</option>)}</select></Field>}
            <div className="button-row">
              <Button icon="cards" variant={!blocked?'gold':'plain'} disabled={busy||Boolean(blocked)} onClick={()=>useCard(id)}>つかう</Button>
              <Button icon="refresh" variant="quiet" disabled={busy} onClick={()=>parent({title:'交換ポイントにする',text:`${card.name}を1枚交換します。図鑑に記録は残ります。`,
                label:'交換する',pin:false,run:()=>{void send({type:'exchangeCard',id})}})}>交換</Button>
            </div>
            {blocked && <small>{blocked}</small>}
          </div>
        </article>
      })}</div>
    </section>}
    {tab==='shop' && <section className="panel">
      <SectionTitle icon="shop" detail={<span className="pill">{money.toLocaleString('ja-JP')} {unit}</span>}>カードショップ</SectionTitle>
      <p className="muted">使えるのは {unit==='G'?'ゲーム内通貨G':'交換ポイント'}。円のご褒美予算は別のお財布です。</p>
      <Field name="レア度で絞り込む"><select value={rarity} onChange={e=>setRarity(Number(e.target.value))}>
        <option value="-1">すべて</option>{rarityNames.map((name,index)=><option key={name} value={index}>{name}</option>)}</select></Field>
      <div className="inventory-grid">
        {availableCards(location,rarity<0?undefined:rarity).map(card=><article className="inventory-card" key={card.id}>
          <CardArt id={card.id}/><div className="inventory-content"><span className={`rarity-pill rarity-${card.rarity}`}>{rarityNames[card.rarity]}</span>
            <h3>{card.name}</h3><p>{card.description}</p><Button variant="mint" disabled={busy||money<card.price||save.cards.length>=10}
              onClick={()=>parent({title:'カードと交換する',text:`${card.name}を ${card.price} ${unit}で手に入れます。`,label:'交換する',pin:false,run:()=>{void send({type:'buyCard',id:card.id})}})}>
              {card.price} {unit} で交換</Button></div>
        </article>)}
      </div>
    </section>}
    {tab==='chest' && <section className="panel chest-panel">
      <SectionTitle icon="chest">たからばこ</SectionTitle>
      <Portrait index={7} name="宝箱" className={chestArt?'chest-portrait chest-open':'chest-portrait'}/>
      <p className="muted">宝箱からはお宝とカードなどが見つかるよ。</p>
      <div className="chest-grid">{chestNames.map((name,index)=><div key={name} className={`chest-tile rarity-${index}`}>
        <Icon name="chest" size={31}/><h3>{name}</h3><span>{save.chests[index]} 個</span>
        <Button icon="spark" variant={save.chests[index]?'gold':'plain'} disabled={busy||save.chests[index]<=0} onClick={async()=>{
          setChestArt(false)
          if(await send({type:'openChest',tier:index})) setChestArt(true)
        }}>あける</Button>
      </div>)}</div>
      <details className="detail-panel"><summary>宝箱がもらえるときの抽選</summary>
        <p>基本の重みは木55、銀30、金12、虹3。ボス勝利や同行するなかまの運で、上位の宝箱が見つかりやすくなります。</p>
      </details>
    </section>}
    {tab==='draw' && <section className="panel">
      <SectionTitle icon="ticket" detail={<span className="pill">{save.tickets} 枚</span>}>無料チケットガチャ</SectionTitle>
      <p className="muted">冒険で手に入れた無料チケット1枚でひけます。同じなかまや重複カードは交換ポイントになります。</p>
      <div className="draw-grid">
        {(['cards','friends'] as const).map(pool=>{
          const count = pool==='cards'?save.cardDraws:save.friendDraws
          const chance = drawOdds(count)
          const label = pool==='cards'?'カードガチャ':'なかまガチャ'
          const contents = pool==='cards'?availableCards(location):availableFriends(location)
          return <article className={`draw-card draw-card--${pool}`} key={pool}>
            <Icon name={pool==='cards'?'cards':'paw'} size={45}/><h3>{label}</h3><p>10回ごとにレア以上 · 現在 {count%10} / 10</p>
            <Button icon="ticket" variant="gold" disabled={busy||save.tickets<=0} onClick={()=>send({type:'draw',pool})}>1枚つかって ひく</Button>
            <details><summary>抽選の内容と次の確率</summary>
              <ul>{chance.map((rate,i)=><li key={i}>{rarityNames[i]} {rate}% ／ {contents.filter(item=>item.rarity===i).length}種類</li>)}</ul>
              <p>同じレア度の候補は均等です。地域・季節・天気で候補が変わります。</p>
            </details>
          </article>
        })}</div>
      {save.tickets===0 && <div className="notice"><Icon name="ticket"/> ミッションをクリアして無料チケットを集めよう。</div>}
    </section>}
  </div>
}

export function PartyView() {
  const {save,busy,nav,send,now,parent} = useGame()
  const a = save.adventure
  const owned = friends.filter(friend=>save.friends[friend.id])
  const [selected,setSelected] = useState(owned[0]?.id??'f1')
  const [item,setItem] = useState('i1')
  const friend = friends.find(friend=>friend.id===selected)!
  const entry = save.friends[friend.id]
  const evolved = friendEvolution(friend.id,save)
  const unit = shoppingUnit(a,save)
  const available = shoppingBalance(a,save)
  const equipment = trainingItems.filter(item=>item.attribute===friend.attribute||item.attribute===undefined)
  const chosen = equipment.find(i=>i.id===item) ?? equipment[0]
  const bossReady = a&&!a.returnMode&&!a.path&&!a.roll&&!a.battle&&a.battleTurn!==a.turn&&minutesLeft(a,now)>=10
  function beginBoss(id:string) {
    const boss = bossById[id]
    parent({title:`${boss.name}に挑戦する？`,text:'家族で協力して遊ぼう。途中で保存したり、帰宅モードに切り替えたりできます。',
      label:'バトルをはじめる',pin:false,run:async()=>{if(await send({type:'startBoss',id})) nav('home')}})
  }
  return <div className="stack">
    <div className="page-heading"><Button icon="back" variant="quiet" onClick={()=>nav('home')}>ぼうけんへ</Button><h1>なかま と バトル</h1>
      <p>いっしょに ぼうけんして、なかよく なろう。</p></div>
    <section className="panel">
      <SectionTitle icon="paw" detail={<span className="pill">同行 {a?.config.party.length??0} / 3</span>}>なかまの ひろば</SectionTitle>
      <div className="friend-picks">{owned.map(f=><button type="button" key={f.id} aria-pressed={selected===f.id} onClick={()=>{setSelected(f.id);setItem('i1')}}>
        {f.id==='f1'?<Portrait index={4} name=""/>:<Creature kind={f.art} color={f.attribute}/>}
        <strong>{f.name}</strong>{a?.config.party.includes(f.id)&&<span>同行中</span>}
      </button>)}</div>
      {entry&&evolved&&<div className="friend-profile">
        <div className="friend-showcase">{friend.id==='f1'&&evolved.stage===1?<Portrait index={4} name={evolved.name}/>:
          <Creature kind={friend.art} color={friend.attribute} stage={evolved.stage} big/>}</div>
        <div className="stack compact">
          <div><span className={`rarity-pill rarity-${friend.rarity}`}>{rarityNames[friend.rarity]} · {attributes[friend.attribute]}</span>
            <h3>{evolved.name} <span className="pill">Lv.{evolved.level}</span></h3>
            <p className="muted">{friend.ability}</p></div>
          <dl className="inline-stats"><div><dt>こうげき</dt><dd>{evolved.attack}</dd></div><div><dt>まもり</dt><dd>{evolved.defense}</dd></div>
            <div><dt>うん</dt><dd>{evolved.luck}</dd></div><div><dt>なかよし</dt><dd>{entry.bond} / 100</dd></div></dl>
          <label className="xp-meter">経験値 {entry.xp} XP<progress className="mint-progress" value={entry.xp-xpFor(evolved.level)} max={evolved.level<50?xpFor(evolved.level+1)-xpFor(evolved.level):1}/></label>
          <div className="button-row">
            <Button icon="paw" variant="navy" disabled={busy||!a} onClick={()=>send({type:'party',id:friend.id})}>{a?.config.party.includes(friend.id)?'同行をやめる':'いっしょに ぼうけん'}</Button>
          </div>
          <div className="form-grid">
            <Field name="育成アイテム"><select value={chosen.id} onChange={e=>setItem(e.target.value)}>
              {equipment.map(i=><option key={i.id} value={i.id}>{i.name} · {i.price} {unit}</option>)}</select></Field>
            <Button variant="mint" icon="heart" disabled={busy||available<chosen.price} onClick={()=>parent({title:'育成する',text:`${chosen.name}で経験値を ${chosen.xp}、なかよし度を ${chosen.bond} 増やします。`,
              label:'おやつをあげる',pin:false,run:()=>{void send({type:'train',id:friend.id,item:chosen.id})}})}>おやつを あげる</Button>
          </div>
          <details className="detail-panel"><summary>進化・冒険の記録</summary>
            <p>第{evolved.stage}形態 · Lv.10 と Lv.30 で進化</p><p>{friend.forms.join(' → ')}</p>
            {evolved.options.length>0 && <ul>{evolved.options.map(option=>
              <li key={option.name}>{option.done?'達成':'未達成'} · {option.name}（{option.condition}）</li>)}</ul>}
            <p>{stationName(entry.station)}で出会った · {new Date(entry.joined).toLocaleDateString('ja-JP')} · 冒険 {entry.trips.length} 回</p>
          </details>
        </div>
      </div>}
    </section>
    <section className="panel">
      <SectionTitle icon="bolt">ボスに ちょうせん</SectionTitle>
      {!a && <p className="muted">冒険を始めると、駅や季節ごとのボスと出会えるよ。</p>}
      {a?.battle && <Button icon="bolt" variant="gold" onClick={()=>nav('home')}>バトルに もどる</Button>}
      {a&&!bossReady&&!a.battle && <p className="muted">移動前か到着後に、時間がある駅で挑戦できます。</p>}
      {bossReady && <div className="boss-grid">{eligibleBosses(a).map(boss=><article key={boss.id} className="boss-tile">
        <Creature kind={boss.art} color={boss.weak} stage={3}/><div><span className="stars">{'★'.repeat(boss.difficulty)}</span><h3>{boss.name}</h3>
          <small>弱点 {attributes[boss.weak]} · HP {boss.hp}</small><Button icon="bolt" variant="mint" disabled={busy} onClick={()=>beginBoss(boss.id)}>ちょうせん</Button></div>
      </article>)}</div>}
    </section>
  </div>
}

const receiptLabels = {award:'獲得',spend:'支出',refund:'訂正',penalty:'ハプニング',deposit:'貯金へ',withdraw:'貯金から'}
type MoneyKind = 'spend'|'deposit'|'withdraw'|'refund'
const moneyActions: Record<MoneyKind,{title:string;icon:IconName;label:string}> = {
  spend:{title:'支出を記録',icon:'wallet',label:'支出を記録する'}, deposit:{title:'貯金に入れる',icon:'download',label:'貯金に入れる'},
  withdraw:{title:'貯金から出す',icon:'refresh',label:'貯金から出す'},refund:{title:'支出を訂正',icon:'refresh',label:'訂正する'},
}
const y = (amount:number) => `¥${amount.toLocaleString('ja-JP')}`
export function WalletView() {
  const {save,busy,nav,send,parent} = useGame()
  const a = save.adventure
  const [amount,setAmount] = useState('')
  const [note,setNote] = useState('')
  const [mode,setMode] = useState<MoneyKind>('spend')
  const [expense,setExpense] = useState('')
  const [error,setError] = useState('')
  const current = a ?? save.albums[0]?.adventure
  const total = walletTotals(current?.ledger??[])
  const currency = current?.config.currency??save.last?.currency??'dual'
  const ledger = a?.ledger ?? []
  const expenses = ledger.filter(item=>item.kind==='spend').map(entry=>({...entry,
    remaining:entry.amount-ledger.filter(item=>item.kind==='refund'&&item.ref===entry.id).reduce((sum,item)=>sum+item.amount,0)})).filter(entry=>entry.remaining>0)
  const remaining = mode==='withdraw'&&a ? Math.min(save.savings,cashRoom(a)) :
    mode==='refund' ? expenses.find(item=>item.id===expense)?.remaining??0 : total.balance
  function submit(event:React.FormEvent) {
    event.preventDefault()
    setError('')
    const n = Number(amount)
    if (!Number.isInteger(n)||n<1||n>remaining) { setError(`1〜${remaining.toLocaleString('ja-JP')} 円の範囲で入力してください。`); return }
    if (mode==='spend'&&!note.trim()) { setError('何に使ったか入力してください。'); return }
    const config = moneyActions[mode]
    parent({title:config.title,text:`${y(n)} ${mode==='spend'?note.trim():config.title}`,label:config.label,
      run:async()=>{if(await send({type:'money',kind:mode,amount:n,note,ref:mode==='refund'?expense:undefined})) {setAmount('');setNote('')}}})
  }
  return <div className="stack">
    <div className="page-heading"><Button icon="back" variant="quiet" onClick={()=>nav('home')}>ぼうけんへ</Button><h1>ぼうけんの おさいふ</h1>
      <p>{a?'今日':'前回'}のご褒美予算と、使ったお金を確認します。</p></div>
    <section className="wallet-hero">
      <span className="wallet-hero-icon"><Icon name="wallet" size={35}/></span>
      <div><span>いま つかえる ごほうび</span><strong>{y(a?total.balance:0)}</strong></div>
      <dl><div><dt>予算の上限</dt><dd>{y(current?.config.budget??0)}</dd></div><div><dt>獲得した円</dt><dd>{y(total.awarded)}</dd></div>
        <div><dt>使った円</dt><dd>{y(total.spent)}</dd></div><div><dt>貯金</dt><dd>{y(save.savings)}</dd></div></dl>
    </section>
    <div className="notice"><Icon name="shield"/> 交通費・必要な食事や飲み物は別会計。お支払いは保護者が行います。</div>
    {currency==='dual' && <section className="panel"><SectionTitle icon="shop" detail={<span className="pill">{save.coins.toLocaleString('ja-JP')} G</span>}>ゲーム通貨 G</SectionTitle>
      <p className="muted">ゲーム内の物件・カード・育成に使えます。Gは円に換算しません。</p>
      {a&&<div className="inventory-grid">{properties.filter(item=>item.station===a.station).map(item=>{
        const level = save.properties[item.id]??0
        const cost = item.price*(level+1)
        return <article className="inventory-card property-card" key={item.id}>
          <span className="section-icon"><Icon name="shop" size={25}/></span>
          <div className="inventory-content"><h3>{item.name}</h3><p>{level?`Lv.${level} · 3回到着ごとに ${item.payout*level}G`:'架空のゲーム用施設'}</p>
            <Button variant="mint" disabled={busy||level>=5||save.coins<cost} onClick={()=>parent({title:'物件の購入・育成',text:`${cost} Gを使って${item.name}を Lv.${level+1} にします。`,
              label:'Gで購入',pin:false,run:()=>{void send({type:'upgrade',id:item.id})}})}>{level>=5?'最大レベル':`${cost} G · ${level?'レベルアップ':'購入'}`}</Button></div>
        </article>
      })}{!properties.some(item=>item.station===a.station) && <p>この駅には購入できる物件がありません。</p>}</div>}
      {Object.keys(save.properties).length>0&&<details className="detail-panel"><summary>保有物件と収益</summary>
        <ul>{properties.filter(p=>save.properties[p.id]).map(p=><li key={p.id}>{stationName(p.station)} · {p.name} Lv.{save.properties[p.id]} · {p.payout*save.properties[p.id]} G</li>)}</ul>
        <p>同駅の全物件とコンプリートした路線は、定期収益にボーナスがつきます。</p>
      </details>}
    </section>}
    {a && <section className="panel">
      <SectionTitle icon={moneyActions[mode].icon}>{moneyActions[mode].title}</SectionTitle>
      <Tabs options={[['spend','支出を記録'],['refund','支出の訂正'],...(currency==='savings'?[['deposit','貯金へ'],['withdraw','貯金から']] as const:[])]}
        active={mode} onChange={id=>{setMode(id);setAmount('');setError('')}} label="お財布の記録"/>
      <form onSubmit={submit} className="stack compact option-row">
        <div className="form-grid">
          <Field name="金額（円）" hint={`記録できる上限 ${y(remaining)}`}><input type="number" inputMode="numeric" min="1" max={remaining} step="1" required value={amount} onChange={e=>setAmount(e.target.value)}/></Field>
          {mode==='spend' && <Field name="使いみち"><input required value={note} maxLength={160} placeholder="例　旅のごほうび" onChange={e=>setNote(e.target.value)}/></Field>}
          {mode==='refund' && <Field name="訂正する支出" hint="多く記録した分を戻します。金額が足りない場合は差額を追加で記録してください。">
            <select value={expense} required onChange={e=>setExpense(e.target.value)}><option value="">支出を選ぶ</option>
              {expenses.map(item=><option key={item.id} value={item.id}>{item.note} · {y(item.remaining)}</option>)}</select>
          </Field>}
        </div>
        {error&&<p className="form-error" role="alert">{error}</p>}
        <Button icon={moneyActions[mode].icon} variant="navy" type="submit" disabled={busy||remaining<1}>{moneyActions[mode].label}</Button>
      </form>
    </section>}
    <section className="panel">
      <SectionTitle icon="book">ごほうび・支出の記録</SectionTitle>
      {!current?.ledger.length?<p className="muted">記録はまだありません。</p>:<ul className="ledger-list">{[...current.ledger].reverse().map(item=><li key={item.id}>
        <div><span className={`receipt receipt--${item.kind}`}>{receiptLabels[item.kind]}</span><strong>{item.note}</strong>
          <small>{new Date(item.at).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Tokyo'})}</small></div>
        <strong>{['spend','penalty','deposit'].includes(item.kind)?'−':'+'}{y(item.amount)}</strong>
      </li>)}</ul>}
    </section>
  </div>
}

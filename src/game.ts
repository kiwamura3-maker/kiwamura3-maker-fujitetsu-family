import { attributes, bossById, bosses, cardById, chestNames, friendById, levelFor, properties,
  rarityNames, trainingItems, treasures, vehicles, xpFor } from './data/catalog'
import { availableCards, availableFriends, japanSeason } from './data/availability'
import { cashRewards, eventRules } from './data/economy'
import { localMissions, nightInJapan } from './data/missions'
import { ALL_LINES, WALK, hopCount, lineById, lines, reachable, stationName, stations, validPath, type Leg } from './data/rail'
import { achievements, availableApproaches, cardUnavailable, cashRoom, chooseMission, currentParty, drawOdds, friendEvolution,
  festivals, minutesLeft, possibleGoals, shoppingBalance, tileAt, travelOptions } from './rules'
import { configSchema, cutoffFor, eventLabels, HAND_LIMIT, MAX_WALLET, type Adventure, type Config,
  type EventType, type JournalKind, type Photo, type Profile, type Receipt, type Save, type StoredMission, walletTotals } from './state'

export class GameError extends Error {}

function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new GameError(message)
}

export type Action =
  | { type:'start'; config:Config } | { type:'preset'; config:Config } | { type:'removePreset'; label:string }
  | { type:'profile'; profile:Profile } | { type:'missionEdit'; mission:StoredMission } | { type:'missionRemove'; id:string }
  | { type:'roll' } | { type:'chooseRoute'; option:number } | { type:'routeLottery' } | { type:'cancelRoute' }
  | { type:'checkin'; at?:string } | { type:'correct'; at:string; reason:string }
  | { type:'return' } | { type:'relax'; value:boolean } | { type:'home'; suggested?:boolean } | { type:'finish'; note:string }
  | { type:'nextGoal'; at?:string } | { type:'weather'; weather:Config['weather'] }
  | { type:'resolveEvent' } | { type:'changeMission' } | { type:'completeMission' } | { type:'closeEvent' }
  | { type:'useCard'; id:string; face?:number } | { type:'buyCard'; id:string } | { type:'exchangeCard'; id:string }
  | { type:'openChest'; tier:number } | { type:'draw'; pool:'cards'|'friends' }
  | { type:'party'; id:string } | { type:'train'; id:string; item:string } | { type:'upgrade'; id:string }
  | { type:'startBoss'; id:string } | { type:'battle'; move:'dice'|'mission'|'combo'|'pause'|'resume'|'leave'|'dismiss'|number }
  | { type:'money'; kind:'spend'|'refund'|'deposit'|'withdraw'; amount:number; note?:string; ref?:string }
  | { type:'photo'; photo:Photo; album?:string } | { type:'removePhoto'; id:string; album?:string }
  | { type:'note'; note:string; album?:string } | { type:'vehicle'; id:string }

export type Clock = { now:number; random:() => number }
export type Outcome = { save:Save; message:string; sound?:'roll'|'win'|'bell'|'hit'; unlocked:string[] }
export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)), number => number.toString(16).padStart(8,'0')).join('')
const maxCounter = Number.MAX_SAFE_INTEGER
const add = (value:number, amount:number) => Math.min(maxCounter, value + amount)
const bound = (value:number, limit:number) => Math.max(0, Math.min(limit, value))

function hasActiveBattle(a: Adventure) {
  return a.battle?.status === 'fight' && !a.battle.paused
}

export function eligibleBosses(a: Adventure) {
  const maximum = a.config.age === 3 ? Math.max(2,a.config.difficulty) : Math.max(3,a.config.difficulty)
  return bosses.filter(boss => (!boss.station || boss.station === a.station) &&
    (boss.season === undefined || boss.season === a.season) && boss.difficulty <= maximum)
}

function weighted(weights: readonly number[], roll: number) {
  let position = roll * weights.reduce((sum, weight)=>sum + weight,0)
  for (let index = 0; index < weights.length; index++) {
    position -= weights[index]
    if (position < 0) return index
  }
  return weights.length - 1
}

export function applyAction(previous: Save, action: Action, clock: Clock = { now:Date.now(), random:Math.random }): Outcome {
  const s = structuredClone(previous)
  const { now, random } = clock
  const sample = (count: number) => Math.floor(random() * count)
  const pick = <T,>(items: T[]) => items[sample(items.length)]
  let message = ''
  let sound: Outcome['sound']
  let trophyTitles: string[] = []
  const active = () => {
    requireRule(s.adventure, '先にぼうけんを はじめよう。')
    return s.adventure
  }
  const log = (a:Adventure, kind:JournalKind, text:string, key?:string) => {
    requireRule(a.journal.length < 20_000, '記録がいっぱいです。アルバムに整理してください。')
    a.journal.push({at:now,station:a.station,kind,text,key})
  }
  const markOnce = (a: Adventure, id: string, kind: Receipt['kind'], amount: number, note: string, ref?: string) => {
    if (amount <= 0 || a.ledger.some(entry=>entry.id===id)) return 0
    requireRule(a.ledger.length < 10_000,'お財布の記録がいっぱいです。')
    a.ledger.push({id, at:now, kind, amount, note, ref})
    return amount
  }
  const reward = (a: Adventure, key: string, base: number, note: string, multiply = false) => {
    const multiplier = multiply ? a.effects.multiplier : 1
    const paid = markOnce(a, key, 'award', Math.min(cashRoom(a), base * multiplier), note)
    if (multiply && paid > 0) a.effects.multiplier = 1
    return paid
  }
  const funds = (a:Adventure|null, amount:number) => {
    if ((a?.config.currency ?? s.last?.currency) === 'dual') s.coins = add(s.coins, amount)
    else s.tokens = add(s.tokens, amount)
  }
  const payShop = (a:Adventure|null, amount:number) => {
    const balance = shoppingBalance(a,s)
    requireRule(balance >= amount, '交換に必要なポイント・Gが足りません。')
    funds(a,-amount)
  }
  function trainParty(a:Adventure, xp:number, bond = 1, mission = false) {
    s.xp = add(s.xp,xp)
    for (const id of currentParty(a,s)) {
      const friend = s.friends[id]
      const before = levelFor(friend.xp)
      friend.xp = Math.min(xpFor(50), friend.xp + xp)
      friend.bond = Math.min(100, friend.bond + bond + Number(mission && friendById[id].attribute === 2))
      if (!friend.trips.includes(a.id)) friend.trips = [...friend.trips.slice(-999),a.id]
      if ((before < 10 && levelFor(friend.xp) >= 10) || (before < 30 && levelFor(friend.xp) >= 30)) {
        log(a,'friend',`${friendById[id].name}が進化！`,id)
        trophyTitles.push(`${friendById[id].name}が進化！`)
        sound = 'win'
      }
    }
  }
  const addCard = (id:string, a:Adventure|null, duplicatesToPoints = false) => {
    const card = cardById[id]
    if (!s.cardDex.includes(id)) s.cardDex.push(id)
    if (s.cards.length >= HAND_LIMIT || (duplicatesToPoints && s.cards.includes(id))) {
      const points = [12,28,60,105][card.rarity]
      s.tokens = add(s.tokens,points)
      if (a) log(a,'card',`${card.name}を ${points}pt に交換`,id)
      return `${card.name}を ${points}pt に交換`
    }
    s.cards.push(id)
    if (a) log(a,'card',`${card.name}をゲット`,id)
    return `${card.name}をゲット！`
  }
  const recruit = (id:string, a:Adventure|null) => {
    const friend = friendById[id]
    if (s.friends[id]) {
      const points = [15,35,70,125][friend.rarity]
      s.tokens = add(s.tokens,points)
      return `${friend.name}の重複を ${points}pt に交換`
    }
    s.friends[id] = {xp:0,bond:0,joined:now,station:a?.station ?? s.last?.home ?? '藤沢',trips:a ? [a.id] : []}
    if (a) log(a,'friend',`${friend.name}が なかまになった！`,id)
    return `${friend.name}が なかまになった！`
  }
  const chest = (a:Adventure, enhanced = false) => {
    const luck = currentParty(a,s).reduce((sum,id)=>sum+(friendEvolution(id,s)?.luck ?? 0),0)
    const better = (enhanced ? 10 : 0) + Math.min(8,luck) + (a.festival === 3 ? 5 : 0)
    const tier = weighted([55-better,30,12+Math.floor(better*0.72),3+Math.ceil(better*0.28)],random())
    s.chests[tier] = add(s.chests[tier],1)
    return chestNames[tier]
  }
  const locationContext = (a:Adventure|null) => ({station:a?.station ?? s.last?.home ?? '藤沢',
    season:a?.season ?? japanSeason(now),weather:a?.config.weather ?? s.last?.weather ?? 'any'})
  const randomCard = (rarity:number,a:Adventure|null) => pick(availableCards(locationContext(a),rarity)).id
  const randomFriend = (rarity:number,a:Adventure|null) => pick(availableFriends(locationContext(a),rarity)).id
  function stamp(a:Adventure, rewardArrival = true) {
    const record = s.stamps[a.station]
    s.stamps[a.station] = record ? { first:record.first,last:Math.max(record.last,now),count:add(record.count,1) }
      : {first:now,last:now,count:1}
    log(a,'station',`${stationName(a.station)}の駅スタンプ`,a.station)
    if (rewardArrival) {
      trainParty(a,10)
      if (!record) reward(a,`arrive-${a.turn}`,cashRewards.newStation,'はじめての駅')
      funds(a,18)
    }
    for (const line of lines) {
      if (s.completedLines.includes(line.id) || !line.stationIds.every(id=>s.stamps[id])) continue
      s.completedLines.push(line.id)
      funds(a,180)
      trainParty(a,90,5)
      const item = addCard(randomCard(2,a),a)
      log(a,'goal',`${line.name}コンプリート！ ${item}`)
      trophyTitles.push(`${line.name}コンプリート！`)
    }
  }
  function newEvent(a:Adventure, prior?:Adventure['event']): NonNullable<Adventure['event']> {
    const entries = Object.entries(eventRules) as [EventType,(typeof eventRules)[EventType]][]
    const boosts: Partial<Record<ReturnType<typeof tileAt>,EventType>> =
      {plus:'lucky',minus:'mishap',card:'card',quest:'quest',shop:'card',friend:'friend',snack:'snack',mystery:'rare',goal:'lucky'}
    const festivalBoosts: EventType[] = ['quest','lucky','card','rare','snack','friend','mishap']
    const boosted = boosts[tileAt(a,a.station,true)]
    const weights = entries.map(([type,{weight}]) => {
      if ((type === prior?.type) ||
          (type === 'boss' && (!eligibleBosses(a).length || minutesLeft(a,now) < 15)) ||
          (type === 'local' && !eligibleLocal(a.station))) return 0
      return weight + (type === boosted ? 19 : 0) + (type === festivalBoosts[a.festival] && a.festival ? 8 : 0)
    })
    const type = a.turn === 1 && !prior ? 'quest' : entries[weighted(weights,random())][0]
    const mission = chooseMission(a,s,now,sample,prior?.seen)
    const rule = eventRules[type]
    const eventReward = (rule.amount ?? 0) + (rule.step ?? 0) * sample(rule.variants ?? 1)
    return {
      type, mission, seen:[...(prior?.seen.slice(-199) ?? []),mission.id], claimed:false, missionDone:false, rollouts:(prior?.rollouts ?? -1) + 1,
      reward:eventReward,
      pick:sample(0x100000000),
    }
  }
  function eligibleLocal(id:string) {
    return localMissions.some(mission=>mission.station===id)
  }
  function setGoal(a:Adventure, preferred?:string) {
    const viable = possibleGoals(a,now)
    const next = preferred ? viable.find(([id])=>id===preferred) : pick(viable)
    if (preferred) requireRule(next, '残り時間と移動範囲で行ける目的地を選んでください。')
    a.goal = next?.[0] ?? null
    a.goalDistance = next?.[1] ?? 0
  }
  function propertyIncome(a:Adventure) {
    if (a.config.currency !== 'dual' || a.turn % 3 !== 0) return
    const base = properties.reduce((sum,item)=>sum + item.payout * (s.properties[item.id] ?? 0),0)
    const ownAll = [...new Set(properties.map(item=>item.station))].filter(id =>
      properties.filter(item=>item.station===id).every(item=>s.properties[item.id])).length
    const income = base + ownAll*25 + s.completedLines.length*15
    if (income > 0) {
      funds(a,income)
      log(a,'note',`物件収益 +${income}G`)
    }
  }
  function startBoss(a:Adventure, id:string) {
    requireRule(!a.returnMode && !a.roll && !a.path && a.battleTurn !== a.turn && !a.battle && minutesLeft(a,now) >= 10,
      'この駅では今はバトルを始められません。')
    const boss = eligibleBosses(a).find(boss=>boss.id===id)
    requireRule(boss,'このボスは今の駅・季節・難しさでは登場しません。')
    const team = 16 + currentParty(a,s).reduce((sum,key)=>sum+(friendEvolution(key,s)?.defense ?? 0),0) + Number(a.config.age===3)*6
    a.battle = { id,hp:boss.hp,team,maxTeam:team,shield:0,gauge:0,used:[],missionDone:false,paused:false,
      status:'fight',mission:chooseMission(a,s,now,sample,[],'ボス討伐') }
    a.battleTurn = a.turn
    log(a,'event',`${boss.name}が現れた！`,id)
  }
  function hitBoss(a:Adventure, attack:number, retaliate = true) {
    const b = a.battle!
    const boss = bossById[b.id]
    b.hp = Math.max(0,b.hp-attack)
    sound = 'hit'
    if (b.hp === 0) {
      b.status = 'won'
      s.bosses[b.id] = add(s.bosses[b.id] ?? 0,1)
      const earned = reward(a,`boss-${a.turn}`,cashRewards.boss.base + cashRewards.boss.perDifficulty*(boss.difficulty-1),'ボスに勝利',true)
      message = `しょうり！ ${earned ? `+${earned}円 · ` : ''}${chest(a,true)}をゲット！`
      addCard(randomCard(boss.difficulty >= 4 ? 2 : 1,a),a)
      if (boss.joins) recruit(boss.joins,a)
      trainParty(a,45+boss.difficulty*10,5)
      s.tickets = add(s.tickets,1)
      a.effects.nuisance = 0
      log(a,'boss',`${boss.name}に勝利！`,b.id)
      sound = 'win'
      return
    }
    message = `${attack} ダメージ！`
    if (!retaliate) return
    const defense = currentParty(a,s).filter(id=>friendById[id].attribute===1).length
    b.team = Math.max(0,b.team-Math.max(0,boss.power+sample(3)-b.shield-defense))
    b.shield = 0
    if (!b.team) {
      b.status = 'lost'
      message = 'また次のぼうけんで挑戦しよう。'
      log(a,'note',`${boss.name}とのバトルを終えた。`)
    }
  }
  const addTripPhoto = (a:Adventure, photo:Photo) => {
    requireRule(a.photos.length < 12,'この冒険に追加できる写真は12枚までです。')
    requireRule(stations[photo.station] && !a.photos.some(item=>item.id===photo.id) &&
      photo.src.length <= 1_400_000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo.src), '写真を保存できません。')
    a.photos.push(photo)
  }

  switch (action.type) {
    case 'start': {
      requireRule(!s.adventure, '進行中のぼうけんがあります。')
      const parsed = configSchema.safeParse(action.config)
      requireRule(parsed.success, parsed.error?.issues[0]?.message ?? '冒険設定を見直してください。')
      const config = parsed.data
      config.party = config.party.filter(id=>s.friends[id])
      const season = japanSeason(now)
      const a:Adventure = {
        id:newId(), config, began:now, homeDue:cutoffFor(config,now), station:config.start,
        returnMode:config.mode==='home',returned:false,relaxed:false,moved:0,turn:0,goals:0,goal:null,goalDistance:0,goalDone:false,
        seed:sample(0x100000000),season,festival:sample(4)===0 ? nightInJapan(now) ? 6 : sample(5)+1 : 0,
        roll:null,path:null,reroute:false,event:null,battle:null,battleTurn:-1,
        effects:{dice:1,fixed:0,extra:0,guard:0,multiplier:1,nuisance:0,turnback:false,transfer:false},
        ledger:[],journal:[],journeys:[],photos:[],note:'',
      }
      if (['destination','chain','random'].includes(config.mode)) {
        setGoal(a,config.mode === 'destination' ? config.target ?? undefined : undefined)
        requireRule(a.goal,'選べる目的地がありません。冒険時間か移動範囲を広げてください。')
      }
      s.last = structuredClone(config)
      s.adventure = a
      stamp(a,false)
      message = 'しゅっぱつ！'
      sound = 'bell'
      break
    }
    case 'preset': {
      const parsed = configSchema.safeParse(action.config)
      requireRule(parsed.success,parsed.error?.issues[0]?.message ?? '設定を見直してください。')
      s.presets = [...s.presets.filter(config=>config.label!==parsed.data.label),parsed.data].slice(-30)
      message = '設定を保存しました。'
      break
    }
    case 'removePreset':
      s.presets = s.presets.filter(config=>config.label!==action.label)
      message = 'テンプレートを削除しました。'
      break
    case 'profile':
      s.profile = action.profile
      message = '家族設定を保存しました。'
      break
    case 'missionEdit':
      s.custom = [...s.custom.filter(m=>m.id!==action.mission.id),action.mission].slice(-200)
      message = 'オリジナルミッションを保存しました。'
      break
    case 'missionRemove':
      s.custom = s.custom.filter(m=>m.id!==action.id)
      break
    case 'roll': {
      const a = active()
      requireRule(!a.returnMode && !a.roll && !a.path && !a.event && !a.goalDone && !hasActiveBattle(a),'次の出目を振る前に今のターンを終えてください。')
      requireRule(a.relaxed || a.moved < a.config.maxMoves,'移動駅数の上限です。帰宅するか、保護者が移動制限を解除できます。')
      const limit = a.effects.nuisance ? 3 : 6
      const dice = a.effects.fixed ? [a.effects.fixed] : Array.from({length:a.effects.dice},()=>sample(limit)+1)
      const total = Math.min(18,dice.reduce((sum,face)=>sum+face,0)+a.effects.extra)
      a.roll = {dice,total,turnback:a.effects.turnback,transfer:a.effects.transfer}
      a.effects = { ...a.effects,dice:1,fixed:0,extra:0,turnback:false,transfer:false,nuisance:Math.max(0,a.effects.nuisance-1) }
      log(a,'roll',`${dice.join(' ＋ ')} → ${total}駅`)
      message = `${total} が でたよ！`
      sound = 'roll'
      break
    }
    case 'chooseRoute':
    case 'routeLottery': {
      const a = active()
      requireRule(a.roll && !a.path && !a.returnMode,'先にサイコロを振ってください。')
      const options = travelOptions(a)
      const chosen = options[action.type==='chooseRoute' ? action.option : sample(options.length)]
      requireRule(chosen,'移動できるルートがありません。')
      a.path = chosen.path
      a.reroute = false
      message = `${stationName(chosen.station)}へ しゅっぱつ！`
      sound = 'bell'
      break
    }
    case 'cancelRoute': {
      const a = active()
      requireRule(a.roll && a.path,'保留中の移動がありません。')
      a.path = null
      a.reroute = false
      break
    }
    case 'checkin': {
      const a = active()
      requireRule(a.path && a.roll && !a.returnMode && !a.event, 'チェックインできる移動先がありません。')
      const target = action.at || a.path.at(-1)!.to
      const end = a.path.findIndex(leg=>leg.to===target)
      requireRule(end >= 0, '経路上の駅を選ぶか、保護者が現在地を訂正してください。')
      requireRule(a.journeys.length < 500,'今日の移動記録がいっぱいです。')
      const path = a.path.slice(0,end+1)
      requireRule(validPath(path,a.station,availableApproaches(a)),'この経路を確認できません。')
      const exact = hopCount(path) === a.roll.total
      a.journeys.push({at:now,from:a.station,to:target,path})
      a.moved += hopCount(path)
      a.station = target
      a.path = null
      a.roll = null
      a.turn++
      a.reroute = false
      if (a.battle?.status !== 'fight') a.battle = null
      stamp(a)
      propertyIncome(a)
      a.event = newEvent(a)
      message = `${stationName(target)}の スタンプをゲット！`
      sound = 'bell'
      if (target === a.goal) {
        a.goals++
        const base = cashRewards.goal.base + Math.min(cashRewards.goal.distanceMax,a.goalDistance*cashRewards.goal.distanceStep) + (exact ? cashRewards.goal.exact : 0)
        const amount = reward(a,`goal-${a.turn}`,base,exact ? 'ぴったりゴール！' : '目的地ゴール！',true)
        a.goal = null
        a.goalDone = true
        addCard('c56',a)
        trainParty(a,70,4)
        chest(a,true)
        log(a,'goal',`${exact ? 'ぴったりゴール！' : '目的地到着！'} ${amount}円`)
        message = `ゴール！ ${amount ? `+${amount}円` : '記念カードをゲット！'}`
        sound = 'win'
      }
      break
    }
    case 'correct': {
      const a = active()
      requireRule(stations[action.at],'駅を選んでください。')
      const old = a.station
      a.station = action.at
      a.path = null
      a.roll = null
      a.event = null
      if (a.battle?.status === 'fight') a.battle.paused = true
      a.reroute = true
      log(a,'note',`${action.reason.slice(0,30) || '現在地訂正'}：${stationName(old)} → ${stationName(a.station)}`)
      message = 'いまいる駅を更新しました。'
      break
    }
    case 'return': {
      const a = active()
      if (a.returnMode) break
      a.returnMode = true
      a.roll = null
      a.path = null
      a.goal = null
      a.goalDone = false
      a.event = null
      if (a.battle?.status==='fight') a.battle.paused = true
      log(a,'home','帰宅モードに切り替え')
      message = 'おうちに かえろう！'
      break
    }
    case 'relax': {
      const a = active()
      if (a.relaxed !== action.value) a.path = null
      a.relaxed = action.value
      message = action.value ? '移動範囲・路線・合計駅数の制限を解除しました。' : '冒険設定の移動制限に戻しました。'
      break
    }
    case 'weather': {
      const a = active()
      requireRule(['any','sun','rain'].includes(action.weather),'天気設定を選んでください。')
      a.config.weather = action.weather
      if (a.event && !a.event.missionDone) {
        const mission = chooseMission(a,s,now,sample,a.event.seen)
        a.event.mission = mission
        a.event.seen = [...a.event.seen.slice(-199),mission.id]
      }
      message = '天気に合わせてミッションを更新しました。'
      break
    }
    case 'home': {
      const a = active()
      requireRule(a.returnMode && !a.returned,'帰宅スタンプは記録済みです。')
      const to = a.config.home
      if (action.suggested && a.station !== to) {
        const path = reachable(a.station,ALL_LINES).paths[to]
        if (path?.length && a.journeys.length<500) {
          a.journeys.push({at:now,from:a.station,to,path})
          a.moved += hopCount(path)
        }
      }
      const alreadyStamped = a.station===to && a.journal.some(entry=>entry.kind==='station'&&entry.station===to)
      a.station = to
      a.returned = true
      if (!alreadyStamped) stamp(a,false)
      const amount = reward(a,'home',cashRewards.finishHome,'おうちにかえろう！')
      log(a,'home','ラストミッション「おうちにかえろう！」達成')
      message = `おかえりなさい！ ${amount ? `+${amount}円` : ''}`
      sound = 'win'
      break
    }
    case 'finish': {
      const a = active()
      requireRule(s.albums.length < 1000,'アルバムがいっぱいです。')
      a.note = action.note.slice(0,1800)
      s.albums.unshift({adventure:a,ended:Math.max(now,a.began)})
      s.adventure = null
      message = 'ぼうけんアルバムを つくったよ！'
      sound = 'win'
      break
    }
    case 'nextGoal': {
      const a = active()
      requireRule(a.goalDone && !a.event && !a.returnMode,'ゴールのイベントを終えてください。')
      a.goalDone = false
      if (a.config.mode === 'chain' || action.at) setGoal(a,action.at)
      message = a.goal ? `つぎの もくてきち：${stationName(a.goal)}` : '自由ぼうけんを続けます。'
      break
    }
    case 'resolveEvent': {
      const a = active()
      const e = a.event
      requireRule(e && !e.claimed,'このイベントは解決済みです。')
      e.claimed = true
      const receiveCash = () => {
        const amount = reward(a,`event-${a.turn}`,e.reward,eventLabels[e.type],true)
        return amount ? `+${amount}円をゲット！` : '今日の予算内で冒険を続けよう。'
      }
      switch (e.type) {
        case 'quest':
          s.tokens = add(s.tokens,10)
          message = '冒険の合図！ 交換ポイント +10pt'
          break
        case 'lucky':
        case 'snack':
          message = receiveCash()
          break
        case 'rare':
          message = `${receiveCash()} ${chest(a,true)}もゲット！`
          s.tickets = add(s.tickets,1)
          sound = 'win'
          break
        case 'card':
          message = addCard(randomCard(e.pick % 5 === 0 ? 1 : 0,a),a)
          break
        case 'friend':
          message = recruit(randomFriend(e.pick % 5 === 0 ? 1 : 0,a),a)
          break
        case 'local':
        case 'seasonal':
          message = `${receiveCash()} ${chest(a)}もゲット！`
          break
        case 'mishap':
          if (a.effects.guard) {
            a.effects.guard--
            message = 'おまもりがハプニングを防いだ！'
          } else {
            const loss = markOnce(a,`mishap-${a.turn}`,'penalty',Math.min(walletTotals(a.ledger).balance,e.reward),'ジャマモンのいたずら')
            a.effects.nuisance = 2
            message = `ジャマモンが あらわれた！${loss ? ` 未使用のお金 −${loss}円。` : ''} 次の2回は小さいサイコロ。`
          }
          break
        case 'boss': {
          const picks = eligibleBosses(a)
          if (picks.length && !a.battle && a.battleTurn !== a.turn && minutesLeft(a,now) >= 10) {
            const featured = picks.filter(boss=>boss.station || boss.season!==undefined)
            const candidates = featured.length ? featured : picks
            const boss = candidates[e.pick % candidates.length]
            startBoss(a,boss.id)
            message = `${boss.name}が あらわれた！`
          } else message = `${chest(a)}をゲット！`
          break
        }
      }
      log(a,'event',`${eventLabels[e.type]} · ${message}`)
      break
    }
    case 'changeMission': {
      const a = active()
      const e = a.event
      requireRule(e && !e.missionDone,'変更できるミッションがありません。')
      e.mission = chooseMission(a,s,now,sample,e.seen)
      e.seen = [...e.seen.slice(-199),e.mission.id]
      message = 'ミッションを えらびなおしたよ。'
      break
    }
    case 'completeMission': {
      const a = active()
      const e = a.event
      requireRule(e && !e.missionDone && !hasActiveBattle(a),'このミッションは達成済みかバトル中です。')
      e.missionDone = true
      const mission = e.mission
      const amount = reward(a,`mission-${a.turn}`,mission.station ? cashRewards.localMission : cashRewards.mission[mission.difficulty],
        mission.title,true)
      trainParty(a,24 + mission.difficulty*10,3,true)
      funds(a,24+mission.difficulty*8)
      s.tickets = add(s.tickets,1)
      s.tokens = add(s.tokens,12)
      let bonus = ''
      if (a.turn===1 || sample(3)===0) bonus = ` ${chest(a)}もゲット！`
      if (a.turn % 3 === 0) addCard(randomCard(a.turn % 6 === 0 ? 1 : 0,a),a)
      if (['家族協力','ボス討伐','じゃんけん'].includes(mission.category)) a.effects.nuisance = 0
      log(a,'mission',mission.title,mission.id)
      message = `ミッションクリア！${amount ? ` +${amount}円。` : ''}${bonus}`
      sound = 'win'
      break
    }
    case 'closeEvent': {
      const a = active()
      requireRule(a.event,'イベントがありません。')
      if (!a.event.claimed || !a.event.missionDone) log(a,'note','到着イベント・ミッションの一部をスキップ')
      a.event = null
      break
    }
    case 'useCard': {
      const a = active()
      const unavailable = cardUnavailable(action.id,a,s)
      requireRule(!unavailable,unavailable)
      const c = cardById[action.id]
      const hand = s.cards.indexOf(c.id)
      s.cards.splice(hand,1)
      const effects = a.effects
      switch (c.effect) {
        case 'dice': effects.dice = c.power; effects.fixed = 0; break
        case 'fixed':
          requireRule(c.power || Number.isInteger(action.face) && action.face! >= 1 && action.face! <= 6,'出目を1〜6から選んでください。')
          effects.fixed = c.power || action.face!
          break
        case 'boost': effects.extra = Math.min(12,effects.extra+c.power); break
        case 'transfer': effects.transfer = true; effects.extra = Math.min(12,effects.extra+c.power); break
        case 'turnback': effects.turnback = true; break
        case 'guard': effects.guard = Math.min(8,effects.guard+c.power); effects.nuisance = 0; break
        case 'double': effects.multiplier = Math.max(effects.multiplier,c.power); break
        case 'reroll': a.event = newEvent(a,a.event); break
        case 'mission': {
          const category = c.power === 3 ? '鉄道クイズ' : c.power === 4 ? '家族協力' : undefined
          const e = a.event!
          e.mission = chooseMission(a,s,now,sample,e.seen,category,c.power)
          e.seen = [...e.seen.slice(-199),e.mission.id]
          break
        }
        case 'coins': funds(a,c.power); break
        case 'keys': s.tickets = add(s.tickets,c.power); break
        case 'attack': hitBoss(a,c.power,false); break
        case 'defend': a.battle!.shield = Math.min(48,a.battle!.shield+c.power); break
        case 'heal': a.battle!.team = Math.min(a.battle!.maxTeam,a.battle!.team+c.power); break
        case 'train': trainParty(a,c.power,4); break
        case 'chest': s.chests[c.power] = add(s.chests[c.power],1); break
        case 'gauge': a.battle!.gauge = Math.min(6,a.battle!.gauge+c.power); break
        case 'snack': reward(a,`snack-${newId()}`,c.power,c.name); break
      }
      log(a,'card',`${c.name}を使用`,c.id)
      message ||= `${c.name}を つかったよ！`
      break
    }
    case 'buyCard': {
      const card = cardById[action.id]
      requireRule(card && s.cards.length < HAND_LIMIT,'手持ちには10枚まで入れられます。')
      requireRule(availableCards(locationContext(s.adventure),card.rarity).some(item=>item.id===card.id),'このカードは今の地域・季節では交換できません。')
      payShop(s.adventure,card.price)
      message = addCard(card.id,s.adventure)
      break
    }
    case 'exchangeCard': {
      const index = s.cards.indexOf(action.id)
      requireRule(index >= 0,'交換できるカードがありません。')
      const value = [12,28,60,105][cardById[action.id].rarity]
      s.cards.splice(index,1)
      s.tokens = add(s.tokens,value)
      message = `${value}ptに交換しました。`
      break
    }
    case 'openChest': {
      const tier = action.tier
      requireRule(Number.isInteger(tier) && s.chests[tier] > 0,'開けられる宝箱がありません。')
      s.chests[tier]--
      const a = s.adventure
      const station = a?.station ?? s.last?.home
      const options = treasures.filter(item=>item.rarity===tier &&
        (!item.station || station===item.station) && (!item.line || station && item.line in stations[station].lines) &&
        (item.season===undefined || item.season===a?.season))
      const fresh = options.filter(item=>!s.treasure[item.id])
      const favorite = fresh.filter(item=>item.station || item.line || item.season!==undefined)
      const item = pick(favorite.length && sample(2)===0 ? favorite : fresh.length ? fresh : options)
      s.treasure[item.id] = add(s.treasure[item.id] ?? 0,1)
      if (a) {
        log(a,'treasure',`${item.name}を発見！`,item.id)
        reward(a,`chest-${newId()}`,cashRewards.chest[tier],'宝箱のごほうび',true)
        s.tokens = add(s.tokens,2*currentParty(a,s).filter(id=>friendById[id].attribute===4).length)
      }
      const bonus = tier === 3 && sample(2)===0 ? recruit(randomFriend(2,a),a) : addCard(randomCard(tier,a),a,true)
      if (tier>0) s.tickets = add(s.tickets,1)
      message = `${item.name}を発見！ ${bonus}`
      sound = 'win'
      break
    }
    case 'draw': {
      requireRule(s.tickets>0,'冒険で無料チケットを集めてね。')
      s.tickets--
      const key = action.pool==='cards' ? 'cardDraws' : 'friendDraws'
      const rarity = weighted(drawOdds(s[key]),random())
      s[key] = add(s[key],1)
      message = `${rarityNames[rarity]}！ ${action.pool==='cards' ? addCard(randomCard(rarity,s.adventure),s.adventure,true) :
        recruit(randomFriend(rarity,s.adventure),s.adventure)}`
      sound = 'win'
      break
    }
    case 'party': {
      const a = active()
      requireRule(s.friends[action.id] && !hasActiveBattle(a),'仲間の変更はバトルの外で行えます。')
      const party = a.config.party
      requireRule(party.includes(action.id) || party.length<3,'同行できるなかまは3体までです。')
      a.config.party = party.includes(action.id) ? party.filter(id=>id!==action.id) : [...party,action.id]
      message = '同行メンバーを変えました。'
      break
    }
    case 'train': {
      const friend = s.friends[action.id]
      const item = trainingItems.find(item=>item.id===action.item)
      requireRule(friend && item,'育成するなかまとアイテムを選んでください。')
      requireRule(item.attribute===undefined || item.attribute===friendById[action.id].attribute,'属性が合うおやつを選んでください。')
      const before = levelFor(friend.xp)
      requireRule(before < 50 || friend.bond < 100,'レベルとなかよし度が最大です。')
      payShop(s.adventure,item.price)
      friend.xp = Math.min(xpFor(50),friend.xp+item.xp)
      friend.bond = Math.min(100,friend.bond+item.bond)
      const after = levelFor(friend.xp)
      const evolved = before<10 && after>=10 || before<30 && after>=30
      message = evolved ? `${friendById[action.id].name}が しんかした！` : `+${item.xp}XP · なかよし +${item.bond}`
      if (evolved) {
        if (s.adventure) log(s.adventure,'friend',message,action.id)
        sound = 'win'
      }
      break
    }
    case 'upgrade': {
      const a = active()
      requireRule(a.config.currency==='dual','物件は G を使うモードで遊べます。')
      const p = properties.find(item=>item.id===action.id)
      const level = s.properties[action.id] ?? 0
      requireRule(p && p.station===a.station && level<5,'この駅の物件は最大 Lv.5 まで育成できます。')
      payShop(a,p.price*(level+1))
      s.properties[p.id] = level+1
      message = `${p.name}は Lv.${level+1} になったよ！`
      log(a,'note',message)
      break
    }
    case 'startBoss':
      startBoss(active(),action.id)
      message = `${bossById[action.id].name}が あらわれた！`
      break
    case 'battle': {
      const a = active()
      const b = a.battle
      requireRule(b,'バトルがありません。')
      if (action.move==='dismiss' || action.move==='leave') {
        if (b.status==='fight') log(a,'note',`${bossById[b.id].name}とのバトルから退いた`)
        a.battle = null
        break
      }
      requireRule(b.status==='fight' && !a.returnMode,'このバトルは終了しました。')
      if (action.move==='pause' || action.move==='resume') {
        b.paused = action.move==='pause'
        message = b.paused ? 'バトルを保存して中断しました。' : 'バトルを再開しました。'
        break
      }
      requireRule(!b.paused,'バトルを再開してください。')
      const party = currentParty(a,s).map(id=>({...friendById[id],...friendEvolution(id,s)!}))
      const weak = bossById[b.id].weak
      if (action.move==='dice') {
        const die = sample(6)+1
        const assistance = Math.floor(party.reduce((sum,member)=>sum+member.attack,0)/3) +
          party.filter(member=>member.attribute===weak || member.attribute===0 || member.attribute===5).length*2
        b.gauge = Math.min(6,b.gauge+1+Number(party.some(member=>member.attribute===3)))
        hitBoss(a,die+2+assistance)
        if (b.status==='fight') message = `サイコロ ${die}！ ${message}`
      } else if (action.move==='mission') {
        requireRule(!b.missionDone,'バトルミッションは達成済みです。')
        b.missionDone = true
        b.gauge = Math.min(6,b.gauge+3)
        b.team = Math.min(b.maxTeam,b.team+3)
        log(a,'mission',b.mission.title,b.mission.id)
        trainParty(a,20,2,true)
        hitBoss(a,15+party.length*2,false)
      } else if (action.move==='combo') {
        requireRule(b.gauge>=6,'ゲージが満タンになったら使えます。')
        b.gauge = 0
        hitBoss(a,28+party.length*3,false)
      } else {
        const skill = action.move
        requireRule(Number.isInteger(skill) && skill>=0 && skill<4 && !b.used.includes(skill),'必殺技は1バトルに一人1回です。')
        b.used.push(skill)
        b.gauge = Math.min(6,b.gauge+1)
        if (skill===1) b.shield = Math.min(48,b.shield+6)
        if (skill===3) b.team = Math.min(b.maxTeam,b.team+5)
        hitBoss(a,[11,4,14,7+sample(6)][skill],false)
      }
      break
    }
    case 'money': {
      const a = active()
      const {kind,amount,ref} = action
      const note = action.note?.trim().slice(0,160)
      requireRule(Number.isInteger(amount) && amount > 0 && amount <= MAX_WALLET,'1以上の整数（円）を入力してください。')
      const amountAvailable = walletTotals(a.ledger).balance
      if (kind==='spend' || kind==='deposit') requireRule(amount<=amountAvailable,'使える残高が足りません。')
      if (kind==='deposit' || kind==='withdraw') requireRule(a.config.currency==='savings','貯金モードで使えます。')
      if (kind==='spend') requireRule(note,'何に使ったか入力してください。')
      if (kind==='withdraw') requireRule(amount<=s.savings && amount<=cashRoom(a),'貯金残高か今日の予算の空きが足りません。')
      if (kind==='refund') {
        const original = a.ledger.find(item=>item.kind==='spend' && item.id===ref)
        requireRule(original,'訂正する支出を選んでください。')
        const refunded = a.ledger.filter(item=>item.kind==='refund' && item.ref===ref).reduce((sum,item)=>sum+item.amount,0)
        requireRule(amount<=original.amount-refunded,'払いすぎの金額を確認してください。')
      }
      markOnce(a,newId(),kind,amount,note || ({spend:'支出',refund:'支出の訂正',deposit:'貯金へ',withdraw:'貯金から'}[kind]),ref)
      if (kind==='deposit') s.savings = add(s.savings,amount)
      if (kind==='withdraw') s.savings -= amount
      message = `${amount}円を記録しました。`
      break
    }
    case 'note':
    case 'photo':
    case 'removePhoto': {
      const a = action.album ? s.albums.find(album=>album.adventure.id===action.album)?.adventure : s.adventure
      requireRule(a,'アルバムまたは冒険を選んでください。')
      if (action.type==='note') a.note = action.note.slice(0,1800)
      else if (action.type==='photo') addTripPhoto(a,action.photo)
      else a.photos = a.photos.filter(item=>item.id!==action.id)
      message = '記録を保存しました。'
      break
    }
    case 'vehicle': {
      requireRule(vehicles.some(item=>item.id===action.id),'車両を選んでください。')
      if (!s.vehicles.includes(action.id)) s.vehicles.push(action.id)
      message = '車両を図鑑に記録しました。'
      break
    }
  }
  const unlocked = achievements(s).filter(entry=>entry.progress>=entry.goal && !s.badges.includes(entry.id))
  s.badges.push(...unlocked.map(entry=>entry.id))
  trophyTitles = [...trophyTitles,...unlocked.map(entry=>entry.title)]
  s.revision += 1
  return { save:s,message,sound,unlocked:trophyTitles }
}

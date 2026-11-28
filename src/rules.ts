import { attributes, cardById, friendById, levelFor } from './data/catalog'
import { commonMissions, localMissions, nightInJapan, type Mission } from './data/missions'
import { ALL_LINES, destinationOptions, hopCount, lines, reachable, stations, type Leg } from './data/rail'
import { type Adventure, type Save, type Tile, walletTotals } from './state'

const tiles: Tile[] = ['quest','plus','card','quest','snack','friend','shop','minus','mystery']
export const festivals = ['','ゴールドラッシュ','カードフェスティバル','お宝フィーバー','おやつタイム','なかまのお祭り','ミステリーナイト']

function hash(text: string, seed: number) {
  let value = 2166136261 ^ seed
  for (const char of text) value = Math.imul(value ^ char.codePointAt(0)!, 16777619)
  return (value ^ (value >>> 13)) >>> 0
}

export function tileAt(a: Adventure, station: string, reveal = false): Tile {
  if (station === a.goal) return 'goal'
  if (a.config.board === 'mystery' && !reveal) return 'mystery'
  if (a.effects.nuisance > 0 && hash(station, a.seed) % 5 === 0) return 'mystery'
  const seed = a.config.board === 'fixed' ? 0 : a.seed
  const roll = hash(station,seed)
  if (a.config.board!=='fixed' && a.festival && roll%8===0) {
    const themed: Tile[] = ['quest','plus','card','mystery','snack','friend','mystery']
    return themed[a.festival]
  }
  return tiles[roll % tiles.length]
}

export const availableApproaches = (a: Adventure) => a.relaxed || a.returnMode ? ALL_LINES : a.config.lines

export function travelOptions(a: Adventure) {
  if (!a.roll) return []
  const moves = Math.min(a.roll.total, a.relaxed ? 18 : a.config.maxMoves - a.moved)
  const options = destinationOptions(a.station, moves, availableApproaches(a),
    a.relaxed ? a.station : a.config.start, a.relaxed ? 150 : a.config.radius)
  const previous = a.journeys.at(-1)?.path.at(-1)?.from
  const reversals = a.roll.turnback ? options.filter(option => option.path[0].to === previous) : options
  const selected = reversals.length ? reversals : options
  return a.roll.transfer
    ? [...selected].sort((first, second) => Number(hasTransfer(second.path)) - Number(hasTransfer(first.path)))
    : selected
}

function hasTransfer(path: Leg[]) {
  return path.some((leg, index) => index > 0 && leg.line !== path[index - 1].line)
}

export function minutesLeft(a: Adventure, time: number) {
  return a.homeDue === null ? Infinity : Math.max(0, Math.ceil((a.homeDue - time) / 60_000))
}

export function possibleGoals(a: Adventure, time: number) {
  const available = availableApproaches(a)
  const bounds = reachable(a.config.start, available, a.config.radius).distances
  const home = reachable(a.config.home, available).distances
  const remaining = Math.max(0, a.config.maxMoves - a.moved)
  const roughRange = Math.floor(Math.max(0, minutesLeft(a, time) - 10) / 6)
  const from = reachable(a.station, available, Math.min(remaining, roughRange)).distances
  return Object.entries(from).filter(([id, stops]) => stops > 0 && id in bounds &&
    id in home && stops + home[id] <= roughRange && id !== a.station)
    .sort(([a], [b]) => a.localeCompare(b, 'ja'))
}

const times = [0,5,15,30,60,60]
export function eligibleMissions(a: Adventure, save: Save, now: number, category?: string, special?: number) {
  const remaining = minutesLeft(a, now)
  const indoor = a.config.weather === 'rain' || nightInJapan(now)
  return [...localMissions, ...commonMissions, ...save.custom].filter(mission =>
    (!mission.station || mission.station === a.station) &&
    mission.difficulty <= a.config.difficulty && a.config.age >= mission.age &&
    a.config.walk >= mission.walk &&
    (remaining <= 5 ? mission.difficulty === 1 && mission.environment === 'covered' : remaining >= times[mission.difficulty]) &&
    (!indoor || mission.environment !== 'outdoor') &&
    (!mission.daylight || !nightInJapan(now)) &&
    (!category || mission.category === category) &&
    (special !== 2 || mission.environment === 'covered'))
}

export function chooseMission(a: Adventure, s: Save, now: number, sample: (length: number) => number,
  excluded: string[] = [], category?: string, special?: number): Mission {
  const available = eligibleMissions(a,s,now,category,special)
  const unseen = available.filter(m => !excluded.includes(m.id))
  const alreadyDone = new Set(a.journal.filter(entry => entry.kind === 'mission').map(entry => entry.key))
  const fresh = unseen.filter(m => !alreadyDone.has(m.id))
  const local = fresh.filter(m => m.station === a.station)
  const rain = a.config.weather === 'rain' ? fresh.filter(m => m.category === '雨の日ミッション') : []
  const options = local.length ? local : rain.length && sample(3) === 0 ? rain : fresh
  const valid = options.length ? options : unseen.length ? unseen : eligibleMissions(a,s,now).filter(m => !excluded.includes(m.id))
  return valid[sample(valid.length)] ?? { id:'family-break', title:'いっしょに一休み', category:'家族協力',
    text:'安全な場所で一休み。今日見つけてうれしかったものを一つずつ話そう。', environment:'covered',
    difficulty:1, age:3, walk:5 }
}

export const currentParty = (a: Adventure, s: Save) => a.config.party.filter(id => s.friends[id])
export const shoppingBalance = (a: Adventure | null, s: Save) =>
  (a?.config.currency ?? s.last?.currency) === 'dual' ? s.coins : s.tokens
export const shoppingUnit = (a: Adventure | null, s: Save) =>
  (a?.config.currency ?? s.last?.currency) === 'dual' ? 'G' : 'pt'

export function cashRoom(a: Adventure) {
  const values = walletTotals(a.ledger)
  return Math.max(0, a.config.budget - values.awarded - values.withdrawn)
}

export function cardUnavailable(id: string, a: Adventure | null, s: Save) {
  if (!a) return '冒険中に使えます。'
  const card = cardById[id]
  if (!card || !s.cards.includes(id)) return '手持ちにありません。'
  const fighting = a.battle?.status === 'fight' && !a.battle.paused
  if (card.phase === 'roll' && (a.returnMode || a.roll || a.path || a.event || fighting || a.goalDone)) return '次のサイコロの前に使えます。'
  if (card.phase === 'event' && (!a.event || a.event.missionDone || fighting)) return '到着イベント中に使えます。'
  if (card.effect === 'reroll' && (a.event?.claimed || (a.event?.rollouts ?? 0) >= 3)) return '未解決のイベントだけを再抽選できます。'
  if (card.phase === 'battle' && !fighting) return 'バトル中に使えます。'
  if (card.effect === 'train' && !currentParty(a,s).length) return 'なかまを同行させると使えます。'
  if (card.effect === 'turnback' && !a.journeys.at(-1)?.path.length) return '一度移動してから使えます。'
  if (card.effect === 'guard' && a.effects.guard >= 8) return 'おまもり効果が満タンです。'
  if (card.effect === 'gauge' && a.battle?.gauge === 6) return 'ゲージが満タンです。'
  if (card.effect === 'heal' && a.battle?.team === a.battle?.maxTeam) return '体力が満タンです。'
  if (card.effect === 'snack' && cashRoom(a) === 0) return '今日のご褒美予算に達しました。'
  return ''
}

export function friendEvolution(id: string, s: Save) {
  const owned = s.friends[id]
  const friend = friendById[id]
  if (!owned || !friend) return null
  const level = levelFor(owned.xp)
  const stage = level >= 30 ? 3 : level >= 10 ? 2 : 1
  const visited = (ids: string[]) => Object.keys(s.stamps).filter(station => ids.some(line => line in stations[station].lines)).length
  const coastal = ['江ノ島','鎌倉高校前','七里ヶ浜','片瀬江ノ島','稲村ヶ崎','湘南海岸公園'].filter(id => s.stamps[id]).length
  const options = [
    { name:'レインボードラゴン', condition:'全6属性のなかまを集める', done:new Set(Object.keys(s.friends).map(key=>friendById[key].attribute)).size === attributes.length },
    { name:'江ノ電ドラゴン', condition:'江ノ電の駅を5駅訪問', done:visited(['enoden']) >= 5 },
    { name:'ネイビーナイト', condition:'相鉄の冒険を3回記録', done:s.albums.filter(album=>album.adventure.journeys.some(j=>j.path.some(leg=>leg.line.startsWith('sotetsu-')))).length >= 3 },
    { name:'ブルードラゴン', condition:'地下鉄の駅を5駅訪問', done:visited(['blue','green']) >= 5 },
    { name:'マリンドラゴン', condition:'海辺の駅を3駅訪問', done:coastal >= 3 },
    { name:'バトルドラゴン', condition:'ボスに通算5勝', done:Object.values(s.bosses).reduce((a,b)=>a+b,0) >= 5 },
  ]
  const speciesBranches:Record<string,number[]> = {
    f5:[1,3,4,5,0], f15:[2], f23:[4,1,3], f30:[0,5],
  }
  const branches = (speciesBranches[id] ?? []).map(index=>options[index])
  const branch = stage === 3 ? branches.find(option=>option.done) : undefined
  return {
    level, stage, branch, options:branches, name:branch?.name ?? friend.forms[stage-1],
    attack:friend.attack + Math.floor(level / 5), defense:friend.defense + Math.floor(level / 7),
    luck:friend.luck + Math.floor(owned.bond / 20),
  }
}

const milestones = [
  ['駅','はじめの一歩','駅制覇',[1,5,10,25,50,100,200,350]],
  ['ミッション','はじめての探検','ミッション達成',[1,5,10,25,50,100,200,500]],
  ['カード','切符あつめ','種類のカード',[1,5,10,20,30,40,50,56]],
  ['なかま','はじまりの相棒','体のなかま',[1,3,6,10,15,20,25,30]],
  ['ボス','はじめての勝利','回ボスに勝利',[1,3,5,10,20,30,50,100]],
  ['お宝','お宝ハンター','種類のお宝',[1,5,10,15,25,35,45,52]],
  ['アルバム','家族の絆','冊のアルバム',[1,3,5,10,20,30,50,100]],
] as const

export function achievements(s: Save) {
  const trips = s.adventure ? [...s.albums.map(a => a.adventure), s.adventure] : s.albums.map(a => a.adventure)
  const counts = [Object.keys(s.stamps).length, trips.reduce((sum, a) => sum + a.journal.filter(entry=>entry.kind==='mission').length,0),
    s.cardDex.length, Object.keys(s.friends).length, Object.values(s.bosses).reduce((a,b)=>a+b,0),
    Object.keys(s.treasure).length, s.albums.length]
  return [
    ...milestones.flatMap(([, title, unit, thresholds], index) => thresholds.map((goal, nth) => ({
      id:`a${index}-${nth}`, title:nth === 0 ? title : `${goal}${unit}`, progress:counts[index], goal,
    }))),
    ...lines.map(line => ({ id:`route-${line.id}`, title:`${line.name}マスター`,
      progress:line.stationIds.filter(id => s.stamps[id]).length, goal:line.stationIds.length })),
  ]
}

export function journeySummary(a: Adventure) {
  return {
    stops:a.journeys.reduce((sum, journey) => sum + hopCount(journey.path),0),
    routes:[...new Set(a.journeys.flatMap(journey => journey.path.map(leg => leg.line)))].filter(id => id !== 'walk'),
    visited:[...new Set([a.config.start, ...a.journal.filter(j => j.kind === 'station').map(j => j.station)])],
  }
}

export function drawOdds(drawCount: number) {
  return (drawCount + 1) % 10 === 0 ? [0,78,18,4] : [70,23,6,1]
}

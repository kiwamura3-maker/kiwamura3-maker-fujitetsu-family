import { z } from 'zod'
import { ALL_LINES, SOTETSU_LINES, hopCount, lineById, reachable, stations, validPath } from './data/rail'
import { START_CARDS, bossById, cardById, familyDefaults, friendById, properties, treasureById, vehicles } from './data/catalog'

export const SAVE_VERSION = 2
export const HAND_LIMIT = 10
export const MAX_WALLET = 100_000
export const MAX_BACKUP_BYTES = 64 * 1024 * 1024
const counter = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)
const small = z.number().int().min(0).max(MAX_WALLET)
const timestamp = z.number().int().min(0).max(8_640_000_000_000_000)
const id = z.string().min(1).max(80)
const station = id.refine(key => Object.hasOwn(stations, key), '不明な駅')
const line = id.refine(key => Object.hasOwn(lineById, key), '不明な路線')
const keyOf = (catalog: object) => id.refine(key => Object.hasOwn(catalog, key))
const picture = z.string().max(1_400_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/)

export const modeLabels = {
  free: '自由冒険', destination: '目的地', random: 'ランダム目的地', chain: '連続ゴール', home: '帰宅',
} as const
export const currencyLabels = {
  cash: '円で遊ぶ', savings: '円と貯金', dual: '円とゲーム通貨 G',
} as const
export const reasons = ['乗り過ごし','運休','遅延','乗換の変更','休けい・体調','帰宅時刻','現在地訂正'] as const

export const configSchema = z.object({
  label: z.string().trim().min(1).max(40),
  start: station, home: station,
  lines: z.array(line).min(1).max(ALL_LINES.length),
  mode: z.enum(['free','destination','random','chain','home']),
  target: station.nullable(),
  minutes: z.number().int().min(15).max(720),
  homeTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).or(z.literal('')),
  radius: z.number().int().min(1).max(150),
  maxMoves: z.number().int().min(1).max(250),
  budget: small,
  currency: z.enum(['cash','savings','dual']),
  difficulty: z.number().int().min(1).max(5),
  age: z.union([z.literal(3), z.literal(6), z.literal(10)]),
  walk: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)]),
  weather: z.enum(['any','sun','rain']),
  party: z.array(keyOf(friendById)).max(3),
  gps: z.boolean(), sounds: z.boolean(),
  board: z.enum(['fixed','random','mystery']),
}).superRefine((config, ctx) => {
  if (new Set(config.lines).size !== config.lines.length || new Set(config.party).size !== config.party.length) {
    ctx.addIssue({ code:'custom', message:'路線やなかまが重複しています。' })
  }
  const connected = reachable(config.start, config.lines, config.radius).distances
  if (!config.lines.some(route => route in stations[config.start].lines)) {
    ctx.addIssue({ code:'custom', message:'出発駅を選んだ路線の中から設定してください。' })
  }
  if (!(config.home in reachable(config.start, config.lines).distances)) {
    ctx.addIssue({ code:'custom', message:'帰宅駅に接続する路線を選んでください。' })
  }
  if (config.mode === 'destination' && (!config.target || config.target === config.start ||
    connected[config.target] === undefined || connected[config.target] > config.maxMoves)) {
    ctx.addIssue({ code:'custom', message:'移動範囲内で出発駅と異なる目的地を選んでください。' })
  }
})

export type Config = z.infer<typeof configSchema>
export const sotetsuPreset: Config = {
  label:'相鉄線の冒険', start:'湘南台', home:'湘南台', lines:SOTETSU_LINES,
  mode:'free', target:null, minutes:180, homeTime:'', radius:15, maxMoves:30, budget:1500,
  currency:'dual', difficulty:1, age:3, walk:5, weather:'any', party:['f1'], gps:false, sounds:true, board:'random',
}
export const builtInPresets: Config[] = [
  sotetsuPreset,
  { ...sotetsuPreset, label:'江ノ電の冒険', start:'藤沢', home:'藤沢', lines:['enoden'] },
  { ...sotetsuPreset, label:'小田急線の冒険', start:'藤沢', home:'藤沢', lines:['odakyu-enoshima','odakyu-odawara','odakyu-tama'] },
  { ...sotetsuPreset, label:'JR東海道線の冒険', start:'藤沢', home:'藤沢', lines:['jr-tokaido'] },
  { ...sotetsuPreset, label:'地下鉄の冒険', start:'湘南台', home:'湘南台', lines:['blue','green'] },
  { ...sotetsuPreset, label:'全路線自由冒険', start:'藤沢', home:'藤沢', lines:ALL_LINES },
]

const receipt = z.object({
  id, at:timestamp,
  kind:z.enum(['award','spend','refund','penalty','deposit','withdraw']),
  amount:small,
  note:z.string().trim().min(1).max(160),
  ref:id.optional(),
})
export type Receipt = z.infer<typeof receipt>

export function walletTotals(ledger: Receipt[]) {
  let awarded = 0, spent = 0, balance = 0, withdrawn = 0, deposited = 0, forfeited = 0
  for (const entry of ledger) {
    switch (entry.kind) {
      case 'award': awarded += entry.amount; balance += entry.amount; break
      case 'spend': spent += entry.amount; balance -= entry.amount; break
      case 'refund': spent -= entry.amount; balance += entry.amount; break
      case 'penalty': forfeited += entry.amount; balance -= entry.amount; break
      case 'deposit': deposited += entry.amount; balance -= entry.amount; break
      case 'withdraw': withdrawn += entry.amount; balance += entry.amount; break
    }
  }
  return { awarded, spent, balance, withdrawn, deposited, forfeited }
}

function validLedger(ledger: Receipt[], budget: number, currency: Config['currency']) {
  const seen = new Set<string>()
  const spends = new Map<string, number>()
  let balance = 0, earned = 0
  for (const item of ledger) {
    if (seen.has(item.id) || item.amount === 0) return false
    seen.add(item.id)
    switch (item.kind) {
      case 'withdraw':
        if (currency !== 'savings') return false
        earned += item.amount
        balance += item.amount
        break
      case 'award':
        earned += item.amount
        balance += item.amount
        break
      case 'spend':
        spends.set(item.id, item.amount)
        balance -= item.amount
        break
      case 'refund': {
        const referenced = item.ref ? spends.get(item.ref) ?? 0 : 0
        if (item.amount > referenced) return false
        spends.set(item.ref!, referenced - item.amount)
        balance += item.amount
        break
      }
      case 'deposit':
        if (currency !== 'savings') return false
        balance -= item.amount
        break
      case 'penalty': balance -= item.amount; break
    }
    if (balance < 0 || earned > budget) return false
  }
  return true
}

export const tileLabels = {
  plus:'プラス駅', minus:'マイナス駅', card:'カード駅', quest:'冒険駅',
  shop:'ショップ駅', friend:'なかま駅', snack:'ごほうび駅', mystery:'ミステリー駅', goal:'目的地駅',
} as const
export type Tile = keyof typeof tileLabels
export const eventLabels = {
  quest:'リアル冒険', lucky:'ラッキー！', card:'カード発見', snack:'ごほうび', mishap:'ハプニング',
  rare:'きせきの発見', friend:'なかまとの出会い', local:'ご当地探検', seasonal:'季節のたより', boss:'ボス登場',
} as const
export type EventType = keyof typeof eventLabels
const eventType = z.enum(['quest','lucky','card','snack','mishap','rare','friend','local','seasonal','boss'])
export const journalLabels = {
  station:'駅スタンプ', roll:'サイコロ', event:'イベント', mission:'ミッション', card:'カード',
  friend:'なかま', boss:'ボス', treasure:'お宝', goal:'ゴール', home:'帰宅', note:'記録',
} as const
const journalEntry = z.object({
  at:timestamp,
  station,
  kind:z.enum(['station','roll','event','mission','card','friend','boss','treasure','goal','home','note']),
  text:z.string().min(1).max(240),
  key:id.optional(),
})
export type JournalKind = z.infer<typeof journalEntry>['kind']
const photo = z.object({ id, station, src:picture })
const mission = z.object({
  id, title:z.string().min(1).max(50), text:z.string().min(1).max(220), category:z.string().min(1).max(25),
  difficulty:z.number().int().min(1).max(5),
  age:z.union([z.literal(3), z.literal(6), z.literal(10)]),
  walk:z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30)]),
  environment:z.enum(['covered','outdoor','either']),
  daylight:z.boolean().optional(), station:station.optional(),
})
const leg = z.object({ from:station, to:station, line:line.or(z.literal('walk')) })
const legList = z.array(leg).max(450)
const journey = z.object({
  at:timestamp, from:station, to:station, path:legList,
}).refine(val => validPath(val.path, val.from) && (val.path.at(-1)?.to ?? val.from) === val.to)
const battleSchema = z.object({
  id:keyOf(bossById), hp:small, team:small, maxTeam:small, shield:small,
  gauge:z.number().int().min(0).max(6),
  used:z.array(z.number().int().min(0).max(3)).max(4),
  missionDone:z.boolean(), mission,
  paused:z.boolean(),
  status:z.enum(['fight','won','lost']),
})
const adventureSchema = z.object({
  id, config:configSchema, began:timestamp,
  homeDue:timestamp.nullable(),
  station, returnMode:z.boolean(), returned:z.boolean(), relaxed:z.boolean(),
  moved:counter, turn:counter, goals:counter,
  goal:station.nullable(), goalDistance:small, goalDone:z.boolean(),
  seed:z.number().int().min(0).max(0xffffffff),
  season:z.number().int().min(0).max(3),
  festival:z.number().int().min(0).max(6),
  roll:z.object({
    dice:z.array(z.number().int().min(1).max(6)).min(1).max(3),
    total:z.number().int().min(1).max(18), turnback:z.boolean(), transfer:z.boolean(),
  }).nullable(),
  path:legList.nullable(), reroute:z.boolean(),
  event:z.object({
    type:eventType, mission, seen:z.array(id).max(200),
    claimed:z.boolean(), missionDone:z.boolean(), rollouts:small,
    reward:small, pick:counter,
  }).nullable(),
  battle:battleSchema.nullable(), battleTurn:z.number().int().min(-1),
  effects:z.object({
    dice:z.number().int().min(1).max(3), fixed:z.number().int().min(0).max(6), extra:z.number().int().min(0).max(12),
    guard:z.number().int().min(0).max(8), multiplier:z.number().int().min(1).max(3),
    nuisance:z.number().int().min(0).max(5),
    turnback:z.boolean(), transfer:z.boolean(),
  }),
  ledger:z.array(receipt).max(10_000),
  journal:z.array(journalEntry).max(20_000),
  journeys:z.array(journey).max(500),
  photos:z.array(photo).max(12),
  note:z.string().max(1800),
}).refine(a => validLedger(a.ledger, a.config.budget, a.config.currency)
  && (!a.path || a.path.length > 0 && validPath(a.path, a.station, a.relaxed || a.returnMode ? ALL_LINES : a.config.lines))
  && a.moved === a.journeys.reduce((sum, trip) => sum + hopCount(trip.path), 0), '冒険の記録に矛盾があります。')

const albumSchema = z.object({ adventure:adventureSchema, ended:timestamp })
const friendLog = z.object({
  xp:z.number().int().min(0).max(4 * 49 ** 2),
  bond:z.number().int().min(0).max(100), joined:timestamp, station, trips:z.array(id).max(1000),
})
const profileSchema = z.object({
  members:z.array(z.object({ name:z.string().trim().min(1).max(24), image:picture.optional() })).length(4),
  kana:z.boolean(), reduced:z.boolean(), volume:z.number().min(0).max(1),
  gpsRadius:z.number().int().min(50).max(1000), pin:z.string().regex(/^[0-9a-f]{64}$/).nullable(),
})
export const saveSchema = z.object({
  version:z.literal(SAVE_VERSION), revision:counter,
  profile:profileSchema,
  presets:z.array(configSchema).max(30),
  last:configSchema.nullable(),
  adventure:adventureSchema.nullable(),
  albums:z.array(albumSchema).max(1000),
  custom:z.array(mission).max(200),
  cards:z.array(keyOf(cardById)).max(HAND_LIMIT),
  cardDex:z.array(keyOf(cardById)).max(Object.keys(cardById).length),
  friends:z.record(z.string(),friendLog),
  treasure:z.record(z.string(),counter),
  bosses:z.record(z.string(),counter),
  properties:z.record(z.string(),z.number().int().min(1).max(5)),
  vehicles:z.array(keyOf(Object.fromEntries(vehicles.map(v => [v.id,v])))).max(vehicles.length),
  stamps:z.record(z.string(),z.object({ first:timestamp, last:timestamp, count:counter })),
  completedLines:z.array(line).max(ALL_LINES.length),
  badges:z.array(id).max(250),
  chests:z.tuple([counter,counter,counter,counter]),
  tickets:counter, cardDraws:counter, friendDraws:counter,
  tokens:counter, coins:counter, savings:counter, xp:counter,
}).superRefine((save, ctx) => {
  const dictionaries = [
    [save.friends, friendById], [save.treasure, treasureById], [save.bosses,bossById],
    [save.properties,Object.fromEntries(properties.map(item => [item.id,item]))], [save.stamps,stations],
  ] as const
  const hasBadKey = dictionaries.some(([records, permitted]) => Object.keys(records).some(key => !Object.hasOwn(permitted,key)))
  const stampDates = Object.values(save.stamps).every(entry => entry.last >= entry.first && entry.count > 0)
  const distinct = [save.cardDex, save.completedLines, save.custom.map(item => item.id),
    save.albums.map(item => item.adventure.id), save.vehicles, save.badges].every(list => new Set(list).size === list.length)
  const savingsBalance = [...save.albums.map(item => item.adventure), ...(save.adventure ? [save.adventure] : [])]
    .reduce((balance, adventure) => {
      const amounts = walletTotals(adventure.ledger)
      return balance + amounts.deposited - amounts.withdrawn
    }, 0)
  if (hasBadKey || !stampDates || !distinct || savingsBalance !== save.savings ||
      save.albums.some(album => album.ended < album.adventure.began || album.adventure.id === save.adventure?.id)) {
    ctx.addIssue({ code:'custom', message:'保存データ内の台帳や図鑑の参照に不整合があります。' })
  }
})

export type Save = z.infer<typeof saveSchema>
export type Adventure = z.infer<typeof adventureSchema>
export type Album = z.infer<typeof albumSchema>
export type Photo = z.infer<typeof photo>
export type Profile = z.infer<typeof profileSchema>
export type StoredMission = z.infer<typeof mission>

export function newSave(): Save {
  return {
    version:2, revision:0,
    profile:{ members:familyDefaults.map(({name}) => ({name})), kana:true, reduced:false, volume:0.45, gpsRadius:200, pin:null },
    presets:[], last:null, adventure:null, albums:[], custom:[],
    cards:[...START_CARDS], cardDex:[...START_CARDS], friends:{f1:{xp:0,bond:0,joined:Date.now(),station:'藤沢',trips:[]}},
    treasure:{}, bosses:{}, properties:{}, vehicles:[], stamps:{}, completedLines:[], badges:[],
    chests:[0,0,0,0], tickets:0, cardDraws:0, friendDraws:0, tokens:0, coins:120, savings:0, xp:0,
  }
}

export function parseSave(raw: unknown): Save {
  let candidate = raw
  if (raw && typeof raw === 'object' && 'version' in raw && raw.version === 1) {
    const old = raw as Record<string, unknown>
    const seed = newSave()
    const oldProfile = old.profile && typeof old.profile === 'object' ? old.profile : {}
    candidate = { ...old, version:2, vehicles: old.vehicles ?? [], badges:old.badges ?? [],
      profile:{ ...seed.profile, ...oldProfile } }
  }
  const parsed = saveSchema.safeParse(candidate)
  if (!parsed.success) throw new Error('このバックアップを読み込めません。形式・保存バージョン・予算と残高を確認してください。')
  return parsed.data
}

export function japanDay(time: number) {
  return new Date(time + 9 * 3_600_000).toISOString().slice(0,10)
}

export function cutoffFor(config: Config, now: number) {
  const end = now + config.minutes * 60_000
  if (!config.homeTime) return end
  const specified = Date.parse(`${japanDay(now)}T${config.homeTime}:00+09:00`)
  return Math.min(end, specified <= now ? specified + 86_400_000 : specified)
}

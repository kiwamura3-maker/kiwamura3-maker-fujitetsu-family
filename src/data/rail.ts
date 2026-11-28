import { jrRoutes } from './routes-jr'
import { eastRoutes } from './routes-east'
import { westRoutes } from './routes-west'
import { sotetsuRoutes } from './routes-sotetsu'
import { stationLocations } from './coordinates'

export type Coordinates = readonly [latitude: number, longitude: number]
export type RailSource = {
  id: string
  name: string
  color: string
  source: string
  sections: { stops: { name: string; kana: string; code?: string; key?: string }[] }[]
}
export type Station = { id: string; name: string; kana: string; lines: Record<string, string | undefined>; coordinates?: Coordinates; locations?: readonly Coordinates[] }
export type Leg = { from: string; to: string; line: string }
export const WALK = 'walk'

const sources: RailSource[] = [...sotetsuRoutes, ...westRoutes, ...jrRoutes, ...eastRoutes]
export const stations: Record<string, Station> = Object.create(null)
export const network: Record<string, Leg[]> = Object.create(null)

function connection(from: string, to: string, line: string) {
  for (const [a, b] of [[from, to], [to, from]]) {
    if (!network[a].some(leg => leg.to === b && leg.line === line)) network[a].push({ from: a, to: b, line })
  }
}

export const lines = sources.map(route => {
  const sections = route.sections.map(section => {
    const ids = section.stops.map(stop => {
      const id = stop.key ?? stop.name
      stations[id] ??= { id, name: stop.name, kana: stop.kana, lines: {}, coordinates: stationLocations[id]?.[0], locations: stationLocations[id] }
      stations[id].lines[route.id] = stop.code
      network[id] ??= []
      return id
    })
    ids.slice(1).forEach((id, i) => connection(ids[i], id, route.id))
    return ids
  })
  return { ...route, sections, stationIds: [...new Set(sections.flat())] }
})

export const lineById: Record<string, typeof lines[number]> = Object.fromEntries(lines.map(line => [line.id, line]))
export const stationList = Object.values(stations).sort((a, b) => a.kana.localeCompare(b.kana, 'ja'))
export const ALL_LINES = lines.map(line => line.id)
export const SOTETSU_LINES = sotetsuRoutes.map(line => line.id)

// Nearby separately named stations are linked only where a recognized walking transfer exists.
export const walkingTransfers = [
  ['江ノ島', '湘南江の島'], ['江ノ島', '片瀬江ノ島'], ['湘南江の島', '片瀬江ノ島'],
  ['ゆめが丘', '下飯田'], ['馬車道', '桜木町'], ['京急川崎', '川崎'], ['京急鶴見', '鶴見'],
  ['京急東神奈川', '東神奈川'], ['逗子・葉山', '逗子'], ['京急久里浜', '久里浜'],
  ['新綱島', '綱島'],
].filter(([a, b]) => a !== b && stations[a] && stations[b])
for (const [a, b] of walkingTransfers) connection(a, b, WALK)

export function lineName(id: string) {
  return id === WALK ? '駅間徒歩でのりかえ' : lineById[id]?.name ?? id
}

export function stationName(id: string) {
  return stations[id]?.name ?? id
}

export const stationFeatures: Record<string, string> = {
  湘南台: '相鉄・小田急・市営地下鉄の3路線が集まる駅。',
  ゆめが丘: '市営地下鉄の下飯田駅と徒歩で乗り換えられる。',
  二俣川: '相鉄本線といずみ野線の分岐駅。',
  西谷: '相鉄本線と新横浜線の分岐駅。',
  新横浜: '新幹線や複数の鉄道路線が集まる駅。',
  藤沢: 'JR・小田急・江ノ電の駅。小田急では列車の行先を確認しよう。',
  大船: 'JRの乗換駅。湘南モノレールの始発駅でもある。',
  江ノ島: '海辺の町にある江ノ電の駅。湘南モノレールの駅が近くにある。',
  鎌倉: 'JR横須賀線と江ノ電の駅。まちに歴史の手がかりがいっぱい。',
  横浜: 'たくさんの会社の鉄道が集まる大きな駅。',
  小田原: '東海道線、小田急線、箱根登山電車、大雄山線などが集まる駅。',
  箱根湯本: '箱根登山電車ではこの駅で列車の乗り換えが必要なことがある。',
}

function canUse(leg: Leg, enabled: Set<string>) {
  return leg.line === WALK
    ? Object.keys(stations[leg.from].lines).some(line => enabled.has(line)) &&
      Object.keys(stations[leg.to].lines).some(line => enabled.has(line))
    : enabled.has(leg.line)
}

export const hopCount = (path: Leg[]) => path.filter(leg => leg.line !== WALK).length
export const transferCount = (path: Leg[]) =>
  path.filter((leg, i) => i > 0 && leg.line !== path[i - 1].line).length

export function reachable(start: string, routeIds: string[], limit = Infinity) {
  const routes = new Set(routeIds)
  const distances: Record<string, number> = Object.create(null)
  const paths: Record<string, Leg[]> = Object.create(null)
  if (!stations[start]) return { distances, paths }
  distances[start] = 0
  paths[start] = []
  const queue = [start]
  while (queue.length) {
    const at = queue.shift()!
    for (const leg of network[at]) {
      if (!canUse(leg, routes)) continue
      const distance = distances[at] + Number(leg.line !== WALK)
      if (distance > limit || distance >= (distances[leg.to] ?? Infinity)) continue
      distances[leg.to] = distance
      paths[leg.to] = [...paths[at], leg]
      if (leg.line === WALK) queue.unshift(leg.to)
      else queue.push(leg.to)
    }
  }
  return { distances, paths }
}

export type Destination = { station: string; path: Leg[]; stops: number; shortened: boolean }

export function destinationOptions(from: string, moves: number, routeIds: string[], start: string, radius: number) {
  if (!moves || !stations[from]) return []
  const routes = new Set(routeIds)
  const within = reachable(start, routeIds, radius).distances
  type Candidate = { at: string; path: Leg[]; stops: number; seen: Set<string>; direction: string }
  const queue: Candidate[] = [{ at: from, path: [], stops: 0, seen: new Set([from]), direction: '' }]
  const memo = new Map<string, number>()
  const results = new Map<string, Destination>()
  for (let i = 0; i < queue.length; i++) {
    const current = queue[i]
    const candidates = current.stops < moves ? network[current.at].filter(leg =>
      !current.seen.has(leg.to) && within[leg.to] !== undefined && canUse(leg, routes)) : []
    if (current.stops && (!candidates.length || current.stops === moves)) {
      const option = { station: current.at, path: current.path, stops: current.stops, shortened: current.stops < moves }
      const first = current.path[0]
      const routeKey = JSON.stringify([option.station,first.to,first.line])
      const prior = results.get(routeKey)
      if (!prior || prior.stops < option.stops ||
          (prior.stops === option.stops && transferCount(option.path) < transferCount(prior.path))) results.set(routeKey, option)
    }
    for (const leg of candidates) {
      const stops = current.stops + Number(leg.line !== WALK)
      const direction = current.direction || JSON.stringify([leg.to,leg.line])
      const key = JSON.stringify([direction, current.at, leg.to, leg.line, stops])
      const path = [...current.path, leg]
      const changes = transferCount(path)
      if ((memo.get(key) ?? Infinity) <= changes) continue
      memo.set(key, changes)
      queue.push({ at: leg.to, path, stops, direction, seen: new Set([...current.seen, leg.to]) })
    }
  }
  return [...results.values()].sort((a, b) => b.stops - a.stops ||
    transferCount(a.path) - transferCount(b.path) || stations[a.station].kana.localeCompare(stations[b.station].kana, 'ja'))
}

export function validPath(path: Leg[], start: string, routeIds: string[] = ALL_LINES) {
  const routes = new Set(routeIds)
  let at = start
  for (const leg of path) {
    if (leg.from !== at || !network[at]?.some(edge => edge.to === leg.to && edge.line === leg.line) || !canUse(leg, routes)) return false
    at = leg.to
  }
  return true
}

export function metres(a: Coordinates, b: Coordinates) {
  const rad = Math.PI / 180
  const t = Math.sin((b[0] - a[0]) * rad / 2) ** 2 +
    Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2
  return 12_742_000 * Math.atan2(Math.sqrt(t), Math.sqrt(Math.max(0, 1 - t)))
}

export function routeDistance(path: Leg[]) {
  const legs = path.filter(leg => leg.line !== WALK)
  let distance = 0
  for (const leg of legs) {
    const a = stations[leg.from].coordinates
    const b = stations[leg.to].coordinates
    if (!a || !b) return null
    distance += metres(a, b)
  }
  return distance
}

export function nearestStations(coordinates: Coordinates, radius: number, enabled: string[]) {
  return stationList.flatMap(station => {
    if (!station.coordinates || !enabled.some(line => line in station.lines)) return []
    const distance = Math.min(...(station.locations ?? [station.coordinates]).map(point => metres(coordinates, point)))
    return distance <= radius ? [{ station, distance }] : []
  }).sort((a, b) => a.distance - b.distance).slice(0, 5)
}

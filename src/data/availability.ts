import { cards, friends } from './catalog'
import { stations } from './rail'

type Condition = { station?:string; lines?:string[]; season?:number; rain?:boolean }
type Context = { station:string; season:number; weather:string }
const coast = ['enoden','shonan-monorail']

export function japanSeason(now:number) {
  const month = new Date(now+9*3_600_000).getUTCMonth()+1
  return month>=3&&month<=5?0:month>=6&&month<=8?1:month>=9&&month<=11?2:3
}

const cardConditions:Record<string,Condition> = {
  c54:{lines:coast}, c55:{season:0},
}
const friendConditions:Record<string,Condition> = {
  f7:{lines:coast}, f9:{station:'横浜'}, f13:{rain:true}, f14:{season:3},
  f15:{lines:['sotetsu-main','sotetsu-izumino','sotetsu-shinyokohama']}, f16:{season:0},
  f19:{lines:coast}, f20:{lines:['hakone-tozan','hakone-cable']}, f22:{station:'ゆめが丘'},
  f23:{lines:coast}, f24:{season:2},
}

const intersects = (ids:string[], station:string) => ids.some(id=>id in (stations[station]?.lines??{}))
function allowed(condition:Condition|undefined, context:Context) {
  return !condition || ((!condition.station || context.station===condition.station) &&
    (!condition.lines || intersects(condition.lines,context.station)) &&
    (condition.season===undefined || context.season===condition.season) &&
    (!condition.rain || context.weather==='rain'))
}

export function availableCards(context:Context, rarity?:number) {
  return cards.filter(item=>(rarity===undefined||item.rarity===rarity)&&allowed(cardConditions[item.id],context))
}

export function availableFriends(context:Context, rarity?:number) {
  return friends.filter(item=>(rarity===undefined||item.rarity===rarity)&&allowed(friendConditions[item.id],context))
}

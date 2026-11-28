import type { EventType } from '../state'

export const cashRewards = {
  newStation:50,
  mission:[0,50,100,150,200,250],
  localMission:200,
  goal:{base:300,distanceStep:10,distanceMax:150,exact:50},
  boss:{base:300,perDifficulty:50},
  chest:[0,30,80,150],
  finishHome:50,
}

type EventRule = { weight:number; amount?:number; step?:number; variants?:number }
export const eventRules: Record<EventType,EventRule> = {
  quest:{weight:25},
  lucky:{weight:20,amount:200,step:50,variants:3},
  card:{weight:18},
  snack:{weight:15,amount:100,step:50,variants:3},
  mishap:{weight:15,amount:50},
  rare:{weight:2,amount:500,step:100,variants:6},
  friend:{weight:2},
  local:{weight:1,amount:50},
  seasonal:{weight:1,amount:80},
  boss:{weight:1},
}

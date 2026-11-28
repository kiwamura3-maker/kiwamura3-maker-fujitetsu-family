import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cards, bosses, friends, treasures, trainingItems } from '../src/data/catalog'
import { commonMissions, localMissions } from '../src/data/missions'
import { applyAction, type Action } from '../src/game'
import { achievements, cardUnavailable, drawOdds, eligibleMissions, friendEvolution } from '../src/rules'
import { newSave, parseSave, sotetsuPreset, walletTotals, type Config, type Save } from '../src/state'

const noon=Date.parse('2026-11-28T03:00:00Z')
function game(options:Partial<Config>={}) {
  let state=newSave()
  const run=(action:Action,rng=.01)=>{
    state=applyAction(state,action,{now:noon,random:()=>rng}).save
    parseSave(state)
    return state
  }
  run({type:'start',config:{...sotetsuPreset,...options}})
  return {get s(){return state},get a(){return state.adventure!},run}
}
function checkIn(g:ReturnType<typeof game>,rng=.01) {
  g.run({type:'roll'},rng)
  g.run({type:'chooseRoute',option:0})
  g.run({type:'checkin'})
}

test('相鉄 E2E ゲーム処理：出発 → 到着 → ミッション → 予算 → カード → 帰宅 → アルバム',()=>{
  const g=game()
  checkIn(g)
  assert.equal(g.a.station,'ゆめが丘')
  assert(g.s.stamps['ゆめが丘'])
  assert.throws(()=>g.run({type:'checkin'}),/チェックイン/)
  g.run({type:'resolveEvent'})
  assert.throws(()=>g.run({type:'resolveEvent'}),/解決済み/)
  g.run({type:'changeMission'})
  g.run({type:'completeMission'})
  assert.throws(()=>g.run({type:'completeMission'}),/達成済み/)
  assert(walletTotals(g.a.ledger).balance>=100)
  g.run({type:'money',kind:'spend',amount:20,note:'ごほうびのおやつ'})
  const pay=g.a.ledger.at(-1)!
  g.run({type:'money',kind:'refund',amount:5,ref:pay.id})
  assert.equal(walletTotals(g.a.ledger).spent,15)
  g.run({type:'closeEvent'})
  g.run({type:'useCard',id:'c1'})
  g.run({type:'roll'},.2)
  assert.deepEqual(g.a.roll!.dice,[2,2])
  assert(!g.s.cards.includes('c1'))
  assert(g.s.cardDex.includes('c1'))
  g.run({type:'chooseRoute',option:0})
  g.run({type:'checkin'})
  g.run({type:'return'})
  assert(g.a.returnMode)
  assert.throws(()=>g.run({type:'roll'}))
  g.run({type:'home',suggested:true})
  assert.equal(g.a.station,'湘南台')
  assert(g.a.returned)
  assert.throws(()=>g.run({type:'home'}),/記録済み/)
  g.run({type:'finish',note:'たのしかった！'})
  assert.equal(g.s.adventure,null)
  assert.equal(g.s.albums.length,1)
  assert.equal(g.s.albums[0].adventure.note,'たのしかった！')
  assert(g.s.albums[0].adventure.journeys.length>=2)
})

test('予算を円とGに分け、上限・不足・マイナス・訂正を検証',()=>{
  const g=game({budget:55})
  checkIn(g)
  g.run({type:'completeMission'})
  assert.equal(walletTotals(g.a.ledger).awarded,55)
  assert(g.s.coins>120)
  g.run({type:'money',kind:'spend',amount:55,note:'記念品'})
  assert.equal(walletTotals(g.a.ledger).balance,0)
  assert.throws(()=>g.run({type:'money',kind:'spend',amount:1,note:'不足'}),/残高/)
  assert.throws(()=>g.run({type:'money',kind:'spend',amount:-100,note:'負数'}),/整数/)
  assert.throws(()=>g.run({type:'money',kind:'refund',amount:56,ref:g.a.ledger.at(-1)!.id}),/金額/)
  g.run({type:'closeEvent'})
  g.run({type:'startBoss',id:'b1'})
  g.run({type:'battle',move:0})
  g.run({type:'battle',move:'mission'})
  assert.equal(g.a.battle!.status,'won')
  assert.equal(walletTotals(g.a.ledger).spent,55)
  assert.equal(walletTotals(g.a.ledger).awarded,55)
  assert.equal(walletTotals(g.a.ledger).balance,0)
})

test('ハプニングは未使用額からだけ差し引き、ガードで回避できる',()=>{
  for (const guard of [false,true]) {
    const g=game()
    checkIn(g)
    g.run({type:'money',kind:'spend',amount:48,note:'おやつ'})
    if (guard) g.run({type:'useCard',id:'c3'})
    g.a.event!.type='mishap'
    g.a.event!.reward=50
    g.run({type:'resolveEvent'})
    assert.equal(walletTotals(g.a.ledger).spent,48)
    assert.equal(walletTotals(g.a.ledger).balance,guard?2:0)
    assert.equal(g.a.effects.nuisance,guard?0:2)
  }
})

test('貯金は次回に持ち越し、引き出しは今日の上限を再度確認',()=>{
  const g=game({currency:'savings',budget:150})
  checkIn(g)
  g.run({type:'completeMission'})
  g.run({type:'money',kind:'deposit',amount:50})
  assert.equal(g.s.savings,50)
  assert.equal(g.s.coins,120)
  g.run({type:'finish',note:''})
  g.run({type:'start',config:{...sotetsuPreset,currency:'savings',budget:30}})
  assert.throws(()=>g.run({type:'money',kind:'withdraw',amount:31}),/貯金/)
  g.run({type:'money',kind:'withdraw',amount:30})
  assert.equal(g.s.savings,20)
  assert.equal(walletTotals(g.a.ledger).balance,30)
  checkIn(g,.21)
  assert.equal(walletTotals(g.a.ledger).awarded,0)
})

test('56種類すべてのカードに、許可場面で消費と実際の効果がある',()=>{
  for (const card of cards) {
    const g=game()
    if(card.phase==='event'||card.effect==='turnback') checkIn(g)
    if(card.effect==='turnback') g.run({type:'closeEvent'})
    if(card.phase==='battle') {
      g.run({type:'startBoss',id:'b1'})
      if(card.effect==='heal') g.run({type:'battle',move:'dice'})
    }
    g.s.cards=[card.id]
    if(!g.s.cardDex.includes(card.id)) g.s.cardDex.push(card.id)
    assert.equal(cardUnavailable(card.id,g.a,g.s),'',card.name)
    const before=structuredClone(g.s)
    g.run({type:'useCard',id:card.id,face:4})
    assert(!g.s.cards.includes(card.id),card.name)
    assert(g.s.cardDex.includes(card.id),card.name)
    const changed = {
      dice:()=>g.a.effects.dice===card.power,
      fixed:()=>g.a.effects.fixed===(card.power||4),
      boost:()=>g.a.effects.extra===card.power,
      transfer:()=>g.a.effects.transfer&&g.a.effects.extra===card.power,
      turnback:()=>g.a.effects.turnback,
      guard:()=>g.a.effects.guard===card.power,
      double:()=>g.a.effects.multiplier===card.power,
      reroll:()=>g.a.event?.rollouts===1&&g.a.event.type!==before.adventure!.event!.type,
      mission:()=>g.a.event!.mission.id!==before.adventure!.event!.mission.id,
      coins:()=>g.s.coins-before.coins===card.power,
      keys:()=>g.s.tickets-before.tickets===card.power,
      attack:()=>g.a.battle!.hp===before.adventure!.battle!.hp-card.power,
      defend:()=>g.a.battle!.shield===card.power,
      heal:()=>g.a.battle!.team>before.adventure!.battle!.team,
      train:()=>g.s.friends.f1.xp-before.friends.f1.xp===card.power,
      chest:()=>g.s.chests[card.power]===1,
      gauge:()=>g.a.battle!.gauge===card.power,
      snack:()=>walletTotals(g.a.ledger).awarded===card.power,
    }[card.effect]
    assert(changed(),card.name)
  }
})

test('連続ゴール・帰宅時間・現在地・制限解除とダイス3個',()=>{
  const g=game({mode:'chain',radius:7,budget:800})
  g.a.goal='ゆめが丘'
  g.a.goalDistance=1
  checkIn(g)
  assert(g.a.goalDone)
  assert.equal(g.a.goals,1)
  assert.equal(g.a.ledger.find(entry=>entry.id.startsWith('goal-'))?.amount,360)
  g.run({type:'closeEvent'})
  g.run({type:'nextGoal'})
  assert.notEqual(g.a.goal,'ゆめが丘')
  g.run({type:'correct',at:'新横浜',reason:'運休'})
  assert.equal(g.a.station,'新横浜')
  assert(!g.s.stamps['新横浜'])
  g.run({type:'relax',value:true})
  g.s.cards.push('c4')
  g.run({type:'useCard',id:'c4'})
  g.run({type:'roll'},.9)
  assert.deepEqual(g.a.roll!.dice,[6,6,6])
  assert.equal(g.a.roll!.total,18)
})

test('バトルの中断・再開・必殺技・全滅、育成で進化を維持',()=>{
  const g=game({difficulty:5,age:10})
  g.run({type:'startBoss',id:'b6'})
  g.run({type:'battle',move:'pause'})
  assert.throws(()=>g.run({type:'battle',move:'dice'}),/再開/)
  g.run({type:'battle',move:'resume'})
  for(let i=0;i<8&&g.a.battle!.status==='fight';i++) g.run({type:'battle',move:'dice'},.8)
  assert.equal(g.a.battle!.status,'lost')
  assert.equal(walletTotals(g.a.ledger).spent,0)
  g.run({type:'battle',move:'dismiss'})
  g.s.friends.f1.xp=323
  g.run({type:'train',id:'f1',item:'i1'})
  assert.equal(friendEvolution('f1',g.s)?.stage,2)
  assert.equal(g.s.friends.f1.bond,2)
})

test('宝箱・無料抽選・無料交換ポイントと10回目の保証',()=>{
  const g=game()
  checkIn(g)
  g.run({type:'completeMission'})
  assert(g.s.tickets>0)
  const tier=g.s.chests.findIndex(count=>count>0)
  g.run({type:'openChest',tier})
  assert.equal(Object.keys(g.s.treasure).length,1)
  assert.equal(g.s.chests[tier],0)
  g.s.cardDraws=9
  assert.deepEqual(drawOdds(9),[0,78,18,4])
  g.run({type:'draw',pool:'cards'},0)
  assert.equal(g.s.cardDraws,10)
  const yen=walletTotals(g.a.ledger).balance
  if(g.s.tickets===0) assert.throws(()=>g.run({type:'draw',pool:'friends'}),/無料チケット/)
  assert.equal(walletTotals(g.a.ledger).balance,yen)
})

test('収録コンテンツの件数、ID重複、雨・夜・年齢・徒歩範囲の絞り込み',()=>{
  const g=game({weather:'rain'})
  assert.equal(commonMissions.length,200)
  assert.equal(new Set(commonMissions.map(m=>m.text)).size,200)
  assert.equal(localMissions.length,12)
  assert.equal(cards.length,56)
  assert.equal(friends.length,30)
  assert.equal(friends.flatMap(f=>f.forms).length,90)
  assert.equal(bosses.length,21)
  assert.equal(treasures.length,52)
  assert.equal(trainingItems.length,22)
  assert.equal(achievements(g.s).length,86)
  const eligible=eligibleMissions(g.a,g.s,noon)
  assert(eligible.length>=50)
  assert(!eligible.some(item=>item.environment==='outdoor'||item.age>3||item.walk>5||item.difficulty>1))
  assert(!eligibleMissions({...g.a,config:{...g.a.config,weather:'sun'}},g.s,noon-12*3_600_000).some(item=>item.environment==='outdoor'))
})

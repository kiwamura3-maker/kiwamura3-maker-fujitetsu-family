import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ALL_LINES, SOTETSU_LINES, destinationOptions, hopCount, lines, nearestStations, network, reachable,
  routeDistance, stationList, stations, transferCount, validPath, WALK } from '../src/data/rail'
import { applyAction } from '../src/game'
import { possibleGoals, tileAt } from '../src/rules'
import { newSave, sotetsuPreset } from '../src/state'

const branches = ['ゆめが丘','いずみ中央','いずみ野','弥生台','緑園都市','南万騎が原']
test('湘南台からのサイコロ1〜6、駅順・乗車駅数・到着駅',()=>{
  for (let i=1;i<=6;i++) {
    const options=destinationOptions('湘南台',i,SOTETSU_LINES,'湘南台',15)
    assert.equal(options.length,1)
    assert.equal(options[0].station,branches[i-1])
    assert.deepEqual(options[0].path.map(leg=>leg.to),branches.slice(0,i))
    assert.equal(hopCount(options[0].path),i)
    assert.equal(options[0].shortened,false)
  }
})

test('二俣川と西谷から分岐。路線変更を表示用データに保持し、折り返しと終点を扱う',()=>{
  const at=destinationOptions('二俣川',1,SOTETSU_LINES,'湘南台',18).map(option=>option.station)
  assert.deepEqual(new Set(at),new Set(['南万騎が原','希望ケ丘','鶴ケ峰']))
  const atNishiya=destinationOptions('西谷',2,SOTETSU_LINES,'湘南台',18)
  const shink=atNishiya.find(option=>option.station==='新横浜')!
  assert.deepEqual(shink.path.map(leg=>leg.to),['羽沢横浜国大','新横浜'])
  const cross=destinationOptions('弥生台',7,SOTETSU_LINES,'湘南台',18)
  const shinkFromBranch=cross.find(option=>option.station==='新横浜')!
  assert.equal(hopCount(shinkFromBranch.path),7)
  assert.deepEqual(shinkFromBranch.path.filter((leg,i)=>i&&leg.line!==shinkFromBranch.path[i-1].line).map(leg=>leg.from),['二俣川','西谷'])
  assert.equal(transferCount(shinkFromBranch.path),2)
  const terminal=destinationOptions('瀬谷',18,['sotetsu-main'],'瀬谷',18)
  assert(terminal.some(option=>option.station==='海老名'&&option.shortened))
  assert(terminal.some(option=>option.station==='横浜'&&option.shortened))
})

test('移動範囲と使用路線、駅間徒歩の0駅換算',()=>{
  const radius=destinationOptions('湘南台',6,SOTETSU_LINES,'湘南台',3)
  assert.equal(radius[0].station,'いずみ野')
  assert.equal(radius[0].stops,3)
  assert.equal(radius[0].shortened,true)
  assert.equal(reachable('ゆめが丘',SOTETSU_LINES).distances['下飯田'],undefined)
  const linked=reachable('ゆめが丘',['sotetsu-izumino','blue'])
  assert.equal(linked.distances['下飯田'],0)
  assert.equal(linked.paths['下飯田'][0].line,WALK)
  assert(validPath(linked.paths['下飯田'],'ゆめが丘',['sotetsu-izumino','blue']))
  assert(!validPath(linked.paths['下飯田'],'ゆめが丘',SOTETSU_LINES))
})

test('すべての路線・駅・緯度経度とエッジの整合性',()=>{
  assert.equal(lines.length,30)
  assert.equal(stationList.length,370)
  assert.equal(new Set(ALL_LINES).size,ALL_LINES.length)
  assert.notEqual(stations['弘明寺'].id,stations['keikyu-gumyoji'].id)
  for (const station of stationList) {
    assert(station.coordinates,station.name)
    for(const leg of network[station.id]) {
      assert(network[leg.to].some(back=>back.to===leg.from&&back.line===leg.line))
      if (leg.line===WALK) continue
      assert(leg.line in station.lines)
    }
  }
  const shonandai=stations['湘南台'].coordinates!
  assert.equal(nearestStations(shonandai,200,SOTETSU_LINES)[0].station.id,'湘南台')
  assert.equal(nearestStations([0,0],200,ALL_LINES).length,0)
  assert((routeDistance(reachable('湘南台',SOTETSU_LINES).paths['ゆめが丘'])??0)>500)
})

test('ランダム目的地は出発地・帰宅駅からの距離と残り時間を考慮。駅マスは保存で再現',()=>{
  const now=Date.parse('2026-11-28T03:00:00Z')
  const s=applyAction(newSave(),{type:'start',config:{...sotetsuPreset,mode:'random',radius:2,minutes:45}},{now,random:()=>.31}).save
  const a=s.adventure!
  assert(a.goal)
  assert(reachable(a.station,a.config.lines).distances[a.goal]<=2)
  assert.equal(possibleGoals(a,now+44*60_000).length,0)
  const restored=JSON.parse(JSON.stringify(a))
  assert.deepEqual(stationList.map(s=>tileAt(a,s.id)),stationList.map(s=>tileAt(restored,s.id)))
})

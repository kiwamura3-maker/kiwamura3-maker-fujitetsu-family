import { test } from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import { ChangedElsewhere, commit, loadSave, makeBackup, openDatabase, readBackup, restoreSave } from '../src/storage'
import { newSave, parseSave, sotetsuPreset, walletTotals } from '../src/state'

test('IndexedDB がサイコロ、駅、報酬を再起動後も保持し、並行報酬を一度だけ書き込む',async()=>{
  const db=await openDatabase('save-transaction')
  const tab=await openDatabase('save-transaction')
  let {save}=await commit(db,0,{type:'start',config:sotetsuPreset})
  ;({save}=await commit(db,save.revision,{type:'roll'},{now:Date.now(),random:()=>.43}))
  const rolled=(await loadSave(tab)).adventure!.roll
  assert.deepEqual(rolled,{dice:[3],total:3,transfer:false,turnback:false})
  ;({save}=await commit(db,save.revision,{type:'chooseRoute',option:0}))
  const arrivals=await Promise.allSettled([commit(db,save.revision,{type:'checkin'}),commit(tab,save.revision,{type:'checkin'})])
  assert.equal(arrivals.filter(result=>result.status==='fulfilled').length,1)
  assert(arrivals.some(result=>result.status==='rejected'&&result.reason instanceof ChangedElsewhere))
  save=await loadSave(tab)
  assert.equal(save.adventure!.station,'いずみ野')
  const result=await Promise.allSettled([commit(db,save.revision,{type:'completeMission'}),commit(tab,save.revision,{type:'completeMission'})])
  assert.equal(result.filter(item=>item.status==='fulfilled').length,1)
  db.close()
  tab.close()
  const reopen=await openDatabase('save-transaction')
  save=await loadSave(reopen)
  assert(save.adventure!.event!.missionDone)
  assert.equal(save.adventure!.ledger.filter(item=>item.id.startsWith('mission-')).length,1)
  assert.equal(walletTotals(save.adventure!.ledger).balance,100)
  reopen.close()
})

test('画像付き・画像なしの端末バックアップ、v1移行、破損データと予算改変を拒否',async()=>{
  const db=await openDatabase('backup-test')
  let {save}=await commit(db,0,{type:'start',config:sotetsuPreset})
  ;({save}=await commit(db,save.revision,{type:'photo',photo:{id:'fixture',station:'湘南台',src:'data:image/png;base64,AA=='}}))
  const without=await readBackup(new File([makeBackup(save,false)],'backup.json'))
  assert.equal(without.adventure!.photos.length,0)
  const withPhoto=await readBackup(new File([makeBackup(save,true)],'backup.json'))
  assert.equal(withPhoto.adventure!.photos.length,1)
  const v1={...newSave(),version:1,vehicles:undefined,badges:undefined}
  assert.equal(parseSave(v1).version,2)
  const corrupt=structuredClone(save)
  corrupt.adventure!.ledger.push({id:'fake',kind:'award',amount:1501,note:'bad',at:Date.now()})
  assert.throws(()=>parseSave(corrupt),/バックアップ/)
  await assert.rejects(()=>readBackup(new File(['{bad'],'bad.json')))
  const restored=await restoreSave(db,save.revision,without)
  assert.equal(restored.adventure!.photos.length,0)
  await assert.rejects(()=>restoreSave(db,save.revision,withPhoto),ChangedElsewhere)
  db.close()
})

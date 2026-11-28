import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { familyDefaults, friendById } from '../data/catalog'
import { ALL_LINES, lines, reachable, stationList, stations, type Station } from '../data/rail'
import { newId } from '../game'
import { builtInPresets, configSchema, currencyLabels, modeLabels, sotetsuPreset, type Config, type Profile, type StoredMission } from '../state'
import { makeBackup, pinDigest, readBackup, sanitizeImage, saveFile } from '../storage'
import { useGame } from './context'
import { Button, Icon, Portrait, SectionTitle } from './visuals'

export function Field({name, children, hint}:{name:string;children:ReactNode;hint?:string}) {
  return <label className="field"><span>{name}</span>{children}{hint && <small>{hint}</small>}</label>
}

export function StationSelect({value, onChange, choices=stationList, label='駅を選ぶ', placeholder='駅を選んでください'}:{
  value:string;onChange:(id:string)=>void;choices?:Station[];label?:string;placeholder?:string
}) {
  return <select aria-label={label} value={value} onChange={event=>onChange(event.target.value)}>
    <option value="">{placeholder}</option>
    {choices.map(station=><option key={station.id} value={station.id}>
      {station.name}（{station.kana}）{station.id==='keikyu-gumyoji'?' 京急':station.id==='弘明寺'?' 地下鉄':''}
    </option>)}
  </select>
}

export function Setup() {
  const {save,busy,send,nav,notify} = useGame()
  const [draft,setDraft] = useState<Config>(()=>structuredClone(save.last ?? sotetsuPreset))
  const patch = <K extends keyof Config>(key:K,value:Config[K]) => setDraft(current=>({...current,[key]:value}))
  const routeStations = useMemo(()=>stationList.filter(station=>draft.lines.some(line=>line in station.lines)),[draft.lines])
  const bounds = useMemo(()=>reachable(draft.start,draft.lines,draft.radius).distances,[draft.start,draft.lines,draft.radius])
  const goals = useMemo(()=>routeStations.filter(station=>station.id!==draft.start && bounds[station.id]!==undefined &&
    bounds[station.id]<=draft.maxMoves),[routeStations,bounds,draft.maxMoves,draft.start])
  const template = (config:Config) => setDraft({...structuredClone(config),party:config.party.filter(id=>save.friends[id])})
  function toggleLine(id:string) {
    const next = draft.lines.includes(id) ? draft.lines.filter(line=>line!==id) : [...draft.lines,id]
    const has = (station:string) => next.some(line=>line in stations[station].lines)
    const start = has(draft.start) ? draft.start : lines.find(line=>next.includes(line.id))?.stationIds[0] ?? draft.start
    setDraft({...draft,lines:next,start,home:has(draft.home)?draft.home:start,target:null})
  }
  function validate() {
    const parsed = configSchema.safeParse(draft)
    if (parsed.success) return parsed.data
    notify(parsed.error.issues[0]?.message ?? '設定を確認してください。',true)
    return null
  }
  async function launch(event:FormEvent) {
    event.preventDefault()
    const config = validate()
    if (config && await send({type:'start',config})) nav('home')
  }
  return <div className="stack">
    <div className="page-heading"><Button icon="back" variant="quiet" onClick={()=>nav('home')}>もどる</Button><h1>ぼうけんの じゅんび</h1>
      <p>出発駅と帰宅駅を決めて、家族で遊ぼう。</p></div>
    {save.adventure && <div className="notice notice--warning">進行中の冒険があります。 <Button onClick={()=>nav('home')}>冒険にもどる</Button></div>}
    <section className="panel">
      <SectionTitle icon="ticket">テンプレート</SectionTitle>
      <div className="button-row">
        {save.last && <Button icon="clock" onClick={()=>template(save.last!)}>前回の設定</Button>}
        {[...builtInPresets,...save.presets].map((config,index)=><Button key={`${config.label}-${index}`}
          variant={draft.label===config.label?'mint':'plain'} onClick={()=>template(config)}>{config.label}</Button>)}
      </div>
    </section>
    <form onSubmit={launch} className="stack">
      <section className="panel">
        <SectionTitle icon="train">出発する駅と路線</SectionTitle>
        <div className="form-grid">
          <Field name="出発駅"><StationSelect label="出発駅" value={draft.start} choices={routeStations} onChange={id=>id && patch('start',id)}/></Field>
          <Field name="帰宅駅"><StationSelect label="帰宅駅" value={draft.home} choices={routeStations} onChange={id=>id && patch('home',id)}/></Field>
        </div>
        <details className="detail-panel">
          <summary>使う路線を選ぶ（{draft.lines.length}路線）</summary>
          <div className="button-row"><Button onClick={()=>patch('lines',ALL_LINES)}>すべて選ぶ</Button><Button onClick={()=>template(sotetsuPreset)}>相鉄の3路線</Button></div>
          <div className="line-picker">{lines.map(line=><label key={line.id} className="route-line-check">
            <input type="checkbox" checked={draft.lines.includes(line.id)} onChange={()=>toggleLine(line.id)}/>
            <span className="route-dot" style={{backgroundColor:line.color}}/>{line.name}
          </label>)}</div>
        </details>
      </section>
      <section className="panel">
        <SectionTitle icon="compass">今日のあそびかた</SectionTitle>
        <div className="form-grid">
          <Field name="モード"><select value={draft.mode} onChange={e=>patch('mode',e.target.value as Config['mode'])}>{Object.entries(modeLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field>
          {draft.mode==='destination' && <Field name="目的地"><StationSelect label="目的地" value={draft.target??''} choices={goals} onChange={id=>patch('target',id||null)}/></Field>}
          <Field name="冒険時間（分）"><input type="number" min="15" max="720" value={draft.minutes} onChange={e=>patch('minutes',Number(e.target.value))}/></Field>
          <Field name="帰宅予定（日本時間）" hint="空欄の場合は設定した冒険時間でお知らせします。"><input type="time" value={draft.homeTime} onChange={e=>patch('homeTime',e.target.value)}/></Field>
          <Field name="出発駅からの最大範囲（駅）"><input type="number" min="1" max="150" value={draft.radius} onChange={e=>patch('radius',Number(e.target.value))}/></Field>
          <Field name="冒険全体の最大移動駅数"><input type="number" min="1" max="250" value={draft.maxMoves} onChange={e=>patch('maxMoves',Number(e.target.value))}/></Field>
          <Field name="駅マスの配置"><select value={draft.board} onChange={e=>patch('board',e.target.value as Config['board'])}>
            <option value="random">冒険ごとにランダム</option><option value="fixed">固定配置</option><option value="mystery">完全ミステリー</option>
          </select></Field>
          <Field name="ご褒美予算（円）" hint="交通費・必要な食事や飲み物は別会計。"><input type="number" min="0" max="100000" step="1" value={draft.budget} list="budget-choices" onChange={e=>patch('budget',Number(e.target.value))}/>
            <datalist id="budget-choices">{[500,1000,1500,2000,3000].map(n=><option key={n} value={n}/>)}</datalist>
          </Field>
          <Field name="お財布モード"><select value={draft.currency} onChange={e=>patch('currency',e.target.value as Config['currency'])}>{Object.entries(currencyLabels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></Field>
        </div>
      </section>
      <section className="panel">
        <SectionTitle icon="paw">ミッションと なかま</SectionTitle>
        <div className="form-grid">
          <Field name="年齢"><select value={draft.age} onChange={e=>patch('age',Number(e.target.value) as Config['age'])}><option value="3">3〜5歳</option><option value="6">6〜9歳</option><option value="10">10歳以上</option></select></Field>
          <Field name="難しさの上限"><select value={draft.difficulty} onChange={e=>patch('difficulty',Number(e.target.value))}>{['1〜5分','5〜15分','15〜30分','30〜60分','特別'].map((label,i)=><option key={label} value={i+1}>{'★'.repeat(i+1)} {label}</option>)}</select></Field>
          <Field name="駅から歩く時間"><select value={draft.walk} onChange={e=>patch('walk',Number(e.target.value) as Config['walk'])}>{[5,10,15,30].map(n=><option key={n} value={n}>徒歩 {n}分以内</option>)}</select></Field>
          <Field name="天気"><select value={draft.weather} onChange={e=>patch('weather',e.target.value as Config['weather'])}><option value="any">おまかせ（現地の天気を確認）</option><option value="sun">晴れ</option><option value="rain">雨・屋内優先</option></select></Field>
        </div>
        <div className="button-row option-row">{Object.keys(save.friends).map(id=><label className="check-pill" key={id}>
          <input type="checkbox" checked={draft.party.includes(id)} disabled={!draft.party.includes(id)&&draft.party.length>=3}
            onChange={e=>patch('party',e.target.checked?[...draft.party,id]:draft.party.filter(key=>key!==id))}/>{friendById[id].name}
        </label>)}</div>
        <div className="button-row option-row">
          <label className="check-pill"><input type="checkbox" checked={draft.gps} onChange={e=>patch('gps',e.target.checked)}/>最寄り駅を確認するときにGPSを使う</label>
          <label className="check-pill"><input type="checkbox" checked={draft.sounds} onChange={e=>patch('sounds',e.target.checked)}/>効果音を使う</label>
        </div>
      </section>
      <section className="panel start-actions">
        <Field name="テンプレート名"><input maxLength={40} value={draft.label} onChange={e=>patch('label',e.target.value)}/></Field>
        <div className="button-row">
          <Button icon="download" disabled={busy} onClick={()=>{const config = validate(); if(config) void send({type:'preset',config})}}>設定を保存</Button>
          {save.presets.some(item=>item.label===draft.label) && <Button variant="quiet" onClick={()=>send({type:'removePreset',label:draft.label})}>テンプレートを削除</Button>}
          <Button icon="train" variant="gold" type="submit" disabled={busy||Boolean(save.adventure)}>この設定で しゅっぱつ！</Button>
        </div>
      </section>
    </form>
  </div>
}

const newMission = ():StoredMission => ({id:newId(),title:'',text:'',category:'家族のオリジナル',difficulty:1,age:3,walk:5,environment:'either'})
export function ParentSettings() {
  const {save,busy,send,restore,nav,notify,parent,offlineReady} = useGame()
  const [draft,setDraft] = useState<Profile>(()=>structuredClone(save.profile))
  const [newPin,setNewPin] = useState('')
  const [includeImages,setIncludeImages] = useState(false)
  const [mission,setMission] = useState<StoredMission>(newMission)
  const [loading,setLoading] = useState(false)
  const updateMember = (index:number, edits:Partial<Profile['members'][number]>)=>setDraft(profile=>({...profile,
    members:profile.members.map((member,i)=>i===index?{...member,...edits}:member)}))
  async function saveSettings(event:FormEvent) {
    event.preventDefault()
    if (draft.members.some(member=>!member.name.trim())) { notify('家族の名前を入力してください。',true); return }
    try {
      const pin = newPin ? await pinDigest(newPin) : draft.pin
      if (await send({type:'profile',profile:{...draft,pin}})) setNewPin('')
    } catch (error) { notify(error instanceof Error ? error.message : '設定を保存できません。',true) }
  }
  async function upload(index:number,file:File|undefined) {
    if (!file) return
    setLoading(true)
    try { updateMember(index,{image:await sanitizeImage(file,420)}) }
    catch (error) {notify(error instanceof Error ? error.message : '画像を開けません。',true)}
    finally {setLoading(false)}
  }
  return <div className="stack">
    <div className="page-heading"><h1>ほごしゃ設定</h1><p>家族の設定と、この端末の記録を管理します。</p></div>
    <section className="panel">
      <SectionTitle icon="ticket">冒険の設定</SectionTitle>
      <div className="button-row">
        <Button variant="navy" icon="train" onClick={()=>nav('setup')}>次の冒険を設定</Button>
        {save.adventure && <Button icon="wallet" onClick={()=>nav('wallet')}>冒険のお財布</Button>}
      </div>
    </section>
    <form className="panel" onSubmit={saveSettings}>
      <SectionTitle icon="family">家族キャラクター</SectionTitle>
      <p className="muted">写真やイラストはこの端末に保存します。スマートフォンの写真ライブラリから選べます。</p>
      <div className="form-grid family-edit">{draft.members.map((member,index)=><div key={index} className="family-field">
        <Portrait index={index} image={member.image} name={member.name}/>
        <div><Field name={familyDefaults[index].role}><input value={member.name} maxLength={24} required onChange={e=>updateMember(index,{name:e.target.value})}/></Field>
          <div className="button-row">
            <label className="upload-button"><Icon name="camera" size={18}/>画像を選ぶ<input type="file" aria-label={`${familyDefaults[index].role}の画像`} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={e=>{void upload(index,e.target.files?.[0]);e.target.value=''}}/></label>
            {member.image && <Button variant="quiet" onClick={()=>updateMember(index,{image:undefined})}>標準画像</Button>}
          </div>
        </div>
      </div>)}</div>
      <div className="form-grid">
        <Field name="効果音の音量"><input type="range" min="0" max="1" step="0.05" value={draft.volume} onChange={e=>setDraft({...draft,volume:Number(e.target.value)})}/></Field>
        <Field name="GPSの駅判定半径（m）"><input type="number" min="50" max="1000" value={draft.gpsRadius} onChange={e=>setDraft({...draft,gpsRadius:Number(e.target.value)})}/></Field>
        <Field name="保護者用PIN" hint="4〜8桁。空欄なら現在の設定を使います。"><input type="password" inputMode="numeric" pattern="[0-9]{4,8}" autoComplete="new-password" value={newPin} onChange={e=>setNewPin(e.target.value)}/></Field>
        <div className="option-row">
          <label className="check-pill"><input type="checkbox" checked={draft.kana} onChange={e=>setDraft({...draft,kana:e.target.checked})}/>ふりがな</label>
          <label className="check-pill"><input type="checkbox" checked={draft.reduced} onChange={e=>setDraft({...draft,reduced:e.target.checked})}/>アニメーションを軽くする</label>
          {(draft.pin||save.profile.pin) && <Button variant="quiet" onClick={()=>{setNewPin('');setDraft({...draft,pin:null})}}>PINを解除する</Button>}
        </div>
      </div>
      <Button icon="check" variant="navy" type="submit" disabled={busy||loading}>家族設定を保存</Button>
    </form>
    <section className="panel">
      <SectionTitle icon="quest">オリジナルミッション</SectionTitle>
      <p className="muted">家族で安全にできる遊びを登録してください。必要な買い物や知らない人とのやりとりを条件にせず、現地では保護者が確認します。</p>
      {save.custom.length>0 && <div className="button-row">{save.custom.map(item=><Button key={item.id} onClick={()=>setMission({...item})}>{item.title}</Button>)}</div>}
      <form className="stack compact" onSubmit={async e=>{
        e.preventDefault()
        if (!mission.title.trim()||!mission.text.trim()) return
        if (await send({type:'missionEdit',mission:{...mission,title:mission.title.trim(),text:mission.text.trim()}})) setMission(newMission())
      }}>
        <div className="form-grid">
          <Field name="ミッション名"><input value={mission.title} maxLength={50} required onChange={e=>setMission({...mission,title:e.target.value})}/></Field>
          <Field name="駅を限定（任意）"><StationSelect label="駅を限定" value={mission.station??''} placeholder="すべての駅" onChange={id=>setMission({...mission,station:id||undefined})}/></Field>
          <Field name="難易度"><select value={mission.difficulty} onChange={e=>setMission({...mission,difficulty:Number(e.target.value)})}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{'★'.repeat(n)}</option>)}</select></Field>
          <Field name="年齢の下限"><select value={mission.age} onChange={e=>setMission({...mission,age:Number(e.target.value) as StoredMission['age']})}>
            {[3,6,10].map(n=><option key={n} value={n}>{n}歳から</option>)}</select></Field>
          <Field name="徒歩範囲"><select value={mission.walk} onChange={e=>setMission({...mission,walk:Number(e.target.value) as StoredMission['walk']})}>
            {[5,10,15,30].map(n=><option key={n} value={n}>{n}分以内</option>)}</select></Field>
          <Field name="場所"><select value={mission.environment} onChange={e=>setMission({...mission,environment:e.target.value as StoredMission['environment'],daylight:e.target.value==='outdoor'})}>
            <option value="either">屋内・屋外</option><option value="covered">屋根あり</option><option value="outdoor">屋外・昼のみ</option></select></Field>
        </div>
        <Field name="やること"><textarea rows={2} value={mission.text} maxLength={220} required onChange={e=>setMission({...mission,text:e.target.value})}/></Field>
        <div className="button-row"><Button type="submit" icon="check" variant="navy" disabled={busy}>ミッションを保存</Button>
          {save.custom.some(item=>item.id===mission.id) && <>
            <Button onClick={()=>setMission(newMission())}>新規ミッション</Button>
            <Button variant="danger" onClick={()=>parent({title:'ミッションを削除',text:`「${mission.title}」を端末から削除します。`,label:'削除する',run:async()=>{if(await send({type:'missionRemove',id:mission.id})) setMission(newMission())}})}>削除</Button>
          </>}</div>
      </form>
    </section>
    <section className="panel">
      <SectionTitle icon="download">バックアップ・復元</SectionTitle>
      <p className="muted">機種変更の前にファイルを保存してください。画像を含めると、家族の写真もバックアップに入ります。</p>
      <label className="check-pill"><input type="checkbox" checked={includeImages} onChange={e=>setIncludeImages(e.target.checked)}/>写真・家族画像を含める</label>
      <div className="button-row option-row">
        <Button icon="download" variant="navy" onClick={()=>{
          try{saveFile(makeBackup(save,includeImages),`fujitetsu-${new Date().toISOString().slice(0,10)}.backup.json`)}
          catch(error){notify((error as Error).message,true)}
        }}>バックアップを保存</Button>
        <label className="upload-button"><Icon name="refresh" size={20}/>バックアップを読み込む
          <input type="file" aria-label="バックアップファイル" accept=".json,application/json" onChange={async e=>{
            const file = e.target.files?.[0]; e.target.value=''
            if (!file) return
            try {
              const data = await readBackup(file)
              parent({title:'保存データを復元',text:`冒険アルバム${data.albums.length}冊のバックアップを読み込みました。復元すると、この端末の現在の記録を置き換えます。`,
                label:'このファイルで復元',pin:true,run:()=>restore(data)})
            } catch(error) {notify(error instanceof Error ? error.message : 'バックアップを読み込めませんでした。',true)}
          }}/>
        </label>
      </div>
    </section>
    <section className="panel" id="install">
      <SectionTitle icon="help">ホーム画面に追加</SectionTitle>
      <p><strong>iPhone</strong>　Safari の共有ボタンから「ホーム画面に追加」を選びます。「Webアプリとして開く」が表示されたらオンにします。</p>
      <p><strong>Android</strong>　Chrome のメニューから「アプリをインストール」または「ホーム画面に追加」を選びます。</p>
      <p className="muted">{offlineReady ? 'この端末ではオフラインの準備ができています。' : '公開ページを通信できる状態で一度開くと、基本機能をオフラインでも使えます。'}</p>
    </section>
  </div>
}

import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { type Action, GameError } from './game'
import { playTone, unlockAudio, usePlatform } from './platform'
import { ChangedElsewhere, commit, loadSave, openDatabase, pinDigest, restoreSave } from './storage'
import { type Save } from './state'
import { AdventureHome, RouteMap } from './ui/adventure'
import { GameContext, type Approval, type Screen } from './ui/context'
import { ItemsView, PartyView, WalletView } from './ui/inventory'
import { AlbumsView, BookView } from './ui/records'
import { ParentSettings, Setup, Field } from './ui/settings'
import { Button, Icon, type IconName } from './ui/visuals'
import './styles.css'

const screens:Record<Screen,()=>ReactNode> = {
  home:AdventureHome, setup:Setup, map:RouteMap, items:ItemsView, party:PartyView,
  book:BookView, albums:AlbumsView, parents:ParentSettings, wallet:WalletView,
}
const mainTabs: {screen:Screen;label:string;icon:IconName}[] = [
  {screen:'home',label:'ぼうけん',icon:'compass'},{screen:'map',label:'ろせんマップ',icon:'map'},
  {screen:'book',label:'ずかん',icon:'book'},{screen:'albums',label:'アルバム',icon:'album'},
  {screen:'parents',label:'ほごしゃ設定',icon:'settings'},
]
const extraTabs: {screen:Screen;label:string;icon:IconName}[] = [
  {screen:'items',label:'アイテム',icon:'cards'},{screen:'party',label:'なかま',icon:'paw'},{screen:'wallet',label:'おさいふ',icon:'wallet'},
]
const currentScreen = ():Screen => {
  const value = location.hash.slice(1)
  return Object.hasOwn(screens,value) ? value as Screen : 'home'
}

function ApprovalDialog({approval, savedPin, close}:{approval:Approval;savedPin:string|null;close:()=>void}) {
  const element = useRef<HTMLDialogElement>(null)
  const [pin,setPin] = useState('')
  const [error,setError] = useState('')
  const [checking,setChecking] = useState(false)
  const needsPin = Boolean(savedPin&&approval.pin!==false)
  useEffect(()=>{
    const dialog = element.current
    dialog?.showModal()
    return ()=>dialog?.close()
  },[])
  async function submit(event:React.FormEvent) {
    event.preventDefault()
    if (checking) return
    setChecking(true)
    try {
      if (needsPin&&await pinDigest(pin)!==savedPin) {setError('PINが違います。');return}
      await approval.run()
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '操作を完了できませんでした。')
    } finally { setChecking(false) }
  }
  return <dialog className="approval" ref={element} aria-labelledby="approval-title" onCancel={event=>{event.preventDefault();close()}}>
    <form onSubmit={submit} className="stack compact">
      <div className="dialog-heading"><span className="section-icon"><Icon name={needsPin?'shield':'spark'}/></span>
        <h2 id="approval-title">{approval.title}</h2><button type="button" className="icon-button" aria-label="閉じる" onClick={close} disabled={checking}><Icon name="x"/></button></div>
      <p>{approval.text}</p>
      {needsPin&&<Field name="保護者用PIN"><input autoFocus type="password" autoComplete="off" inputMode="numeric" required pattern="[0-9]{4,8}" value={pin} onChange={event=>setPin(event.target.value)}/></Field>}
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="button-row"><Button disabled={checking} onClick={close}>もどる</Button><Button type="submit" icon="check" variant="gold" disabled={checking}>{approval.label}</Button></div>
    </form>
  </dialog>
}

function GameShell({db,initial}:{db:IDBDatabase;initial:Save}) {
  const [save,setSave] = useState(initial)
  const state = useRef(save)
  const lock = useRef(false)
  const [busy,setBusy] = useState(false)
  const [screen,setScreen] = useState<Screen>(currentScreen)
  const [now,setNow] = useState(Date.now)
  const [approval,setApproval] = useState<Approval|null>(null)
  const [parentOpen,setParentOpen] = useState(false)
  const [toast,setToast] = useState<{title:string;error:boolean;unlocked?:string}|null>(null)
  const timer = useRef<number|undefined>(undefined)
  const channel = useRef<BroadcastChannel|null>(null)
  const platform = usePlatform()

  useEffect(()=>{
    const watch = () => {
      setScreen(currentScreen())
      window.scrollTo(0,0)
    }
    window.addEventListener('hashchange',watch)
    const minute = window.setInterval(()=>setNow(Date.now()),30_000)
    if ('BroadcastChannel' in window) {
      const broadcast = new BroadcastChannel('fujitetsu-family-saved')
      channel.current = broadcast
      broadcast.onmessage = () => {
        void loadSave(db).then(data=>{
          if (data.revision > state.current.revision) {state.current=data;setSave(data)}
        }).catch(()=>{})
      }
    }
    return ()=>{
      channel.current?.close()
      window.removeEventListener('hashchange',watch)
      window.clearInterval(minute)
      window.clearTimeout(timer.current)
    }
  },[db])

  const notify = useCallback((title:string,error=false,unlocked?:string)=>{
    window.clearTimeout(timer.current)
    setToast({title,error,unlocked})
    timer.current = window.setTimeout(()=>setToast(null),error?10_000:6200)
  },[])

  function nav(destination:Screen) {
    if (destination!==screen) {
      location.hash=destination==='home'?'home':destination
      setScreen(destination)
      if (destination!=='parents') setParentOpen(false)
      window.scrollTo(0,0)
    }
  }
  const replace = (next:Save) => {
    state.current=next
    setSave(next)
  }
  async function send(action:Action) {
    if (lock.current) return false
    lock.current=true
    setBusy(true)
    const before = state.current
    if ((before.adventure?.config.sounds || (action.type==='start'&&action.config.sounds))&&before.profile.volume) unlockAudio()
    try {
      const result = await commit(db,before.revision,action)
      replace(result.save)
      channel.current?.postMessage('change')
      setNow(Date.now())
      if (result.message||result.unlocked.length) notify(result.message||'あたらしい称号をゲット！',false,result.unlocked[0])
      if (result.sound&&(result.save.adventure?.config.sounds??before.adventure?.config.sounds)) playTone(result.sound,result.save.profile.volume)
      return true
    } catch (cause) {
      if (cause instanceof ChangedElsewhere) await loadSave(db).then(replace).catch(()=>{})
      notify(cause instanceof GameError ? cause.message : 'この端末に記録を保存できませんでした。空き容量やブラウザの設定を確認してください。',true)
      return false
    } finally {
      lock.current=false
      setBusy(false)
    }
  }
  async function restore(data:Save) {
    if (lock.current) throw new GameError('保存中です。もう一度お試しください。')
    lock.current=true
    setBusy(true)
    try {
      replace(await restoreSave(db,state.current.revision,data))
      channel.current?.postMessage('change')
      setParentOpen(false)
      nav('home')
      notify('バックアップを復元しました。')
    } finally {
      lock.current=false
      setBusy(false)
    }
  }
  function speak(text:string) {
    if (!('speechSynthesis' in window)) { notify('この端末には読み上げ機能がありません。'); return }
    const voice = speechSynthesis.getVoices().find(option=>option.lang.startsWith('ja')&&option.localService)
    if (!voice) { notify('この端末で日本語の読み上げ音声が見つかりません。'); return }
    const item = new SpeechSynthesisUtterance(text)
    item.voice=voice
    item.lang='ja-JP'
    item.rate=0.85
    item.volume=save.profile.volume
    speechSynthesis.cancel()
    speechSynthesis.speak(item)
  }

  function navParent() {
    if (!save.profile.pin) {nav('parents');return}
    setApproval({title:'ほごしゃ設定を開く',text:'保護者用PINを入力してください。',label:'設定を開く',
      run:()=>{setParentOpen(true);nav('parents')}})
  }
  function openReturn() {
    if (!save.adventure) {nav('setup');return}
    if (save.adventure.returnMode) {nav('home');return}
    setApproval({title:'おうちに かえろう',text:'帰宅モードではサイコロや移動範囲の制限が解除されます。途中のイベントは閉じます。',
      label:'帰宅モードへ',pin:false,run:async()=>{if(await send({type:'return'})) nav('home')}})
  }
  const View = screens[screen]
  const active = save.adventure
  const inParents = screen==='parents'
  const menu = (entries:typeof mainTabs,compact=false) => entries.map(item=><button type="button" className={`nav-link ${screen===item.screen?'is-active':''}`}
    aria-current={screen===item.screen?'page':undefined} key={item.screen} onClick={()=>item.screen==='parents'?navParent():nav(item.screen)}>
    <Icon name={item.icon} size={compact?21:22}/><span>{compact&&item.screen==='map'?'マップ':compact&&item.screen==='parents'?'せってい':item.label}</span>
  </button>)
  return <GameContext.Provider value={{save,busy,screen,now,send,nav,parent:setApproval,restore,notify,speak,
    connect:platform.online,offlineReady:platform.ready}}>
    <div className={`application ${save.profile.reduced?'reduce-motion':''}`}>
      <a href="#main-content" className="skip-link" onClick={event=>{event.preventDefault();document.getElementById('main-content')?.focus()}}>ゲーム画面へ</a>
      <aside className="sidebar no-print" aria-label="ゲームのメニュー">
        <button className="brand" type="button" onClick={()=>nav('home')} aria-label="ふじてつ！ ホーム">
          <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="50" height="50"/>
          <span><strong>ふじてつ！</strong><small>家族の鉄道冒険</small></span>
        </button>
        <nav className="side-nav" aria-label="メインメニュー">{menu(mainTabs)}</nav>
        <nav className="side-nav side-nav--extra" aria-label="冒険の道具">{menu(extraTabs)}</nav>
        <div className="side-bottom"><Icon name="shield" size={18}/><span>この端末に自動保存</span></div>
      </aside>
      <div className="workspace">
        <header className={`topbar no-print ${active?'topbar--in-trip':''}`}>
          <button className="mobile-brand" type="button" onClick={()=>nav('home')} aria-label="ふじてつ！ ホーム">
            <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" width="38" height="38"/><strong>ふじてつ！</strong>
          </button>
          <div className="topbar-title"><Icon name="compass" size={19}/> {screen==='home'?'ぼうけんのホーム':[...mainTabs,...extraTabs].find(item=>item.screen===screen)?.label??'出発の設定'}</div>
          <div className="topbar-actions">
            <span className="save-status" data-offline={!platform.online}><span className={platform.online?'status-dot':'status-dot status-dot--offline'}/>
              {platform.online?'端末に保存':'オフライン'}</span>
            {active?<Button icon="home" variant="mint" onClick={openReturn}>おうちへ</Button>:
              <button type="button" className="icon-button header-help" title="ホーム画面に追加" aria-label="インストールと設定" onClick={navParent}><Icon name="settings"/></button>}
          </div>
        </header>
        <main id="main-content" tabIndex={-1} className="main-content">
          {platform.waiting&&<div className="notice update-notice no-print"><Icon name="refresh"/> 新しいバージョンが使えます。<Button disabled={busy} onClick={platform.refresh}>更新する</Button></div>}
          {inParents&&save.profile.pin&&!parentOpen ? <section className="panel locked-panel"><SectionTitleLocal/>
            <Button icon="shield" variant="gold" onClick={navParent}>PINで開く</Button></section> : <View key={screen}/>}
        </main>
        <footer className="site-footer no-print"><span>ふじてつ！ ～家族の鉄道冒険～</span><span>発車時刻・運行状況は駅の案内をご確認ください。</span></footer>
      </div>
      <nav className="mobile-nav no-print" aria-label="モバイルメニュー">{menu(mainTabs,true)}</nav>
      {toast&&<div className={`toast no-print ${toast.error?'toast--error':''}`} role={toast.error?'alert':'status'}>
        <Icon name={toast.error?'report':toast.unlocked?'trophy':'check'} size={24}/><div>{toast.title}{toast.unlocked&&<small>{toast.unlocked}</small>}</div>
        <button type="button" aria-label="お知らせを閉じる" onClick={()=>setToast(null)}><Icon name="x" size={19}/></button>
      </div>}
      {approval&&<ApprovalDialog approval={approval} savedPin={save.profile.pin} close={()=>setApproval(null)}/>}
    </div>
  </GameContext.Provider>
}

function SectionTitleLocal() {
  return <><h1>ほごしゃ設定</h1><p>保護者用PINでロックされています。</p></>
}

class GameBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false}
  static getDerivedStateFromError() {return {failed:true}}
  componentDidCatch() { document.getElementById('boot')?.remove() }
  render() {
    if (this.state.failed) return <div className="boot-screen"><h1>ふじてつ！</h1><p>ゲーム画面を表示できませんでした。保存した記録は端末に残っています。</p>
      <button onClick={()=>location.reload()}>もう一度読み込む</button></div>
    return this.props.children
  }
}

function Loading() {
  const [loaded,setLoaded] = useState<{db:IDBDatabase;save:Save}|null>(null)
  const [error,setError] = useState('')
  useEffect(()=>{
    let db:IDBDatabase|undefined
    let active=true
    void openDatabase().then(async opened=>{
      db=opened
      if (!active) {db.close();return}
      const data = await loadSave(db)
      if (active) setLoaded({db,save:data})
    }).catch(cause=>{
      if (active) setError(cause instanceof Error?cause.message:'この端末のデータを開けませんでした。')
    })
    return ()=>{active=false;db?.close()}
  },[])
  useEffect(()=>{
    if (loaded||error) document.getElementById('boot')?.remove()
  },[loaded,error])
  if (error) return <div className="boot-screen"><img src="./icon.svg" width="80" alt=""/><h1>ふじてつ！</h1>
    <p>端末内に保存されたゲームを開けませんでした。Safari または Chrome で公開ページを開き、ストレージ設定を確認してください。</p>
    <p>{error}</p><button onClick={()=>location.reload()}>もう一度読み込む</button></div>
  return loaded ? <GameShell db={loaded.db} initial={loaded.save}/> : null
}

createRoot(document.getElementById('root')!).render(<GameBoundary><Loading/></GameBoundary>)

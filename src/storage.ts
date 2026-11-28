import { GameError, applyAction, type Action, type Clock, type Outcome } from './game'
import { MAX_BACKUP_BYTES, newSave, parseSave, type Save } from './state'

const STORE = 'snapshots'
const KEY = 'family'
const DATABASE = 'fujitetsu-family'
export class ChangedElsewhere extends GameError {
  constructor() { super('別の画面で保存されました。最新の記録を表示しました。操作をもう一度お試しください。') }
}

export function openDatabase(name = DATABASE): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('このブラウザは端末内保存に対応していません。'))
    const req = indexedDB.open(name,1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('別のタブで開いているふじてつ！を閉じてから再読み込みしてください。'))
  })
}

function transaction<T>(db: IDBDatabase, mode: IDBTransactionMode, callback: (objectStore: IDBObjectStore, stored: unknown) => T) {
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const store = tx.objectStore(STORE)
    let result: T
    let failed: unknown
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(failed ?? tx.error ?? new Error('変更を保存できませんでした。'))
    const request = store.get(KEY)
    request.onsuccess = () => {
      try {
        result = callback(store,request.result)
      } catch (error) {
        failed = error
        tx.abort()
      }
    }
  })
}

export function loadSave(db: IDBDatabase) {
  return transaction(db,'readonly',(_, stored) => stored === undefined ? newSave() : parseSave(stored))
}

export function commit(db: IDBDatabase, revision:number, action:Action, clock?:Clock): Promise<Outcome> {
  return transaction(db,'readwrite',(store, stored) => {
    const current = stored === undefined ? newSave() : parseSave(stored)
    if (current.revision !== revision) throw new ChangedElsewhere()
    const outcome = applyAction(current,action,clock)
    store.put(outcome.save,KEY)
    return outcome
  })
}

export function restoreSave(db: IDBDatabase, revision:number, validated:Save) {
  const restored = parseSave(validated)
  return transaction(db,'readwrite',(store, stored) => {
    const priorRevision = stored && typeof stored === 'object' && 'revision' in stored ? stored.revision : 0
    if (priorRevision !== revision) throw new ChangedElsewhere()
    restored.revision = revision + 1
    store.put(restored,KEY)
    return restored
  })
}

export async function readBackup(file: File) {
  if (file.size > MAX_BACKUP_BYTES) throw new Error('64MB 以下のバックアップを選んでください。')
  return parseSave(JSON.parse(await file.text()))
}

export function makeBackup(save: Save, includeImages: boolean) {
  const snapshot = structuredClone(save)
  if (!includeImages) {
    for (const member of snapshot.profile.members) delete member.image
    for (const album of snapshot.albums) album.adventure.photos = []
    if (snapshot.adventure) snapshot.adventure.photos = []
  }
  const backup = new Blob([JSON.stringify(snapshot)], { type:'application/json' })
  if (backup.size > MAX_BACKUP_BYTES) throw new Error('バックアップが64MBを超えます。写真なしで保存してください。')
  return backup
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),60_000)
}

export async function sanitizeImage(file:File, maxSide = 1_000): Promise<string> {
  if (file.size > 25_000_000 || !/^(image\/(jpeg|png|webp|heic|heif)|)$/.test(file.type)) {
    throw new Error('25MB以下の JPEG・PNG・WebP 画像を選んでください。')
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    await new Promise<void>((resolve,reject)=>{
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('この画像を開けません。JPG または PNG でお試しください。'))
      img.src = url
    })
    const ratio = Math.min(1,maxSide/Math.max(img.naturalWidth,img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1,Math.round(img.naturalWidth*ratio))
    canvas.height = Math.max(1,Math.round(img.naturalHeight*ratio))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('画像を保存できませんでした。')
    context.fillStyle = '#fff8e7'
    context.fillRect(0,0,canvas.width,canvas.height)
    context.drawImage(img,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',0.76)
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function pinDigest(value:string) {
  if (!/^\d{4,8}$/.test(value)) throw new Error('PINは4〜8桁の数字にしてください。')
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`fujitetsu-parent:${value}`))
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')
}

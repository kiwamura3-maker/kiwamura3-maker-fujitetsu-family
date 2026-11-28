import { useEffect, useState } from 'react'

export function usePlatform() {
  const [online,setOnline] = useState(navigator.onLine)
  const [ready,setReady] = useState(false)
  const [waiting,setWaiting] = useState<ServiceWorker|null>(null)
  useEffect(()=>{
    const updateNetwork = () => setOnline(navigator.onLine)
    window.addEventListener('online',updateNetwork)
    window.addEventListener('offline',updateNetwork)
    return () => {
      window.removeEventListener('online',updateNetwork)
      window.removeEventListener('offline',updateNetwork)
    }
  },[])
  useEffect(()=>{
    if (!import.meta.env.PROD || !navigator.serviceWorker || !window.isSecureContext) return
    let valid = true
    let registration:ServiceWorkerRegistration|undefined
    const inspectWorker = () => {
      const worker = registration?.installing
      if (!worker) return
      worker.addEventListener('statechange',()=>{
        if (valid && worker.state==='installed' && navigator.serviceWorker.controller) setWaiting(worker)
      })
    }
    const inspectVisibility = () => {
      if (document.visibilityState==='visible') void registration?.update().catch(()=>{})
    }
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{updateViaCache:'none'}).then(result=>{
      if (!valid) return
      registration = result
      setWaiting(result.waiting)
      result.addEventListener('updatefound',inspectWorker)
      inspectWorker()
      document.addEventListener('visibilitychange',inspectVisibility)
      return navigator.serviceWorker.ready.then(()=>{if(valid) setReady(true)})
    }).catch(()=>{})
    return () => {
      valid=false
      registration?.removeEventListener('updatefound',inspectWorker)
      document.removeEventListener('visibilitychange',inspectVisibility)
    }
  },[])
  const refresh = () => {
    if (!waiting) return
    navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true})
    waiting.postMessage('ACTIVATE_UPDATE')
  }
  return {online,ready,waiting:Boolean(waiting),refresh}
}

let context:AudioContext|undefined
function audio() {
  const Audio = window.AudioContext ?? (window as typeof window & {webkitAudioContext?:typeof AudioContext}).webkitAudioContext
  if (!Audio) return undefined
  context ??= new Audio()
  return context
}
export function unlockAudio() {
  try { void audio()?.resume().catch(()=>{}) } catch { /* Audio is optional. */ }
}
export function playTone(kind:string,volume:number) {
  if (!volume) return
  try {
    const audioContext = audio()
    if (!audioContext || audioContext.state!=='running') return
    const tracks:Record<string,number[]> = {roll:[330,392,494],win:[523,659,784,1046],bell:[587,784],hit:[196,294]}
    const notes = tracks[kind] ?? tracks.bell
    const start = audioContext.currentTime
    for (const [i,note] of notes.entries()) {
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      const at = start+i*0.085
      oscillator.type = kind==='hit'?'triangle':'sine'
      oscillator.frequency.value=note
      gain.gain.setValueAtTime(0.0001,at)
      gain.gain.exponentialRampToValueAtTime(0.15*volume,at+0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001,at+0.23)
      oscillator.connect(gain)
      gain.connect(audioContext.destination)
      oscillator.start(at)
      oscillator.stop(at+0.24)
    }
  } catch { /* Audio is optional. */ }
}

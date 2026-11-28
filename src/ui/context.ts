import { createContext, useContext } from 'react'
import type { Action } from '../game'
import type { Save } from '../state'

export type Screen = 'home'|'setup'|'map'|'items'|'party'|'book'|'albums'|'parents'|'wallet'
export type Approval = {
  title:string; text:string; label:string; run:()=>void|Promise<void>; pin?:boolean
}

export interface GameUI {
  save:Save
  busy:boolean
  screen:Screen
  connect:boolean
  offlineReady:boolean
  now:number
  send:(action:Action)=>Promise<boolean>
  restore:(save:Save)=>Promise<void>
  nav:(screen:Screen)=>void
  parent:(approval:Approval)=>void
  notify:(text:string, error?:boolean)=>void
  speak:(text:string)=>void
}
export const GameContext = createContext<GameUI|null>(null)
export function useGame() {
  const game = useContext(GameContext)
  if (!game) throw new Error('画面を初期化できませんでした。')
  return game
}

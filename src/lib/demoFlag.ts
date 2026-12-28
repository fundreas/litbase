import { useSyncExternalStore } from 'react'

import { readString, remove, writeString } from '@/lib/storage'

const STORAGE_KEY = 'litbase.demo'

export const DEMO_TAPS = 10

const listeners = new Set<() => void>()

let enabled = readString(STORAGE_KEY) !== null

export function isDemoEnabled(): boolean {
  return enabled
}

export function setDemoEnabled(next: boolean): void {
  enabled = next
  if (next) writeString(STORAGE_KEY, '1')
  else remove(STORAGE_KEY)
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDemoFlag(): boolean {
  return useSyncExternalStore(subscribe, isDemoEnabled)
}

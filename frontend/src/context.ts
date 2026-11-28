import { createContext, useContext } from 'react'
import { type Account, type Config, type Neighborhood } from './api'

export const Portal = createContext<{
  account: Account | null
  config: Config
  neighborhood: Neighborhood | null
  choose: (id: string) => void
  neighborhoods: Neighborhood[]
  refresh: () => Promise<void>
  logout: () => Promise<void>
} | null>(null)
export function usePortal() {
  const context = useContext(Portal)
  if (!context) throw new Error('Portal is required.')
  return context
}
export function useHood() {
  const { neighborhood } = usePortal()
  return neighborhood?.id || ''
}

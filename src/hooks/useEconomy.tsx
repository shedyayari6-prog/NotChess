import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './useAuth'
import { loadCosmetics, loadEquipped, loadWallet, type Cosmetic, type Palette, type Wallet } from '../services/economy'
import { safePalette } from '../utils/economy'

interface Economy {
  wallet?: Wallet; setWallet: (w: Wallet) => void; refresh: () => void
  cosmetics: Cosmetic[]; skinOf: (id?: string) => Palette | undefined; equipped?: string | null; setEquipped: (id: string | null) => void
}
const Context = createContext<Economy>({ setWallet: () => undefined, refresh: () => undefined, cosmetics: [], skinOf: () => undefined, setEquipped: () => undefined })
export const useEconomy = () => useContext(Context)

export function EconomyProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().session?.user.id
  const [wallet, setWallet] = useState<Wallet>()
  const [cosmetics, setCosmetics] = useState<Cosmetic[]>([])
  const [equipped, setEquipped] = useState<string | null>()
  const refresh = useCallback(() => { if (userId) loadWallet().then(setWallet, () => undefined) }, [userId])
  useEffect(() => {
    setWallet(undefined); setEquipped(undefined)
    if (!userId) return
    refresh()
    loadCosmetics().then(setCosmetics, () => undefined)
    loadEquipped(userId).then(setEquipped, () => undefined)
  }, [userId, refresh])
  const value = useMemo<Economy>(() => ({
    wallet, setWallet, refresh, cosmetics, equipped, setEquipped,
    skinOf: (id) => safePalette(cosmetics.find((c) => c.id === id)?.palette),
  }), [wallet, refresh, cosmetics, equipped])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './useAuth'
import { loadCosmetics, loadEquippedSkins, loadWallet, type Cosmetic, type Palette, type Wallet } from '../services/economy'
import type { EquippedVisuals, SkinTarget } from '../skins/types'
import { safeImageUrl, safePalette } from '../utils/economy'

interface Economy {
  wallet?: Wallet; setWallet: (w: Wallet) => void; refresh: () => void
  cosmetics: Cosmetic[]; skinOf: (id?: string) => Palette | undefined
  equipped?: string | null; setEquipped: (id: string | null) => void
  equippedSkins: Partial<Record<SkinTarget, string>>
  equippedVisuals: EquippedVisuals
  setEquippedSkin: (target: SkinTarget, id: string | null) => void
  skinError: string
}
const Context = createContext<Economy>({
  setWallet: () => undefined, refresh: () => undefined, cosmetics: [], skinOf: () => undefined,
  setEquipped: () => undefined, equippedSkins: {}, equippedVisuals: {}, setEquippedSkin: () => undefined, skinError: '',
})
export const useEconomy = () => useContext(Context)

export function EconomyProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().session?.user.id
  const [wallet, setWallet] = useState<Wallet>()
  const [cosmetics, setCosmetics] = useState<Cosmetic[]>([])
  const [equippedSkins, setEquippedSkins] = useState<Partial<Record<SkinTarget, string>>>({})
  const [skinError, setSkinError] = useState('')
  const refresh = useCallback(() => { if (userId) loadWallet().then(setWallet, () => undefined) }, [userId])
  useEffect(() => {
    setWallet(undefined); setEquippedSkins({}); setSkinError('')
    if (!userId) return
    refresh()
    Promise.all([loadCosmetics(), loadEquippedSkins()]).then(([catalog, equipped]) => {
      setCosmetics(catalog)
      setEquippedSkins(equipped)
    }, (e: Error) => setSkinError(e.message))
  }, [userId, refresh])
  const equippedVisuals = useMemo<EquippedVisuals>(() => {
    const visuals: EquippedVisuals = {}
    for (const [target, id] of Object.entries(equippedSkins)) {
      const cosmetic = cosmetics.find((item) => item.id === id)
      if (!cosmetic) continue
      const key = target as SkinTarget
      visuals[key] = {
        id: cosmetic.id,
        name: cosmetic.name,
        imageUrl: safeImageUrl(cosmetic.image_url) ?? null,
        palette: safePalette(cosmetic.palette) ?? null,
      }
    }
    return visuals
  }, [cosmetics, equippedSkins])
  const setEquippedSkin = useCallback((target: SkinTarget, id: string | null) => {
    setEquippedSkins((current) => {
      const next = { ...current }
      if (id) next[target] = id
      else delete next[target]
      return next
    })
  }, [])
  const value = useMemo<Economy>(() => ({
    wallet, setWallet, refresh, cosmetics,
    equipped: equippedSkins['*'] ?? null,
    setEquipped: (id) => setEquippedSkin('*', id),
    equippedSkins, equippedVisuals, setEquippedSkin, skinError,
    skinOf: (id) => safePalette(cosmetics.find((c) => c.id === id)?.palette),
  }), [wallet, refresh, cosmetics, equippedSkins, equippedVisuals, setEquippedSkin, skinError])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

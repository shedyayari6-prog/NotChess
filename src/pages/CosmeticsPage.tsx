import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { CATALOG, CLASS_NAMES } from '../data/catalog'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n } from '../i18n'
import {
  equipCosmetic, loadOwnedCosmetics, loadTransactions, type Cosmetic, type Transaction,
} from '../services/economy'
import type { Kind } from '../engine/types'
import type { EquippedVisuals, SkinTarget } from '../skins/types'
import { RARITY_COLOR, safeImageUrl, safePalette } from '../utils/economy'

const targetPiece = (target: SkinTarget) => target === '*'
  ? CATALOG.find((piece) => piece.id === 'king')!
  : CATALOG.find((piece) => piece.id === target)!

const visualForSkin = (skin: Cosmetic): EquippedVisuals[SkinTarget] => ({
  id: skin.id,
  name: skin.name,
  imageUrl: safeImageUrl(skin.image_url) ?? null,
  palette: safePalette(skin.palette) ?? null,
})

export function CosmeticsPage() {
  const { cosmetics, equippedSkins, equippedVisuals, setEquippedSkin, skinError } = useEconomy()
  const { t, tx, rarity: rarityName, dateTime } = useI18n()
  const [owned, setOwned] = useState<string[]>()
  const [history, setHistory] = useState<Transaction[]>([])
  const [target, setTarget] = useState<SkinTarget>('*')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    Promise.all([loadOwnedCosmetics(), loadTransactions()]).then(([mine, recent]) => {
      setOwned(mine)
      setHistory(recent)
    }, (e: Error) => setError(e.message))
  }, [])

  const equip = async (id: string | null, piece: SkinTarget = target) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await equipCosmetic(id, piece)
      setEquippedSkin(piece, id)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!owned) return error ? <p role="alert">{tx(error)}</p> : <p role="status">{t('skins.loading')}</p>

  const selectedPiece = targetPiece(target)
  const selectedSpecial = selectedPiece.isSpecial ? selectedPiece.id as Kind : undefined
  const visible = cosmetics.filter((skin) => skin.active || owned.includes(skin.id))
    .filter((skin) => (skin.target_piece === '*' || skin.target_piece === target)
      && (!selectedPiece.isSpecial || Boolean(skin.image_url)))
  const activeId = equippedSkins[target] ?? (target === '*' ? undefined : equippedSkins['*'])
  const inherited = !equippedSkins[target] && target !== '*' && Boolean(equippedSkins['*'])

  const targetOptions: { id: SkinTarget; label: string }[] = [
    { id: '*', label: t('skin.allPieces') },
    ...(['k', 'q', 'r', 'b', 'n', 'p'] as const).map((id) => ({ id, label: tx(CLASS_NAMES[id]) })),
    ...CATALOG.filter((piece) => piece.isSpecial).map((piece) => ({ id: piece.id as Kind, label: tx(piece.name) })),
  ]

  return (
    <div className="space-y-5">
      <header className="panel space-y-3 border-2 border-gold/50 bg-[#21172f]/90 p-4 sm:p-6">
        <p className="text-xs font-black uppercase tracking-[.22em] text-purple-200">{t('skins.eyebrow')}</p>
        <h1 className="font-display text-3xl text-gold">{t('skins.title')}</h1>
        <p className="max-w-3xl text-sm text-slate-200">
          {t('skins.intro')}
        </p>
        <label className="flex flex-wrap items-center gap-2 font-bold">
          {t('skins.customize')}
          <select className="input-game min-w-48 rounded-lg p-2" value={target} onChange={(e) => setTarget(e.target.value as SkinTarget)}>
            {targetOptions.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
          <span className="text-sm text-slate-300">{t('skins.current', { piece: tx(selectedPiece.name) })}</span>
        </label>
        <div className="flex items-center gap-3">
          <div className="grid size-16 place-items-center rounded-xl border border-gold/60 bg-black/30 p-1">
            <PieceIcon type={selectedPiece.class} color="w" special={selectedSpecial}
              visual={equippedVisuals[target] ?? equippedVisuals['*']} />
          </div>
          <div>
            <strong>{activeId ? tx(cosmetics.find((skin) => skin.id === activeId)?.name ?? t('skins.equippedSkin')) : t('skins.classic')}</strong>
            <p className="text-xs text-slate-300">{inherited ? t('skins.inherited') : t('skins.savedFor', { target: targetOptions.find((option) => option.id === target)?.label ?? '' })}</p>
          </div>
          {equippedSkins[target] && <Button disabled={busy} onClick={() => equip(null)}>{t('skins.unequip')}</Button>}
          {inherited && <Button disabled={busy} onClick={() => equip(null, '*')}>{t('skins.unequipAll')}</Button>}
        </div>
      </header>

      {(error || skinError) && <p role="alert" className="rounded border border-red-500 bg-red-950/60 p-3">{tx(error || skinError || '')}</p>}

      <section className="space-y-3" aria-label={t('skins.available')}>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl text-gold">{t('skins.compatible')}</h2>
            <p className="text-sm text-slate-300">{t('skins.onlyCompatible', { piece: tx(selectedPiece.name) })}</p>
          </div>
          <Link to="/shop" className="text-sm font-bold text-gold underline">{t('skins.shop')}</Link>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((skin) => {
            const isOwned = owned.includes(skin.id)
            const isEquipped = activeId === skin.id
            const visual = visualForSkin(skin)
            const rarity = RARITY_COLOR[skin.rarity]?.split(' ')[1] ?? 'text-slate-200'
            return (
              <li key={skin.id} className={`panel flex min-w-0 flex-col gap-3 border-2 p-4 ${RARITY_COLOR[skin.rarity]?.split(' ')[0] ?? 'border-purple-dark'}`}>
                <div className="flex items-start gap-3">
                  <div className="grid size-20 shrink-0 place-items-center rounded-xl border border-purple-300/30 bg-black/30 p-2">
                    <PieceIcon type={selectedPiece.class} color="w" special={selectedSpecial} visual={visual} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-lg font-bold">{tx(skin.name)}</h3>
                      <span className={`text-xs font-black uppercase ${rarity}`}>{rarityName(skin.rarity)}</span>
                      {isOwned && <span className="rounded-full border border-green-300/50 bg-green-900/30 px-2 py-0.5 text-[10px] font-black uppercase text-green-200">{t('common.owned')}</span>}
                    </div>
                    <p className="mt-1 text-sm text-slate-200">{tx(skin.description)}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {skin.target_piece === '*' ? (skin.image_url ? t('skin.allPieces') : t('skin.allStandard')) : t('skin.for', { piece: tx(targetPiece(skin.target_piece).name) })}
                    </p>
                  </div>
                </div>
                {isEquipped
                  ? <span className="rounded-lg border border-gold/50 bg-gold/10 px-3 py-2 text-center font-bold text-gold">{t('skins.equipped')}</span>
                  : isOwned
                    ? <Button variant="gold" disabled={busy} onClick={() => equip(skin.id)}>{t('skins.equip', { name: tx(skin.name) })}</Button>
                    : skin.active && skin.unlock_method === 'shop'
                      ? <Link to="/shop" className="rounded-lg border border-purple-300/40 bg-purple-900/30 px-3 py-2 text-center font-bold text-purple-100">{t('skins.lockedShop')}</Link>
                      : <span className="rounded-lg border border-purple-300/30 px-3 py-2 text-center text-sm text-slate-300">{t('skins.unlockVia', { method: tx(skin.unlock_method.charAt(0).toUpperCase() + skin.unlock_method.slice(1)) })}</span>}
              </li>
            )
          })}
        </ul>
        {!visible.length && <p className="panel p-4 text-slate-300">{t('skins.none')}</p>}
      </section>

      <section className="space-y-2">
        <h2 className="font-display text-2xl">{t('skins.transactions')}</h2>
        <ul className="space-y-1 text-sm">
          {history.map((transaction) => <li key={transaction.id} className="font-mono">
            {dateTime(transaction.created_at)} · {tx(transaction.type)} · <bdi dir="ltr">{transaction.amount > 0 ? '+' : ''}{transaction.amount}</bdi> {tx(transaction.asset)}{transaction.ref_id ? ` (${transaction.ref_id})` : ''} · {tx(transaction.status)}
          </li>)}
          {!history.length && <li>{t('skins.noneYet')}</li>}
        </ul>
      </section>
    </div>
  )
}

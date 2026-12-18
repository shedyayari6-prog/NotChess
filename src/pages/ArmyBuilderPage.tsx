import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { classicArmy, MAX_SPECIALS, SLOT_CLASSES, validateArmy } from '../army/rules'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { PieceCard } from '../components/ui/PieceCard'
import { Field } from '../components/Field'
import { CATALOG, CLASS_NAMES, type CatalogPiece } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { listArmies, saveArmy } from '../services/armies'
import { loadCollection } from '../services/account'
import { equipCosmetic, loadOwnedCosmetics } from '../services/economy'
import { useEconomy } from '../hooks/useEconomy'
import { useI18n } from '../i18n'
import type { SkinTarget } from '../skins/types'
import { visualForPiece } from '../skins/types'
import type { Kind } from '../engine/types'

const piece = (id: string) => CATALOG.find((p) => p.id === id)!

export function ArmyBuilderPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const uid = useAuth().session!.user.id
  const { t, tx, rarity } = useI18n()
  const { cosmetics, equippedSkins, equippedVisuals, setEquippedSkin, skinError } = useEconomy()
  const [slots, setSlots] = useState(classicArmy)
  const [name, setName] = useState('New army')
  const [owned, setOwned] = useState<Set<string>>()
  const [ownedSkins, setOwnedSkins] = useState<Set<string>>()
  const [slot, setSlot] = useState<number>()
  const [look, setLook] = useState<CatalogPiece>()
  const [message, setMessage] = useState('')
  const [skinBusy, setSkinBusy] = useState(false)

  useEffect(() => {
    Promise.all([loadCollection(uid), id ? listArmies() : [], loadOwnedCosmetics()]).then(([mine, armies, skins]) => {
      setOwned(new Set([...CATALOG.filter((p) => !p.isSpecial).map((p) => p.id), ...mine.filter((o) => o.quantity > 0).map((o) => o.piece_id)]))
      setOwnedSkins(new Set(skins))
      const army = armies.find((a) => a.id === id)
      if (army) { setSlots(army.slots); setName(army.name) } else if (id) setMessage('Army not found.')
    }, (e: Error) => { setMessage(e.message); setOwned(new Set()); setOwnedSkins(new Set()) })
  }, [uid, id])
  if (!owned || !ownedSkins) return <p role="status">{message ? tx(message) : t('common.loading')}</p>

  const errors = validateArmy(slots, owned)
  const specials = slots.filter((s) => piece(s).isSpecial).length
  const fits = (p: CatalogPiece, pos: number) => p.class === SLOT_CLASSES[pos]

  function assign(pos: number, p: CatalogPiece) {
    const copy = slots.map((s, i) => (i === pos ? p.id : s))
    const why = !fits(p, pos) ? t('builder.cannotFit', { name: tx(p.name), slot: tx(CLASS_NAMES[SLOT_CLASSES[pos]]) })
      : !owned!.has(p.id) ? t('builder.notOwned', { name: tx(p.name) })
      : p.isSpecial && slots.some((s, i) => s === p.id && i !== pos) ? t('builder.already', { name: tx(p.name) })
      : copy.filter((s) => piece(s).isSpecial).length > MAX_SPECIALS ? t('builder.maxSpecials') : ''
    setMessage(why)
    if (!why) setSlots(copy)
  }
  async function save() {
    try { await saveArmy(id, name, slots); navigate('/armies') } catch (e) { setMessage((e as Error).message) }
  }
  async function equipLook(skinId: string | null, target: SkinTarget) {
    if (skinBusy) return
    setSkinBusy(true)
    setMessage('')
    try { await equipCosmetic(skinId, target); setEquippedSkin(target, skinId) }
    catch (e) { setMessage((e as Error).message) }
    finally { setSkinBusy(false) }
  }

  const cell = (pos: number) => {
    const p = piece(slots[pos])
    const ring = slot === pos ? 'ring-4 ring-gold' : look && fits(look, pos) ? 'ring-4 ring-cyan-400' : ''
    return (
      <button key={pos} type="button" onClick={() => { setSlot(pos); setLook(p) }} aria-label={t('builder.slot', { n: pos + 1, name: tx(p.name) })}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => assign(pos, piece(e.dataTransfer.getData('text/plain')))}
        className={`relative aspect-square cursor-pointer ${(pos % 8 + (pos < 8 ? 1 : 2)) % 2 ? 'sq-dark' : 'sq-light'} ${ring}`}>
        <PieceIcon type={p.class} color="w" special={p.isSpecial ? p.id as Kind : undefined}
          visual={visualForPiece(equippedVisuals, p.class, p.isSpecial ? p.id as Kind : undefined)} />
      </button>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-64"><Field label={t('builder.name')} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
        <p className="panel flex items-center gap-2 px-3 py-2 font-bold" aria-label={t('builder.counters')}>
          {t('builder.counts', { pieces: slots.length, specials, max: MAX_SPECIALS })}
          <span aria-hidden className="flex gap-1">{Array.from({ length: MAX_SPECIALS }, (_, i) => <span key={i} className={`size-3 rotate-45 border ${i < specials ? 'border-gold bg-gold shadow-[0_0_8px_#facc15]' : 'border-white/40'}`} />)}</span>
        </p>
        <Button variant="gold" disabled={errors.length > 0 || !name.trim()} onClick={save}>{t('builder.save')}</Button>
        <Button onClick={() => navigate('/armies')}>{t('common.back')}</Button>
      </div>
      {[...errors, message].filter(Boolean).map((e) => <p key={e} role="alert" className="rounded-xl border-2 border-red-500 bg-red-950/70 px-3 py-2 font-bold text-red-200">⚠ {tx(e)}</p>)}
      {skinError && <p role="alert" className="rounded border border-red-500 bg-red-950/60 p-2">{tx(skinError)}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="board-frame mx-auto w-full max-w-lg" dir="ltr"><div className="board-grid grid grid-cols-8" aria-label={t('builder.formation')}>
          {Array.from({ length: 48 }, (_, i) => <div key={i} className={`aspect-square ${(i + Math.floor(i / 8)) % 2 ? 'sq-dark' : 'sq-light'} opacity-30`} />)}
          {[...Array(8).keys()].map((i) => cell(8 + i))}
          {[...Array(8).keys()].map(cell)}
        </div></div>
        <div className="space-y-3">
          <p className="text-sm">{t('builder.help')}</p>
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {CATALOG.map((p) => (
              <li key={p.id} className={slot !== undefined && !fits(p, slot) ? 'opacity-40' : ''}>
                <PieceCard piece={p} compact selected={look === p} owned={owned.has(p.id)} draggable={owned.has(p.id)}
                  onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}
                  onClick={() => { setLook(p); if (slot !== undefined) assign(slot, p) }} />
              </li>
            ))}
          </ul>
          {look && (
            <>
              <section aria-label={t('ability.details')} className="panel p-3">
                <h2 className="font-display text-xl text-gold">{tx(look.name)}</h2>
                <p>{look.species ? `${tx(look.species)} · ` : ''}{t('builder.moves', { rarity: rarity(look.rarity), class: tx(CLASS_NAMES[look.class]), movement: tx(look.movement) })}</p>
                {look.isSpecial && <p><strong>{tx(look.ability)}</strong> ({tx(look.abilityType ?? '')}): {tx(look.abilityText)}</p>}
              </section>
              <section aria-label={t('builder.appearanceOf', { name: tx(look.name) })} className="panel space-y-3 border border-gold/40 p-3">
                <div className="flex items-center gap-3">
                  <div className="size-14"><PieceIcon type={look.class} color="w" special={look.isSpecial ? look.id as Kind : undefined}
                    visual={visualForPiece(equippedVisuals, look.class, look.isSpecial ? look.id as Kind : undefined)} /></div>
                  <div><h3 className="font-display text-lg text-gold">{t('builder.appearance')}</h3>
                    <p className="text-xs text-slate-300">{t('builder.appearanceNote')}</p></div>
                </div>
                {(() => {
                  const target = (look.isSpecial ? look.id : look.class) as SkinTarget
                  const activeSkin = equippedSkins[target] ?? equippedSkins['*']
                  const compatible = cosmetics.filter((skin) => (skin.active || ownedSkins.has(skin.id))
                    && ownedSkins.has(skin.id) && (skin.target_piece === '*' || skin.target_piece === target)
                    && (!look.isSpecial || Boolean(skin.image_url)))
                  return (
                    <div className="space-y-2">
                      <p className="text-sm">{activeSkin ? t('builder.equipped', { name: tx(cosmetics.find((skin) => skin.id === activeSkin)?.name ?? 'Skin') }) : t('skins.classic')}</p>
                      <div className="flex flex-wrap gap-2">
                        {equippedSkins[target] && <Button disabled={skinBusy} onClick={() => equipLook(null, target)}>{t('skins.unequip')}</Button>}
                        {compatible.map((skin) => <Button key={skin.id} variant={activeSkin === skin.id ? 'gold' : 'purple'}
                          disabled={skinBusy || activeSkin === skin.id} onClick={() => equipLook(skin.id, target)}>
                          {tx(skin.name)}{skin.target_piece === '*' ? ` · ${t('builder.universal')}` : ''}
                        </Button>)}
                        {!compatible.length && <span className="text-sm text-slate-300">{t('builder.noSkins')} <Link className="text-gold underline" to="/cosmetics">{t('builder.browse')}</Link>.</span>}
                      </div>
                    </div>
                  )
                })()}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

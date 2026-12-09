import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { classicArmy, MAX_SPECIALS, SLOT_CLASSES, validateArmy } from '../army/rules'
import { Button } from '../components/Button'
import { PieceIcon } from '../components/chess/PieceIcon'
import { Field } from '../components/Field'
import { CATALOG, CLASS_NAMES, type CatalogPiece } from '../data/catalog'
import { useAuth } from '../hooks/useAuth'
import { listArmies, saveArmy } from '../services/armies'
import { loadCollection } from '../services/account'

const piece = (id: string) => CATALOG.find((p) => p.id === id)!

export function ArmyBuilderPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const uid = useAuth().session!.user.id
  const [slots, setSlots] = useState(classicArmy)
  const [name, setName] = useState('New army')
  const [owned, setOwned] = useState<Set<string>>()
  const [slot, setSlot] = useState<number>()
  const [look, setLook] = useState<CatalogPiece>()
  const [message, setMessage] = useState('')

  useEffect(() => {
    Promise.all([loadCollection(uid), id ? listArmies() : []]).then(([mine, armies]) => {
      setOwned(new Set([...CATALOG.filter((p) => !p.isSpecial).map((p) => p.id), ...mine.filter((o) => o.quantity > 0).map((o) => o.piece_id)]))
      const army = armies.find((a) => a.id === id)
      if (army) { setSlots(army.slots); setName(army.name) } else if (id) setMessage('Army not found.')
    }, (e: Error) => setMessage(e.message))
  }, [uid, id])
  if (!owned) return <p role="status">{message || 'Loading…'}</p>

  const errors = validateArmy(slots, owned)
  const specials = slots.filter((s) => piece(s).isSpecial).length
  const fits = (p: CatalogPiece, pos: number) => p.class === SLOT_CLASSES[pos]

  function assign(pos: number, p: CatalogPiece) {
    const copy = slots.map((s, i) => (i === pos ? p.id : s))
    const why = !fits(p, pos) ? `${p.name} cannot go in a ${CLASS_NAMES[SLOT_CLASSES[pos]]} slot.`
      : !owned!.has(p.id) ? `You do not own ${p.name}.`
      : p.isSpecial && slots.some((s, i) => s === p.id && i !== pos) ? `${p.name} is already in this army.`
      : copy.filter((s) => piece(s).isSpecial).length > MAX_SPECIALS ? 'An army may hold at most four special pieces.' : ''
    setMessage(why)
    if (!why) setSlots(copy)
  }
  async function save() {
    try { await saveArmy(id, name, slots); navigate('/armies') } catch (e) { setMessage((e as Error).message) }
  }

  const cell = (pos: number) => {
    const p = piece(slots[pos])
    const ring = slot === pos ? 'ring-4 ring-gold' : look && fits(look, pos) ? 'ring-4 ring-cyan-400' : ''
    return (
      <button key={pos} type="button" onClick={() => { setSlot(pos); setLook(p) }} aria-label={`Slot ${pos + 1}: ${p.name}`}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => assign(pos, piece(e.dataTransfer.getData('text/plain')))}
        className={`relative aspect-square cursor-pointer ${(pos % 8 + (pos < 8 ? 1 : 2)) % 2 ? 'bg-[#76589a]' : 'bg-[#e9e1f2]'} ${ring}`}>
        <PieceIcon type={p.class} color="w" />
        {p.isSpecial && <img src={p.art} alt="" className="absolute right-0 bottom-0 size-1/2 rounded-full border border-gold object-cover" />}
      </button>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-64"><Field label="Army name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></div>
        <p className="font-bold" aria-label="Counters">{slots.length}/16 pieces · {specials}/{MAX_SPECIALS} special</p>
        <Button disabled={errors.length > 0 || !name.trim()} onClick={save}>Save army</Button>
        <Button onClick={() => navigate('/armies')}>Back</Button>
      </div>
      {[...errors, message].filter(Boolean).map((e) => <p key={e} role="alert" className="text-red-400">{e}</p>)}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="mx-auto grid w-full max-w-lg grid-cols-8 border-4 border-purple-dark" aria-label="Formation">
          {Array.from({ length: 48 }, (_, i) => <div key={i} className={`aspect-square ${(i + Math.floor(i / 8)) % 2 ? 'bg-[#76589a]' : 'bg-[#e9e1f2]'} opacity-40`} />)}
          {[...Array(8).keys()].map((i) => cell(8 + i))}
          {[...Array(8).keys()].map(cell)}
        </div>
        <div className="space-y-3">
          <p className="text-sm">Pick a slot, then a piece (or drag one onto a slot). Highlighted slots accept the piece you are viewing.</p>
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {CATALOG.map((p) => (
              <li key={p.id}>
                <button type="button" draggable={owned.has(p.id)} onDragStart={(e) => e.dataTransfer.setData('text/plain', p.id)}
                  onClick={() => { setLook(p); if (slot !== undefined) assign(slot, p) }}
                  className={`w-full cursor-pointer rounded-lg border bg-surface p-1 text-sm ${look === p ? 'border-gold' : 'border-purple-dark'} ${slot !== undefined && !fits(p, slot) ? 'opacity-40' : ''}`}>
                  <span className={`mx-auto block h-14 w-10 ${owned.has(p.id) ? '' : 'grayscale'}`}>
                    {p.isSpecial ? <img src={p.art} alt="" className="h-full w-full object-contain" /> : <PieceIcon type={p.class} color="w" />}
                  </span>
                  {p.name}{p.isSpecial && ' ★'}<span className="block text-gold">{owned.has(p.id) ? CLASS_NAMES[p.class] : 'Not owned'}</span>
                </button>
              </li>
            ))}
          </ul>
          {look && (
            <section aria-label="Piece details" className="rounded-lg border border-gold bg-surface p-3">
              <h2 className="font-display text-xl text-gold">{look.name}</h2>
              <p>{look.rarity} {CLASS_NAMES[look.class]}. Moves: {look.movement}.</p>
              {look.isSpecial && <p><strong>{look.ability}</strong> ({look.abilityType}): {look.abilityText}</p>}
            </section>
          )}
        </div>
      </div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { armiesToSetup, classicArmy, MAX_SPECIALS, SLOT_CLASSES, slotSquare, validateArmy } from '../army/rules'
import { useAuth } from '../hooks/useAuth'
import { useEconomy } from '../hooks/useEconomy'
import { listArmies, type Army } from '../services/armies'
import { PlayerBar } from '../components/ui/PlayerBar'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { AbilityPanel } from '../components/chess/AbilityPanel'
import { Board } from '../components/chess/Board'
import { MoveHistory } from '../components/chess/MoveHistory'
import { colorNames, PieceIcon, pieceNames } from '../components/chess/PieceIcon'
import { CATALOG, CLASS_NAMES } from '../data/catalog'
import { PIECES } from '../engine/pieces'
import type { Color, Promotion } from '../engine/types'
import { useGameSounds } from '../hooks/useGameSounds'
import { useChessGame } from '../hooks/useChessGame'

const DEMO = classicArmy()
Object.assign(DEMO, { 2: 'iceMage', 3: 'dragon', 5: 'wizard', 11: 'teleporter' })

type Ask = 'new' | 'restart' | 'resign' | 'draw'

export function GamePage() {
  const { session } = useAuth()
  const { equippedVisuals } = useEconomy()
  const [armies, setArmies] = useState<Army[]>([])
  const [pick, setPick] = useState({ w: 'demo', b: 'demo' })
  const [customArmies, setCustomArmies] = useState({ w: classicArmy(), b: classicArmy() })
  const [armyEditor, setArmyEditor] = useState<Color>()
  const [armyError, setArmyError] = useState('')
  useEffect(() => {
    if (!session) return
    listArmies().then((list) => {
      setArmies(list)
      const main = list.find((a) => a.is_default)
      if (main) setPick({ w: main.id, b: main.id })
    }, () => undefined)
  }, [session])
  const slotsOf = (v: string, color: Color) => v === 'demo' ? DEMO
    : v === 'classic' ? classicArmy()
    : v === 'custom' ? customArmies[color]
    : armies.find((a) => a.id === v)?.slots ?? classicArmy()
  const setup = useMemo(() => armiesToSetup(slotsOf(pick.w, 'w'), slotsOf(pick.b, 'b')), [pick, customArmies, armies])
  const availablePieces = useMemo(() => new Set(CATALOG.map((p) => p.id)), [])
  const editCustomSlot = (color: Color, pos: number, id: string) => {
    const next = [...customArmies[color]]
    next[pos] = id
    const error = validateArmy(next, availablePieces)[0]
    if (error) { setArmyError(error); return }
    setCustomArmies({ ...customArmies, [color]: next })
    setArmyError('')
  }
  const game = useChessGame(setup)
  const [flipped, setFlipped] = useState(false)
  const [swapped, setSwapped] = useState(false)
  const [showHistory, setShowHistory] = useState(true)
  const [ask, setAsk] = useState<Ask>()
  const name = (c: Color) => ((c === 'w') !== swapped ? 'Player 1' : 'Player 2')
  useGameSounds(game.history, game.result, game.inCheck)
  const { result, turn } = game
  const over = Boolean(result)

  const status = !result
    ? `${colorNames[turn]}’s turn${game.inCheck ? ': check!' : ''}`
    : result.winner
      ? `Game over: ${colorNames[result.winner]} wins by ${result.reason}`
      : `Game over: draw by ${result.reason}`

  function run(action: Ask) {
    if (action === 'resign') game.resign(turn)
    else if (action === 'draw') game.end({ winner: null, reason: 'agreement' })
    else {
      game.reset()
      if (action === 'new') { setSwapped(!swapped); setFlipped(false) }
    }
    setAsk(undefined)
  }
  // Only confirm when a game in progress would be lost.
  const restart = (a: 'new' | 'restart') => (over || !game.history.length ? run(a) : setAsk(a))

  const player = (c: Color) => (
    <PlayerBar name={`${name(c)}`} label={colorNames[c]} color={c} active={!over && turn === c}>
      {/* Pieces this player has taken; the latest is ringed. */}
      {game.captured[c === 'w' ? 'b' : 'w'].map((type, i, all) => (
        <span key={i} title={pieceNames[type]}
          className={`size-6 ${i === all.length - 1 && game.lastMove?.captured && turn !== c ? 'rounded ring-2 ring-red-500' : ''}`}>
          <PieceIcon type={type} color={c === 'w' ? 'b' : 'w'} />
        </span>
      ))}
    </PlayerBar>
  )

  const titles = {
    new: 'Start a new game and swap colours?',
    restart: 'Restart this game?',
    resign: `${colorNames[turn]} resigns?`,
    draw: `${colorNames[turn]} offers a draw`,
  }
  const pieceLabel = (square: string) => {
    const piece = game.pieces.find((p) => p.square === square)
    if (!piece) return square
    const name = piece.special ? PIECES[piece.special].name : pieceNames[piece.type]
    return `${colorNames[piece.color]} ${name} (${square})`
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        {player(flipped ? 'w' : 'b')}
        <Board game={game} flipped={flipped} visuals={{ w: equippedVisuals, b: equippedVisuals }} onSelect={game.select} onDrop={game.drop} />
        {player(flipped ? 'b' : 'w')}
      </div>
      <aside className="flex flex-col gap-3">
        <h1 className="font-display text-3xl text-gold">Pass &amp; Play</h1>
        <p role="status" className={`panel px-3 py-2 text-xl font-bold ${game.inCheck || over ? 'text-gold' : ''}`}>{status}</p>
        {game.claim && !over && (
          <Button onClick={() => game.end({ winner: null, reason: game.claim! })}>Claim draw: {game.claim}</Button>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => restart('new')}>New game</Button>
          <Button onClick={() => restart('restart')}>Restart game</Button>
          <Button onClick={() => setFlipped(!flipped)}>Flip board</Button>
          <Button onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory}>Move history</Button>
          <Button disabled={over} onClick={() => setAsk('draw')}>Offer draw</Button>
          <Button disabled={over} onClick={() => setAsk('resign')}>Resign</Button>
        </div>
        {game.events.map((e) => <p key={e} role="alert" className="animate-[pulse_0.6s_3] rounded border border-cyan-400 p-2">{e}</p>)}
        {game.effects.filter((e) => e.type === 'resurrect').map((e) => (
          <p key={e.id}>{colorNames[e.owner]} Phoenix returns to {e.piece!.home} in {e.turns} of its turns.</p>
        ))}
        {game.effects.filter((e) => e.type === 'shadowEscape').map((e) => (
          <p key={e.id} role="status" className="rounded border border-fuchsia-400 bg-purple-950/60 p-2 text-fuchsia-200">
            Shadow Horse must move this turn or it will be eliminated. {e.turns}
          </p>
        ))}
        {game.effects.filter((e) => e.type === 'iceTrail').map((e) => (
          <p key={e.id} role="status" className="rounded border border-cyan-400 bg-cyan-950/50 p-2 text-cyan-100">
            Ice Horse trail expires at its next turn. {e.turns}
          </p>
        ))}
        <AbilityPanel game={game} />
        <fieldset disabled={game.history.length > 0} className="text-sm disabled:opacity-50">
          <legend>Armies (choose before the first move)</legend>
          {(['w', 'b'] as Color[]).map((c) => (
            <div key={c} className="block">
              <label>{colorNames[c]}{' '}
                <select value={pick[c]} onChange={(e) => setPick({ ...pick, [c]: e.target.value })} className="bg-surface">
                  <option value="classic">Classic</option>
                  <option value="demo">Demo (4 specials)</option>
                  <option value="custom">Custom (any catalog pieces)</option>
                  {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              {pick[c] === 'custom' && (
                <Button onClick={() => { setArmyEditor(c); setArmyError('') }}>Customize {colorNames[c]}</Button>
              )}
            </div>
          ))}
        </fieldset>
        {showHistory && <MoveHistory history={game.history} />}
      </aside>

      {game.pending && (
        <Dialog title="Promote pawn to" onCancel={game.cancelPromotion}>
          {(['q', 'r', 'b', 'n'] as Promotion[]).map((p) => (
            <button key={p} type="button" aria-label={pieceNames[p]} onClick={() => game.promote(p)}
              className="size-14 cursor-pointer rounded-md bg-[#76589a] hover:bg-purple">
              <PieceIcon type={p} color={turn} />
            </button>
          ))}
        </Dialog>
      )}
      {game.sacrificePending && (
        <Dialog title="Confirm Sacrifice Ritual" onCancel={game.cancelSacrifice}>
          <div className="w-full text-left">
            <p className="font-bold text-purple-200">These friendly pieces will disappear:</p>
            <ul className="my-2 list-inside list-disc">
              {game.sacrificePending.sacrifices.map((square) => <li key={square}>{pieceLabel(square)}</li>)}
            </ul>
            <p className="mb-3 text-fuchsia-200">Enemy target: {pieceLabel(game.sacrificePending.target)}</p>
            <Button onClick={game.confirmSacrifice}>Confirm Ritual</Button>
          </div>
        </Dialog>
      )}
      {armyEditor && (
        <Dialog title={`Customize ${colorNames[armyEditor]} army`} onCancel={() => setArmyEditor(undefined)} wide>
          <div className="w-full space-y-3 text-left">
            <p>All catalog pieces are available for this local game, regardless of collection ownership. Keep the standard formation, one King, matching piece slots, and at most {MAX_SPECIALS} unique specials.</p>
            <p className="font-bold text-gold">
              {customArmies[armyEditor].filter((id) => CATALOG.find((piece) => piece.id === id)?.isSpecial).length}/{MAX_SPECIALS} special pieces
            </p>
            {[0, 8].map((start) => (
              <section key={start}>
                <h3 className="mb-1 font-bold">{start === 0 ? 'Back rank' : 'Pawns'}</h3>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                  {customArmies[armyEditor].slice(start, start + 8).map((id, i) => {
                    const pos = start + i
                    const square = slotSquare(armyEditor, pos)
                    return (
                      <label key={pos} className="min-w-0 text-xs">
                        <span className="block">{square} · {CLASS_NAMES[SLOT_CLASSES[pos]]}</span>
                        <select aria-label={`${colorNames[armyEditor]} ${square} piece`} value={id}
                          onChange={(e) => editCustomSlot(armyEditor, pos, e.target.value)}
                          className="w-full min-w-0 rounded bg-surface px-1 py-1">
                          {CATALOG.filter((piece) => piece.class === SLOT_CLASSES[pos]).map((piece) => (
                            <option key={piece.id} value={piece.id}>{piece.name}{piece.isSpecial ? ' *' : ''}</option>
                          ))}
                        </select>
                      </label>
                    )
                  })}
                </div>
              </section>
            ))}
            {armyError && <p role="alert" className="rounded border border-red-500 bg-red-950/70 px-3 py-2 text-red-200">{armyError}</p>}
          </div>
        </Dialog>
      )}
      {ask && (
        <Dialog title={titles[ask]} onCancel={() => setAsk(undefined)}>
          <Button onClick={() => run(ask)}>{ask === 'draw' ? `${colorNames[turn === 'w' ? 'b' : 'w']} accepts` : 'Confirm'}</Button>
        </Dialog>
      )}
    </div>
  )
}

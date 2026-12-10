import { useEffect, useMemo, useState } from 'react'
import { armiesToSetup, classicArmy } from '../army/rules'
import { useAuth } from '../hooks/useAuth'
import { listArmies, type Army } from '../services/armies'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { AbilityPanel } from '../components/chess/AbilityPanel'
import { Board } from '../components/chess/Board'
import { MoveHistory } from '../components/chess/MoveHistory'
import { colorNames, PieceIcon, pieceNames } from '../components/chess/PieceIcon'
import type { Color, Promotion } from '../engine/types'
import { useGameSounds } from '../hooks/useGameSounds'
import { useChessGame } from '../hooks/useChessGame'

const DEMO = classicArmy()
Object.assign(DEMO, { 2: 'iceMage', 3: 'dragon', 5: 'wizard', 11: 'teleporter' })

type Ask = 'new' | 'restart' | 'resign' | 'draw'

export function GamePage() {
  const { session } = useAuth()
  const [armies, setArmies] = useState<Army[]>([])
  const [pick, setPick] = useState({ w: 'demo', b: 'demo' })
  useEffect(() => {
    if (!session) return
    listArmies().then((list) => {
      setArmies(list)
      const main = list.find((a) => a.is_default)
      if (main) setPick({ w: main.id, b: main.id })
    }, () => undefined)
  }, [session])
  const slotsOf = (v: string) => (v === 'demo' ? DEMO : v === 'classic' ? classicArmy() : armies.find((a) => a.id === v)?.slots ?? classicArmy())
  const setup = useMemo(() => armiesToSetup(slotsOf(pick.w), slotsOf(pick.b)), [pick, armies]) // eslint-disable-line react-hooks/exhaustive-deps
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
    <div className={`flex min-h-12 items-center gap-2 rounded-md border px-3 ${!over && turn === c ? 'border-gold bg-surface' : 'border-transparent'}`}>
      <span className={`size-4 rounded-full border border-white ${c === 'w' ? 'bg-white' : 'bg-black'}`} />
      <span className="font-bold whitespace-nowrap">{name(c)} ({colorNames[c]})</span>
      {/* Pieces this player has taken; the latest is ringed. */}
      <span className="flex flex-wrap" aria-label="Captured pieces">
        {game.captured[c === 'w' ? 'b' : 'w'].map((type, i, all) => (
          <span key={i} title={pieceNames[type]}
            className={`size-6 ${i === all.length - 1 && game.lastMove?.captured && turn !== c ? 'rounded ring-2 ring-red-500' : ''}`}>
            <PieceIcon type={type} color={c === 'w' ? 'b' : 'w'} />
          </span>
        ))}
      </span>
    </div>
  )

  const titles = {
    new: 'Start a new game and swap colours?',
    restart: 'Restart this game?',
    resign: `${colorNames[turn]} resigns?`,
    draw: `${colorNames[turn]} offers a draw`,
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="mx-auto flex w-full max-w-[min(100%,calc(100dvh-14rem))] min-w-0 flex-col gap-2">
        {player(flipped ? 'w' : 'b')}
        <Board game={game} flipped={flipped} onSelect={game.select} />
        {player(flipped ? 'b' : 'w')}
      </div>
      <aside className="flex flex-col gap-3">
        <h1 className="font-display text-3xl text-gold">NotChess</h1>
        <p role="status" className={`text-xl font-bold ${game.inCheck || over ? 'text-gold' : ''}`}>{status}</p>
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
        <AbilityPanel game={game} />
        <fieldset disabled={game.history.length > 0} className="text-sm disabled:opacity-50">
          <legend>Armies (choose before the first move)</legend>
          {(['w', 'b'] as Color[]).map((c) => (
            <label key={c} className="block">{colorNames[c]}{' '}
              <select value={pick[c]} onChange={(e) => setPick({ ...pick, [c]: e.target.value })} className="bg-surface">
                <option value="classic">Classic</option>
                <option value="demo">Demo (4 specials)</option>
                {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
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
      {ask && (
        <Dialog title={titles[ask]} onCancel={() => setAsk(undefined)}>
          <Button onClick={() => run(ask)}>{ask === 'draw' ? `${colorNames[turn === 'w' ? 'b' : 'w']} accepts` : 'Confirm'}</Button>
        </Dialog>
      )}
    </div>
  )
}

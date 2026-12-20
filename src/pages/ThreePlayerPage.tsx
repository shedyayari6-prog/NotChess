import { useEffect, useMemo, useState } from 'react'
import { classicArmy } from '../army/rules'
import { GameView } from '../components/three/GameView'
import { PLAYER_STYLE } from '../components/three/players'
import { armiesToSetup3 } from '../engine3/armies3'
import type { Player } from '../engine3/types'
import { useAuth } from '../hooks/useAuth'
import { useThreePlayerGame } from '../hooks/useThreePlayerGame'
import { useI18n } from '../i18n'
import { listArmies, type Army } from '../services/armies'

const DEMO = classicArmy()
Object.assign(DEMO, { 2: 'iceMage', 3: 'dragon', 5: 'wizard', 11: 'teleporter' })

/** Pass-and-play on one device: 3 players, or 4 with the toggle. */
export function ThreePlayerPage() {
  const { session } = useAuth()
  const { t } = useI18n()
  const [armies, setArmies] = useState<Army[]>([])
  const [four, setFour] = useState(false)
  const [pick, setPick] = useState<Record<Player, string>>({ r: 'demo', b: 'demo', y: 'demo', g: 'demo' })
  useEffect(() => {
    if (!session) return
    listArmies().then(setArmies, () => undefined)
  }, [session])
  const seats = useMemo<Player[]>(() => (four ? ['r', 'b', 'y', 'g'] : ['r', 'b', 'y']), [four])
  const setup = useMemo(() => {
    const slotsOf = (v: string) => v === 'demo' ? DEMO : v === 'classic' ? classicArmy() : armies.find((a) => a.id === v)?.slots ?? classicArmy()
    return armiesToSetup3({ r: slotsOf(pick.r), b: slotsOf(pick.b), y: slotsOf(pick.y), g: slotsOf(pick.g) }, seats)
  }, [pick, armies, seats])
  const game = useThreePlayerGame(setup)

  return (
    <GameView game={game} local={{
      started: game.started, onNew: game.reset, onRestart: game.reset,
      armies: (
        <fieldset disabled={game.started} className="text-sm disabled:opacity-50">
          <legend>{t('three.armies')}</legend>
          <label className="mb-1 block"><input type="checkbox" checked={four} onChange={(e) => setFour(e.target.checked)} /> {t('three.fourPlayers')}</label>
          {seats.map((c) => (
            <label key={c} className="block">
              <span style={{ color: PLAYER_STYLE[c].hex }} className="font-bold">{t(PLAYER_STYLE[c].name)}</span>{' '}
              <select value={pick[c]} onChange={(e) => setPick({ ...pick, [c]: e.target.value })} className="bg-surface">
                <option value="classic">{t('three.armyClassic')}</option>
                <option value="demo">{t('three.armyDemo')}</option>
                {armies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </label>
          ))}
        </fieldset>
      ),
    }} />
  )
}

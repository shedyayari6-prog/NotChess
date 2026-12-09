import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { CATALOG } from '../data/catalog'
import { deleteArmy, duplicateArmy, listArmies, setDefaultArmy, type Army } from '../services/armies'

export function ArmiesPage() {
  const [armies, setArmies] = useState<Army[]>()
  const [error, setError] = useState('')
  const [doomed, setDoomed] = useState<Army>()
  const load = () => listArmies().then(setArmies, (e: Error) => setError(e.message))
  useEffect(() => { load() }, [])
  const act = (job: Promise<unknown>) => job.then(() => { setError(''); return load() }, (e: Error) => setError(e.message))

  if (!armies) return <p role="status">{error || 'Loading armies…'}</p>
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-3xl text-gold">Armies</h1>
        <Link to="/armies/new" className="rounded-md border border-gold px-3 py-2 font-bold">New army</Link>
      </div>
      {error && <p role="alert" className="text-red-400">{error}</p>}
      {!armies.length && <p>No armies yet. Build one, or play with the classic setup.</p>}
      <ul className="space-y-2">
        {armies.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-purple-dark bg-surface p-3">
            <strong className="mr-auto">{a.name}{a.is_default && <span className="ml-2 text-gold">★ Default</span>}</strong>
            <span>{a.slots.filter((s) => CATALOG.find((p) => p.id === s)?.isSpecial).length}/4 special</span>
            <Link to={`/armies/${a.id}`} className="rounded-md border border-purple px-3 py-2 font-bold">Edit</Link>
            <Button onClick={() => act(duplicateArmy(a.id))}>Duplicate</Button>
            <Button disabled={a.is_default} onClick={() => act(setDefaultArmy(a.id))}>Make default</Button>
            <Button onClick={() => setDoomed(a)}>Delete</Button>
          </li>
        ))}
      </ul>
      {doomed && (
        <Dialog title={`Delete “${doomed.name}”?`} onCancel={() => setDoomed(undefined)}>
          <Button onClick={() => { act(deleteArmy(doomed.id)); setDoomed(undefined) }}>Delete</Button>
        </Dialog>
      )}
    </div>
  )
}

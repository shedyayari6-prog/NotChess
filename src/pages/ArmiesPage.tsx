import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '../components/Button'
import { Dialog } from '../components/Dialog'
import { CATALOG } from '../data/catalog'
import { useI18n } from '../i18n'
import { deleteArmy, duplicateArmy, listArmies, setDefaultArmy, type Army } from '../services/armies'

export function ArmiesPage() {
  const { t, tx } = useI18n()
  const [armies, setArmies] = useState<Army[]>()
  const [error, setError] = useState('')
  const [doomed, setDoomed] = useState<Army>()
  const load = () => listArmies().then(setArmies, (e: Error) => setError(e.message))
  useEffect(() => { load() }, [])
  const act = (job: Promise<unknown>) => job.then(() => { setError(''); return load() }, (e: Error) => setError(e.message))

  if (!armies) return <p role="status">{error ? tx(error) : t('armies.loading')}</p>
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-3xl text-gold">{t('armies.title')}</h1>
        <Link to="/armies/new" className="btn-game btn-gold">{t('armies.new')}</Link>
      </div>
      {error && <p role="alert" className="text-red-400">{tx(error)}</p>}
      {!armies.length && <p>{t('armies.none')}</p>}
      <ul className="space-y-2">
        {armies.map((a) => (
          <li key={a.id} className="panel flex flex-wrap items-center gap-2 p-3">
            <strong className="me-auto">{a.name}{a.is_default && <span className="ms-2 text-gold">{t('armies.default')}</span>}</strong>
            <span>{t('armies.special', { n: a.slots.filter((s) => CATALOG.find((p) => p.id === s)?.isSpecial).length })}</span>
            <Link to={`/armies/${a.id}`} className="btn-game">{t('common.edit')}</Link>
            <Button onClick={() => act(duplicateArmy(a.id))}>{t('armies.duplicate')}</Button>
            <Button disabled={a.is_default} onClick={() => act(setDefaultArmy(a.id))}>{t('armies.makeDefault')}</Button>
            <Button onClick={() => setDoomed(a)}>{t('common.delete')}</Button>
          </li>
        ))}
      </ul>
      {doomed && (
        <Dialog title={t('armies.deleteTitle', { name: doomed.name })} onCancel={() => setDoomed(undefined)}>
          <Button onClick={() => { act(deleteArmy(doomed.id)); setDoomed(undefined) }}>{t('common.delete')}</Button>
        </Dialog>
      )}
    </div>
  )
}

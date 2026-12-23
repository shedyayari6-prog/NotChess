import { useEffect, useRef, useState } from 'react'
import type { Player } from '../engine3/types'
import { MAX_CHAT, useRoomChat } from '../hooks/useRoomChat'
import { useI18n } from '../i18n'

const COLORS: Record<Player, string> = { r: '#f87171', b: '#60a5fa', y: '#facc15', g: '#4ade80' }

export function RoomChat({ code, you, names }: { code: string; you: Player; names: Partial<Record<Player, string>> }) {
  const { t } = useI18n()
  const { messages, connected, peers, send } = useRoomChat(code, you)
  const [open, setOpen] = useState(false)
  const [to, setTo] = useState<Player>()
  const [text, setText] = useState('')
  const [seen, setSeen] = useState(-1)
  const end = useRef<HTMLDivElement>(null)
  const unread = messages.filter((m) => m.id > seen && m.from !== you).length
  const last = messages[messages.length - 1]?.id ?? -1
  useEffect(() => { if (open) { setSeen(last); end.current?.scrollIntoView?.({ block: 'nearest' }) } }, [open, last])
  const who = (p: Player) => <strong style={{ color: COLORS[p] }}>{p === you ? t('online.you') : names[p]}</strong>
  const submit = async () => {
    const value = text.trim()
    if (value && await send(value, to)) setText('')
  }
  return (
    <div className="fixed bottom-20 end-3 z-40 flex flex-col items-end gap-2">
      {open && (
        <section aria-label={t('chat.title')} className="panel flex w-[min(20rem,calc(100vw-1.5rem))] flex-col gap-2 p-3" style={{ background: '#1c1630' }}>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t('chat.to')}>
            {[undefined, ...(Object.keys(names) as Player[]).filter((p) => p !== you)].map((p) => (
              <button key={p ?? 'all'} type="button" aria-pressed={to === p} disabled={!!p && !peers.includes(p)} onClick={() => setTo(p)}
                className={`rounded-full border-2 px-3 py-1 text-sm font-bold disabled:opacity-40 ${to === p ? 'border-gold' : 'border-purple-dark'}`}
                style={p ? { color: COLORS[p] } : undefined}>
                {p ? `🔒 ${names[p]}` : t('chat.everyone')}
              </button>
            ))}
          </div>
          <div role="log" className="h-52 overflow-y-auto break-words text-sm">
            {!messages.length && <p className="opacity-60">{t('chat.empty')}</p>}
            {messages.map((m) => (
              <p key={m.id} dir="auto" className={m.to ? 'mb-1 rounded bg-white/10 px-1 italic' : 'mb-1'}>
                {m.to && '🔒 '}{who(m.from)}{m.to && <> → {who(m.to)}</>}: {m.text}
              </p>
            ))}
            <div ref={end} />
          </div>
          {!connected && <p role="status" className="text-xs text-red-400">{t('chat.offline')}</p>}
          <div className="flex gap-1">
            <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void submit() }}
              maxLength={MAX_CHAT} aria-label={t('chat.placeholder')} placeholder={t('chat.placeholder')} className="min-w-0 flex-1 rounded-lg border border-purple-dark bg-bg p-2" />
            <button type="button" disabled={!connected || !text.trim()} onClick={() => void submit()} className="rounded-lg border-2 border-gold px-3 font-bold disabled:opacity-40">{t('chat.send')}</button>
          </div>
        </section>
      )}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-full border-2 border-gold px-4 py-2 font-bold shadow-lg" style={{ background: '#1c1630' }}>
        💬 {t('chat.title')}{!open && unread > 0 && <span className="ms-2 rounded-full bg-red-600 px-2 text-sm text-white">{unread}</span>}
      </button>
    </div>
  )
}

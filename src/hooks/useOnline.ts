import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, MatchView, ServerMessage } from '../online/protocol'

export const MULTIPLAYER_URL = import.meta.env.VITE_MULTIPLAYER_URL

export function useOnline(getToken: () => string | undefined) {
  const [status, setStatus] = useState<'connecting' | 'open' | 'closed'>('closed')
  const [match, setMatch] = useState<MatchView>()
  const [room, setRoom] = useState<string>()
  const [queued, setQueued] = useState(false)
  const [error, setError] = useState('')
  const socket = useRef<WebSocket>(undefined)

  useEffect(() => {
    if (!MULTIPLAYER_URL) return
    let stopped = false, retry = 0, timer = 0
    const connect = () => {
      setStatus('connecting')
      const ws = (socket.current = new WebSocket(MULTIPLAYER_URL))
      ws.onopen = () => { retry = 0; ws.send(JSON.stringify({ t: 'auth', token: getToken() })) }
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data) as ServerMessage
        if (m.t === 'ready') setStatus('open')
        else if (m.t === 'state') { setMatch(m.match); setQueued(false); setRoom(undefined) }
        else if (m.t === 'queued') setQueued(true)
        else if (m.t === 'cancelled') { setQueued(false); setRoom(undefined) }
        else if (m.t === 'room') setRoom(m.code)
        else if (m.t === 'error') setError(m.message)
      }
      ws.onclose = () => {
        setStatus('closed'); setQueued(false); setRoom(undefined)
        if (!stopped) timer = window.setTimeout(connect, Math.min(1000 * 2 ** retry++, 10_000)) // keeps the same match on return
      }
    }
    connect()
    return () => { stopped = true; clearTimeout(timer); socket.current?.close() }
  }, [getToken])

  const send = useCallback((m: ClientMessage) => { setError(''); socket.current?.send(JSON.stringify(m)) }, [])
  return { status, match, room, queued, error, send, leave: () => setMatch(undefined) }
}

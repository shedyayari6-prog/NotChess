import { useCallback, useEffect, useRef, useState } from 'react'
import type { ClientMessage, MatchView, RoomView, ServerMessage } from '../online/protocol'

export const MULTIPLAYER_URL = import.meta.env.VITE_MULTIPLAYER_URL

const MAX_RETRY_MS = 10_000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function isMatchView(value: unknown): value is MatchView {
  if (!isRecord(value)) return false
  if (typeof value.id !== 'string' || typeof value.classic !== 'boolean') return false
  if (value.mode !== 'casual' && value.mode !== 'ranked' && value.mode !== 'friend') return false
  if (value.tc !== '5+3' && value.tc !== '10+5' && value.tc !== '15+10') return false
  if (value.you !== 'w' && value.you !== 'b') return false
  if (!isRecord(value.setup) || !Array.isArray(value.actions)) return false
  if (!isRecord(value.clock) ||
    typeof value.clock.w !== 'number' ||
    typeof value.clock.b !== 'number' ||
    typeof value.clock.now !== 'number') return false
  if (!Array.isArray(value.players)) return false
  return value.players.every((player) => isRecord(player)
    && (player.color === 'w' || player.color === 'b')
    && typeof player.name === 'string'
    && Array.isArray(player.army)
    && player.army.every((id) => typeof id === 'string')
    && typeof player.online === 'boolean'
    && isRecord(player.visuals)
    && Object.values(player.visuals).every((visual) => isRecord(visual)
      && typeof visual.id === 'string'
      && typeof visual.name === 'string'
      && (visual.imageUrl === null || typeof visual.imageUrl === 'string')
      && (visual.palette === null || isRecord(visual.palette))))
}

function isRoomView(value: unknown): value is RoomView {
  return isRecord(value) && typeof value.code === 'string' && (value.size === 3 || value.size === 4)
    && (value.phase === 'lobby' || value.phase === 'playing' || value.phase === 'over')
    && isRecord(value.setup) && Array.isArray(value.actions) && Array.isArray(value.seats)
    && value.seats.every((s) => isRecord(s) && typeof s.name === 'string' && typeof s.online === 'boolean')
}

function parseServerMessage(value: unknown): ServerMessage | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const message: unknown = JSON.parse(value)
    if (!isRecord(message) || typeof message.t !== 'string') return undefined
    switch (message.t) {
      case 'ready':
      case 'queued':
      case 'cancelled':
        return message as ServerMessage
      case 'room':
        return typeof message.code === 'string' ? message as ServerMessage : undefined
      case 'state':
        return isMatchView(message.match) ? message as ServerMessage : undefined
      case 'mp.state':
        return isRoomView(message.room) ? message as ServerMessage : undefined
      case 'mp.closed':
        return typeof message.reason === 'string' ? message as ServerMessage : undefined
      case 'error':
        return typeof message.code === 'string' && typeof message.message === 'string'
          ? message as ServerMessage
          : undefined
      default:
        return undefined
    }
  } catch {
    return undefined
  }
}

export function useOnline(getToken: () => string | undefined) {
  const [status, setStatus] = useState<'connecting' | 'open' | 'closed'>('closed')
  const [match, setMatch] = useState<MatchView>()
  const [room, setRoom] = useState<string>()
  const [multi, setMulti] = useState<RoomView>()
  const [closed, setClosed] = useState<string>()
  const [queued, setQueued] = useState(false)
  const [error, setError] = useState('')
  const socket = useRef<WebSocket | undefined>(undefined)
  const timer = useRef<number | undefined>(undefined)
  const retry = useRef(0)
  const authenticated = useRef(false)

  useEffect(() => {
    const url = MULTIPLAYER_URL?.trim()
    if (!url) return
    if (window.location.protocol === 'https:' && url.startsWith('ws:')) {
      setError('Online play needs a secure wss:// server address.')
      return
    }

    let stopped = false
    let clearCurrentSocketTimers = () => {}

    const clearRetryTimer = () => {
      if (timer.current !== undefined) {
        window.clearTimeout(timer.current)
        timer.current = undefined
      }
    }

    const scheduleReconnect = () => {
      if (stopped || timer.current !== undefined) return
      const delay = Math.min(1000 * 2 ** retry.current++, MAX_RETRY_MS)
      timer.current = window.setTimeout(() => {
        timer.current = undefined
        connect()
      }, delay)
    }

    const connect = () => {
      if (stopped) return
      if (socket.current && socket.current.readyState < WebSocket.CLOSING) return

      socket.current = undefined
      authenticated.current = false
      setStatus('connecting')
      let ws: WebSocket
      try {
        ws = new WebSocket(url)
      } catch {
        setError('Could not create the multiplayer connection')
        setStatus('closed')
        scheduleReconnect()
        return
      }
      socket.current = ws
      let connectionTimer: number | undefined = window.setTimeout(() => {
        connectionTimer = undefined
        if (ws.readyState !== WebSocket.CONNECTING) return
        setError('Multiplayer server connection timed out. Retrying…')
        ws.close()
      }, 12_000)
      let authTimer: number | undefined
      const clearSocketTimers = () => {
        if (connectionTimer !== undefined) window.clearTimeout(connectionTimer)
        if (authTimer !== undefined) window.clearTimeout(authTimer)
        connectionTimer = undefined
        authTimer = undefined
      }
      clearCurrentSocketTimers = clearSocketTimers

      ws.onopen = () => {
        if (connectionTimer !== undefined) window.clearTimeout(connectionTimer)
        connectionTimer = undefined
        const token = getToken()?.trim()
        if (!token) {
          setError('Authentication unavailable. Sign in again.')
          setStatus('closed')
          ws.close()
          return
        }
        try {
          ws.send(JSON.stringify({ t: 'auth', token }))
          authTimer = window.setTimeout(() => {
            authTimer = undefined
            if (authenticated.current || socket.current !== ws) return
            setError('Multiplayer server authentication timed out. Retrying…')
            ws.close()
          }, 12_000)
        } catch {
          setError('Could not authenticate the multiplayer connection')
          ws.close()
        }
      }
      ws.onmessage = (e) => {
        const m = parseServerMessage(e.data)
        if (!m) {
          setError(typeof e.data === 'string'
            ? 'Received an invalid server message'
            : 'Received a malformed server message')
          return
        }
        if (m.t === 'ready') {
          if (authTimer !== undefined) window.clearTimeout(authTimer)
          authTimer = undefined
          authenticated.current = true
          retry.current = 0
          clearRetryTimer()
          setStatus('open')
          setError('')
        } else if (m.t === 'state') {
          if (authTimer !== undefined) window.clearTimeout(authTimer)
          authTimer = undefined
          authenticated.current = true
          setStatus('open')
          setMatch(m.match)
          setQueued(false)
          setRoom(undefined)
          setError('')
        } else if (m.t === 'mp.state') {
          if (authTimer !== undefined) window.clearTimeout(authTimer)
          authTimer = undefined
          authenticated.current = true
          setStatus('open')
          setMulti(m.room)
          setClosed(undefined)
          setError('')
        } else if (m.t === 'mp.closed') {
          setMulti(undefined)
          setClosed(m.reason)
        } else if (m.t === 'queued') {
          setQueued(true)
          setError('')
        } else if (m.t === 'cancelled') {
          setQueued(false)
          setRoom(undefined)
          setError('')
        } else if (m.t === 'room') {
          setRoom(m.code)
          setError('')
        } else if (m.t === 'error') {
          setError(m.message)
        }
      }
      ws.onerror = () => setError('WebSocket handshake failed. Check the multiplayer server health, URL, and allowed origin.')
      ws.onclose = () => {
        clearSocketTimers()
        if (stopped || socket.current !== ws) return
        socket.current = undefined
        authenticated.current = false
        setStatus('closed')
        setQueued(false)
        setRoom(undefined)
        scheduleReconnect()
      }
    }
    connect()
    return () => {
      stopped = true
      clearRetryTimer()
      authenticated.current = false
      if (socket.current) {
        clearCurrentSocketTimers()
        socket.current.onopen = null
        socket.current.onmessage = null
        socket.current.onerror = null
        socket.current.onclose = null
        if (socket.current.readyState === WebSocket.OPEN || socket.current.readyState === WebSocket.CONNECTING) {
          socket.current.close()
        }
        socket.current = undefined
      }
    }
  }, [getToken])

  const send = useCallback((m: ClientMessage) => {
    const ws = socket.current
    if (!ws || ws.readyState !== WebSocket.OPEN || !authenticated.current) {
      setError('You must be connected before sending messages')
      return
    }
    try {
      ws.send(JSON.stringify(m))
      setError('')
    } catch {
      setError('Could not send the multiplayer message')
    }
  }, [])
  const leave = useCallback(() => setMatch(undefined), [])
  const clearClosed = useCallback(() => setClosed(undefined), [])
  return { status, match, room, queued, error, send, leave, multi, closed, clearClosed }
}

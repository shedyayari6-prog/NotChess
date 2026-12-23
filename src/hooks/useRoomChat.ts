import { useEffect, useRef, useState } from 'react'
import type { Player } from '../engine3/types'
import { isSupabaseConfigured, getSupabase } from '../lib/supabase'

export interface ChatMessage { id: number; from: Player; to?: Player; text: string }
export const MAX_CHAT = 300

const ECDH = { name: 'ECDH', namedCurve: 'P-256' }
const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/**
 * Room chat over Supabase Realtime broadcast: the game server is not involved and nothing is stored.
 * Private messages are encrypted for the recipient (ECDH + AES-GCM). Sender identity is not verified.
 */
export function useRoomChat(code: string, you: Player) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [connected, setConnected] = useState(false)
  const [peers, setPeers] = useState<Player[]>([]) // players who can receive private messages
  const api = useRef<(text: string, to?: Player) => Promise<boolean>>(async () => false)
  const nextId = useRef(0)

  useEffect(() => {
    if (!isSupabaseConfigured) return
    let live = true
    const supabase = getSupabase()
    const channel = supabase.channel(`room-chat:${code}`)
    const keys = new Map<Player, CryptoKey>()
    const pair = crypto.subtle?.generateKey(ECDH, false, ['deriveKey']) // needs https or localhost
    const add = (m: Omit<ChatMessage, 'id'>) => { if (live) setMessages((all) => [...all.slice(-99), { ...m, id: nextId.current++ }]) }
    const emit = async (event: string, payload: object) => (await channel.send({ type: 'broadcast', event, payload })) === 'ok'
    const announce = async (reply: boolean) => {
      if (!pair) return
      await emit('key', { from: you, pub: toB64(await crypto.subtle.exportKey('raw', (await pair).publicKey)), reply })
    }
    const valid = (from: unknown): from is Player => typeof from === 'string' && ['r', 'b', 'y', 'g'].includes(from) && from !== you

    channel
      .on('broadcast', { event: 'key' }, async ({ payload }) => {
        if (!pair || !valid(payload.from)) return
        const pub = await crypto.subtle.importKey('raw', fromB64(payload.pub), ECDH, false, [])
        keys.set(payload.from, await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, (await pair).privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))
        if (live) setPeers([...keys.keys()])
        if (!payload.reply) await announce(true)
      })
      .on('broadcast', { event: 'say' }, ({ payload }) => {
        if (valid(payload.from) && typeof payload.text === 'string') add({ from: payload.from, text: payload.text.slice(0, MAX_CHAT) })
      })
      .on('broadcast', { event: 'whisper' }, async ({ payload }) => {
        const key = keys.get(payload.from)
        if (payload.to !== you || !key) return
        try {
          const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(payload.iv) }, key, fromB64(payload.data))
          add({ from: payload.from, to: you, text: new TextDecoder().decode(plain).slice(0, MAX_CHAT) })
        } catch { /* not readable: ignore */ }
      })
      .subscribe((status) => {
        if (!live) return
        setConnected(status === 'SUBSCRIBED')
        if (status === 'SUBSCRIBED') void announce(false)
      })

    api.current = async (text, to) => {
      let sent: boolean
      if (!to) sent = await emit('say', { from: you, text })
      else {
        const key = keys.get(to)
        if (!key) return false
        const iv = crypto.getRandomValues(new Uint8Array(12))
        const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
        sent = await emit('whisper', { from: you, to, iv: toB64(iv), data: toB64(data) })
      }
      if (sent) add({ from: you, to, text })
      return sent
    }
    return () => { live = false; setConnected(false); void supabase.removeChannel(channel) }
  }, [code, you])

  return { messages, connected, peers, send: (text: string, to?: Player) => api.current(text, to) }
}

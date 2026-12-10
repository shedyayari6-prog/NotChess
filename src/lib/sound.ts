// Synthesised sounds (no audio files to download or license).
import { getSettings, subscribeSettings } from './settings'

export type Sound = 'click' | 'move' | 'capture' | 'check' | 'mate' | 'ability' | 'win' | 'lose' | 'draw'
let ctx: AudioContext | undefined
const audio = () => {
  ctx ??= new AudioContext()
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}
function tone(freq: number, dur: number, type: OscillatorType, gain: number, at = 0, to = freq) {
  const a = audio(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(gain * getSettings().volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur)
}
const SOUNDS: Record<Sound, () => void> = {
  click: () => tone(660, 0.05, 'sine', 0.15),
  move: () => tone(300, 0.08, 'triangle', 0.35, 0, 220),
  capture: () => { tone(160, 0.14, 'square', 0.2, 0, 70); tone(320, 0.06, 'triangle', 0.3) },
  check: () => { tone(880, 0.1, 'square', 0.15); tone(880, 0.1, 'square', 0.15, 0.14) },
  mate: () => [440, 330, 220].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.2, i * 0.18)),
  ability: () => tone(300, 0.35, 'sine', 0.3, 0, 1200),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, 'triangle', 0.3, i * 0.12)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0.3, 'triangle', 0.3, i * 0.15)),
  draw: () => [440, 440].forEach((f, i) => tone(f, 0.2, 'sine', 0.3, i * 0.2)),
}
export function play(name: Sound) {
  if (!getSettings().sound || typeof AudioContext === 'undefined') return
  try { SOUNDS[name]() } catch { /* audio unavailable */ }
}

let drone: { stop(): void; gain: GainNode } | undefined
/** Quiet ambient pad. Browsers only allow audio after a user gesture, so this is called from one. */
export function syncMusic() {
  const { music, musicVolume } = getSettings()
  if (!music || typeof AudioContext === 'undefined') { drone?.stop(); drone = undefined; return }
  try {
    if (!drone) {
      const a = audio(), gain = a.createGain(), oscs = [110, 164.8, 220.5].map((f) => { const o = a.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.connect(gain); o.start(); return o })
      gain.connect(a.destination)
      drone = { gain, stop: () => { oscs.forEach((o) => o.stop()); gain.disconnect() } }
    }
    drone.gain.gain.value = musicVolume * 0.12
  } catch { /* audio unavailable */ }
}
subscribeSettings(syncMusic)

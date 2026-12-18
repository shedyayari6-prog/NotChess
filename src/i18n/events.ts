// The game engine reports special-piece events as English sentences (the engine tests assert them).
// They are translated here, at display time, by matching those sentences.
import type { Key } from './en'

export const EVENT_PATTERNS: readonly (readonly [RegExp, Key, readonly string[]])[] = [
  [/^Shadow Horse was eliminated because it did not escape this turn\.$/, 'event.shadowEliminated', []],
  [/^Guardian on (\w+) sacrificed itself to save (\w+)\.$/, 'event.guardianSaved', ['guard', 'victim']],
  [/^Shadow Horse escaped into the shadows\. Move it next turn or lose it\.$/, 'event.shadowEscaped', []],
  [/^The Bomber's Deadly Payload removed both pieces\.$/, 'event.bomber', []],
  [/^Phoenix captured\. It may rise again on (\w+)\.$/, 'event.phoenixCaptured', ['square']],
  [/^The Sacreficer raised a Stone Wall for (\d+) full rounds\.$/, 'event.stoneWall', ['rounds']],
  [/^Phoenix rose again on (\w+)\.$/, 'event.phoenixRose', ['square']],
  [/^Phoenix is lost: it cannot return to (\w+)\.$/, 'event.phoenixLost', ['square']],
]

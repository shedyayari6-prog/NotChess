# Piece puzzles

50 puzzles: 5 for each of the 10 special pieces. Open `/puzzles` in the game.

## How a puzzle is defined (`puzzles.generated.ts`)

```ts
{ id: 'guardian-1', piece: 'guardian', fen: '…w - - 0 1', specials: { g5: 'guardian' },
  steps: [{ goal: 'by:q+takes:r+keeps:q', reply: 'f3e2' }] }
```

- White always moves first. `specials` says which squares hold special pieces.
- Each **step** is one decision. `goal` says what the player's action must achieve; `reply` is
  Black's scripted answer once the step is solved. The last step ends the puzzle.
- Goals are short strings joined with `+` (see `registry.ts`): `mate`, `ability`, `takes:q`,
  `wins:r`, `keeps:q`, `by:b` (the acting piece), `notby:q`, `freezes`, `revives`, `wall`,
  `alive:phoenix`, `visible:shadowHorse`, `play:e2e4/e2e3` (exact actions).
- Actions are written `e2e4`, `e7e8q`, `c1:e3` (ability: piece square, then the squares picked),
  `e1g1!` (Dark Rook castle with a Stone Wall).

The engine judges every move (`attempt.ts`), so any legal solution that meets the goal counts.

## Texts

`texts.ts` has a goal and a hint for every puzzle in English, French and Arabic.

## Adding or changing a puzzle

1. Add the puzzle to `puzzles.generated.ts` and its texts to `texts.ts`.
2. Run `npm test`. `puzzles.test.ts` plays every puzzle through the real engine: it must be
   solvable, its scripted replies must be legal, wrong moves must fail, and all three languages
   must have text. Good puzzles have few winning first moves, and the special piece must matter.

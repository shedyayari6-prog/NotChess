// Renders real pages to HTML in every language: catches missing wiring that types cannot.
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeAll, describe, expect, it } from 'vitest'
import { MoveHistory } from '../components/chess/MoveHistory'
import { PieceCard } from '../components/ui/PieceCard'
import { CATALOG } from '../data/catalog'
import { AppLayout } from '../layouts/AppLayout'
import { updateSettings } from '../lib/settings'
import { GamePage } from '../pages/GamePage'
import { HomePage } from '../pages/HomePage'
import { PuzzlePage } from '../pages/PuzzlePage'
import { PuzzlesPage } from '../pages/PuzzlesPage'
import { SettingsPage } from '../pages/SettingsPage'
import { ThreePlayerPage } from '../pages/ThreePlayerPage'
import type { Lang } from './langs'

const root = { dataset: {} as Record<string, string>, lang: '', dir: '' }
beforeAll(() => {
  Object.assign(globalThis, { document: { documentElement: root }, localStorage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } })
})
const page = (lang: Lang, node: React.ReactNode) => {
  updateSettings({ language: lang })
  return renderToStaticMarkup(<MemoryRouter>{node}</MemoryRouter>)
}

describe('language switching', () => {
  it('sets lang and dir on the document', () => {
    updateSettings({ language: 'ar' }); expect([root.lang, root.dir]).toEqual(['ar', 'rtl'])
    updateSettings({ language: 'fr' }); expect([root.lang, root.dir]).toEqual(['fr', 'ltr'])
    updateSettings({ language: 'en' }); expect([root.lang, root.dir]).toEqual(['en', 'ltr'])
  })
})

describe('pages', () => {
  it('home page', () => {
    expect(page('en', <HomePage />)).toContain('Chess with pieces that break the rules.')
    expect(page('fr', <HomePage />)).toContain('Les échecs avec des pièces qui brisent les règles.')
    const ar = page('ar', <HomePage />)
    expect(ar).toContain('شطرنج بقطع تكسر القواعد.')
    expect(ar).toContain('العنقاء') // special-piece names come from the catalog
    expect(ar).not.toContain('Guest')
  })
  it('navigation has a language picker with every language', () => {
    const html = page('fr', <AppLayout>{null}</AppLayout>)
    for (const label of ['English', 'Français', 'العربية']) expect(html).toContain(label)
    expect(html).toContain('Accueil')
  })
  it('settings page', () => {
    expect(page('fr', <SettingsPage />)).toContain('Thème de l’échiquier')
    expect(page('ar', <SettingsPage />)).toContain('مظهر الرقعة')
  })
  it('game page keeps the board left-to-right and labels squares in the language', () => {
    const html = page('ar', <GamePage />)
    expect(html).toContain('دور الأبيض')
    expect(html).toContain('<div class="board-frame" dir="ltr"')
    expect(html).toContain('a1 قلعة بيضاء')
    expect(page('fr', <GamePage />)).toContain('a2 pion blanc')
    expect(page('en', <GamePage />)).toContain('a2 White pawn')
  })
  it('never leaves raw keys on screen', () => {
    for (const lang of ['en', 'fr', 'ar'] as const)
      for (const node of [<HomePage />, <SettingsPage />, <GamePage />]) expect(page(lang, node)).not.toMatch(/>(nav|tile|home|game|settings|common|board)\.[a-zA-Z]+</)
  })
})

describe('components', () => {
  it('piece cards translate catalog text', () => {
    const dragon = CATALOG.find((p) => p.id === 'dragon')!
    expect(page('fr', <PieceCard piece={dragon} />)).toContain('Vol draconique')
    expect(page('ar', <PieceCard piece={dragon} />)).toContain('الطيران التنيني')
  })
  it('move notation stays left-to-right', () => {
    expect(page('ar', <MoveHistory history={['e4', 'Nf3+']} />)).toContain('<ol dir="ltr"')
  })
})

describe('puzzles', () => {
  const at = (lang: Lang, url: string) => {
    updateSettings({ language: lang })
    return renderToStaticMarkup(
      <MemoryRouter initialEntries={[url]}>
        <Routes><Route path="/puzzles" element={<PuzzlesPage />} /><Route path="/puzzles/:piece" element={<PuzzlePage />} /></Routes>
      </MemoryRouter>)
  }
  it('lists all ten pieces in each language', () => {
    expect(at('en', '/puzzles')).toContain('Piece Puzzles')
    expect(at('fr', '/puzzles')).toContain('Énigmes des pièces')
    const ar = at('ar', '/puzzles')
    expect(ar).toContain('ألغاز القطع')
    expect(ar).toContain('العنقاء')
    expect(ar.match(/href="\/puzzles\//g)).toHaveLength(10)
  })
  it('shows a puzzle with its goal, a left-to-right board and the ability panel', () => {
    const en = at('en', '/puzzles/dragon?n=1')
    expect(en).toContain('Checkmate in one. The Dragon moves like a Queen or a Knight.')
    expect(en).toContain('<div class="board-frame" dir="ltr"')
    const ar = at('ar', '/puzzles/dragon?n=2')
    expect(ar).toContain('خذ ملكة الأسود بقفزة حصان من تنينك.')
    expect(ar).toContain('التنين')
    expect(at('fr', '/puzzles/phoenix?n=1')).toContain('Capturez la dame avec votre Phénix')
  })
  it('shows no puzzle for an unknown piece (the page redirects to the list)', () => {
    expect(at('en', '/puzzles/nope')).not.toContain('board-frame')
  })
})

describe('three-player mode', () => {
  it('shows the cross board, three players and the rules in every language', () => {
    const en = page('en', <ThreePlayerPage />)
    expect(en).toContain('3-Player Clash')
    expect(en).toContain('<div class="board-frame" dir="ltr"')
    expect(en).toContain('Red')
    expect(en).toContain('Blue')
    expect(en).toContain('Yellow')
    expect(page('fr', <ThreePlayerPage />)).toContain('Duel à trois')
    expect(page('ar', <ThreePlayerPage />)).toContain('مواجهة ثلاثية')
  })
  it('is linked from the home page', () => {
    expect(page('en', <HomePage />)).toContain('href="/three"')
  })
})

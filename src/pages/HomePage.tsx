const pieces = ['teleporter', 'guardian', 'dragon', 'phoenix', 'wizard', 'ice_mage']

export function HomePage() {
  return (
    <div className="text-center">
      <h1>
        <img src="/assets/ui/logo.png" alt="NotChess" className="mx-auto w-80 max-w-full rounded-2xl" />
      </h1>
      <p className="mt-4 font-display text-2xl text-gold">Chess with pieces that break the rules.</p>
      <ul className="mt-8 grid grid-cols-3 gap-3 md:grid-cols-6">
        {pieces.map((id) => (
          <li key={id} className="rounded-lg border border-purple-dark bg-surface p-2">
            <img src={`/assets/pieces/special/mvp/${id}.png`} alt="" className="mx-auto h-32 object-contain" />
            <span className="capitalize">{id.replace('_', ' ')}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

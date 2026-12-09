export function MoveHistory({ history }: { history: string[] }) {
  if (!history.length) return <p className="opacity-70">No moves yet. White starts.</p>
  return (
    <ol className="max-h-56 list-inside list-decimal overflow-y-auto marker:text-gold">
      {history.filter((_, i) => i % 2 === 0).map((white, i) => (
        <li key={i}>
          <span className="inline-block w-36 pl-2 align-top">{white}</span>
          <span>{history[i * 2 + 1]}</span>
        </li>
      ))}
    </ol>
  )
}

import { Fragment, type ReactNode } from 'react'

/**
 * Renders a translated sentence that contains elements (a bold price, an icon, a link).
 * Write the sentence with `{name}` tokens, then give the elements by name: word order stays
 * correct in every language. Tokens without an element are left as plain text.
 */
export function Rich({ text, parts }: { text: string; parts: Record<string, ReactNode> }) {
  return <>{text.split(/(\{\w+\})/).map((piece, i) => {
    const name = /^\{(\w+)\}$/.exec(piece)?.[1]
    return name && name in parts ? <Fragment key={i}>{parts[name]}</Fragment> : piece
  })}</>
}

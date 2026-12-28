import { Fragment } from 'react'

// Renders the two marks allowed in help texts: **bold** and `key`.
export function HelpText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/).map((part, i) => {
        if (part.startsWith('**')) return <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong>
        if (part.startsWith('`')) {
          return <kbd key={i} className="rounded border border-gray-300 bg-gray-100 px-1 font-sans text-[0.85em]">{part.slice(1, -1)}</kbd>
        }
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}

export const plainHelp = (text: string): string => text.replace(/\*\*|`/g, '')

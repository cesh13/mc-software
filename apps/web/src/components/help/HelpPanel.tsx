'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BookOpen, X } from 'lucide-react'
import { helpForPath, manualAnchor, type ScreenHelp } from '@/help'
import { NAV, linkForPath } from '@/lib/nav'
import { usePermissions } from '@/lib/permissions'
import { Button } from '@/components/ui/button'
import { HelpText } from './HelpText'
import { setHelpOpen, toggleHelp, useHelpOpen } from './help-store'

// Help of the current screen (F1). Not modal: the screen and its keys keep working beside it.
export default function HelpPanel() {
  const open = useHelpOpen()
  const pathname = usePathname() ?? '/'
  const help = helpForPath(pathname)
  const title = linkForPath(pathname)?.label ?? 'Ayuda'

  useEffect(() => {
    // Capture phase: Esc closes the help, never the document being edited.
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F1') toggleHelp()
      else if (e.key === 'Escape' && open) setHelpOpen(false)
      else return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open])

  if (!open) return null
  return (
    <aside
      aria-label="Ayuda"
      className="fixed inset-y-0 right-0 z-[60] flex w-96 max-w-full flex-col border-l border-gray-300 bg-white shadow-xl print:hidden 2xl:sticky 2xl:top-0 2xl:h-screen 2xl:shrink-0 2xl:shadow-none"
    >
      <div className="flex items-center justify-between border-b border-gray-200 bg-blue-50 px-4 py-3">
        <h2 className="text-sm font-semibold text-blue-900">Ayuda: {title}</h2>
        <button aria-label="Cerrar ayuda" title="Cerrar (Esc)" onClick={() => setHelpOpen(false)} className="rounded p-1 text-gray-600 hover:bg-white">
          <X size={16} />
        </button>
      </div>
      <div className="flex-1 space-y-5 overflow-auto px-4 py-4 text-sm text-gray-800">
        {help ? <Body help={help} /> : <p>Esta pantalla todavía no tiene ayuda. Consulte el manual.</p>}
      </div>
      <div className="border-t border-gray-200 px-4 py-3">
        <a
          href={`/manual.html${help ? `#${manualAnchor(help.path)}` : ''}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-blue-700 hover:underline"
        >
          <BookOpen size={16} /> Abrir el manual completo
        </a>
      </div>
    </aside>
  )
}

function Heading({ children }: { children: string }) {
  return <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">{children}</h3>
}

function Terms({ title, items }: { title: string; items?: Record<string, string> }) {
  const list = Object.entries(items ?? {})
  if (!list.length) return null
  return (
    <section>
      <Heading>{title}</Heading>
      <dl className="space-y-2">
        {list.map(([term, text]) => (
          <div key={term}>
            <dt className="font-semibold text-gray-900">{term}</dt>
            <dd className="text-gray-700"><HelpText text={text} /></dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function Body({ help }: { help: ScreenHelp }) {
  const { can } = usePermissions()
  const related = NAV.flatMap((g) => g.links).filter((l) => help.related?.includes(l.path) && (!l.permission || can(l.permission)))
  return (
    <>
      <p><HelpText text={help.summary} /></p>
      {!!help.tasks?.length && (
        <section>
          <Heading>Cómo se hace</Heading>
          {help.tasks.map((t, i) => (
            <details key={t.title} open={i === 0} className="border-b border-gray-100 py-1.5">
              <summary className="cursor-pointer font-medium text-blue-800">{t.title}</summary>
              <ol className="mt-1.5 list-decimal space-y-1 pl-5">
                {t.steps.map((s) => <li key={s}><HelpText text={s} /></li>)}
              </ol>
              {t.note && <p className="mt-1.5 text-gray-600"><HelpText text={t.note} /></p>}
            </details>
          ))}
        </section>
      )}
      {!!help.tips?.length && (
        <section className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2">
          <Heading>Tenga en cuenta</Heading>
          <ul className="list-disc space-y-1 pl-4">
            {help.tips.map((t) => <li key={t}><HelpText text={t} /></li>)}
          </ul>
        </section>
      )}
      <Terms title="Campos" items={help.fields} />
      <Terms title="Botones" items={help.buttons} />
      <Terms title="Columnas" items={help.columns} />
      {!!help.questions?.length && (
        <Terms title="Preguntas frecuentes" items={Object.fromEntries(help.questions.map((q) => [q.q, q.a]))} />
      )}
      {related.length > 0 && (
        <section>
          <Heading>Pantallas relacionadas</Heading>
          <ul className="space-y-1">
            {related.map((l) => <li key={l.path}><Link href={l.path} className="text-blue-700 hover:underline">{l.label}</Link></li>)}
          </ul>
        </section>
      )}
    </>
  )
}

// Always visible in the top bar.
export function HelpMenu() {
  return (
    <Button size="sm" onClick={toggleHelp} title="Ayuda de esta pantalla (F1)">
      <span aria-hidden className="font-bold text-blue-700">?</span> Ayuda (F1)
    </Button>
  )
}

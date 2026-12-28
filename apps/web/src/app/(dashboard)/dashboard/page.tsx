'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { BookOpen } from 'lucide-react'
import { helpForPath, manualAnchor } from '@/help'
import { apiFetch } from '@/lib/api'
import { NAV } from '@/lib/nav'
import { usePermissions } from '@/lib/permissions'
import { useCurrentUser } from '@/lib/session'
import { BackupNotice } from '@/components/backup/BackupNotice'
import { Loading, PageHeader } from '@/components/ui/feedback'
import { plainHelp } from '@/components/help/HelpText'

type Module = { id: string; isEnabled: boolean }

// First sentence of the help of a screen, as its description.
const describe = (path: string): string => {
  const text = plainHelp(helpForPath(path)?.summary ?? '')
  return /^.+?[.:](?=\s|$)/.exec(text)?.[0].replace(/:$/, '.') ?? text
}

// Inicio: every option the user can open, with what it is for.
export default function DashboardPage() {
  const { user } = useCurrentUser()
  const { can } = usePermissions()
  const { data: modules, isLoading } = useQuery<Module[]>({
    queryKey: ['modules'],
    queryFn: () => apiFetch('/api/modules'),
  })
  const enabled = new Set(modules?.filter((m) => m.isEnabled).map((m) => m.id))
  const groups = NAV.filter((g) => !g.moduleId || enabled.has(g.moduleId))
    .map((g) => ({ ...g, links: g.links.filter((l) => !l.permission || can(l.permission)) }))
    .filter((g) => g.links.length > 0)

  return (
    <div className="max-w-5xl">
      <PageHeader title="Inicio" subtitle={user ? `Bienvenido, ${user.name}. ¿Qué desea hacer?` : '¿Qué desea hacer?'} />
      <BackupNotice />
      <a
        href={`/manual.html#${manualAnchor('/primeros-pasos')}`}
        target="_blank"
        rel="noreferrer"
        className="mb-6 flex items-center gap-3 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 hover:bg-blue-100"
      >
        <BookOpen size={20} className="shrink-0" />
        <span>
          <span className="block font-semibold">¿Es su primera vez? Abra el manual</span>
          Explica paso a paso cómo trabajar. En cualquier pantalla, la tecla F1 muestra su ayuda.
        </span>
      </a>
      {isLoading && <Loading />}
      {modules &&
        groups.map((g) => (
          <section key={g.title} className="mb-6">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{g.title}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {g.links.map((l) => (
                <li key={l.path}>
                  <Link href={l.path} className="block h-full rounded-md border border-gray-200 bg-white px-3 py-2 hover:border-blue-400 hover:bg-blue-50">
                    <span className="block text-sm font-medium text-blue-900">{l.label}</span>
                    <span className="block text-xs text-gray-600">{describe(l.path)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  )
}

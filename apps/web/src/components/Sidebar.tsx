'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { ChevronDown } from 'lucide-react'
import { apiFetch } from '@/lib/api'
import { setStored, useStored } from '@/lib/local-store'
import { NAV, type NavGroup, type NavLink } from '@/lib/nav'
import { usePermissions } from '@/lib/permissions'
import { cx } from './ui/button'

const FOLDED_KEY = 'sidebarFolded'

type Module = { id: string; isEnabled: boolean }

export default function Sidebar() {
  const pathname = usePathname()
  const { can } = usePermissions()
  const { data: modules } = useQuery<Module[]>({
    queryKey: ['modules'],
    queryFn: () => apiFetch('/api/modules'),
  })
  const enabled = new Set(modules?.filter((m) => m.isEnabled).map((m) => m.id))

  const groups = NAV.filter((g) => !g.moduleId || enabled.has(g.moduleId))
    .map((g) => ({ ...g, links: g.links.filter((l) => !l.permission || can(l.permission)) }))
    .filter((g) => g.links.length > 0)

  // Groups the user folded, remembered in this browser. The one of the current screen stays open.
  const folded = (useStored(FOLDED_KEY) ?? '').split('|').filter(Boolean)
  const isActive = (l: NavLink) => pathname === l.path || pathname.startsWith(`${l.path}/`)
  const isClosed = (g: NavGroup) => folded.includes(g.title) && !g.links.some(isActive)
  const toggle = (title: string) =>
    setStored(FOLDED_KEY, (folded.includes(title) ? folded.filter((t) => t !== title) : [...folded, title]).join('|'))

  return (
    <nav className="flex min-h-screen w-60 shrink-0 flex-col gap-4 border-r border-gray-200 bg-gray-50 px-3 py-4 print:hidden">
      <Link href="/dashboard" className="px-2 text-sm font-semibold text-gray-900">
        MC Software
      </Link>
      {groups.map((group) => (
        <div key={group.title}>
          <button
            type="button"
            aria-expanded={!isClosed(group)}
            title={isClosed(group) ? 'Mostrar opciones' : 'Ocultar opciones'}
            onClick={() => toggle(group.title)}
            className="mb-1 flex w-full items-center justify-between rounded px-2 py-0.5 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500 hover:bg-gray-100"
          >
            {group.title}
            <ChevronDown size={12} className={cx('transition-transform', isClosed(group) && '-rotate-90')} />
          </button>
          <ul className={cx('flex flex-col', isClosed(group) && 'hidden')}>
            {group.links.map((link) => {
              const active = isActive(link)
              return (
                <li key={link.path}>
                  <Link
                    href={link.path}
                    aria-current={active ? 'page' : undefined}
                    className={cx(
                      'block rounded-md px-2 py-1.5 text-sm transition-colors',
                      active ? 'bg-blue-100 font-medium text-blue-900' : 'text-gray-700 hover:bg-gray-100',
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </nav>
  )
}

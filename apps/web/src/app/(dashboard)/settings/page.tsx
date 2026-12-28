'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { apiFetch, errorMessage } from '@/lib/api'
import { useCurrentUser } from '@/lib/session'
import { moduleDoes, moduleName } from '@/lib/module-names'
import { Button } from '@/components/ui/button'
import { Alert, Loading, PageHeader } from '@/components/ui/feedback'
import { Table, Td, Th, rowClass } from '@/components/ui/table'
import { EmpresaModules } from '@/components/admin/EmpresaModules'

type Module = { id: string; name: string; version: string; isEnabled: boolean; isAlwaysOn: boolean }

export default function SettingsPage() {
  const qc = useQueryClient()
  const { user } = useCurrentUser()
  const role = user?.role

  const { data: modules, isLoading, error } = useQuery<Module[]>({
    queryKey: ['modules'],
    queryFn: () => apiFetch('/api/modules'),
  })

  const toggleModule = useMutation({
    mutationFn: ({ id, enable }: { id: string; enable: boolean }) =>
      apiFetch(`/api/modules/${id}/${enable ? 'enable' : 'disable'}`, { method: 'POST' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['modules'] }),
  })

  return (
    <div className="max-w-3xl">
      <PageHeader title="Configuración" subtitle="Módulos que se usan en esta instalación y en cada empresa." />

      {isLoading && <Loading />}
      {error && <Alert>{errorMessage(error)}</Alert>}
      {toggleModule.error && <Alert>{errorMessage(toggleModule.error)}</Alert>}

      <section className="mt-6">
        <h2 className="mb-1 text-sm font-semibold text-gray-800">Módulos de la instalación</h2>
        <p className="mb-3 text-xs text-gray-500">Paso 1: active los módulos que se usarán. Solo el propietario puede cambiarlos.</p>
        {modules && (
          <Table>
            <thead>
              <tr>
                <Th>Módulo</Th>
                <Th>Estado</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {modules.map((m) => (
                <tr key={m.id} className={rowClass}>
                  <Td>
                    <span className="font-medium">{moduleName(m)}</span>
                    {m.isAlwaysOn && <span className="ml-2 text-xs text-gray-400">siempre activo</span>}
                    <span className="block text-xs text-gray-500">{moduleDoes(m.id)}</span>
                  </Td>
                  <Td>{m.isEnabled ? 'Activo' : 'Inactivo'}</Td>
                  <Td className="text-right">
                    {role === 'owner' && !m.isAlwaysOn && (
                      <Button
                        size="sm"
                        variant={m.isEnabled ? 'danger' : 'primary'}
                        disabled={toggleModule.isPending}
                        onClick={() => toggleModule.mutate({ id: m.id, enable: !m.isEnabled })}
                      >
                        {m.isEnabled ? 'Desactivar' : 'Activar'}
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <EmpresaModules />

      <section className="mt-8">
        <h2 className="mb-1 text-sm font-semibold text-gray-800">Usuarios</h2>
        <p className="text-sm text-gray-600">
          Los usuarios, sus roles y sus empresas se administran en{' '}
          <Link href="/usuarios" className="text-blue-700 underline">Usuarios</Link>.
        </p>
      </section>
    </div>
  )
}

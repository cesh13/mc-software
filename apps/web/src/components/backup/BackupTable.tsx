'use client'

import { BACKUP_KIND_LABELS, type Backup } from '@accounting/shared'
import { formatDateTime, formatSize } from '@/lib/format'
import { Button } from '@/components/ui/button'
import { Table, Td, Th, rowClass } from '@/components/ui/table'

export function BackupTable({ backups, onRestore }: { backups: Backup[]; onRestore: (b: Backup) => void }) {
  if (backups.length === 0) return <p className="text-sm text-gray-500">No hay respaldos en la carpeta.</p>
  return (
    <Table>
      <thead>
        <tr>
          <Th>Fecha y hora</Th><Th>Tipo</Th><Th>Hecho por</Th><Th className="text-right">Tamaño</Th>
          <Th className="text-right">Adjuntos</Th><Th>Versión</Th><Th />
        </tr>
      </thead>
      <tbody>
        {backups.map((b) => (
          <tr key={b.id} className={rowClass}>
            <Td className="whitespace-nowrap font-medium">{formatDateTime(b.at)}</Td>
            <Td>{BACKUP_KIND_LABELS[b.kind]}</Td>
            <Td>{b.by ?? 'El sistema'}</Td>
            <Td className="whitespace-nowrap text-right tabular-nums">{formatSize(b.size)}</Td>
            <Td className="text-right tabular-nums">{b.files}</Td>
            <Td>{b.appVersion ?? ''}</Td>
            <Td className="text-right">
              {b.sameKey
                ? <Button size="sm" onClick={() => onRestore(b)}>Restaurar</Button>
                : <span className="text-xs text-gray-500">De otra instalación</span>}
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

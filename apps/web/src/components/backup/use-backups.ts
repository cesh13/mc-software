'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Backup, BackupSettings, BackupStatus } from '@accounting/shared'
import { apiFetch } from '@/lib/api'
import { getApiBase } from '@/lib/api-base'

const API = '/api/backups'
const KEY = ['backups'] as const

export function useBackups(enabled = true) {
  return useQuery<BackupStatus>({ queryKey: KEY, queryFn: () => apiFetch(API), enabled })
}

export function useCreateBackup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<Backup>(API, { method: 'POST' }),
    // Also after a failure: the status keeps the reason.
    onSettled: () => void qc.invalidateQueries({ queryKey: KEY }),
  })
}

export function useSaveBackupSettings() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: BackupSettings) => apiFetch<BackupSettings>(`${API}/settings`, { method: 'PUT', json: input }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: KEY }),
  })
}

const startedAt = async (): Promise<string | null> => {
  try {
    const res = await fetch(`${getApiBase()}/health`, { cache: 'no-store' })
    return res.ok ? ((await res.json()) as { startedAt?: string }).startedAt ?? null : null
  } catch {
    return null
  }
}

// Asks for the restore and waits until the server has started again (up to three minutes).
export function useRestoreBackup() {
  return useMutation({
    mutationFn: async (id: string) => {
      const before = await startedAt()
      await apiFetch(`${API}/${id}/restore`, { method: 'POST' })
      for (let i = 0; i < 180; i++) {
        await new Promise((r) => setTimeout(r, 1000))
        const now = await startedAt()
        if (now && now !== before) return
      }
      throw new Error('El servidor no ha vuelto a iniciar. En la PC servidor, ábralo de nuevo desde el ícono de MC Software.')
    },
  })
}

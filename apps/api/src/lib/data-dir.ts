import path from 'node:path'

// Where the installation keeps its data. The tray app sets the variable when it
// spawns the API; in development it is the working directory.
export function getDataDir(): string {
  return process.env.ACCOUNTING_DATA_DIR ?? process.cwd()
}

export const filesDir = (): string => path.join(getDataDir(), 'files')

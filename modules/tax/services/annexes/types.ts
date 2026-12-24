import type { AnnexInfo, TaxIssue } from '@accounting/shared'
import type { Ctx } from '../../lib/context.js'
import type { EntryRow } from '../entries-read.js'

export type AnnexBuild = { rows: string[][]; entries: EntryRow[]; issues?: TaxIssue[] }
export type Annex = AnnexInfo & {
  columns: string[]
  build: (ctx: Ctx, period: string) => AnnexBuild
}

import type { ReportStamp } from '@accounting/shared'

// The server may run in another time zone setting; reports always show El Salvador's.
const fmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/El_Salvador', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const localStamp = (iso: string): string => fmt.format(new Date(iso)).replace(', ', ' ')

export const taxLine = (s: ReportStamp): string =>
  [s.nit && `NIT: ${s.nit}`, s.nrc && `NRC: ${s.nrc}`].filter(Boolean).join('   ')

export const generatedLine = (s: ReportStamp): string => `Generado el ${localStamp(s.at)} por ${s.userName}`

export const stampLines = (s: ReportStamp): string[] => [taxLine(s), generatedLine(s)].filter(Boolean)

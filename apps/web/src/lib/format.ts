// Display helpers. Amounts stay as exact decimal strings; never parse to number.

// '1234567.5' → '1,234,567.50'; '-12' → '-12.00'. Empty for null/undefined.
export function formatMoney(value: string | null | undefined, opts: { blankZero?: boolean } = {}): string {
  if (value === null || value === undefined || value === '') return ''
  const negative = value.startsWith('-')
  const [intRaw, decRaw = ''] = (negative ? value.slice(1) : value).split('.')
  const dec = (decRaw + '00').slice(0, 2)
  const int = intRaw.replace(/^0+(?=\d)/, '')
  if (opts.blankZero && /^0*$/.test(int) && dec === '00') return ''
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${negative ? '-' : ''}${grouped}.${dec}`
}

// Accepts what a user types ('1,234.5', ' 12 ') and returns '1234.50', or null if invalid.
export function parseMoneyInput(text: string): string | null {
  const clean = text.replace(/[,\s]/g, '')
  if (clean === '') return '0.00'
  if (!/^\d+(\.\d{0,2})?$/.test(clean)) return null
  const [int, dec = ''] = clean.split('.')
  return `${int.replace(/^0+(?=\d)/, '')}.${(dec + '00').slice(0, 2)}`
}

// 'AAAA-MM-DD' → 'DD/MM/AAAA'
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/El_Salvador', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

// Moment in El Salvador time: 'DD/MM/AAAA HH:MM'
export const formatDateTime = (iso: string): string => dateTime.format(new Date(iso)).replace(', ', ' ')

// 8806400 → '8.4 MB'
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = bytes / 1024 / 1024
  return mb < 1024 ? `${mb.toFixed(1)} MB` : `${(mb / 1024).toFixed(1)} GB`
}

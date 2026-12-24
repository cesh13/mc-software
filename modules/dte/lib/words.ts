// Amounts in words for `totalLetras`: '6.60' → 'SEIS DÓLARES CON 60/100'.
const UNITS = [
  '', 'UNO', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE', 'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE',
  'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE', 'VEINTE', 'VEINTIUNO', 'VEINTIDÓS', 'VEINTITRÉS',
  'VEINTICUATRO', 'VEINTICINCO', 'VEINTISÉIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE',
]
const TENS = ['', '', '', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA']
const HUNDREDS = [
  '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS',
]

function below1000(n: number): string {
  if (n === 100) return 'CIEN'
  const rest = n % 100
  const small = rest < 30 ? UNITS[rest]! : TENS[Math.floor(rest / 10)]! + (rest % 10 ? ` Y ${UNITS[rest % 10]}` : '')
  return [HUNDREDS[Math.floor(n / 100)], small].filter(Boolean).join(' ')
}

// 'UNO' shortens before a noun: VEINTIÚN MIL, UN DÓLAR.
const shorten = (s: string) => s.replace(/VEINTIUNO$/, 'VEINTIÚN').replace(/UNO$/, 'UN')

function whole(n: number): string {
  if (n === 0) return 'CERO'
  const millions = Math.floor(n / 1_000_000)
  const thousands = Math.floor((n % 1_000_000) / 1000)
  return [
    millions === 1 ? 'UN MILLÓN' : millions ? `${shorten(whole(millions))} MILLONES` : '',
    thousands === 1 ? 'MIL' : thousands ? `${shorten(below1000(thousands))} MIL` : '',
    below1000(n % 1000),
  ].filter(Boolean).join(' ')
}

export function amountInWords(amount: string): string {
  const [int, cents = '00'] = amount.split('.')
  const words = whole(Number(int))
  const noun = Number(int) === 1 ? 'DÓLAR' : 'DÓLARES'
  return `${shorten(words)} ${/MILL(ÓN|ONES)$/.test(words) ? 'DE ' : ''}${noun} CON ${cents.padEnd(2, '0')}/100`
}

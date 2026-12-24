// Reads the JSON of a DTE chosen by the user, whatever editor saved it.
export async function readJsonFile(file: File): Promise<unknown> {
  const text = (await file.text()).replace(/^\uFEFF/, '')
  try {
    return JSON.parse(text)
  } catch {
    throw new Error(`${file.name}: el archivo no es un documento JSON válido.`)
  }
}

// Text of an annex in the encoding Hacienda's upload expects. Letters outside
// windows-1252 do not appear in names already cleaned by the API.
export function encodeText(text: string, encoding: 'windows-1252' | 'utf-8'): Blob {
  const type = `text/csv;charset=${encoding}`
  if (encoding === 'utf-8') return new Blob([text], { type })
  return new Blob([Uint8Array.from(text, (c) => { const n = c.charCodeAt(0); return n < 256 ? n : 63 })], { type })
}

const pad = (n: number) => String(n).padStart(2, '0')

// Date proposed for a new document: today inside the working month, else its last day.
export function startDate(period: string): string {
  const d = new Date()
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  if (today.startsWith(period)) return today
  const [y, m] = period.split('-').map(Number) as [number, number]
  return `${period}-${pad(new Date(y, m, 0).getDate())}`
}

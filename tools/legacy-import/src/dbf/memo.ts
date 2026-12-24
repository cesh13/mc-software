import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { decodeText, type Encoding } from './codepage.js'

// FoxPro memo file (.FPT): 512-byte header with the block size at byte 6, then blocks
// of [type u32 BE][length u32 BE][data]. Type 1 = text.
export type MemoFile = { read(pointer: Buffer, encoding: Encoding): string | null }

// The pointer is a little-endian integer in Visual FoxPro (4 bytes) or digits in FoxPro 2 (10).
function blockOf(pointer: Buffer): number {
  if (pointer.length === 4) return pointer.readUInt32LE(0)
  const text = pointer.toString('latin1').trim()
  return /^\d+$/.test(text) ? Number(text) : 0
}

export function openMemo(dbfFile: string): MemoFile | null {
  const dir = path.dirname(dbfFile)
  const wanted = `${path.basename(dbfFile, path.extname(dbfFile))}.fpt`.toLowerCase()
  const hit = existsSync(dir) ? readdirSync(dir).find((f) => f.toLowerCase() === wanted) : undefined
  if (!hit) return null
  const data = readFileSync(path.join(dir, hit))
  if (data.length < 8) return null
  const size = data.readUInt16BE(6) || 1
  return {
    read(pointer, encoding) {
      const at = blockOf(pointer) * size
      if (at === 0 || at + 8 > data.length || data.readUInt32BE(at) !== 1) return null
      const end = Math.min(at + 8 + data.readUInt32BE(at + 4), data.length)
      const text = decodeText(data.subarray(at + 8, end), encoding).replace(/\0/g, '').replace(/\r\n?/g, '\n').trim()
      return text || null
    },
  }
}

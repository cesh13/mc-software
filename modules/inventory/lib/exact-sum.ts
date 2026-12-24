import { Decimal } from 'decimal.js'
import { sql, type SQL } from 'drizzle-orm'
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core'

// SQLite would add TEXT decimals as floats. Every quantity is stored with exactly five decimals
// and every total with two (toQty, toMoney), so without the point they are whole numbers that
// SQLite adds exactly. This lets the reports add years of movements without reading them one by one.
export const wholeSum = (column: SQLiteColumn): SQL<string> =>
  sql<string>`cast(sum(cast(replace(${column}, '.', '') as integer)) as text)`

export const qtyOf = (whole: string): Decimal => new Decimal(whole).div(100_000)
export const moneyOf = (whole: string): Decimal => new Decimal(whole).div(100)

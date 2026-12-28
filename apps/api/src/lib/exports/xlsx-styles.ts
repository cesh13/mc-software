import type { ReportCellKind, ReportRowStyle } from '@accounting/shared'

// Fixed style sheet: one cell format per (look, kind). Indentation is added on demand.
const LOOKS = ['normal', 'bold', 'total', 'muted', 'head', 'title'] as const
type Look = (typeof LOOKS)[number]

const NUM_FMT: Record<ReportCellKind, number> = { text: 0, code: 49, money: 4, qty: 164, cost: 165, int: 3, date: 166 }
const FONT: Record<Look, number> = { normal: 0, bold: 1, total: 1, muted: 2, head: 1, title: 3 }

export class Styles {
  private xfs: string[] = []
  private index = new Map<string, number>()

  constructor() {
    this.id('normal', 'text')
  }

  id(look: Look | ReportRowStyle, kind: ReportCellKind, opts: { indent?: number; right?: boolean } = {}): number {
    const indent = opts.indent ?? 0
    const key = `${look}|${kind}|${indent}|${opts.right ? 1 : 0}`
    const hit = this.index.get(key)
    if (hit !== undefined) return hit
    const l = look as Look
    const fill = l === 'head' ? 2 : 0
    const border = l === 'total' ? 1 : l === 'head' ? 2 : 0
    const align = indent
      ? `<alignment horizontal="left" indent="${indent}"/>`
      : opts.right ? '<alignment horizontal="right"/>' : ''
    this.xfs.push(
      `<xf numFmtId="${NUM_FMT[kind]}" fontId="${FONT[l]}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${align ? ' applyAlignment="1"' : ''}>${align}</xf>`,
    )
    this.index.set(key, this.xfs.length - 1)
    return this.xfs.length - 1
  }

  xml(): string {
    const font = (extra: string, size = 11) => `<font>${extra}<sz val="${size}"/><name val="Calibri"/><family val="2"/></font>`
    const none = '<left/><right/><top/><bottom/><diagonal/>'
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.#####"/><numFmt numFmtId="165" formatCode="#,##0.00###"/><numFmt numFmtId="166" formatCode="dd/mm/yyyy"/></numFmts>' +
      `<fonts count="4">${font('')}${font('<b/>')}<font><i/><sz val="11"/><color rgb="FF6B7280"/><name val="Calibri"/><family val="2"/></font>${font('<b/>', 14)}</fonts>` +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE5E7EB"/></patternFill></fill></fills>' +
      `<borders count="3"><border>${none}</border><border><left/><right/><top style="thin"><color auto="1"/></top><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color auto="1"/></bottom><diagonal/></border></borders>` +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      `<cellXfs count="${this.xfs.length}">${this.xfs.join('')}</cellXfs>` +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    )
  }
}


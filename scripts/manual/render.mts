// Turns help texts and guide chapters into the HTML of the manual.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV, manualAnchor, type ScreenHelp } from './app.mts'
import type { Access } from './roles.mts'

const IMG = join(dirname(fileURLToPath(import.meta.url)), 'img')
type Mark = { x: number; y: number; title: string; text: string }
const marks: Record<string, Mark[]> = existsSync(join(IMG, 'shots.json')) ? JSON.parse(readFileSync(join(IMG, 'shots.json'), 'utf8')) : {}

const links = NAV.flatMap((g) => g.links.map((l) => ({ ...l, group: g.title })))
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
export const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

// **bold**, `key` and [[/route]], [[/route|text]] or [[#section|text]].
export function marksToHtml(html: string): string {
  return html
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, to: string, text?: string) => {
      const label = text ?? labelOf(to)
      if (!label) throw new Error(`The manual links to ${to}, which is not in the menu`)
      return `<a href="#${to.startsWith('#') ? to.slice(1) : manualAnchor(to)}">${label}</a>`
    })
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<kbd>$1</kbd>')
}
const text = (s: string) => marksToHtml(esc(s))

// Name in the menu, with its module when two options share it ("Cierre de mes").
export function labelOf(path: string): string | undefined {
  const link = links.find((l) => l.path === path)
  if (!link) return undefined
  return links.some((l) => l !== link && l.label === link.label) ? `${link.label} (${link.group})` : link.label
}

export function figure(name: string, alt: string): string {
  const file = join(IMG, `${name}.webp`)
  if (!existsSync(file)) return ''
  const list = marks[name] ?? []
  const dots = list.map((m, i) => `<button type="button" class="punto" data-n="${i}" style="left:${m.x}%;top:${m.y}%" aria-label="${i + 1}. ${esc(m.title)}">${i + 1}</button>`).join('')
  const legend = list.map((m, i) => `<li data-n="${i}"><strong>${esc(m.title)}.</strong> ${esc(m.text)}</li>`).join('')
  return `<figure><div class="marco"><img src="data:image/webp;base64,${readFileSync(file).toString('base64')}" width="1800" height="1080" alt="${esc(alt)}">${dots}</div>` +
    `<figcaption>${esc(alt)}, con datos inventados.</figcaption>${legend ? `<ol class="leyenda">${legend}</ol>` : ''}</figure>`
}

const defs = (title: string, record?: Record<string, string>) =>
  record && Object.keys(record).length
    ? `<h3>${title}</h3><table class="datos"><tbody>${Object.entries(record).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${text(v)}</td></tr>`).join('')}</tbody></table>`
    : ''

export const faq = (list: { q: string; a: string }[]) =>
  list.map((x) => `<details class="faq"><summary>${esc(x.q)}</summary><p>${text(x.a)}</p></details>`).join('')

function accessTable(list: Access[]): string {
  if (!list.length) return ''
  const rows = list.map((a) => `<tr><th scope="row">${esc(a.label)}</th><td>${a.roles.length ? a.roles.map(esc).join(', ') : 'Solo a quien se le dé el permiso'}</td></tr>`)
  return `<details class="quien"><summary>Quién puede hacerlo</summary><p>El propietario puede hacer todo. Los demás, según su rol:</p><table class="datos"><tbody>${rows.join('')}</tbody></table></details>`
}

export function screenBody(h: ScreenHelp, access: Access[]): string {
  const id = manualAnchor(h.path)
  const related = (h.related ?? []).filter(labelOf)
  const pictures = [figure(id, `Pantalla ${labelOf(h.path)}`), ...EXTRA.filter(([at]) => at === id).map(([, name, alt]) => figure(name, alt))]
  return [
    `<p class="lead">${text(h.summary)}</p>`,
    `<p class="ir"><a class="app" href="${h.path}/">Ir a esta pantalla</a></p>`,
    pictures[0],
    h.tasks?.length ? '<h3>Cómo se hace</h3>' : '',
    ...(h.tasks ?? []).map((t) => `<ol data-pasos="${esc(t.title)}">${t.steps.map((s) => `<li>${text(s)}</li>`).join('')}</ol>${t.note ? `<p class="nota">${text(t.note)}</p>` : ''}`),
    ...pictures.slice(1),
    h.tips?.length ? `<h3>Conviene saber</h3><ul>${h.tips.map((t) => `<li>${text(t)}</li>`).join('')}</ul>` : '',
    defs('Datos que se piden', h.fields),
    defs('Columnas', h.columns),
    defs('Otros botones', h.buttons),
    h.questions?.length ? `<h3>Preguntas</h3>${faq(h.questions)}` : '',
    accessTable(access),
    related.length ? `<p class="vea">Vea también: ${related.map((p) => marksToHtml(`[[${p}]]`)).join(', ')}.</p>` : '',
  ].join('\n')
}

// Second pictures: section, picture and caption.
const EXTRA: [section: string, name: string, alt: string][] = [
  ['inventario-movimientos', 'inventario-movimientos-nuevo', 'Una entrada por compra mientras se escribe'],
  ['ventas-documentos', 'ventas-documentos-nuevo', 'Un crédito fiscal mientras se escribe'],
  ['ventas-documentos', 'ventas-documentos-ver', 'Un crédito fiscal ya emitido'],
  ['cobros-recibos', 'cobros-recibos-nuevo', 'Un pago repartido entre dos facturas'],
  ['inventario-toma-fisica', 'inventario-toma-fisica-hoja', 'Hoja de conteo'],
  ['bancos-documentos', 'bancos-documentos-nuevo', 'Un cheque que paga una compra'],
  ['cuentas-por-pagar-documentos', 'cuentas-por-pagar-documentos-nuevo', 'Una compra mientras se escribe'],
  ['activo-fijo-activos', 'activo-fijo-activos-ficha', 'La ficha de un activo'],
  ['activo-fijo-depreciacion', 'activo-fijo-depreciacion-nueva', 'La vista previa antes de contabilizar'],
]

// Gives every task an anchor and the title the reader sees above its steps.
export function withTasks(sectionId: string, html: string): { html: string; tasks: { id: string; title: string }[] } {
  const tasks: { id: string; title: string }[] = []
  const out = html.replace(/<ol data-pasos="([^"]+)">/g, (_, title: string) => {
    const id = `${sectionId}--${slug(title)}`
    tasks.push({ id, title })
    return `<h4 id="${id}">${title}</h4><ol class="pasos" data-id="${id}">`
  })
  return { html: out, tasks }
}

// Builds the user manual: one HTML file that opens without internet and from the app.
//
//   pnpm manual            (also runs before every build and dev start of apps/web)
//
// Sources: the help texts of the screens (apps/web/src/help), the menu, the permissions of
// the modules, the chapters in guide/ and the pictures in img/. Nothing is written twice:
// a screen with help appears here by itself. How to extend it: docs/web-guide.md.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV, SCREEN_HELP, helpForPath, manualAnchor } from './app.mts'
import { esc, faq, figure, labelOf, marksToHtml, screenBody, withTasks } from './render.mts'
import { readAccess } from './roles.mts'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '../..')
const OUT = join(ROOT, 'apps/web/public/manual.html')
const read = (name: string) => readFileSync(join(here, name), 'utf8')

type Section = { id: string; title: string; group: string; html: string; tasks: { id: string; title: string }[] }
const section = (id: string, title: string, group: string, body: string): Section => ({ id, title, group, ...withTasks(id, body) })

function chapters(): Section[] {
  return readdirSync(join(here, 'guide')).filter((f) => f.endsWith('.html')).sort().map((file) => {
    const raw = read(`guide/${file}`)
    const head = /^<!-- id: (.+?) \| title: (.+?) \| group: (.+?) -->/.exec(raw)
    if (!head) throw new Error(`guide/${file}: the first line must be <!-- id: … | title: … | group: … -->`)
    const body = marksToHtml(raw.slice(head[0].length))
      .replace(/\{\{img:([^|}]+)\|([^}]+)\}\}/g, (_, name: string, alt: string) => figure(name, alt))
      .replace('{{preguntas}}', () =>
        SCREEN_HELP.filter((h) => h.questions?.length && labelOf(h.path)).map((h) => `<h3>${labelOf(h.path)}</h3>${faq(h.questions!)}`).join(''))
    return section(head[1]!, head[2]!, head[3]!, body)
  })
}

const accessFor = await readAccess(ROOT)
const guide = chapters()
const start = guide.filter((s) => s.group === guide[0]!.group)
const missing: string[] = []
const screens = NAV.flatMap((g) =>
  g.links.flatMap((l) => {
    const help = helpForPath(l.path)
    if (!help) missing.push(l.path)
    return help ? [section(manualAnchor(l.path), l.label, g.title, screenBody(help, l.permission ? accessFor(l.permission) : []))] : []
  }),
)
const sections = [...start, ...screens, ...guide.filter((s) => !start.includes(s))]
const groups = [...new Set(sections.map((s) => s.group))].map((title) => ({ title, items: sections.filter((s) => s.group === title) }))

const taskIndex = groups.filter((g) => g.items.some((s) => s.tasks.length)).map((g) =>
  `<details class="tareas"><summary>${esc(g.title)}</summary><ul>${g.items.flatMap((s) => s.tasks.map((t) => `<li><a href="#${t.id}">${t.title}</a></li>`)).join('')}</ul></details>`).join('')
const nav = groups.map((g) =>
  `<details open><summary>${esc(g.title)}</summary><ul>${g.items.map((s) => `<li><a href="#${s.id}">${esc(s.title)}</a></li>`).join('')}</ul></details>`).join('')
const body = sections.map((s) =>
  `<section class="hoja" id="${s.id}" data-grupo="${esc(s.group)}"><p class="grupo">${esc(s.group)}</p><h2>${esc(s.title)}</h2>${s.html}</section>`).join('\n')

const version = JSON.parse(readFileSync(join(ROOT, 'apps/tray/package.json'), 'utf8')).version as string
const parts: Record<string, string> = { css: read('manual.css'), js: read('manual.js'), nav, tareas: taskIndex, secciones: body, version }
const html = read('template.html').replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
  if (!(key in parts)) throw new Error(`template.html: unknown part ${key}`)
  return parts[key]!
})

const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))
const broken = [...new Set([...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]!).filter((id) => !ids.has(id)))]
if (broken.length) throw new Error(`Links to sections that do not exist: ${broken.join(', ')}`)

mkdirSync(dirname(OUT), { recursive: true })
writeFileSync(OUT, html)
console.log(`Manual: ${sections.length} sections, ${(html.length / 1024 / 1024).toFixed(1)} MB`)
if (missing.length) console.warn(`Menu options without help, left out of the manual: ${missing.join(', ')}`)
const stray = SCREEN_HELP.filter((h) => !labelOf(h.path)).map((h) => h.path)
if (stray.length) console.warn(`Help for routes that are not in the menu: ${stray.join(', ')}`)
const twice = SCREEN_HELP.map((h) => h.path).filter((p, i, all) => all.indexOf(p) !== i)
if (twice.length) console.warn(`Routes with two help records, only the last one is used: ${twice.join(', ')}`)

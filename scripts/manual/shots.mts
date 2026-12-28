// Takes the pictures of the manual from the real app, on an empty server with made-up data.
//
//   pnpm build:web                 (the pictures come from apps/web/out)
//   pnpm manual:shots [name…]      (all, or only the named ones)
//
// Needs Playwright with Chromium on this machine; it is not a dependency of the project.
// Writes scripts/manual/img/*.webp and shots.json (place and text of the numbered marks).

import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { NAV, manualAnchor } from './app.mts'
import { DEMO_MODULES, DEMO_USER, seed } from './demo-data.mts'
import { SALES_MODULES } from './demo-sales.mts'
import { MARKS, PREPARE } from './shots-list.mts'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '../..')
const OUT = join(here, 'img')
const PORT = '3987'
const BASE = `http://localhost:${PORT}`
const { chromium } = createRequire(import.meta.url)('playwright')
const nextDir = dirname(createRequire(join(ROOT, 'apps/web/package.json')).resolve('next/package.json'))
const sharp = createRequire(join(nextDir, 'package.json'))('sharp')

const data = mkdtempSync(join(tmpdir(), 'mc-manual-'))

async function startServer(): Promise<ChildProcess> {
  const child = spawn(process.execPath, ['--require', join(here, 'keytar-stub.cjs'), '--import', 'tsx', 'src/index.ts'], {
    cwd: join(ROOT, 'apps/api'),
    env: {
      ...process.env, NODE_OPTIONS: '', PORT, BETTER_AUTH_URL: BASE, BETTER_AUTH_SECRET: 'manual-demo-secret-manual-demo-secret',
      ACCOUNTING_DATA_DIR: data, ACCOUNTING_UI_DIR: join(ROOT, 'apps/web/out'),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${BASE}/health`).then((r) => r.ok, () => false)) return child
    await new Promise((r) => setTimeout(r, 200))
  }
  child.kill()
  throw new Error('The server did not start')
}
const stop = (c: ChildProcess) => new Promise((r) => { c.once('exit', r); c.kill() })

async function main() {
  let server = await startServer()
  const browser = await chromium.launch()
  try {
    const post = (path: string, body: unknown, cookie = '') =>
      fetch(BASE + path, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, cookie }, body: JSON.stringify(body) })
    await post('/api/setup/complete', DEMO_USER)
    const login = await post('/api/auth/sign-in/email', DEMO_USER)
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
    for (const m of new Set([...DEMO_MODULES, ...SALES_MODULES])) await post(`/api/modules/${m}/enable`, {}, cookie)
    await stop(server)
    server = await startServer() // modules start with the next restart
    const entryId = await seed(BASE)

    const context = await browser.newContext({ viewport: { width: 1200, height: 720 }, deviceScaleFactor: 2, locale: 'es-SV' })
    const page = await context.newPage()
    const only = process.argv.slice(2)
    const file = join(OUT, 'shots.json')
    const marks = only.length && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}
    const settle = async () => {
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(150)
    }
    async function shot(name: string) {
      if (only.length && !only.includes(name)) return
      const { width, height } = page.viewportSize()!
      marks[name] = []
      for (const [selector, title, text] of MARKS[name] ?? []) {
        const box = await page.locator(selector).first().boundingBox({ timeout: 3000 })
        if (!box) throw new Error(`${name}: ${selector} is not visible`)
        const pct = (v: number, of: number) => Math.round((v / of) * 1000) / 10
        marks[name].push({ x: pct(box.x + Math.min(box.width / 2, 60), width), y: pct(box.y + box.height / 2, height), title, text })
      }
      await sharp(await page.screenshot()).resize(1800).webp({ quality: 72 }).toFile(join(OUT, `${name}.webp`))
    }

    await page.goto(`${BASE}/login/`)
    await settle()
    await shot('entrar')
    await page.fill('input[name=login]', DEMO_USER.username)
    await page.fill('input[type=password]', DEMO_USER.password)
    await page.click('button[type=submit]')
    await page.getByText('Seleccione la empresa').waitFor()
    await shot('elegir-empresa')
    await page.getByText('Comercial El Ejemplo').click()
    await page.getByRole('heading', { name: 'Inicio' }).waitFor()
    await settle()
    await shot('inicio')

    const screens = NAV.flatMap((g) => g.links).map((l) => ({ name: manualAnchor(l.path), path: l.path }))
    for (const s of [...screens, ...Object.keys(PREPARE).filter((n) => !screens.some((x) => x.name === n)).map((name) => ({ name, path: PREPARE[name]!.path! }))]) {
      if ((only.length && !only.includes(s.name)) || s.path === '/migracion') continue
      const prepare = PREPARE[s.name]
      await page.goto(`${BASE}${s.path}/${prepare?.query ? `?${prepare.query.replace('$ENTRY', entryId)}` : ''}`)
      await settle()
      await prepare?.run?.(page)
      await settle()
      await shot(s.name)
    }
    writeFileSync(file, `${JSON.stringify(marks, null, 1)}\n`)
  } finally {
    await browser.close()
    await stop(server)
    rmSync(data, { recursive: true, force: true })
  }
}

await main()

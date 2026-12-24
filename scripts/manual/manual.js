// Behaviour of the manual. Without it every section is still there, one after another.
(() => {
  const $ = (s, el = document) => el.querySelector(s)
  const $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const root = document.documentElement
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  // Storage can be blocked for a file opened from disk; the manual works the same without it.
  const store = {
    get: (k) => { try { return localStorage.getItem(`manual.${k}`) } catch { return null } },
    set: (k, v) => { try { localStorage.setItem(`manual.${k}`, v) } catch { /* not saved */ } },
  }
  root.classList.add('js')
  // Links to the app only make sense when the app itself serves the manual.
  if (location.protocol.startsWith('http') && location.pathname === '/manual.html') root.classList.add('en-app')

  // ── One section at a time ──
  const sections = $$('.hoja')
  const index = $('#indice')
  const closeIndex = () => { index.classList.remove('abierto'); $('#menu').setAttribute('aria-expanded', 'false') }
  function show() {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1))) ?? $('#inicio')
    const section = target.closest('.hoja') ?? $('#inicio')
    for (const s of sections) s.classList.toggle('vista', s === section)
    for (const a of $$('a', index)) {
      const here = a.hash === `#${section.id}`
      if (here) { a.setAttribute('aria-current', 'page'); a.closest('details').open = true; a.scrollIntoView({ block: 'nearest' }) }
      else a.removeAttribute('aria-current')
    }
    document.title = section.id === 'inicio' ? 'Manual de MC Software' : `${$('h2', section).textContent} · Manual de MC Software`
    closeIndex()
    if (target === section) scrollTo(0, 0)
    else target.scrollIntoView()
  }
  addEventListener('hashchange', show)
  $('#menu').onclick = () => $('#menu').setAttribute('aria-expanded', String(index.classList.toggle('abierto')))

  // ── Search ──
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '')
  const entries = sections.filter((s) => s.id !== 'inicio').flatMap((s) => {
    const where = [s.dataset.grupo, text($('h2', s))]
    const task = $$('h4[id]', s).map((h) => ({ id: h.id, title: text(h), where: where.join(', '), body: text(h.nextElementSibling), weight: 2 }))
    return [{ id: s.id, title: where[1], where: where[0], body: text(s), weight: 1 }, ...task]
  }).map((e) => ({ ...e, t: plain(e.title), b: plain(`${e.title} ${e.where} ${e.body}`) }))
  const q = $('#q')
  const list = $('#resultados')
  let active = 0
  function search() {
    const words = plain(q.value).split(/\s+/).filter(Boolean)
    list.hidden = !words.length
    if (!words.length) return
    // Words are matched from their beginning: "mes" does not find "gomes".
    const starts = (hay, w) => hay.startsWith(w) || hay.includes(` ${w}`)
    const hits = entries.filter((e) => words.every((w) => starts(e.b, w)))
      .map((e) => ({ e, score: words.filter((w) => starts(e.t, w)).length * 10 + e.weight }))
      .sort((a, b) => b.score - a.score).slice(0, 12)
    list.replaceChildren(...hits.map(({ e }) => {
      const a = document.createElement('a')
      a.href = `#${e.id}`
      a.textContent = e.title
      a.append(Object.assign(document.createElement('span'), { textContent: e.where }))
      return a
    }))
    if (!hits.length) list.append(Object.assign(document.createElement('p'), { textContent: 'No se encontró. Pruebe con una sola palabra.' }))
    active = 0
    highlight()
  }
  const highlight = () => $$('a', list).forEach((a, i) => { a.classList.toggle('activo', i === active); if (i === active) a.scrollIntoView({ block: 'nearest' }) })
  const closeSearch = () => { list.hidden = true }
  q.addEventListener('input', search)
  q.addEventListener('focus', search)
  q.addEventListener('keydown', (e) => {
    const options = $$('a', list)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      active = Math.min(Math.max(active + (e.key === 'ArrowDown' ? 1 : -1), 0), Math.max(options.length - 1, 0))
      highlight()
    } else if (e.key === 'Enter' && !list.hidden && options[active]) {
      options[active].click()
    } else if (e.key === 'Escape') closeSearch()
  })
  list.addEventListener('click', (e) => { if (e.target.closest('a')) { closeSearch(); q.blur() } })
  document.addEventListener('click', (e) => { if (!e.target.closest('.buscar')) closeSearch() })

  // ── Steps that can be ticked ──
  for (const ol of $$('.pasos')) {
    const key = `pasos.${ol.dataset.id}`
    const done = new Set((store.get(key) ?? '').split(',').filter(Boolean))
    const reset = Object.assign(document.createElement('button'), { type: 'button', className: 'enlace', textContent: 'Borrar las marcas' })
    const boxes = [...ol.children].map((li, i) => {
      const label = document.createElement('label')
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', checked: done.has(String(i)) })
      const span = document.createElement('span')
      span.append(...li.childNodes)
      label.append(box, span)
      li.append(label)
      box.onchange = save
      return box
    })
    function save() {
      boxes.forEach((b) => b.closest('li').classList.toggle('hecho', b.checked))
      const on = boxes.flatMap((b, i) => (b.checked ? [i] : []))
      reset.hidden = !on.length
      store.set(key, on.join(','))
    }
    reset.onclick = () => { boxes.forEach((b) => { b.checked = false }); save() }
    ol.after(reset)
    save()
  }

  // ── Pictures: numbered marks and zoom ──
  const zoom = $('#zoom')
  for (const fig of $$('figure')) {
    const pick = (n) => $$('[data-n]', fig).forEach((el) => el.classList.toggle('activo', el.dataset.n === n))
    for (const el of $$('[data-n]', fig)) {
      el.addEventListener('click', () => pick(el.dataset.n))
      el.addEventListener('mouseenter', () => pick(el.dataset.n))
    }
    const img = $('img', fig)
    img.title = 'Ampliar la imagen'
    img.onclick = () => { $('div', zoom).replaceChildren(img.cloneNode()); zoom.showModal() }
  }
  zoom.onclick = () => zoom.close()

  // ── Exercises. Amounts are whole cents. ──
  const number = (v) => { const n = Number(v.replace(/,/g, '').trim() || 0); return Number.isFinite(n) && n >= 0 ? n : NaN }
  const money = (cents) => (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const say = (el, message, kind = '') => { el.textContent = message; el.className = `resultado ${kind}` }
  const exercise = (name, run) => {
    const box = $(`[data-practica=${name}]`)
    if (!box) return
    box.addEventListener('input', () => run(box, $('[data-resultado]', box)))
    run(box, $('[data-resultado]', box))
  }
  exercise('partida', (box, out) => {
    const [debit, credit] = [0, 1].map((col) =>
      $$('tbody tr', box).reduce((sum, tr) => sum + Math.round(number($$('input', tr)[col].value) * 100), 0))
    if (Number.isNaN(debit + credit)) return say(out, 'Revise los montos: hay uno que no es un número válido.', 'mal')
    $('[data-cargo]', box).textContent = money(debit)
    $('[data-abono]', box).textContent = money(credit)
    if (debit === 0 && credit === 0) say(out, 'Escriba al menos un cargo y un abono.')
    else if (debit === credit) say(out, 'La partida cuadra. En el sistema ya se puede grabar con F10.', 'bien')
    else say(out, `No cuadra. ${debit > credit ? 'Faltan' : 'Sobran'} ${money(Math.abs(debit - credit))} en los abonos. En el sistema solo podría guardarla como borrador.`, 'mal')
  })
  exercise('promedio', (box, out) => {
    const v = Object.fromEntries($$('input', box).map((i) => [i.name, number(i.value)]))
    if (Object.values(v).some(Number.isNaN)) return say(out, 'Revise los datos: hay uno que no es un número válido.', 'mal')
    const qty = v.q0 + v.q1
    if (!qty) return say(out, 'Escriba cuántas unidades había o cuántas compró.')
    const before = Math.round(v.q0 * v.c0 * 100)
    const bought = Math.round(v.q1 * v.c1 * 100)
    const average = (before + bought) / 100 / qty
    const first = `Había ${money(before)} en producto y compró ${money(bought)}. Son ${money(before + bought)} entre ${qty} unidades: el costo promedio queda en ${average.toFixed(5)}.`
    if (v.q2 > qty) return say(out, `${first} No pueden salir ${v.q2}, porque solo hay ${qty}.`, 'mal')
    const leaves = v.q2 === qty ? before + bought : Math.round(v.q2 * Number(average.toFixed(5)) * 100)
    say(out, `${first} La salida de ${v.q2} vale ${money(leaves)} y quedan ${qty - v.q2} unidades que valen ${money(before + bought - leaves)}.`)
  })

  // ── Print and letter size ──
  $('#imprimir').onclick = () => print()
  $('#todo').onclick = () => { root.classList.add('completo'); print() }
  let closed = []
  addEventListener('beforeprint', () => { closed = $$('main details:not([open])'); closed.forEach((d) => { d.open = true }) })
  addEventListener('afterprint', () => { closed.forEach((d) => { d.open = false }); root.classList.remove('completo') })
  const letter = (big) => {
    root.classList.toggle('grande', big)
    $('#letra').textContent = big ? 'Letra normal' : 'Letra más grande'
    store.set('letra', big ? '1' : '')
  }
  $('#letra').onclick = () => letter(!root.classList.contains('grande'))
  letter(store.get('letra') === '1')
  show()
})()

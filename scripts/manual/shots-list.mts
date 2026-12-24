// What each picture shows. A picture is named after the section of the manual it goes in.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Page = any
type Prepare = { path?: string; query?: string; run?: (page: Page) => Promise<unknown> }

const field = (page: Page, label: string) => page.locator('label', { hasText: new RegExp(`^${label}`) }).locator('input, select').first()

async function supplier(page: Page, code: string) {
  await page.getByRole('combobox', { name: 'Proveedor' }).fill(code)
  await page.locator('li[role=option]', { hasText: code }).click()
}

// Steps before the picture, by name. With `path`, an extra picture that is not a menu option.
export const PREPARE: Record<string, Prepare> = {
  'contabilidad-partidas': { query: 'id=$ENTRY' },
  'contabilidad-catalogo': { run: (p) => p.getByText('Banco Ejemplo, cuenta corriente').click() },
  'contabilidad-consultar-montos': {
    run: async (p) => {
      await field(p, 'Monto').fill('650')
      await p.keyboard.press('Enter')
    },
  },
  'contabilidad-reportes-mayor': {
    run: async (p) => {
      await p.getByRole('combobox', { name: 'Cuenta' }).fill('110102')
      await p.keyboard.press('Enter')
    },
  },
  'inventario-reportes-kardex': { run: (p) => field(p, 'Producto').fill('A-001') },
  'inventario-movimientos-nuevo': {
    path: '/inventario/movimientos',
    run: async (p) => {
      await p.keyboard.press('F2')
      await field(p, 'Tipo de movimiento').selectOption({ label: 'EC - Entrada por compra' })
      await field(p, 'Bodega').selectOption({ label: 'B1 - Bodega central' })
      await field(p, 'Documento del proveedor').fill('CCF 4602')
      await p.getByLabel('Código línea 1').fill('A-002')
      await p.getByLabel('Cantidad línea 1').fill('12')
      await p.getByLabel('Costo línea 1').fill('1.85')
    },
  },
  'inventario-toma-fisica-hoja': {
    path: '/inventario/toma-fisica',
    run: async (p) => {
      await p.locator('tbody button').first().click()
      await p.getByLabel('Contado A-001').fill('44')
      await p.getByLabel('Contado A-002').fill('14')
      await p.getByLabel('Contado A-003').fill('498')
      await p.keyboard.press('F10')
    },
  },
  'ventas-documentos-nuevo': {
    path: '/ventas/documentos',
    run: async (p) => {
      await p.keyboard.press('F2')
      await p.getByRole('combobox', { name: 'Cliente' }).fill('C003')
      await p.getByText('Oficinas de Prueba').first().click()
      await p.getByLabel('Producto línea 1').fill('A-001')
      await p.keyboard.press('Enter')
      await p.getByLabel('Unidades línea 1').fill('12')
      await p.keyboard.press('Tab')
      await p.waitForTimeout(800)
    },
  },
  'ventas-documentos-ver': { path: '/ventas/documentos', run: (p) => p.locator('tbody tr', { hasText: 'Oficinas de Prueba' }).first().click() },
  'cobros-recibos-nuevo': {
    path: '/cobros/recibos',
    run: async (p) => {
      await p.keyboard.press('F2')
      await p.getByRole('combobox', { name: 'Cliente' }).fill('C002')
      await p.getByText('Colegio Imaginario').first().click()
      await field(p, 'Monto recibido').fill('60')
      await p.getByText('Repartir al más antiguo').click()
    },
  },
  'cobros-clientes': {
    run: async (p) => {
      await p.getByRole('combobox', { name: 'Cliente' }).fill('C002')
      await p.getByText('Colegio Imaginario').first().click()
    },
  },
  'cobros-reportes-estado-cuenta': {
    run: async (p) => {
      await p.getByRole('combobox', { name: 'Cliente' }).fill('C002')
      await p.getByText('Colegio Imaginario').first().click()
    },
  },
  'bancos-conciliacion': {
    run: async (p) => {
      await field(p, 'Cuenta bancaria').selectOption({ index: 1 })
      await p.getByRole('textbox', { name: 'Saldo según el banco' }).fill('18936.00')
      await p.getByLabel('REM 88120 aparece en el banco').click()
    },
  },
  'bancos-sin-documento': { run: (p) => field(p, 'Cuenta bancaria').selectOption({ index: 1 }) },
  'bancos-reportes-libro-auxiliar': { run: (p) => field(p, 'Cuenta bancaria').selectOption({ index: 1 }) },
  'bancos-documentos-nuevo': {
    path: '/bancos/documentos',
    run: async (p) => {
      await p.keyboard.press('F2')
      await field(p, 'Cuenta bancaria').selectOption({ index: 1 })
      await field(p, 'Operación').selectOption({ index: 1 })
      await supplier(p, 'P002')
      await p.getByLabel('Pagar 331').click()
      await field(p, 'Concepto').fill('Pago de factura 331')
    },
  },
  'cuentas-por-pagar-documentos-nuevo': {
    path: '/cuentas-por-pagar/documentos',
    run: async (p) => {
      await p.keyboard.press('F2')
      await supplier(p, 'P001')
      await field(p, 'Tipo de comprobante').selectOption({ label: 'CCF - Comprobante de crédito fiscal' })
      await field(p, 'Número').fill('1103')
      await field(p, 'Gravado').fill('250.00')
      await field(p, 'Gravado').blur()
      await p.getByRole('combobox', { name: 'Cuenta línea 1' }).fill('410203')
      await p.keyboard.press('Enter')
    },
  },
  'cuentas-por-pagar-reportes-estado-cuenta': { run: (p) => supplier(p, 'P001') },
  'cuentas-por-pagar-abonos': { run: (p) => supplier(p, 'P002') },
  'activo-fijo-activos-ficha': {
    path: '/activo-fijo/activos',
    run: (p) => p.getByRole('table', { name: 'Activos' }).getByText('COM-001').click(),
  },
  'activo-fijo-depreciacion-nueva': { path: '/activo-fijo/depreciacion', run: (p) => p.keyboard.press('F2') },
  'ayuda-panel': {
    path: '/contabilidad/partidas',
    query: 'id=$ENTRY',
    run: (p) => p.keyboard.press('F1'),
  },
}

// Numbered marks: element, title and explanation.
export const MARKS: Record<string, [selector: string, title: string, text: string][]> = {
  inicio: [
    ['nav a:has-text("MC Software")', 'Inicio', 'Regresa a esta pantalla desde cualquier parte.'],
    ['nav a:has-text("Catálogo de cuentas")', 'Menú', 'Todas las opciones que su usuario puede usar. Presione el título de un grupo para esconderlo o mostrarlo.'],
    ['header select', 'Empresa', 'La empresa en la que está trabajando. Si tiene acceso a varias, cámbiela aquí.'],
    ['header >> text=Mes de trabajo', 'Mes de trabajo', 'El mes en el que se registran las partidas y los movimientos.'],
    ['header >> text=Ayuda (F1)', 'Ayuda', 'Explica la pantalla que está viendo.'],
    ['header >> text=Ana Ejemplo', 'Su usuario', 'Su nombre y su rol. Todo lo que haga queda registrado con este nombre.'],
    ['[aria-label="Cambiar mi contraseña"]', 'Su contraseña', 'Aquí la cambia cuando quiera.'],
    ['[aria-label="Cerrar sesión"]', 'Cerrar sesión', 'Úselo al terminar, sobre todo si comparte la computadora.'],
  ],
  'contabilidad-partidas': [
    ['main >> text=/^2026$/', 'Mes', 'Mes de trabajo. Las partidas se ven un mes a la vez.'],
    ['[role=toolbar]', 'Barra de botones', 'Agregar, buscar, anular, modificar y las demás acciones. Debajo de cada botón está su tecla.'],
    ['main >> text=/^Tipo$/ >> visible=true', 'Encabezado', 'Tipo, número, fecha y concepto de la partida.'],
    ['main >> text=/^Aplicada$/ >> visible=true', 'Estado', 'Aplicada, Borrador o Anulada. Solo las aplicadas suman en los saldos.'],
    ['main table >> visible=true', 'Líneas', 'Las cuentas con su detalle, cargo y abono.'],
    ['[aria-label="Totales"]', 'Totales', 'Total de cargos y abonos. La diferencia debe ser cero; si no, se pone en rojo.'],
  ],
  'inventario-movimientos-nuevo': [
    ['main >> text=/^Tipo de movimiento$/', 'Tipo de movimiento', 'Decide si es entrada, salida o transferencia. La pantalla cambia según lo que elija.'],
    ['main >> text=/^Bodega$/', 'Bodega', 'Dónde entra o de dónde sale el producto.'],
    ['[aria-label="Código línea 1"]', 'Producto', 'Escriba el código o parte del nombre. Se abre sola la línea siguiente.'],
    ['main th:has-text("Existencia")', 'Existencia', 'Lo que hay ahora en esa bodega.'],
    ['main th:has-text("Costo unitario")', 'Costo unitario', 'Solo se pide en las entradas.'],
    ['[role=toolbar]', 'Grabar', 'Con F10 se graba y se actualizan la existencia y el costo.'],
  ],
  'ventas-documentos-nuevo': [
    ['main >> text=/^Serie$/ >> visible=true', 'Serie', 'Decide si es crédito fiscal, factura o exportación.'],
    ['main >> text=/^Cliente$/ >> visible=true', 'Cliente', 'Escriba el código, el nombre, el NRC o el NIT. Debajo aparece cuánto debe.'],
    ['main >> text=/^Forma de pago$/ >> visible=true', 'Forma de pago', 'De contado, o al crédito con su plazo.'],
    ['[aria-label="Producto línea 1"]', 'Producto', 'Escriba el código o parte del nombre. El precio sale solo.'],
    ['main th:has-text("Existencia")', 'Existencia', 'Lo que hay ahora en la bodega.'],
    ['[role=toolbar]', 'Grabar', 'Con F10 se graba, se rebaja el inventario y se envía a Hacienda.'],
  ],
  'cobros-recibos-nuevo': [
    ['main >> text=/^Cliente$/ >> visible=true', 'Cliente', 'Al elegirlo aparece todo lo que debe.'],
    ['main >> text=/^Monto recibido$/ >> visible=true', 'Monto recibido', 'Todo lo que entregó, aunque una parte quede a su favor.'],
    ['main >> text=Repartir al más antiguo', 'Repartir', 'Paga primero los documentos que vencen antes.'],
    ['main th:has-text("Aplicar")', 'Aplicar', 'También puede escribir cuánto va a cada documento.'],
  ],
  'inventario-toma-fisica-hoja': [
    ['main th:has-text("Existencia")', 'Existencia', 'Lo que dice el sistema a la fecha del conteo.'],
    ['main th:has-text("Contado")', 'Contado', 'Escriba lo que encontró. Enter baja a la siguiente línea.'],
    ['main th:has-text("Diferencia")', 'Diferencia', 'En rojo, lo que falta.'],
    ['main >> text=Ocultar existencia', 'Conteo a ciegas', 'Esconde lo que dice el sistema para contar sin guiarse por esa cifra.'],
    ['main >> text=Aprobar y ajustar', 'Aprobar y ajustar', 'Crea los ajustes. Hágalo cuando termine de contar.'],
  ],
}

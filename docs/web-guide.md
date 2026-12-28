# Guía para construir pantallas

Reglas para todo el código de `apps/web`.

## Reglas fijas

- **Next.js 15 en exportación estática** (`output: 'export'`): sin componentes de servidor que
  consulten datos, sin `middleware.ts` y **sin segmentos dinámicos** (`[id]`). Los parámetros van
  en la query (`?id=…`) con `useSearchParams` dentro de un `<Suspense>`.
- React 18, Tailwind 3, TanStack Query 5, iconos de `lucide-react`. **No hay shadcn ni Radix**:
  se usan los componentes propios de `src/components/ui`. No agregar dependencias.
- **Todo texto visible en español**, formal y corto. Código, nombres y comentarios en inglés.
- Los usuarios vienen del sistema anterior: pantallas densas, mismo flujo, uso con teclado.
- **Montos:** siempre cadenas exactas (`'1234.50'`). Nunca `Number()` ni `parseFloat` sobre un
  monto. Mostrar con `formatMoney`, capturar con `MoneyInput`, sumar con `addMoney`/`subMoney`
  de `@accounting/shared`.
- **Ningún archivo de más de 200 líneas**: dividir en componentes y hooks.
- Tipos y contratos desde `@accounting/shared` (`coa.ts`, `gl.ts`). Nunca importar
  `@accounting/shared/server`.

## Piezas que hay que reutilizar

| Qué | Dónde |
|---|---|
| Llamadas a la API | `lib/api.ts`: `apiFetch(path, { json, method })`, `qs({...})`, `ApiError` (`status`, `code`, `body`), `errorMessage(err)` |
| Usuario y permisos | `lib/session.ts`: `useCurrentUser()` → `{ user }`. Permisos: `lib/permissions.tsx`: `usePermissions()` → `{ can('gl.entry.void'), loading }`, cargados de `/api/permissions/me` para la empresa activa. Cada opción del menú (`lib/nav.ts`) declara su permiso `view`; botones por permiso fino. La API vuelve a comprobar |
| Empresa activa | `lib/empresa.tsx`: `useEmpresa()` → `{ empresa, empresas }` |
| Mes de trabajo | `lib/work-period.ts`: `useWorkPeriod()` → `[period, setPeriod]` (`AAAA-MM`) |
| Formato | `lib/format.ts`: `formatMoney`, `parseMoneyInput`, `formatDate` |
| Rutas del menú | `lib/nav.ts` (cada pantalla vive en la ruta que ahí aparece) |
| Botones y campos | `components/ui/button.tsx` (`Button`, `cx`), `form.tsx` (`Input`, `Select`, `Field`, `Checkbox`, `inputClass`) |
| Diálogos y avisos | `components/ui/feedback.tsx`: `Alert`, `Dialog`, `ConfirmDialog`, `PageHeader`, `Loading` |
| Barra de acciones | `components/ui/toolbar.tsx`: `ActionToolbar` (Agregar F2, Buscar F3, Modificar F4, Copiar F6, Eliminar o Anular F8, Imprimir F9, Grabar F10, Cancelar Esc, Anterior/Siguiente Re Pág/Av Pág). Un handler `undefined` deshabilita el botón. |
| Tablas | `components/ui/table.tsx`: `Table`, `Th`, `Td`, `MoneyTd`, `rowClass`, `selectedRowClass` |
| Ayuda | `src/help/` (textos) y `components/help/` (**?**, panel F1). Ver "Ayuda al usuario" |
| Mes | `components/ui/month-picker.tsx`: `MonthPicker` (ENERO…DICIEMBRE) |
| Monto | `components/ui/money-input.tsx`: `MoneyInput` |
| Exportar a PDF y Excel | `components/ui/export-buttons.tsx`: `ExportButtons`, o `exportDoc` de `ReportFrame` / `ReportShell`. Todo reporte lo lleva. Ver [exportaciones.md](sistema/exportaciones.md) |
| Archivos adjuntos | `components/ui/attachments.tsx`: `Attachments`. Ver [exportaciones.md](sistema/exportaciones.md) §2 |
| Descargas | `lib/download.ts`: `downloadFile`, `saveBlob` |
| Cuentas | `components/contabilidad/AccountPicker.tsx` y `components/contabilidad/coa/use-coa.ts` (`useAccounts()`) |

Pantalla de referencia: `components/contabilidad/coa/CatalogScreen.tsx`.

## Ayuda al usuario

Los textos de ayuda viven en un solo lugar, `src/help/`, un archivo por módulo. De ahí salen los botones
**?**, el panel de ayuda (F1), las descripciones de Inicio y el manual (`/manual.html`).

Para una pantalla nueva **no hay que tocar sus componentes**: basta un registro con su ruta del menú.

```ts
// src/help/bancos.ts, y agregarlo a SCREEN_HELP en src/help/index.ts
import type { ScreenHelp } from './types'

export const bancosHelp: ScreenHelp[] = [
  {
    path: '/bancos/cuentas',                      // igual que en lib/nav.ts
    summary: 'Las cuentas bancarias de la empresa.',  // la primera frase sale en Inicio
    tasks: [{ title: 'Agregar una cuenta', steps: ['Presione **Agregar** (`F2`).', '…'] }],
    fields: { 'Cuenta contable': 'Cuenta del catálogo donde se registra este banco.' },
    tips: ['…'],
  },
]
```

- **`fields` usa la etiqueta exacta** de `Field` o `Checkbox`: con eso aparece el **?** junto al campo, también dentro
  de los diálogos. Si dos campos de la misma pantalla comparten etiqueta y significan cosas distintas, pasar `help="…"` al `Field`.
- `PageHeader` muestra el **?** de la pantalla solo si hay registro para la ruta. `columns` y `buttons` salen en el panel y en el manual.
- Escribir para personal de oficina: qué hace y para qué sirve, de *usted*, sin términos técnicos. Marcas: `**negrita**` y `` `F10` `` (tecla).
- **Solo lo que la pantalla ya hace.** Si cambia una regla o una etiqueta, cambiar su texto en el mismo commit.
- `pnpm manual` genera el manual y avisa qué pantallas del menú no tienen ayuda y qué rutas de ayuda no existen.
- Nombre y descripción del módulo en Configuración: `lib/module-names.ts`.

### Manual de usuario

`pnpm manual` arma `apps/web/public/manual.html`: un solo archivo que abre sin internet y desde la aplicación
(`/manual.html`). No se guarda en git; se genera solo antes de cada `dev` y `build` de la web.

- **Una pantalla nueva entra sola** al agregar su ayuda y su opción en `lib/nav.ts`. Si falta la ayuda, el comando lo avisa.
- **Capítulos generales**: un archivo por capítulo en `scripts/manual/guide/`, ordenados por número. Aceptan `**negrita**`,
  `` `F10` ``, `[[/ruta]]`, `[[/ruta|texto]]`, `{{img:nombre|descripción}}` y listas de pasos con `<ol data-pasos="Título">`.
  Al terminar un módulo, revise `30-poner-en-marcha`, `40-rutina`, `60-sistema-anterior` y `90-glosario`.
- **Capturas**: `pnpm build:web` y después `pnpm manual:shots [nombre…]`. Usa una base temporal con datos inventados
  (`demo-data.mts`); los pasos previos y las marcas numeradas van en `shots-list.mts`. Necesita Playwright con Chromium.

## Calidad

- Toda query key incluye el id de la empresa (`useEmpresa().empresa.id`).
- Estados de carga, vacío y error en cada pantalla. Los errores de la API ya vienen en español.
- Después de un cambio, invalidar las queries afectadas.
- Accesible: campos con etiqueta, foco visible, el foco vuelve a su lugar al cerrar un diálogo.
- Impresión con `window.print()`: el layout ya oculta menú, barra superior y barras de acciones
  (`print:hidden`). Agregar un encabezado solo de impresión con empresa, título y período.

## Verificación

- `pnpm type-check` en `apps/web`.
- `pnpm build` en `apps/web` debe generar la exportación estática sin errores.

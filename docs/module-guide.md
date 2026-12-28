# Guía para construir un módulo

Reglas que aplican a todo el código de `modules/*`, `apps/api` y `tools/legacy-import`.

## Reglas fijas

- **Stack:** SQLite (better-sqlite3 + SQLCipher), Drizzle ORM, Hono, Zod, decimal.js. No agregar
  dependencias sin necesidad; no proponer Postgres, Docker ni SSR.
- **Dinero:** nunca `number`. Se guarda como TEXT con dos decimales (`'1234.50'`) y se opera con
  los helpers de `@accounting/shared` (`toMoney`, `addMoney`, `subMoney`, `moneyEquals`,
  `isZeroMoney`, `compareMoney`) o con `decimal.js`.
- **Sin DELETE en registros de negocio:** se anula con `is_active = 0`.
- **Fechas:** `AAAA-MM-DD`; períodos `AAAA-MM`; marcas de tiempo ISO 8601 (`nowIso()`).
- **`empresa_id` en toda tabla de negocio** y en toda consulta. Nunca devolver datos de otra empresa.
- **Tablas con prefijo** del módulo (`coa_`, `gl_`, …). **Ningún archivo de más de 200 líneas.**
- **Mensajes al usuario en español.** Código, nombres y comentarios en inglés.
- **Los módulos no se importan entre sí ni importan de `apps/api`.** Solo de `@accounting/shared`
  (tipos, contratos, helpers) y `@accounting/shared/server` (solo servidor).

## Contexto que recibe una ruta

La plataforma autentica, resuelve la empresa activa (encabezado `X-Empresa-Id`) y verifica el
acceso antes de que corra la ruta. El router del módulo se monta en `/api/<id-del-módulo>`.

```ts
import { Hono } from 'hono'
import { requirePermission, RuleError, type ModuleEnv } from '@accounting/shared/server'

const router = new Hono<ModuleEnv>()

router.post('/things', requirePermission('mod.thing.create'), async (c) => {
  const db = c.get('db')            // Drizzle (better-sqlite3)
  const empresaId = c.get('empresaId')
  const user = c.get('user')        // { id, name, email, role }
  const input = thingInput.parse(await c.req.json())   // ZodError → 400 automático
  if (somethingWrong) throw new RuleError('Mensaje para el usuario.', 409, 'codigo')
  db.transaction((tx) => {
    // ... cambios ...
    c.get('audit')({ module: 'mi-modulo', action: 'crear', entity: 'thing', entityId: id }, tx)
  })
  return c.json(result, 201)
})
```

- **Permisos** (`requirePermission('<prefijo>.<recurso>.<acción>')`): cada módulo declara su catálogo en
  `permissions.ts` (`PermissionDef[]`: id, etiqueta en español, grupo = pantalla, paquetes) y lo pone en el
  manifiesto. **Toda ruta lleva su permiso, también las GET** (una prueba recorre los routers y falla si alguna
  ruta no lo pide). Acciones estándar: `view`, `create`, `update`, `void`, `close`, `reopen`, `export`, `manage`.
  Los paquetes `capture`, `reports` y `supervise` agrupan permisos finos y los roles dan paquetes; cada usuario
  puede tener ajustes (conceder/negar, global o por empresa). Ver [fase-0.md F1](sistema/fase-0.md).
- **Servicios entre módulos** (`c.get('services')`): `services.require<T>('ledger', ctx)` o `get` (opcional, `null`
  si el módulo proveedor no está activo para la empresa). Se pasa el contexto **de la transacción** del
  consumidor. El manifiesto declara `provides` y `consumes: { required, optional }`. Contratos del núcleo:
  `periods`, `settings`, `sequences`, `exports`, `files` ([exportaciones.md](sistema/exportaciones.md)); de módulos: `ledger` (general-ledger), `parties`, `stock` (inventory). Tipos en
  `@accounting/shared/server` (`PeriodsService`, `SettingsService`, `SequencesService`, `LedgerPosting`, `Stock`).
- **Configuración por empresa:** el manifiesto declara `settings: SettingDef[]` (esquema Zod, valor por omisión,
  `dated` si tiene vigencia); se lee con el servicio `settings`. Nunca escribir tasas ni cuentas en el código.
- **Errores:** `RuleError(mensaje, status, code)` para reglas de negocio. No atrapar ZodError.
- **Bitácora:** todo alta, cambio, anulación, cierre o apertura llama a `audit`, dentro de la
  misma transacción.

## better-sqlite3 es síncrono

- Usar `.get()`, `.all()` y `.run()` en las consultas de Drizzle.
- **El callback de `db.transaction()` debe ser síncrono** (sin `async`/`await` adentro).
  Leer y validar todo lo necesario antes o dentro de la transacción de forma síncrona.

## Llaves foráneas hacia otras tablas

Cada módulo declara en `refs.ts` un stub de las tablas ajenas que referencia. El stub **no** se
exporta desde `schema.ts`. Para leer columnas de una tabla ajena se pueden agregar al stub las
columnas necesarias (solo lectura; nunca escribir en una tabla de otro módulo).

Cambios de schema: editar el schema y correr `pnpm db:generate` en la carpeta del módulo. Nunca
editar a mano una migración ya generada.

## Estructura sugerida

```
modules/<id>/
  manifest.ts  schema.ts  refs.ts  routes.ts      # routes.ts arma el router con sub-routers
  schema/      # tablas, si no caben en un archivo
  services/    # reglas de negocio: funciones (db, empresaId, input) → resultado
  routes/      # sub-routers de Hono, delgados: validan, llaman al servicio, responden
packages/shared/src/<módulo>.ts   # contratos Zod y tipos de entrada/salida (los usa la web)
```

## Piezas compartidas del servidor

En `@accounting/shared/server`, para no repetirlas en cada módulo:

- `module-kit`: contexto (`contextFor`, `providerContext`), `inTx`, `auditIn`, `nextNumber`, `periodsOf`, `settingsOf`.
- `catalog-kit`: un catálogo con código, nombre y activo (`catalog`, `catalogRouter`) y la validación de cuentas (`assertAccount`).
- `periods-kit`: rutas de cierre y reapertura de mes de un área (`periodsRouter`).

## Pruebas

Las pruebas viven en `apps/api/tests/<módulo>/*.test.ts` y usan `node:test`:

```ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createTestApp } from '../../src/testing/test-app.js'

test('...', async () => {
  const t = await createTestApp({ modules: ['chart-of-accounts'] })
  const res = await t.request('/api/chart-of-accounts/accounts', { body: { ... } })  // POST si hay body
  assert.equal(res.status, 201)
  // t.request(url, { method, body, role, userId, empresaId }); role por defecto: 'owner'
  // t.sqlite.prepare(sql).run(...) para preparar datos o verificar directo en la BD
})
```

Comandos (desde `apps/api`):

- Un módulo: `pnpm exec tsx --test "tests/<módulo>/**/*.test.ts"`
- Todo: `pnpm test`
- Tipos: `pnpm type-check`, `pnpm type-check:tests`, y `pnpm type-check` en la carpeta del módulo.

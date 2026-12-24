# Exportaciones y adjuntos

Servicios del núcleo que usan todos los módulos (MS-21).

## 1. Exportar a PDF y Excel

La pantalla arma un `ReportDoc` (`packages/shared/src/report-doc.ts`) con **lo mismo que muestra** y el servidor lo
convierte. Nadie vuelve a escribir código de PDF ni de Excel.

```tsx
// components/<módulo>/export-docs.ts
export const agingDoc = (d: Aging, title: string, subtitle: string): ReportDoc => ({
  title, subtitle,
  sections: [{
    columns: [{ label: 'Código', kind: 'code' }, { label: 'Proveedor' }, { label: 'Saldo', kind: 'money' }],
    rows: [
      ...d.rows.map((r) => ({ cells: [r.code, r.name, r.balance] })),
      { cells: ['Total', null, d.total], style: 'total' },
    ],
  }],
})
// En la pantalla: `exportDoc` de ReportFrame o ReportShell, o el botón suelto:
<ExportButtons doc={data ? () => agingDoc(data, 'Antigüedad de saldos', `Al ${formatDate(at)}`) : null} />
```

- Tipos de columna: `text`, `code` (códigos: nunca se vuelven número en Excel), `money`, `qty`, `cost`, `int`, `date`
  (`AAAA-MM-DD`). Valores como **cadenas exactas**; el formato lo pone el servidor. `blankZero` deja en blanco los ceros.
- Filas: `style` `normal | bold | total | muted`; `indent` para árboles. Un texto seguido de celdas vacías ocupa su espacio.
- `signatures` agrega firmas al pie; `orientation` se elige sola (horizontal desde ocho columnas).
- El encabezado (nombre legal, NIT y NRC de la ficha fiscal, usuario, fecha y hora de El Salvador) lo pone el servidor.
- En Excel los montos y las fechas son valores reales y ningún texto puede ejecutarse como fórmula.
- Cada exportación queda en la bitácora (`exportar`: título, período, formato y filas).
- El botón se muestra con el permiso de exportar del módulo. El servidor solo exige acceso a la empresa, porque recibe
  datos que el usuario ya tiene en pantalla.
- Máximo 100,000 filas. Un libro de 20,000 líneas tarda unos 6 s en PDF y menos de 1 s en Excel.

Desde el servidor (por ejemplo para archivar un anexo): contrato `exports`,
`services.require<ExportsService>('exports', ctx).render(doc, 'pdf')`. Es asíncrono: nunca dentro de una transacción.

## 2. Adjuntos y archivos

Tabla `core_files` y contrato `files` (`save`, `list`, `get`, `read`, `void`).

- El contenido vive en `<datos>/files/<empresa>/<año>/<id>.bin`, cifrado con AES-256-GCM y una llave propia por archivo que
  solo está en la base cifrada. Los archivos no se modifican nunca; se comprueba su suma SHA-256 al leerlos.
- Quitar un adjunto lo oculta (`is_active = 0`) y queda en la bitácora; el contenido se conserva.
- Hasta 15 MB; extensiones permitidas en `packages/shared/src/files.ts`. Siempre se descargan, nunca se abren en la página.

Para aceptar adjuntos en un registro, el módulo lo declara en su manifiesto y la pantalla usa el componente:

```ts
attachments: [{ entity: 'gl.entry', label: 'Partida contable', view: 'gl.entry.view', edit: 'gl.entry.update' }],
```

```tsx
<Attachments entity="gl.entry" entityId={entry.id} canEdit={can('gl.entry.update')} />
```

Ya lo usa Elaboración de partidas.

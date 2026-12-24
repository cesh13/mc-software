# Contabilidad — ampliación de diciembre de 2026

Fecha: 2026-12-24. Qué se construyó de lo que faltaba del menú de CONTAC, en qué se diferencia del sistema anterior
y qué supuestos se tomaron. Los resultados de lo que ya existía no cambian.

| Ticket | Pantalla | Anterior | Mejora |
|---|---|---|---|
| MS-13 | Partidas: botón **Anular** | Eliminar | La partida no se borra; conserva su número. |
| MS-24 | Presupuesto; Presupuesto contra real | `presup`, `cgipre01`, `cgiprecc` | Copia de otro año (presupuesto o real, con aumento); variación y porcentaje ejecutado; vista por agrupación. |
| MS-25 | Importar | `catimp`, `cosubpar` | Revisa antes de grabar e indica la fila de cada problema. Valida jerarquía, cuadre, mes cerrado y centro de costo. Nunca borra. |
| MS-26 | Balances comparativos; Saldos por centro de costo | `cgrsalcp`, `cgrbalgc`, `cgrst01c`, `cgrmovcp`, `cgrmovc2` | Cualquier par de meses, con variación y porcentaje. |
| MS-27 | Formatos de resultados; selector **Formato** en Estado de resultados | `cgmest01`, `cgmst01`, `cgrest01-03`, `cgrst01` | Un solo motor. Vistas por período, mes por mes y contra el año anterior. |
| MS-28 | Consultar montos; Cambiar número; Cambiar código | `cgbuscav`, `cgchgnum`, `cgchcta` | Motivo obligatorio y bitácora. |

## Reglas

**Formatos del estado de resultados.** Un formato es una lista de renglones: título, cuentas o total. Un renglón de
cuentas toma el movimiento del período o el saldo al inicio o al final (inventarios); una cuenta de mayor incluye todo
lo que tiene debajo; cada cuenta puede sumar o restar, entera o en un porcentaje. Un total solo usa renglones de arriba, y
el último total es la utilidad. Los modelos comercial e industrial traen los renglones sin cuentas.
La partida de cierre anual no se incluye.

**Control.** El reporte compara su último total con ingresos menos gastos según contabilidad, y lista las cuentas con
movimiento que faltan, se repiten, entran en parte o con el signo contrario. En un formato industrial con inventario
periódico la diferencia es la variación de inventarios que aún no se ha contabilizado.

**Importar.** Archivo separado por `;`, `,` o tabulador, en UTF-8 o Windows-1252, con o sin encabezado; también filas pegadas de Excel.
Todo o nada. La revisión ejecuta los mismos pasos que la importación y los deshace.

- Catálogo: cuenta; nombre; tipo (1 a 7 o nombre); padre (vacío o `0` = raíz); es detalle; nivel (se ignora, se calcula); pide centro de costo.
  Los padres pueden venir en cualquier orden.
- Partidas: tipo; fecha; número; cuenta; detalle; cargo; abono; centro de costo; concepto; mes (opcional, debe coincidir con la fecha).
  Forman una partida las filas con el mismo tipo, mes y número; sin número, las del mismo tipo, fecha y concepto.
  Montos con más de dos decimales se rechazan, no se redondean.

**Presupuesto.** Por ejercicio fiscal, cuenta y centro de costo. Si una cuenta de mayor tiene presupuesto propio y sus
subcuentas también, cuenta el de las subcuentas y se avisa.

## Permisos nuevos

| Permiso | Paquete |
|---|---|
| `gl.budget.view` / `gl.budget.manage` | ver / capturar |
| `gl.entry.renumber`, `gl.entry.import`, `gl.statement.manage` | supervisar |
| `coa.account.recode`, `coa.import.run` | supervisar |

## Pendiente de respuesta

MS-29 (qué reportes se usan: preguntas 7 y 8 de [open-questions.md](open-questions.md)) y MS-30 (libros foliados: pregunta 9).

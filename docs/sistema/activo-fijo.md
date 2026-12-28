# Activo fijo (`fixed-assets`)

Construido en MS-44, 45, 47 y 48. Qué hacía el sistema anterior: [legacy/afijo64](../legacy/afijo64/README.md).

## Reglas

- **Cuota** = (costo − residual) / meses de vida, a centavos. La última cuota es el saldo. Nunca se pasa del valor a depreciar.
- **Inicio:** cuota completa en el mes de puesta en servicio (si no se indica, el de compra). Sin prorrateo. Pendiente de confirmar: P24.
- **El acumulado no se guarda:** es el saldo inicial del activo más sus líneas de depreciaciones vigentes.
- **Una depreciación por mes, en orden.** Saltar meses exige confirmarlo. Un activo atrasado puede ponerse al día, uno por uno, en la vista previa.
- **Vista previa y grabación usan el mismo cálculo** (`services/run-plan.ts`); si el total cambió entre una y otra, no se graba.
- Los **no depreciables** no entran (P13).
- **Partida:** agrupada por cuenta y centro de costo, o dos líneas por activo como antes (configurable). Depreciación, líneas y partida van en una sola transacción.
- **Anular:** solo la última, con el mes abierto y con motivo; anula también la partida. Las importadas no se anulan.
- **Cambiar costo, residual o vida** de un activo con cuotas reparte lo pendiente entre los meses que faltan, previa confirmación. Lo ya generado no cambia (`anchor_*` guarda el punto de partida).
- **Retirar** saca al activo de la depreciación y de los reportes desde la fecha, **sin partida**. La baja o venta con su asiento es MS-46 y espera P25.

## Diferencias con la propuesta de `afijo64/data-model.md`

- La configuración vive en el almacén por empresa (`fixed-assets`), no en `fa_settings`.
- El proveedor es un tercero (`supplier_id`); el código anterior sin tercero queda en `legacy_supplier`.
- `fa_custodians.employee_id`, `method` y `fa_disposals` no existen todavía.

## Importador (`tools/legacy-import/src/fixed-assets`)

`pnpm --filter @accounting/api legacy:import-fixed-assets -- --source <MCERP>`, después de CONTAC y terceros. También está en Administración › Migración.

- Lee ACTIVO, MOVDEPRE, CLASIFI, CCOSTOa y EMPLEADO, con sus observaciones (`.FPT`). Los contadores de la ficha no se importan.
- Compara cada mes con su partida contando solo las líneas del módulo. Si la partida es exactamente la depreciación, pasa a ser de Activo fijo; si tiene líneas manuales, se enlaza y sigue como importada.
- Avisa si el libro tiene depreciaciones más recientes que la copia. **La copia actual está incompleta** (faltan 11 meses y 21 activos): no migrar datos reales sin una nueva.
- Probado solo con datos inventados.

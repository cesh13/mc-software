# Planilla

Fecha: 24/12/2026. Módulo `payroll` (MS-54): empleados, planilla, aguinaldo, vacaciones, liquidaciones, archivos de ley y partida.
Referencias: [business-rules.md](../legacy/plan64/business-rules.md), [open-questions.md](../legacy/plan64/open-questions.md),
[contratos.md](contratos.md) §1 (contrato del libro mayor).

## 1. Qué incluye

| Área | Qué hay | Pantalla |
|---|---|---|
| Empleados | Ficha, sueldos por fecha, renta acumulada de otros empleos o de antes del sistema | Planilla › Empleados |
| Planilla | Quincenal o mensual; novedades, cálculo, cierre, reapertura en orden, boletas, PDF y Excel | Planilla › Planillas |
| Aguinaldo y liquidaciones | Los mismos pasos de la planilla | Planilla › Aguinaldo, Liquidaciones |
| Registros | Préstamos y descuentos que se repiten, ausencias, incapacidades, llegadas tarde, vacaciones | Planilla › Descuentos, Ausencias, Vacaciones |
| Archivos | Planilla Única, detalle de renta del mes, F910, depósito en banco | Planilla › Archivos |
| Reportes | Descuentos de ley y aportes patronales por rango de meses | Planilla › Descuentos de ley |
| Configuración | Parámetros de ley por fecha, conceptos, departamentos, puestos, cuentas por concepto y centro de costo | Configuración de planilla |

### Cómo se activa

1. Configuración › Módulos: activar Planilla y reiniciar el servicio. Luego activarla en la empresa.
2. Parámetros de ley › **Cargar valores iniciales**. El contador revisa y confirma cada uno.
3. Cuentas contables: tipo de partida, cuenta del líquido a pagar y cuenta de cada concepto.
4. Departamentos, puestos y empleados con su sueldo. Si se empieza a medio año, registrar la renta acumulada de cada empleado.

## 2. Reglas del cálculo

- **Mes de 30 días.** Cada quincena paga 15 días, también en febrero. Las ausencias restan días de calendario; el permiso con pago no resta.
- **Orden:** ingresos, ISSS y AFP, base de renta (gravado − ISSS − AFP), renta, demás descuentos. Se redondea una vez por concepto, mitad hacia arriba.
- **Límites por mes.** La 2.ª quincena cobra lo que falta para el máximo del mes; por eso la 1.ª debe estar cerrada. El sistema anterior no acumulaba la AFP.
- **Renta:** tabla quincenal o mensual. En junio y diciembre, tabla del semestre o del año sobre lo acumulado, menos lo retenido; nunca negativa. Si faltan
  meses, la planilla lo avisa.
- **Vacación:** se paga completa con su prima en la planilla donde empieza, y sus días no se pagan como sueldo.
- **Incapacidad:** el patrono paga el porcentaje configurado de los primeros días; el resto queda a cargo del ISSS.
- **Aguinaldo:** antigüedad al 12 de diciembre. La renta es tabla mensual (sueldo + exceso) menos tabla mensual (sueldo). Un monto digitado reemplaza al calculado.
- **Liquidación:** tope mensual de ISSS contando lo ya cotizado en el mes, y solo se grava el exceso del aguinaldo. El sistema anterior no hacía ninguna de las dos.
- **Servicios sin contrato laboral:** renta fija, sin ISSS, AFP ni aguinaldo.

### Cierre

Al cerrar se vuelve a calcular y se rechaza si algo cambió, si un líquido es negativo o si hay una posterior cerrada. Reabrir pide motivo, va de la última a la
primera y anula la partida. Una planilla cerrada no se modifica.

## 3. Valores de ley cargados

Todos entran **sin confirmar** (`packages/shared/src/payroll-params.ts`) y se cambian en pantalla con su fecha de vigencia.

| Parámetro | Valor | Fuente |
|---|---|---|
| Renta | Tablas mensual, quincenal, junio y diciembre | [D.E. 10 del 30/04/2025](https://www.jurisprudencia.gob.sv/DocumentosBoveda/D/2/2020-2029/2025/04/10A052.PDF), texto oficial |
| AFP | 7.25 % y 8.75 % | D.L. 614, art. 14 y 16. Salario máximo: las fuentes no coinciden; se cargó sin límite |
| INCAF | 1 % patronal desde 10 trabajadores | D.L. 893. Se aplica con el límite del ISSS, como el sistema anterior |
| Salario mínimo | $408.80 | D.E. 12 de 2025, comercio, servicios e industria. Maquila 402.32; beneficios de café y caña 305.23; agropecuario 272.53 |
| ISSS | 3 % y 7.5 % hasta $1,000 al mes | **No oficial**; coincide con los datos del sistema anterior |
| Aguinaldo | 15, 19 y 21 días; exento $817.60, y $1,500 si se paga del 01/10 al 20/12 de 2026 | **No oficial** (prensa, D.L. 673) |
| Vacación | 15 días más 30 % | Código de Trabajo, art. 177, por fuentes secundarias |
| Incapacidad | 75 % los primeros 3 días | Código de Trabajo, art. 307, por fuentes secundarias |
| Horas extras | ×2 y ×2.5; en descanso semanal ×1.5, ×1.75, ×2 y ×2.5 | Sistema anterior |
| Indemnización | 30 días por año, tope de 4 salarios mínimos | **No oficial**; no está claro si el tope es mensual o diario |
| Renuncia | 15 días por año desde 2 años, tope de 2 salarios mínimos | [D.L. 592](https://transparencia.gob.sv/institutions/mtps/documents/326147/download) |

## 4. Sueldos y permisos

Ver cualquier monto exige `core.salaries.view`, que no viene en ningún paquete de permisos. Sin él la API responde los montos y la cuenta bancaria vacíos, y no deja
ver sueldos, reportes, archivos ni la partida. La bitácora dice que un sueldo cambió, nunca el monto. Los demás permisos son `pay.*` (`modules/payroll/permissions.ts`).

## 5. Partida contable

Origen `nomina`, una por planilla cerrada, con totales por cuenta y centro de costo, sin nombres. Cuadra por construcción: ingresos + aportes = descuentos + aportes +
líquido. Se genera en un paso aparte. Si falta una cuenta, dice cuál.

## 6. Archivos

| Archivo | Estructura | Estado |
|---|---|---|
| Planilla Única | 21 columnas, CSV sin encabezado ([estructura publicada](https://ssf.gob.sv/wp-content/uploads/2023/05/ESTRUCTURA-DEL-ARCHIVO-DE-CARGA.pdf)) | Falta probar una carga en el portal |
| F910 | 51 columnas, montos en centavos ([manual de 2019](https://transparencia.mh.gob.sv/downloads/pdf/700-DGII-MN-2019-20674.pdf)) | Falta compararlo con la plantilla vigente |
| Renta del mes | Detalle con encabezado | De apoyo; no es el anexo oficial del F14 |
| Banco | Cuenta, nombre, líquido, concepto, correo; separado por `;` | Genérico; cada banco pide el suyo |

La Planilla Única reemplaza al archivo de ISSS de 102 posiciones y a los de cada AFP. Solo se usan planillas cerradas.

## 7. Lo que no está

- Importador desde plan64 y reporte de paridad. Comparar el ISSS por mes (business-rules §17).
- Base mínima de AFP igual al salario mínimo (D.L. 614), con sus excepciones.
- Provisiones mensuales de aguinaldo, vacación e indemnización; pago de liquidaciones en cuotas.
- Dos aprobaciones ("llaves"), constancias, contratos y demás recursos humanos.
- Regímenes IVM, INPEP e IPSFA; tasa patronal de empleados pensionados; pago semanal o a destajo.

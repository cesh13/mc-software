# Respaldos y restauración

MS-18. Pantalla **Administración › Respaldos**, permiso `core.backup.manage` (sin paquete: solo el Propietario, salvo que se
conceda). Código: `apps/api/src/lib/backup/`, `apps/api/src/routes/backups.ts`, `apps/web/src/components/backup/`.

## Qué se guarda y dónde

Carpeta propia o, si no se indica otra, `<datos>/backups`:

| Archivo | Contenido |
|---|---|
| `MC-AAAAMMDD-HHMMSS.db` | Copia completa de la base (`VACUUM INTO`), con el mismo cifrado y la misma llave |
| `MC-AAAAMMDD-HHMMSS.json` | Ficha: fecha, tipo, quién, versión, SHA-256 y una huella de la llave (no la llave) |
| `files/` | Todos los adjuntos. Van cifrados y nunca cambian, así que cada uno se copia una sola vez |

Cada copia se abre y se comprueba antes de darla por buena. La lista de la pantalla se lee de la carpeta, no de la base:
después de restaurar siguen apareciendo todas.

## Cuándo

- Todos los días a la hora indicada (12:00 de El Salvador, porque de noche la PC suele estar apagada). Si estaba apagada, se
  hace un minuto después de encenderla. Si falla, se reintenta cada media hora y se avisa en Inicio y en Respaldos.
- A mano con **Respaldar ahora**, y solo antes de restaurar y antes de aplicar una migración.
- Se conservan todos los de los últimos 30 días y el último de cada uno de los últimos 12 meses. El más reciente nunca se
  borra, ni los de otra instalación que comparta la carpeta. Todo es configurable.

`GET /health` incluye `backup` (último y error); la bandeja muestra "Último respaldo".

## Restaurar

1. Se comprueba el respaldo: SHA-256, integridad, que sea de esta llave y que no sea de una versión más nueva.
2. Nadie más puede grabar. Se recuperan los adjuntos que falten y se respalda lo que hay ahora.
3. El servidor sale con código 75 y la bandeja lo vuelve a iniciar. Al arrancar, antes de abrir la base, cambia el archivo
   (`lib/backup/swap.ts`), aplica las migraciones que falten, cierra todas las sesiones y lo anota en la bitácora. Se
   conserva la configuración de respaldos vigente.
4. Si la base restaurada no logra iniciar, el siguiente arranque vuelve a la anterior y lo avisa.

En desarrollo no hay bandeja: después de restaurar hay que iniciar la API a mano.

## Límites

- **Solo se abren con la llave de esta instalación**, que vive en el usuario de Windows de la PC servidor. Si se pierde esa PC o
  ese usuario, los respaldos no sirven. Lo resuelve la llave de recuperación (MS-19), que espera decisión.
- La copia de la base detiene el servidor mientras se hace: 0.1 s con 9 MB.
- Para llevarse los respaldos hay que copiar la carpeta completa.

import type { ScreenHelp } from './types'

export const administracionHelp: ScreenHelp[] = [
  {
    path: '/empresas',
    summary: 'Las empresas que se llevan en el sistema. Cada una tiene su propio catálogo, partidas, inventario y configuración, separados de las demás.',
    tasks: [
      { title: 'Agregar una empresa', steps: ['Presione **Agregar empresa**.', 'Escriba el nombre y las siglas, y grabe.', 'Presione **Ficha fiscal** y complete los datos legales.', 'Dé acceso a los usuarios en **Usuarios**.'] },
      { title: 'Cambiar de empresa', steps: ['Use la lista de la barra de arriba, a la izquierda. Aparece cuando tiene acceso a más de una empresa.'] },
    ],
    fields: {
      Siglas: 'Nombre corto, hasta 10 caracteres.',
      Moneda: 'Código de tres letras. En El Salvador es USD.',
      'Gran contribuyente': 'Márquelo si Hacienda clasificó a la empresa como gran contribuyente.',
      'Razón social': 'Nombre legal de la empresa.',
      'Nombre comercial': 'Nombre con el que se le conoce, si es distinto.',
      NIT: 'Número de Identificación Tributaria. Solo números y guiones.',
      NRC: 'Número de Registro de Contribuyente de IVA. Solo números y guiones.',
      'Giro o actividad': 'Actividad económica como aparece en la tarjeta de IVA.',
      'Actividad económica': 'Código de la actividad en la lista de Hacienda. Escriba una palabra, por ejemplo **ferretería**, y elija de la lista.',
      Departamento: 'Los de la dirección fiscal, según la división vigente desde 2024. La factura electrónica los exige.',
      Municipio: 'De la división vigente desde 2024.',
      Distrito: 'El antiguo municipio, dentro del municipio nuevo.',
      'Leyenda de montos': 'Texto sobre la moneda de los reportes, por ejemplo "Valores expresados en dólares".',
      'Logo (referencia)': 'Anotación sobre dónde está el logo. Todavía no se puede subir la imagen.',
    },
    related: ['/usuarios', '/settings'],
  },
  {
    path: '/usuarios',
    summary: 'Las personas que pueden entrar al sistema, qué pueden hacer y en qué empresas.',
    tasks: [
      {
        title: 'Agregar un usuario',
        steps: [
          'Presione **Agregar** (`F2`).',
          'Escriba el nombre, un **Usuario** (por ejemplo **ana.lopez**) y una contraseña de al menos 8 caracteres. El correo es opcional.',
          'Elija el **Rol** y marque las empresas en las que trabajará.',
          'Presione **Grabar**.',
        ],
      },
      {
        title: 'Dar o quitar un permiso especial',
        steps: ['Elija el usuario y presione **Permisos**.', 'Busque el permiso y elija **Conceder** o **Negar** en la columna **Ajuste**.', 'La columna **Efectivo** muestra cómo queda. Presione **Guardar**.'],
        note: 'Por ejemplo, ver los costos del inventario no viene en ningún rol: solo lo tiene el propietario o quien lo reciba aquí.',
      },
      {
        title: 'Restablecer la contraseña de alguien',
        steps: ['Elija el usuario y presione **Restablecer contraseña**.', 'Use la contraseña temporal que aparece o escriba otra, y presione **Restablecer**.', 'Entréguesela en persona: no se vuelve a mostrar. Al entrar, el sistema le pedirá que elija una propia.'],
        note: 'Se cierran las sesiones que esa persona tenga abiertas. La contraseña de un propietario solo la restablece otro propietario.',
      },
      { title: 'Cambiar mi propia contraseña', steps: ['Presione la llave de la barra de arriba, junto a su nombre.', 'Escriba su contraseña actual y dos veces la nueva.', 'Presione **Cambiar contraseña**.'] },
      { title: 'Quitar el acceso a alguien', steps: ['Elija el usuario y presione **Modificar** (`F4`).', 'Presione **Bloquear** y confirme. Lo que registró se conserva.'] },
    ],
    fields: {
      Usuario: 'El nombre corto con el que inicia sesión. No distingue mayúsculas. Se puede cambiar después; la contraseña sigue siendo la misma.',
      Correo: 'Opcional. Si lo escribe, también puede iniciar sesión con él. No se puede cambiar después.',
      Contraseña: 'Mínimo 8 caracteres. Entréguesela a la persona en privado.',
      'Contraseña temporal': 'La usará una sola vez, si deja marcado que la cambie al entrar.',
      'Pedir que la cambie al entrar': 'La persona no podrá trabajar hasta elegir una contraseña que solo ella conozca.',
      Rol: '**Supervisor** hace todo, incluso cierres y anulaciones. **Digitador y Consulta** captura y ve reportes. **Digitador** solo captura. **Consulta** solo ve reportes. **Propietario** tiene todos los permisos y entra a todas las empresas.',
      'Alcance del ajuste': 'Si el permiso especial vale en todas las empresas o solo en una. El de una empresa tiene prioridad.',
    },
    columns: {
      'Por rol': 'Lo que ya incluye el rol del usuario.',
      Ajuste: 'Cambio hecho solo para este usuario.',
      Efectivo: 'Lo que de verdad podrá hacer.',
    },
    tips: ['Nadie puede cambiar su propio rol ni sus propios permisos.', 'Dé a cada persona su propio usuario: así la bitácora muestra quién hizo cada cosa.'],
    related: ['/bitacora', '/empresas'],
  },
  {
    path: '/settings',
    summary: 'Aquí se activan los módulos del sistema, primero para toda la instalación y después para cada empresa.',
    tasks: [
      {
        title: 'Activar un módulo',
        steps: [
          'En la primera tabla presione **Activar** en el módulo. Solo puede hacerlo el propietario.',
          'Reinicie el servidor: en la PC servidor, clic derecho en el ícono de MC Software junto al reloj y **Reiniciar servidor**.',
          'Vuelva aquí y, en la tabla de su empresa, presione **Activar**.',
        ],
        note: 'El módulo aparece en el menú para los usuarios que tengan permiso.',
      },
    ],
    tips: ['Desactivar un módulo no borra sus datos: solo deja de mostrarse.'],
    related: ['/usuarios', '/inventario/configuracion'],
  },
  {
    path: '/bitacora',
    summary: 'El registro de lo que se ha hecho en el sistema: quién, cuándo, en qué empresa y qué cambió. No se puede modificar.',
    tasks: [
      { title: 'Averiguar quién hizo un cambio', steps: ['Ponga las fechas y, si lo sabe, el usuario.', 'Escriba en **Buscar** una palabra, por ejemplo "anular".', 'Haga clic en el detalle de una fila para verlo completo.'] },
      { title: 'Llevar la bitácora a Excel', steps: ['Aplique los filtros que necesite.', 'Presione **Exportar CSV** y abra el archivo con Excel.'] },
    ],
    fields: {
      Empresa: 'Solo el propietario puede ver varias empresas a la vez.',
      Módulo: 'Parte del sistema donde se hizo el cambio.',
      Entidad: 'Qué cosa se cambió, por ejemplo cuenta, producto o tercero.',
      Buscar: 'Busca en la acción, la entidad y el detalle.',
    },
    related: ['/usuarios'],
  },
  {
    path: '/respaldos',
    summary: 'Las copias de seguridad de todo el sistema: todas las empresas, los usuarios y los archivos adjuntos. Se hace una sola cada día.',
    tasks: [
      { title: 'Hacer un respaldo ahora', steps: ['Presione **Respaldar ahora** y espere el aviso de que quedó hecho y comprobado.'], note: 'Hágalo antes de un cambio grande, como un cierre anual.' },
      {
        title: 'Guardar los respaldos en otro disco',
        steps: ['Conecte el disco o la memoria USB en la PC servidor.', 'En **Carpeta de los respaldos** escriba la ruta, por ejemplo E:\\Respaldos.', 'Presione **Grabar** y después **Respaldar ahora** para probar.'],
        note: 'Si ese día el disco no está conectado, el sistema avisa en Inicio y vuelve a intentar cada media hora.',
      },
      {
        title: 'Volver a un respaldo anterior',
        steps: ['Pida a todos que terminen lo que están haciendo.', 'Presione **Restaurar** en el respaldo que quiere.', 'Escriba RESTAURAR y confirme. El sistema se reinicia.', 'Inicie sesión de nuevo.'],
        note: 'Lo registrado después de ese respaldo deja de verse. Antes de restaurar se guarda otro respaldo, así que puede regresar.',
      },
    ],
    fields: {
      Hora: 'A esta hora se hace el respaldo. Si la PC servidor estaba apagada, se hace al encenderla.',
      'Días que se conservan': 'Se guardan todos los respaldos de estos últimos días. Los más viejos se borran solos.',
      'Meses que se conservan': 'Además, se guarda el último respaldo de cada uno de estos meses.',
      'Carpeta de los respaldos': 'Ruta en la PC servidor. Lo más seguro es otro disco. Para llevarse los respaldos, copie la carpeta completa.',
    },
    columns: {
      Tipo: 'Automático es el de cada día. Antes de restaurar y Antes de importar los hace el sistema para poder regresar.',
      Adjuntos: 'Archivos adjuntos que había en ese momento.',
    },
    tips: ['Los respaldos están cifrados y por ahora solo se abren en la misma PC servidor y con el mismo usuario de Windows.'],
    related: ['/migracion', '/bitacora'],
  },
  {
    path: '/migracion',
    summary: 'Revisa una copia de los datos del sistema anterior y prueba cómo quedarían importados. Cuando todo está bien, los pasa a los datos reales. Es para quien hace la instalación.',
    tasks: [
      {
        title: 'Probar la importación',
        steps: [
          'Escriba la carpeta del sistema anterior tal como se ve en la PC servidor y presione **Revisar carpeta**.',
          'Marque qué quiere probar y presione **Probar importación**.',
          'Revise los hallazgos. En los marcados **Decidir** o **Bloquea** elija qué se hará y escriba una nota.',
        ],
      },
      {
        title: 'Pasar los datos al sistema de verdad',
        steps: ['Abra el resultado de una prueba que terminó bien.', 'Resuelva los hallazgos que **bloquean** y acepte los de **decidir**.', 'Presione **Aplicar** y confirme.'],
        note: 'Primero se hace un respaldo. Si algo falla no queda nada a medias, y desde Respaldos se puede regresar.',
      },
    ],
    fields: {
      Carpeta: 'Ruta en la PC servidor, por ejemplo D:\\MCERP. Solo se lee, nunca se modifica.',
      'Siglas de la empresa (si hay varias)': 'Siglas de la empresa que se quiere probar.',
      'Reemplazar la importación anterior': 'Prueba como si se volviera a importar encima de lo ya importado.',
    },
    tips: ['La prueba trabaja sobre una copia: la información real no cambia.'],
    related: ['/respaldos', '/contabilidad/reportes/revision-catalogo'],
  },
]

# Design — Compumás

Sistema de diseño bloqueado de la aplicación. Toda pantalla nueva lee este
archivo antes de escribir código. No se regenera por página: si el sistema
tiene que crecer, se enmienda **aquí**.

Los valores viven en `backend/app/static/css/input.css` (bloque `@theme`) y se
exportan al final de este archivo.

## Concepto

La interfaz es una **ficha de servicio sobre la mesa de taller**, no un panel
de control.

- El **grafito** es la mesa: fondo de página, barra de navegación, pie. Es
  herramienta, no contenido.
- El **papel** es el dato: toda la información vive sobre hojas cálidas con
  tinta oscura, como la orden de trabajo impresa que ya usan.
- La **etiqueta del equipo** (`CM-0001`) es el elemento firma. Es la extensión
  digital del sticker que ya está pegado al equipo físico.

Esto existe para escapar del anti-patrón que el CLAUDE.md prohíbe
explícitamente: *"fondo casi negro + un solo acento verde"*. Una primera
versión cayó justo ahí. Contenido sobre papel es la corrección.

## Genre

Utilitario / documental. No es un SaaS, no es una landing. Es una herramienta
de trabajo para una sola persona que la va a usar todos los días.

## Familias de macroestructura

- **Pantallas de atención** (`/`) · *Workbench* — arranca con lo que hay que
  hacer hoy, no con una rejilla de cifras. Las alertas mandan sobre el resumen.
- **Pantallas de reporte** (`/reportes`) · *Statement* — un número dominante
  que responde una pregunta, y el desglose que lo sostiene debajo.
- **Pantallas de listado** (`/clientes`, `/equipos`, `/trabajos`, `/inventario`)
  · *Catalogue* — tabla-libro densa, filtros arriba, total al pie.
- **Pantallas de ficha** (`/clientes/<id>`, `/equipos/<id>`) · *Long Document* —
  encabezado troquelado tipo ticket, luego bloques de datos, luego historial.
- **Formularios** (`/equipos/nuevo`, `/trabajos/nuevo`) · *Form* — grupos
  numerados, como las secciones de una boleta de papel.

## Paleta

Dos superficies con roles fijos. Un color **nunca** cambia de rol entre
pantallas.

| Token | Valor | Rol |
|---|---|---|
| `grafito` | `#15171A` | Mesa: fondo de página, nav, pie |
| `grafito-claro` | `#1F2328` | Cromo elevado sobre la mesa |
| `papel` | `#EDEAE3` | Hoja: toda superficie de contenido |
| `papel-2` | `#E2DED4` | Banda de encabezado de tabla, recuadros |
| `papel-3` | `#CFC9BB` | Reglas y bordes sobre papel |
| `tinta` | `#15171A` | Texto principal sobre papel |
| `tinta-2` | `#5F5B54` | Texto secundario sobre papel |
| `verde-pcb` | `#3E7C59` | Acento: bordes, reglas, filos |
| `verde-oscuro` | `#2F5F44` | Acento legible: enlaces y botones sobre papel |
| `verde-claro` | `#5FA37B` | Acento legible **sobre grafito** |
| `ambar` | `#E8A33D` | **Relleno de sello**, nunca texto sobre papel |
| `ambar-oscuro` | `#8A5A00` | Texto de advertencia sobre papel |
| `peltre` | `#8B8F94` | Texto secundario sobre grafito |

**Reglas de contraste que no se rompen.** Todas verificadas contra WCAG AA:

- `verde-pcb` sobre `papel` da 4.18:1 — **no alcanza** para texto. Para texto
  y enlaces sobre papel se usa `verde-oscuro` (6.2:1).
- `verde-pcb` sobre `grafito` da 3.6:1 — **no alcanza** para texto. Sobre
  grafito se usa `verde-claro` (6.1:1).
- `ambar` sobre `papel` da 1.76:1 — **inservible como texto**. El ámbar solo
  existe como relleno con `tinta` encima (8.5:1). Para advertencias en texto,
  `ambar-oscuro` (4.9:1).
- El acento no pasa del 5 % del área de ninguna pantalla.

## Tipografía

- **Display / cifras** · IBM Plex Mono 600. Códigos, dinero, encabezados de
  tabla, títulos de página, el número grande del reporte.
- **Cuerpo / formularios** · IBM Plex Sans 400/500.
- Todo encabezado es **roman**. Nada de itálicas en títulos.
- Las cifras siempre llevan `tabular-nums` para que las columnas cuadren.
- Escala con salto real: el número del reporte pesa 5–6× el cuerpo. Una
  jerarquía plana fue parte de lo que hacía ver genérica la primera versión.

## Rótulos de sección — apagados por defecto

El rótulo mono en mayúsculas (`ETIQUETA DEL EQUIPO`) **solo** se usa como
nombre de campo dentro de un `<dl>` o un formulario, donde es literalmente la
etiqueta de un dato. Nunca como antetítulo decorativo encima de un `<h1>`:
ese patrón fue el tell más obvio de la primera versión.

## Espaciado

Escala de 4 pt con nombres semánticos. Ritmo **desigual a propósito**: el
bloque de atención del inicio respira más que las tablas, y las tablas son
densas porque son de consulta.

## Movimiento

Tres primitivas, ni una más:

1. Presión de botón — `translateY(1px)`, 90 ms.
2. Tinte de fila al pasar el cursor — solo `background-color`, 120 ms.
3. Entrada del aviso — `opacity` + `translateY(6px)`, 220 ms.

Sin revelados al hacer scroll. Sin animación decorativa. Con
`prefers-reduced-motion: reduce` todo cae a un cruce de opacidad de 120 ms, y
el anillo de foco **nunca** se anima.

## Microinteracciones

- Éxito silencioso: un aviso breve abajo a la derecha, no una celebración.
- Los avisos que importan (reparto excedido, trabajo cobrado editado) duran
  más y sobreviven a un cambio de página.
- Confirmación por `confirm()` solo en lo irreversible: eliminar un trabajo.
  Las bajas lógicas también confirman, pero el texto aclara que no se borra nada.

## Voz de los botones

- **Primario** — relleno `verde-oscuro`, texto `papel`, esquinas 2 px. Verbo
  en infinitivo: "Guardar equipo", "Registrar trabajo".
- **Secundario** — sin relleno, borde `papel-3`, texto `tinta`.
- **Riesgo** — sin relleno, borde y texto `ambar-oscuro`.
- Nunca `rounded-full`. La forma es de papel cortado, no de pastilla.

## Lo que toda pantalla comparte

- El logotipo y la barra de grafito.
- El papel como única superficie de contenido.
- La etiqueta del equipo, idéntica en toda la aplicación.
- Los sellos de estado y su significado de color.
- La voz de los botones y el ritmo de los encabezados.

## Lo que puede variar

- La macroestructura, dentro de la familia que le toca a esa página.
- La densidad: las fichas respiran, los listados aprietan.
- Nada más. Ni la paleta, ni las fuentes, ni la forma de los botones.

## Prohibido

- Enriquecimiento decorativo: las pantallas de aplicación no llevan
  ilustración, gradiente, ni iconografía de stock. La función carga la página.
- Cromo redibujado: nada de barras de navegador ni marcos de teléfono falsos.
- Cifras inventadas: si un dato no existe todavía, va un guion largo, no un
  número de ejemplo.

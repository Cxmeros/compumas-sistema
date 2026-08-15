# Design — Compumás

Sistema de diseño bloqueado de la aplicación. Toda pantalla nueva lee este
archivo antes de escribir código. No se regenera por página: si el sistema
tiene que crecer, se enmienda **aquí**.

Los valores viven en `backend/app/static/css/input.css`.

## De dónde sale

De un ERP que ya existe y que el usuario aprobó:
**https://github.com/Cxmeros/frontend-practicas** (Angular 19 + Tailwind 3).
De ahí sale la estructura: barra superior, menú lateral, contenido sobre un
fondo claro, tarjetas blancas, tablas con encabezado tintado.

Encima de esa base va el **pulido visual aprobado en el proyecto de diseño
«Mejora UI para ERP»** (claude.ai/design, archivo `Compumás UI.dc.html`): la
misma estructura de pantallas y la misma navegación, con el fondo azulado en
vez de gris neutro, bordes de 1.5 px, esquinas de 9–11 px, tipografía IBM
Plex, insignias de pastilla con punto de color, y los formularios largos
partidos en pasos numerados con un panel de cuentas al lado.

Lo único que cambió del ERP original de referencia fue **el color de marca:
naranja → azul**.

> **Historial, para que no se repita:** hubo dos intentos previos de una
> identidad "de autor" (taller oscuro con acento verde; después contenido
> sobre papel con troquel de ticket). Los dos fueron rechazados. Para una
> herramienta que José Carlos abre todos los días, **lo convencional es una
> ventaja**: no tiene que aprender nada. No volver a proponer una identidad
> propia sin que la pida.

## Estructura

- **Barra superior** blanca, `sticky`, de **66 px**, con borde inferior de
  2 px. Lleva, en este orden: logo · separador · nombre de la pantalla ·
  buscador general · fecha de hoy · botón primario «Registrar trabajo».
  **Debajo de `lg` el logotipo se colapsa a la marca sola** (`logo-marca.png`,
  el círculo sin el nombre escrito, 40 px): el logotipo completo se come el
  ancho que ahí necesitan el buscador y el botón. De `lg` para arriba, donde
  además ya se ve el menú lateral, va el logotipo entero.
- **Menú lateral** de **250 px**, blanco, con borde derecho de 2 px. Va
  agrupado, con rótulo gris en mayúsculas: **Menú principal** (Inicio) ·
  **Operación** (Trabajos, Equipos, Clientes) · **Almacén** (Inventario) ·
  **Reportes** (Ganancia del mes) · **Ajustes** (Categorías de equipo, Tipos
  de servicio, Personas). Trabajos e Inventario llevan una cuenta al final
  —lo que falta cobrar, lo que está bajo el mínimo— que se apaga cuando no
  hay nada. Al pie va el aviso del respaldo del día.
  En pantallas menores a `lg` se esconde y se abre con el botón de
  hamburguesa, con fondo oscuro que lo cierra al tocarlo.
- **Contenido** sobre `lienzo`, dentro de `max-w-[1180px] mx-auto`.

Estado activo del menú: `bg-marca-100 text-marca-700` con un riel de 4 px del
color de la marca pegado a la izquierda. El tinte solo no se distingue de una
fila con el cursor encima.

## Color

La escala de marca ocupa el lugar que en la referencia tenía la naranja.
**Los grises no son neutros: tiran a azul**, y están redefinidos sobre la
escala `gray` de Tailwind, así que `text-gray-500` ya sale del sistema.

| Uso | Token |
|---|---|
| Fondo de la aplicación | `lienzo` (#eef2f5) |
| Superficies | `white` |
| Contorno de tarjeta | `borde` (#d8e0e6), 1.5 px |
| Bordes del cromo y del encabezado de tabla | `borde-fuerte` (#d4dde4), 2 px |
| Divisiones dentro de una tarjeta | `gray-200` (#e2e9ee) |
| Filas de una lista o tabla | `divisor` (#e6ecf0), 1 px |
| Fondo del encabezado de tabla | `cabecera` (#f2f6f8) |
| Texto principal | `gray-900` (#10202b) |
| Texto secundario | `gray-600` / `gray-500` |
| Texto de campo vacío o dato que falta | `gray-400` |
| Acción primaria | `marca-600` (#00607a), `marca-700` al pasar el cursor |
| Estado activo del menú y tintes | `marca-100` de fondo, `marca-700` de texto |
| Cobrado / activo / ganancia | `green-100` · `green-800` · `green-700` |
| Pendiente / por atender | `amber-100` · `amber-800` |
| Vencido / se acabó / editado | `red-100` · `red-800` |
| Garantía / de baja / lo que solo informa | `gray-100` · `gray-700` |

**Los diez valores de `--color-marca-*` están juntos al inicio de `input.css`
y son el único lugar donde se define el color.** Cambiarlos recolorea la
aplicación entera.

`marca-600` es **#00607a**, el azul de petróleo del logo, tomado del proyecto
de diseño aprobado. El rojo #e8302f de «más» se queda en el logotipo: en la
interfaz el rojo es la señal de peligro y no se gasta en decoración.

El logotipo va en la barra superior con su nombre incluido, así que **no se le
pone «Compumás» escrito al lado** — se leería dos veces. Al lado va el nombre
de la pantalla, separado por una línea vertical.

## Tipografía

- **IBM Plex Sans** para todo, autoalojada en `static/fonts/`. Viene como
  fuente variable: **un solo archivo cubre de 400 a 700**, y por eso el
  `@font-face` declara un rango de peso y no un archivo por peso.
- **IBM Plex Mono** 500 / 600 para los códigos `CM-0001`, las columnas de
  dinero, las cantidades y las fechas cortas, para que los dígitos queden
  alineados en columna.
- Base del documento: **14 px** (va en `body`, no en `html`, para no reescalar
  las medidas en `rem` de las utilidades).
- Títulos de página: `text-[28px] font-bold tracking-[-.02em]`.
- Títulos de tarjeta: `text-[15.5px] font-bold`.
- Encabezados de tabla: `text-[11px] font-bold uppercase tracking-[.06em]`
  sobre `cabecera`.
- Cifras grandes de tarjeta: mono, 26–32 px, `font-semibold`.
- Sin itálicas en títulos.

## Iconos

Heroicons de contorno **pegados como SVG**, sin librería y sin peticiones a
internet — igual que la referencia. Viven en el macro de
`templates/_iconos.html`:

```jinja
{% from "_iconos.html" import icono %}
{{ icono('equipos') }}
{{ icono('mas', 'w-4 h-4') }}
```

Tamaño por defecto `w-5 h-5`, `stroke-width="2"`, `stroke="currentColor"` para
que hereden el color del contenedor. Para agregar uno nuevo se añade su `d` al
diccionario `RUTAS`; no se pega SVG suelto en las plantillas.

## Componentes

Definidos en `@layer components` de `input.css`. Usarlos en vez de repetir
utilidades:

- `.tarjeta` / `.tarjeta-clicable` — superficie blanca, borde de 1.5 px,
  esquina de 12 px y una sombra que apenas asienta.
- `.acento-marca` / `-verde` / `-ambar` / `-rojo` / `-gris` — la franja de
  color arriba de una tarjeta de cifra, que dice de qué cuenta habla.
- `.tarjeta-titulo` — el encabezado de una tarjeta, con su `h2` ya formado.
- `.paso` — el círculo numerado de los formularios por pasos.
- `.panel-resumen` — la columna de cuentas que acompaña a un formulario largo
  (ganancia neta, código que se asignará, margen de una parte). Se queda
  pegada al hacer scroll.
- `.enlace-lateral` / `.enlace-lateral-activo` / `.rotulo-lateral` /
  `.cuenta-lateral` — el menú.
- `.boton` (primario azul) · `.boton-suave` (borde gris) · `.boton-exito`
  (verde) · `.boton-riesgo` (rojo de contorno) · `.boton-fila` (modificador
  pequeño para dentro de tablas) · `.boton-icono` · `.boton-agregar` (el de
  borde punteado que suma una fila donde no hay ninguna).
- `.pastilla` / `.pastilla-activa` — los filtros de una lista («Todos · Por
  cobrar · Cobrados · En garantía») y las opciones que se eligen a la vista
  (categoría de un equipo, frecuencia del mantenimiento). Con
  `!rounded-[9px] !h-[38px]` dejan de ser redondas y sirven de opción.
- `.campo` / `.campo-etiqueta` / `.campo-ayuda` / `.casilla` — formularios.
  Los campos miden 44 px de alto.
- `.campo-quetzales` — el campo de dinero, con la Q pegada por dentro.
- `.interruptor` — la casilla que se ve como un botón que se queda hundido
  («Trabajo cobrado», «Trabajo en garantía»).
- `.tabla` — encabezado tintado, filas divididas, `hover:bg-gray-50`.
  `.fila-total` para la fila de cierre.
- `.riel-rojo` / `.riel-ambar` / `.riel-marca` — el filo de color a la
  izquierda de una fila que pide atención. Se ve de reojo al recorrer la
  tabla, sin tener que leer la columna de estado.
- `.insignia-azul` / `-verde` / `-ambar` / `-roja` / `-gris` — estados, en
  forma de pastilla. Llevan un `.punto` de color adelante.
- `.codigo-equipo` — la etiqueta `CM-0001`.
- `.iniciales` — las dos letras del cliente o de la persona, donde iría una
  foto que no existe.
- `.cifra` / `.cifra-grande` — monoespaciadas con `tabular-nums`.
- `.barra` — la barra de existencia del inventario.
- `.aviso` / `.aviso-ok` / `.aviso-alerta` — mensajes abajo a la derecha.
  `.nota` para la caja de advertencia que se queda dentro del contenido.
- `.ventana` / `.ventana-encabezado` / `.ventana-cuerpo` / `.ventana-pie` —
  el `<dialog>` de alta rápida que arma `altaRapida()` en `comun.js`, y el
  del buscador general.
- `.enlace-alta` — el «+ Registrar cliente» que va pegado a la etiqueta de un
  select, dentro de una `.fila-etiqueta`.

## Patrones de pantalla

- **Lista**: título con una línea de resumen debajo (cuántos hay, cuánto
  suman), botón primario a la derecha, filtros afuera de la tarjeta, y la
  tabla dentro de una tarjeta con `overflow-x-auto`.
- **Ficha**: liga de regreso, encabezado sin tarjeta (código o iniciales,
  nombre, una línea de contexto, estado y botones), y después las tarjetas de
  contenido.
- **Formulario largo**: dos columnas. A la izquierda las tarjetas por pasos
  numerados; a la derecha el `.panel-resumen` con la cuenta que el formulario
  está armando y los botones de guardar y cancelar. En pantallas angostas cae
  a una sola columna. Las dos columnas llevan `min-w-0` o el `select` con
  texto largo desborda la página.
- **Cliente y servicio en la misma celda**: en las tablas de trabajos, el
  cliente va arriba en negrita y el servicio abajo en gris. Es como se lee de
  un vistazo, y ahorra una columna.
- **Buscador general** (`Ctrl K`, en la barra): busca clientes, equipos y
  trabajos a la vez y lleva directo a la ficha. En el taller se llega
  buscando «la de la farmacia» o el código pegado al equipo, no navegando el
  menú.

## Redacción

Los textos son de herramienta de trabajo, no de folleto:

- **El título de la pantalla no se explica.** Debajo del `h1` va una línea de
  cifras reales («9 trabajo(s) · Q 2,165.00 por cobrar»), no una frase
  contando de qué se trata la página.
- **Nada de voz coloquial en las etiquetas**: «Ubicación del equipo», no «De
  quién es y dónde está»; «Descripción del trabajo», no «Qué se le hizo».
- **Trato de usted, no de vos**: «Seleccione un cliente…», no «Elegí un
  cliente…».
- **Las opciones que engloban un filtro se llaman «Todos»**, nunca la lista de
  sus valores («Cobrados y pendientes», «Con y sin garantía»).
- Términos del oficio antes que descripciones: «Stock», no «Quedan».

## Movimiento

Discreto, como la referencia: transiciones de color de 150–200 ms en botones,
enlaces y filas de tabla; la tarjeta que se puede clicar levanta la sombra; el
menú lateral entra con `translate-x` en 200 ms; los avisos aparecen con
opacidad. Nada de revelados al hacer scroll ni animación decorativa. Con
`prefers-reduced-motion: reduce`, todas las transiciones caen a 1 ms.

**Las ventanas se abren y se cierran en el centro de la pantalla**, con un
fundido de 160 ms y un cambio de escala mínimo (0.96 → 1). Nunca desde una
esquina: la vista está en el centro y una ventana que sale de la esquina de
arriba obliga a buscarla. El `margin: auto` de `.ventana` es lo que las
centra —el reset de Tailwind pone `margin: 0` en todo—, y el estado de
arranque de la animación va en `@starting-style`. Al cerrar una ventana que
se creó al vuelo, se saca del documento **después** de la animación
(`altaRapida()` espera 250 ms), o desaparecería de golpe.

## Reglas que no se rompen

- Sin login, sin roles: la referencia esconde ítems del menú por permiso;
  aquí siempre se ven todos.
- Sin Node en producción. Nada de Angular, nada de librerías por CDN.
- Todo funciona sin internet: fuentes e iconos van dentro del proyecto.
- Cifras inventadas, nunca. Si un dato no existe todavía, va un guion largo o
  se dice que falta. El código de un equipo nuevo no se adivina: se dice que
  se asigna al guardar.
- Cada pantalla debe verse sin desbordamiento horizontal a 320 px.

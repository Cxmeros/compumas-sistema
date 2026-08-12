# Design — Compumás

Sistema de diseño bloqueado de la aplicación. Toda pantalla nueva lee este
archivo antes de escribir código. No se regenera por página: si el sistema
tiene que crecer, se enmienda **aquí**.

Los valores viven en `backend/app/static/css/input.css`.

## De dónde sale

De un ERP que ya existe y que el usuario aprobó:
**https://github.com/Cxmeros/frontend-practicas** (Angular 19 + Tailwind 3).
Ese repositorio es la especificación visual. Cuando haya duda sobre cómo se ve
algo, se mira ahí, no se inventa.

Lo único que cambia respecto del original es **el color de marca: naranja → azul**.
Todo lo demás — estructura, grises, tipografía de tamaños, forma de los
botones, tablas — se copia.

> **Historial, para que no se repita:** hubo dos intentos previos de una
> identidad "de autor" (taller oscuro con acento verde; después contenido
> sobre papel con troquel de ticket). Los dos fueron rechazados. Para una
> herramienta que José Carlos abre todos los días, **lo convencional es una
> ventaja**: no tiene que aprender nada. No volver a proponer una identidad
> propia sin que la pida.

## Estructura

Layout de ERP, idéntico al de la referencia:

- **Barra superior** blanca, `sticky`, `h-16`, con sombra suave y borde
  inferior. Lleva el logo, la fecha, y el botón primario de "Registrar trabajo".
- **Menú lateral** de **256 px** (`w-64`), blanco, con borde derecho. En
  pantallas menores a `lg` se esconde y se abre con el botón de hamburguesa,
  con fondo oscuro que lo cierra al tocarlo.
- **Contenido** sobre `gray-50`, dentro de `max-w-7xl mx-auto p-4 sm:p-6`.

El menú va agrupado, con rótulo gris en mayúsculas y `<hr>` entre grupos:
**Menú principal** (Inicio) · **Operación** (Trabajos, Equipos, Clientes) ·
**Almacén** (Inventario) · **Reportes** (Ganancia del mes) · **Ajustes**
(Categorías de equipo, Tipos de servicio, Personas).

Estado activo del menú: `bg-marca-50 text-marca-700` con `rounded-lg`. Fondo
tintado suave, no barra lateral de color.

## Color

La escala de marca ocupa el lugar que en la referencia tenía la naranja. Todo
lo demás usa la paleta que Tailwind ya trae (`gray`, `green`, `red`, `amber`,
`purple`), igual que el repositorio original.

| Uso | Token |
|---|---|
| Fondo de la aplicación | `gray-50` |
| Superficies | `white` |
| Bordes y divisiones | `gray-200` |
| Texto principal | `gray-900` |
| Texto secundario | `gray-500` / `gray-600` |
| Acción primaria | `marca-600`, con `marca-700` al pasar el cursor |
| Estado activo del menú | `marca-50` de fondo, `marca-700` de texto |
| Cobrado / activo | `green-100` de fondo, `green-800` de texto |
| Pendiente | `amber-100` / `amber-800` |
| Vencido / se acabó / editado | `red-100` / `red-800` |
| Garantía / de baja | `gray-100` / `gray-700` |

**Los diez valores de `--color-marca-*` están juntos al inicio de `input.css`
y son el único lugar donde se define el color.** Cambiarlos recolorea la
aplicación entera.

`marca-600` es **#006885** exacto: el azul de petróleo del círculo del logo y
de la palabra «Compu», muestreado del archivo. Los otros nueve pasos mantienen
ese matiz (~193°) y solo cambian de claridad. El rojo #e8302f de «más» se
queda en el logotipo: en la interfaz el rojo es la señal de peligro y no se
gasta en decoración.

El logotipo va en la barra superior con su nombre incluido, así que **no se le
pone «Compumás» escrito al lado** — se leería dos veces.

## Tipografía

- **Roboto** 400 / 500 / 700 para todo, autoalojada en `static/fonts/`.
- **Roboto Mono** 400 / 500 solo para los códigos `CM-0001` y las columnas de
  dinero, para que los dígitos queden alineados en columna.
- Títulos de página: `text-2xl sm:text-3xl font-bold text-gray-900`.
- Títulos de tarjeta: `font-semibold text-gray-900`.
- Encabezados de tabla: `text-xs font-semibold uppercase tracking-wider text-gray-500`.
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

- `.tarjeta` / `.tarjeta-clicable` — superficie blanca con borde y sombra suave.
- `.icono-cuadro` — el cuadro tintado que lleva el icono en las tarjetas de cifra.
- `.enlace-lateral` / `.enlace-lateral-activo` / `.rotulo-lateral` — el menú.
- `.boton` (primario azul) · `.boton-suave` (borde gris) · `.boton-exito`
  (verde) · `.boton-riesgo` (rojo de contorno) · `.boton-fila` (modificador
  pequeño para dentro de tablas) · `.boton-icono`.
- `.campo` / `.campo-etiqueta` / `.campo-ayuda` — formularios. Los campos
  tienen `min-height: 42px`, igual que la referencia.
- `.tabla` — encabezado `gray-50`, filas divididas, `hover:bg-gray-50`.
  `.fila-total` para la fila de cierre.
- `.insignia-azul` / `-verde` / `-ambar` / `-roja` / `-gris` — estados.
- `.codigo-equipo` — la etiqueta `CM-0001`.
- `.cifra` — monoespaciada con `tabular-nums`.
- `.aviso` / `.aviso-ok` / `.aviso-alerta` — mensajes abajo a la derecha.
- `.ventana` / `.ventana-encabezado` / `.ventana-cuerpo` / `.ventana-pie` —
  el `<dialog>` de alta rápida que arma `altaRapida()` en `comun.js`.
- `.enlace-alta` — el «+ Registrar cliente» que va pegado a la etiqueta de un
  select, dentro de una `.fila-etiqueta`.

## Redacción

Los textos son de herramienta de trabajo, no de folleto:

- **El título de la pantalla no se explica.** Si el `h1` dice «Trabajos», no
  lleva debajo una frase contando de qué se trata la página. Los subtítulos
  solo sobreviven cuando dicen algo que no se deduce de la pantalla (por qué
  importa un campo, qué consecuencia tiene una casilla).
- **Nada de voz coloquial en las etiquetas**: «Ubicación del equipo», no «De
  quién es y dónde está»; «Descripción del trabajo», no «Qué se le hizo».
- **Trato de usted, no de vos**: «Seleccione un cliente…», no «Elegí un
  cliente…».
- **Las opciones que engloban un filtro se llaman «Todos»**, nunca la lista de
  sus valores («Cobrados y pendientes», «Con y sin garantía»).
- Términos del oficio antes que descripciones: «Stock», no «Quedan».

## Movimiento

Discreto, como la referencia: transiciones de color de 200 ms en botones,
enlaces y filas de tabla; el menú lateral entra con `translate-x` en 200 ms;
los avisos aparecen con opacidad. Nada de revelados al hacer scroll ni
animación decorativa. Con `prefers-reduced-motion: reduce`, todas las
transiciones caen a 1 ms.

## Reglas que no se rompen

- Sin login, sin roles: la referencia esconde ítems del menú por permiso;
  aquí siempre se ven todos.
- Sin Node en producción. Nada de Angular, nada de librerías por CDN.
- Todo funciona sin internet: fuentes e iconos van dentro del proyecto.
- Cifras inventadas, nunca. Si un dato no existe todavía, va un guion largo.
- Cada pantalla debe verse sin desbordamiento horizontal a 320 px.

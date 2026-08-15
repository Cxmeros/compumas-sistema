# Compumás — Sistema de gestión

Sistema local (sin costo, sin nube, un solo usuario) para que Compumás lleve
control de clientes, sucursales, equipos trabajados, y los servicios/
reparaciones realizados a cada equipo. Reemplaza un Excel y notas sueltas
en el teléfono. Corre 100% en la PC de José Carlos, sin internet necesario
una vez instalado. Este archivo es la única fuente de instrucciones del
proyecto — no hay otros documentos externos que consultar.

## Quiénes son quiénes

- **José Carlos** — dueño del taller Compumás, usuario único del sistema.
  No es técnico en software: la interfaz y los mensajes deben ser claros
  para alguien sin vocabulario de programación.
- **Jonathan** — desarrolla el sistema (quien te da estas instrucciones).
  También participa en el reparto de ganancia de algunos trabajos.

## Objetivo y límites explícitos (qué NO construir)

- **Un solo usuario, sin login.** No implementes autenticación,
  usuarios/contraseñas, ni roles.
- **Sin multiusuario ni sincronización.** No agregues lógica de concurrencia
  compleja, websockets, ni nada pensado para varios usuarios a la vez.
- **Sin nube, sin servicios externos de pago.** Nada de Firebase, Supabase,
  APIs pagas, ni almacenamiento en la nube.
- **Debe funcionar sin conexión a internet una vez instalado**, incluidas
  las fuentes tipográficas (ver sección de fuentes más abajo — nada de
  Google Fonts por CDN).
- **Volumen de datos bajo** (cientos o pocos miles de registros). No
  optimices de más: sin cacheo, sin paginación compleja, sin índices
  prematuros. SQLite sin ajustes especiales es más que suficiente.

## Stack tecnológico

- **Backend:** Python 3.11+, Flask, Flask-SQLAlchemy, Flask-Migrate,
  Flask-CORS, python-dotenv, SQLite
- **Frontend:** Jinja2 (plantillas de Flask, servidas por el propio Flask —
  no hay frontend separado) + Tailwind CSS vía **standalone CLI** (binario,
  sin Node) + JavaScript vanilla + Fetch API
- Nada de Node/npm en producción, nada de React/Vue/Angular/NestJS/Bootstrap.
  Todo debe correr con un doble clic en la PC del usuario.
- Node **sí** puede usarse como herramienta de desarrollo en la máquina de
  Jonathan (ej. para instalar skills de Claude Code vía `npx`), pero nunca
  queda como dependencia del sistema final.

## Estructura de carpetas del proyecto

```
compumas-sistema/
├── CLAUDE.md                  # este archivo
├── Compumas.bat               # lanzador de doble clic para José Carlos
├── preparar_distribucion.ps1  # arma backend/python/ para copiar a otra PC
├── .claude/
│   └── skills/
│       └── hallmark/          # skill de diseño anti-AI-slop (ver sección abajo)
└── backend/
    ├── venv/                  # entorno virtual, no se sube a git
    ├── python/                # Python embebido de la distribución, no va a git
    ├── tests/                 # pytest, se corren desde backend/
    ├── requirements-dev.txt   # lo anterior + pytest, solo para desarrollo
    ├── tailwindcss.exe        # herramienta de desarrollo, no se distribuye
    │                          # (v4: la config vive en input.css, no hay
    │                          #  tailwind.config.js)
    ├── requirements.txt
    ├── run.py
    ├── .env
    ├── .gitignore
    ├── migrations/
    ├── respaldos/             # copias de la base, NO se suben a git
    ├── instance/
    │   └── compumas.db        # NO se sube a git
    └── app/
        ├── __init__.py        # app factory, CORS, blueprints
        ├── extensions.py      # instancias db y migrate, aparte de la factory
        │                      # para evitar importación circular con models/
        ├── config.py
        ├── seed.py             # catálogos iniciales
        ├── models/             # SQLAlchemy, uno por entidad
        ├── routes/             # Blueprints por módulo
        │   └── _comun.py       # validación de campos y errores en español
        ├── static/
        │   ├── css/
        │   │   ├── input.css       # editable, directivas @tailwind + @font-face
        │   │   └── tailwind.css    # generado, es el que se sirve al navegador
        │   ├── fonts/               # IBM Plex Sans y Mono en .woff2, autoalojadas
        │   ├── js/
        │   └── img/
        └── templates/
            ├── base.html
            ├── dashboard.html
            ├── clientes/
            ├── equipos/
            ├── inventario/
            ├── ajustes/
            ├── reportes/
            └── trabajos/
```

## Modelo de datos completo

| Tabla | Campos |
|---|---|
| `clientes` | id, nombre, telefono, direccion, nit (nullable — no todos facturan), estado (activo/dado_de_baja) |
| `sucursales` | id, cliente_id (FK), nombre, direccion — un cliente puede tener varias |
| `categorias_equipo` | id, nombre — catálogo editable (computadora, laptop, impresora, consola, UPS...) |
| `plantilla_campos` | id, categoria_id (FK), nombre_campo, tipo_dato, orden — define qué campos le tocan a cada categoría |
| `equipos` | id, codigo_unico, sucursal_id (FK), categoria_id (FK), marca_modelo, ubicacion, estado (activo/dado_de_baja), especificaciones (JSON, según la plantilla de su categoría), intervalo_mantenimiento_meses (nullable) |
| `tipos_servicio` | id, nombre, es_mantenimiento (bool) — catálogo editable (mantenimiento preventivo, correctivo, reparación, instalación de programas, instalación de SO, venta de equipo, instalación de cable de red...) |
| `trabajos` | id, equipo_id (FK), tipo_servicio_id (FK), fecha, descripcion, precio_cobrado (**solo el servicio** — los repuestos se cobran en `trabajo_partes`), costo_terceros, tercero_nombre (nullable), costo_materiales (**solo el material comprado suelto** — lo del inventario va en `trabajo_partes`), estado_pago (pagado/pendiente), es_garantia (bool), editado_despues_de_pago (bool) |
| `trabajo_partes` | id, trabajo_id (FK), parte_id (FK a `inventario_partes`), cantidad, costo_unitario y precio_unitario (**copias** de lo que costó y de lo que se cobró el día que se usó, no lecturas del inventario) |
| `personas` | id, nombre — catálogo de quienes reciben parte de la ganancia (hoy: José Carlos y Jonathan; ampliable) |
| `distribucion_ganancia` | id, trabajo_id (FK), persona_id (FK), monto |
| `inventario_partes` | id, nombre, categoria, cantidad_disponible, cantidad_minima, costo_unitario (lo que le costó a Compumás), precio_venta (lo que se le cobra al cliente) |

## Reglas de negocio que no debes romper

- Nunca borres físicamente un `equipo` o `cliente` — usa el campo `estado`.
- **Las sucursales casi nunca se ven.** La mayoría de clientes son personas,
  no empresas: una sola dirección, la casa a donde se va a traer el equipo.
  Por eso la dirección vive en `clientes` y cada cliente nace con una sucursal
  `Principal` que la copia (`SUCURSAL_UNICA` en `routes/clientes.py`). Editar
  la dirección del cliente sincroniza esa sucursal **solo si tiene una**; con
  varios locales ya no hay una sola dirección que valga por todas. En el
  formulario de equipo el `select` de sucursal se esconde y se elige solo
  cuando el cliente tiene una; aparece cuando tiene dos o más. El `equipo`
  sigue colgando de la sucursal, no del cliente — el caso de la empresa con
  varias tiendas existe y no se perdió.
- El código único de equipo (`CM-0001`, `CM-0002`...) se genera automático,
  nunca lo escribe el usuario a mano, y nunca se repite (`unique=True`).
- **El repuesto se le vende al cliente, no es solo un gasto.** Un trabajo cobra
  dos cosas: el servicio (`precio_cobrado`) y los repuestos que se le pusieron
  (`cantidad × precio_unitario` de cada línea). De ahí salen tres cantidades
  calculadas al vuelo en el modelo, ninguna guardada:
  - `venta_partes` = lo que se cobró por los repuestos
  - `total_cobrado` = `precio_cobrado + venta_partes` — **este es el número que
    va en las listas, en el dashboard y en los ingresos del mes.**
    `precio_cobrado` a secas se queda corto; no lo uses para mostrar lo cobrado.
  - `ganancia_neta` = `total_cobrado - costo_terceros - costo_materiales -
    costo_partes`
- **Partes del inventario en un trabajo.** Las partes que se le ponen a un
  equipo salen del inventario y se descuentan de `cantidad_disponible` al
  guardar. Reglas que no se rompen:
  - **Se trabaja por diferencia, nunca descontando de cero.** Editar un
    trabajo devuelve al inventario lo que se le quita, y borrarlo devuelve
    todo (`_aplicar_partes` y `_devolver_partes_al_inventario` en
    `routes/trabajos.py`). Sin esto, la primera corrección descuadra la bodega.
  - **Sin existencia no se guarda** — es lo único que bloquea en vez de
    avisar, porque un inventario que deja seguir de largo es un número
    decorativo. La respuesta es un `409` con `faltantes: [{parte_id, nombre,
    disponible, necesita}]`, y la pantalla ofrece corregir la existencia ahí
    mismo y reintenta. El bloqueo protege el dato sin dejar a José Carlos
    atorado cuando lo que estaba mal era el inventario.
  - **El costo y el precio se copian a la línea**, no se leen del inventario al
    mostrar. Si un repuesto cambia de precio, los meses ya cerrados no pueden
    cambiar solos.
  - **El precio sale del catálogo pero se puede ajustar en el trabajo.** Al
    agregar la parte se copia su `precio_venta`; si la pantalla manda un
    `precio_unitario` propio, ese manda y el catálogo no se toca — a veces se
    le hace precio especial a un cliente.
- Una parte que ya se usó en algún trabajo **no se puede eliminar** del
  inventario: se llevaría el historial de qué lleva puesto ese equipo. Se
  deja la existencia en cero.
- Si `es_garantia = True`, el trabajo no cuenta como ingreso en los reportes,
  pero sí queda en el historial del equipo.
- La categoría de un equipo determina sus campos (`plantilla_campos`) — el
  formulario de equipo es dinámico, no un formulario fijo (ver sección abajo).
- **Reparto de ganancia:** los montos por persona en `distribucion_ganancia`
  son libres/variables por trabajo, nunca un porcentaje fijo — José Carlos
  decide cuánto le toca a cada quien al momento de cobrar. Valida que la
  suma no exceda `precio_cobrado`, pero avisa en vez de bloquear.
- **Mantenimiento programado:** la próxima fecha **no se guarda**. Se calcula
  en `app/calculos.py` a partir del último trabajo cuyo `tipo_servicio` tenga
  `es_mantenimiento = True`, más `intervalo_mantenimiento_meses` del equipo.
  Se usa esa bandera y no una comparación por nombre para que renombrar el
  servicio desde la interfaz no rompa el cálculo en silencio.
- **Marca de edición:** si se cambian cifras de un trabajo que ya estaba
  `pagado`, se enciende `editado_despues_de_pago` y se avisa. Cambiar solo la
  descripción no deja marca; guardar sin tocar nada tampoco. La marca se
  quita a mano con `POST /api/trabajos/<id>/revisado` cuando José Carlos ya
  la revisó, para que no quede como ruido permanente.
- Todos los nombres de campo visibles, mensajes de error, y textos de
  interfaz van en español.

---

## Backend — cómo montarlo

**Requisitos previos:** Python 3.11+ instalado (`python --version` para
verificar; en Windows marcar "Add python.exe to PATH" al instalar).

**Entorno virtual** (desde `backend/`):
```powershell
python -m venv venv
venv\Scripts\activate
```

**`requirements.txt`:**
```
Flask
Flask-SQLAlchemy
Flask-Migrate
Flask-CORS
python-dotenv
```
Instalar con `pip install -r requirements.txt`.

**`.env`:**
```
FLASK_APP=run.py
FLASK_DEBUG=1
SECRET_KEY=<generar con: python -c "import secrets; print(secrets.token_hex(32))">
DATABASE_URL=sqlite:///compumas.db
```
(`FLASK_ENV` está deprecado desde Flask 2.3 y no hace nada en Flask 3.x —
el reemplazo es `FLASK_DEBUG=1`. En producción, quitar esa línea.)

**`.gitignore`:**
```
venv/
__pycache__/
*.pyc
instance/
.env
```

**Migraciones** (después de crear los modelos):
```powershell
flask db init
flask db migrate -m "estructura inicial"
flask db upgrade
```
Cada cambio de modelo repite `flask db migrate -m "..."` + `flask db upgrade`.

**Seed inicial** (`app/seed.py`), se corre con `flask seed` y es idempotente
(volver a correrlo no duplica nada). Carga:
- `categorias_equipo`: Computadora, Laptop, Impresora, Consola, UPS
- `tipos_servicio`: Mantenimiento preventivo, Mantenimiento correctivo,
  Reparación, Instalación de programas, Instalación de sistema operativo,
  Venta de equipo, Instalación de cable de red
- `personas`: José Carlos, Jonathan
- `plantilla_campos`: campos sugeridos para cada categoría. Son una
  **propuesta inicial pendiente de validar con José Carlos** — sin ellos el
  formulario dinámico de equipos saldría vacío. Solo se cargan en categorías
  que no tienen ningún campo, así que editarlos después no se deshace al
  volver a correr el seed.

Los catálogos se editan desde **Ajustes**, en el menú lateral: José Carlos
puede agregar un tipo de servicio o cambiar los campos de una categoría sin
depender de Jonathan. El seed solo los siembra la primera vez.

**Instalación en la PC de José Carlos:** no se instala nada — se copia la
carpeta con el Python embebido adentro (ver «Empaquetado» al final). Las
versiones que se llevan son las de `requirements.lock.txt`, las que se
probaron.

**Endpoints necesarios** (Blueprints por módulo en `app/routes/`):
- CRUD completo (listar, ver uno, crear, editar, dar de baja) para:
  `clientes`, `sucursales`, `equipos`, `trabajos`, `personas`, `inventario_partes`
- `GET /health` → `{"status": "ok"}` (ruta de prueba, primer paso a construir)
- `GET /api/dashboard` → trabajos pendientes de cobro, últimos trabajos, y el
  resumen del mes en curso junto al del mes anterior (para poder decir si se
  va mejor o peor, en vez de una cifra suelta)
- `GET /api/resumen` → lo poco que el menú lateral necesita en **todas** las
  pantallas: cuántos trabajos faltan por cobrar, cuántas partes están bajo el
  mínimo, y cuándo fue el último respaldo. Va aparte de `/api/dashboard`
  porque eso arma dos reportes mensuales completos y esto se pide en cada
  página que se abre.
- `GET /api/equipos/<id>/historial` → trabajos de ese equipo, por fecha
- `GET /api/clientes/<id>/equipos` → equipos de un cliente (vía sus sucursales)
- `GET /api/categorias_equipo/<id>/plantilla` → campos de esa categoría (para el formulario dinámico)
- `PUT /api/categorias_equipo/<id>/plantilla` → reemplaza la lista completa de campos
- `POST /api/{clientes,equipos}/<id>/baja` y `/reactivar` → baja lógica, nunca DELETE
- `POST /api/trabajos/<id>/pagar` y `/pendiente` → cambiar estado de cobro
- `GET /api/reportes/mensual?mes=AAAA-MM` → ingresos (con el desglose de cuánto fue servicio y cuánto venta de repuestos), terceros, materiales, ganancia neta, reparto por persona y detalle de terceros del mes
- `POST /api/respaldo` → copia la base a `respaldos/`; `GET` lista las copias
- `POST /api/trabajos/<id>/revisado` → quita la marca de editado-después-de-cobrado

**Búsqueda por texto (`?q=`)** en `clientes`, `equipos`, `inventario` y
`trabajos`. La de trabajos alimenta el buscador general de la barra (`Ctrl K`)
y busca por código del equipo, marca, cliente, descripción, tercero y tipo de
servicio. Ojo al tocarla: el equipo y su cliente se enganchan una sola vez
aunque hagan falta para `q` y para `cliente_id` a la vez — repetir el `join`
duplica las filas del resultado.

**La lista de clientes trae cuentas calculadas** además de los campos del
cliente: `cantidad_equipos`, `ultima_visita` y `por_cobrar`. Es lo que se anda
buscando al abrirla —a quién hay que ir a cobrar— y verlo obligaba a entrar
cliente por cliente. `por_cobrar` se suma en Python y no en SQL porque
`total_cobrado` es el servicio más los repuestos vendidos, y eso se calcula en
el modelo.

**Convenciones de la API:**
- Errores: `{"error": "mensaje en español"}` con 400, 404, 405 o 409. El 409
  es `Conflicto` en `routes/_comun.py`: el dato está bien escrito pero choca
  con el estado del sistema, y puede llevar datos extra junto al mensaje para
  que la pantalla ofrezca la corrección (así funciona la falta de existencia).
- Avisos que no bloquean (ej. reparto que excede la ganancia): el objeto
  guardado más `"avisos": [...]` en la misma respuesta.
- `PUT` es actualización parcial: el campo que no viene en el JSON no se toca.

Correr el servidor: `flask run` → `http://127.0.0.1:5000`.

---

## Frontend — cómo montarlo

**Tailwind sin Node** (ejecutable standalone, **v4**):
1. Descargar `tailwindcss-windows-x64.exe` desde
   https://github.com/tailwindlabs/tailwindcss/releases/latest
2. Colocarlo en `backend/` como `tailwindcss.exe`
3. Verificar: `.\tailwindcss.exe --help`

**Configuración: dentro de `input.css`, no en un archivo aparte.** En Tailwind
v4 no existe `tailwind.config.js` — el binario standalone no lo lee. La paleta
y las fuentes se declaran con `@theme`, y las rutas a escanear con `@source`:

```css
@import "tailwindcss";
@source "../../templates";
@source "../js";

@theme {
  --color-marca-50: #f4fafc;
  /* ... hasta marca-900: es el único lugar donde se define el azul ... */
  --color-gray-50: #f7fafb;   /* los grises de Tailwind, redefinidos: */
  /* ... hasta gray-900: no son neutros, tiran a azul ... */
  --font-sans: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;
}
```

El nombre de la variable genera las utilidades: `--color-marca-600` produce
`bg-marca-600`, `text-marca-600`, `border-marca-600`.

**Las escalas `gray`, `green`, `amber` y `red` de Tailwind están redefinidas**
con los valores del diseño aprobado, así que una clase como `text-gray-500` ya
sale del sistema y recolorear no obliga a reescribir cada plantilla. Los
bordes y los fondos que no caen en esas escalas tienen su propio token:
`borde`, `borde-fuerte`, `divisor`, `lienzo` y `cabecera`.

**Ojo con `@apply` en v4:** solo acepta utilidades de Tailwind, no clases
propias. `.insignia-verde { @apply insignia ... }` falla al compilar — hay que
repetir las utilidades base en cada variante.

**Fuentes — offline, no CDN.** Los `.woff2` de IBM Plex Sans y IBM Plex Mono
ya están en `app/static/fonts/` junto con su licencia (OFL). Se declaran con
`@font-face` en `input.css` **después** del `@import "tailwindcss"` (un
`@import` de CSS tiene que ir de primero, así que el orden del v3 ya no
aplica). IBM Plex Sans es una **fuente variable**: un solo archivo cubre de
400 a 700 y por eso su `@font-face` declara `font-weight: 100 700` en vez de
un archivo por peso.

**Build** (desde `backend/`):
```powershell
# desarrollo (deja corriendo en su propia terminal):
.\tailwindcss.exe -i ./app/static/css/input.css -o ./app/static/css/tailwind.css --watch

# antes de dar por terminada una versión:
.\tailwindcss.exe -i ./app/static/css/input.css -o ./app/static/css/tailwind.css --minify
```

**`base.html`** trae el cromo del ERP: barra superior, menú lateral de 250 px
con sus grupos, y el contenedor del contenido. Léelo directamente en
`app/templates/base.html` — **no se duplica aquí a propósito**: la copia que
antes vivía en este documento se quedó vieja y provocó que se escribieran
pantallas con clases que ya no existían.

**Consumir el backend (Fetch API).** No uses `fetch` pelado: `static/js/comun.js`
ya tiene lo compartido y hay que usarlo.

```javascript
const respuesta = await api('GET', '/api/clientes?estado=activo');
if (!respuesta.ok) {
    avisar(mensajeDeError(respuesta, 'No se pudo cargar la lista.'), 'error');
    return;
}
cuerpo.innerHTML = respuesta.datos.map(c => `
    <tr>
        <td><a href="/clientes/${c.id}" class="enlace">${escapar(c.nombre)}</a></td>
        <td class="cifra">${oGuion(c.telefono)}</td>
        <td>${estadoEquipoHtml(c.estado)}</td>
    </tr>`).join('');
```

**Crear un registro relacionado sin perder el formulario.** Si al llenar un
formulario falta el cliente, la sucursal o el tipo de servicio, se da de alta
ahí mismo con `altaRapida()` de `comun.js`: abre un `<dialog>` con dos o tres
campos, hace el `POST`, y devuelve lo guardado para dejarlo seleccionado. Es
solo para registros chicos. El **equipo** no cabe (lleva los campos variables
de su categoría, y su cliente puede ser nuevo también): desde «Registrar
trabajo» el botón guarda lo escrito en `sessionStorage`, navega a
`/equipos/nuevo?volver=/trabajos/nuevo`, y al guardar el equipo se regresa al
trabajo con él ya elegido. **Nunca ventana sobre ventana.**

De `comun.js`: `api()` (nunca lanza excepción), `mensajeDeError()`, `avisar()`
y `avisarDespuesDeNavegar()` (el aviso sobrevive a la redirección),
`escapar()`, `oGuion()`, `quetzales()`, `fechaLegible()`, `diasDesde()`,
`haceCuanto()`, `badgeCodigo()`, `insignia()`, `iniciales()`,
`avatarIniciales()`, `estadoPagoHtml()`, `estadoEquipoHtml()`,
`mantenimientoHtml()`, `filaVacia()`, `altaRapida()`, y el cromo compartido
(`cargarResumenDelCromo()` para las cuentas del menú y el aviso del respaldo,
`prepararBuscador()` para el buscador general de `Ctrl K`).
**Siempre `escapar()` lo que venga de la base** antes de meterlo en `innerHTML`.

---

## Dirección de diseño

> **El sistema de diseño vivo está en [`design.md`](design.md), en la raíz del
> proyecto. Ese archivo manda.** Toda pantalla nueva lo lee antes de escribir
> código, y si el sistema tiene que crecer se enmienda ahí, no por página.

**La interfaz es un ERP convencional**, copiada de un frontend que el usuario
ya hizo y aprobó: **https://github.com/Cxmeros/frontend-practicas** (menú
lateral con iconos, barra superior, contenido sobre un fondo claro, tarjetas
blancas, tablas con encabezado tintado; naranja → azul), con el **pulido
visual aprobado en el proyecto de diseño «Mejora UI para ERP»** encima: menú
de 250 px con cuentas por sección, barra de 66 px con buscador general,
bordes de 1.5 px, tipografía IBM Plex, insignias de pastilla con punto de
color, y formularios largos partidos en pasos numerados con un panel de
cuentas al lado. Las pantallas y la navegación no cambiaron.

**Historial, para no repetirlo.** Hubo dos intentos previos de una identidad
"de autor" —taller oscuro con acento verde, y después contenido sobre papel
con troquel de ticket— y el usuario rechazó los dos. Para una herramienta que
José Carlos abre todos los días, **lo convencional es una ventaja**: no tiene
que aprender nada. No proponer una identidad propia a menos que la pida.

**Iconos:** Heroicons de contorno pegados como SVG en el macro de
`templates/_iconos.html`. Sin librería, sin CDN, sin Node.

**Tipografía:** IBM Plex Sans (variable, 400–700) para todo, e IBM Plex Mono
(500/600) para los códigos `CM-0001`, las columnas de dinero y las fechas
cortas. Autoalojadas.

**Color:** los diez valores `--color-marca-*` al inicio de `input.css` son el
único lugar donde se define el azul. `marca-600` es **#00607a**, el azul de
petróleo del logo. Los grises, verdes, ámbares y rojos de Tailwind están
redefinidos en ese mismo bloque con los valores del diseño aprobado. El rojo
de «más» no entra en la interfaz: ahí el rojo significa peligro.

**Logotipo:** el original que mandó José Carlos es `static/img/Logo.jpg`; de
él salen `logo.png` (la marca recortada, la que va en la barra superior en
escritorio), `logo-marca.png` (**solo el círculo**, el que se usa cuando la
barra se angosta y el logotipo se colapsa) y `favicon.ico` / `favicon.png`
(el logotipo completo a 16 px sería una mancha). Si el logo cambia, se
vuelven a recortar del original con Pillow, que está en `requirements-dev.txt`
y no se distribuye. `logo-marca.png` no es un recorte a secas: en el original
la palabra «Compumás» se encima al círculo, así que se rehace el interior
derecho —que en el logo es blanco— y se conserva la mitad de la foto, el
anillo gris y el círculo azul.

Responsive sin desbordamiento horizontal a 320 px, y foco de teclado siempre
visible.

---

## Formulario dinámico de equipos

No es un formulario fijo — cambia según la categoría elegida, porque cada
categoría tiene su propia lista de campos en `plantilla_campos`.

1. El usuario elige categoría en un `<select>`
2. Al cambiar, `fetch('/api/categorias_equipo/<id>/plantilla')`
3. Con la respuesta, se generan `<input>` dinámicos en un contenedor vacío
4. Al guardar, esos valores van empaquetados en `especificaciones` del `POST /api/equipos`

```javascript
const respuesta = await api('GET', `/api/categorias_equipo/${categoriaId}/plantilla`);
contenedor.innerHTML = respuesta.datos.map(campo => `
    <div>
        <label class="campo-etiqueta" for="spec-${campo.id}">${escapar(campo.nombre_campo)}</label>
        <input type="${campo.tipo_dato === 'numero' ? 'number' : 'text'}"
               id="spec-${campo.id}" class="campo"
               data-nombre="${escapar(campo.nombre_campo)}"
               value="${escapar(especificacionesActuales[campo.nombre_campo] || '')}">
    </div>`).join('');
```

Lo ya escrito se conserva al cambiar de categoría si el campo existe también
en la categoría nueva — está resuelto en `static/js/equipo_formulario.js`.

## Páginas necesarias

| Página | Ruta | Qué muestra |
|---|---|---|
| Dashboard | `/` | Trabajos pendientes de cobro, botón a "registrar trabajo nuevo" |
| Lista de clientes | `/clientes` | Tabla con buscador, botón "nuevo cliente" |
| Ficha de cliente | `/clientes/<id>` | Datos, sucursales, equipos por sucursal |
| Lista de equipos | `/equipos` | Buscador por código, cliente, o categoría |
| Ficha de equipo | `/equipos/<id>` | Specs + historial completo, badge de código destacado |
| Formulario de equipo | `/equipos/nuevo` | Formulario dinámico |
| Lista de trabajos | `/trabajos` | Filtrable por estado de pago, por garantía |
| Formulario de trabajo | `/trabajos/nuevo` | Equipo, tipo de servicio, precio/costos, reparto de ganancia |
| Ganancia del mes | `/reportes` | **La pantalla que responde la pregunta que originó el sistema:** de lo que entró, cuánto se fue en terceros y materiales, cuánto quedó de ganancia real, y a cada quién le tocó qué |
| Editar trabajo | `/trabajos/<id>/editar` | El mismo formulario, con opción de eliminar |
| Editar equipo | `/equipos/<id>/editar` | El mismo formulario dinámico |
| Inventario | `/inventario` | Partes y repuestos, con valor total en existencia |
| Alta y edición de parte | `/inventario/nueva`, `/inventario/<id>/editar` | La parte por pasos, con la ganancia por unidad al lado |
| Categorías de equipo | `/ajustes/categorias` | Catálogo de categorías **y el editor de su plantilla de campos** — lo que define el formulario dinámico |
| Tipos de servicio | `/ajustes/servicios` | Catálogo editable, con la marca de cuáles reinician el mantenimiento |
| Personas | `/ajustes/personas` | Quiénes reciben reparto, con su histórico |

Cada página es una plantilla casi vacía que se llena por Fetch API desde su
propio archivo en `static/js/`. Las utilidades compartidas (llamadas al
backend, avisos en pantalla, formato de fechas y quetzales, el badge, los
estados) están en `static/js/comun.js`.

---

## Skill de diseño instalado: Hallmark

En `.claude/skills/hallmark/` está instalado el skill **Hallmark**
(anti-AI-slop design skill). Úsalo como capa adicional de control de
calidad sobre la Dirección de diseño de este documento — esa sección ya
define la identidad específica de Compumás, así que Hallmark debería
reconocerla como intención de diseño propia (modo "Custom") en vez de
forzar uno de sus temas prearmados. Cuando termines una pantalla nueva,
puedes pedir un `audit` para revisarla contra sus patrones anti-genérico.

---

## Respaldo de datos

Todo vive en `instance/compumas.db`. El respaldo **corre solo cada vez que se
abre el sistema** (`respaldar_al_arrancar` en `run.py`): un botón que hay que
acordarse de presionar tarde o temprano no se usa. Copia a `respaldos/` con
fecha en el nombre (`compumas_2026-08-11.db`) y conserva las 10 más recientes;
las viejas se borran solas. El botón manual sigue en la pantalla de inicio.

Se copia con la función `backup()` de SQLite, no con una copia de archivo, para
que la copia salga íntegra aunque el sistema esté escribiendo. Si el respaldo
falla, el sistema arranca igual — no poder respaldar no es razón para dejar a
José Carlos sin poder trabajar.

El respaldo va en `run.py` y no en `create_app` a propósito: así ocurre cuando
José Carlos abre el sistema, y no en cada `flask db upgrade` ni en las pruebas.

## Empaquetado y cómo llega a la PC de José Carlos

José Carlos abre el sistema con doble clic en `Compumas.bat`, sin terminal.
Usa siempre rutas relativas (nunca `C:\Users\...` absolutas) y no asumas que
el usuario correrá comandos de Python a mano.

**Un `venv` no se puede copiar entre computadoras.** Guarda adentro, en
`pyvenv.cfg`, la ruta absoluta del Python que lo creó; en otra PC esa ruta no
existe y el sistema no arranca. Esto ya pasó una vez y hubo que editar el
`.bat` a mano en la PC de José Carlos.

Por eso la distribución **no usa `venv`**: lleva el Python embebido oficial
dentro de `backend/python/`, con las librerías ya instaladas. Lo arma
`preparar_distribucion.ps1` desde la raíz del proyecto:

```powershell
powershell -ExecutionPolicy Bypass -File preparar_distribucion.ps1
```

Baja el ZIP de python.org (verificando su huella SHA256), lo descomprime,
escribe `python312._pth` con las rutas de búsqueda —`..` para llegar a
`backend/`, más `Lib\site-packages`— e instala `requirements.lock.txt` ahí
adentro. Al final comprueba que la aplicación levanta con ese Python.

Hecho eso, la carpeta completa se copia a una USB y se pega en cualquier PC
Windows: sin instalar Python, sin internet, sin tocar ningún archivo.
`Compumas.bat` usa `backend/python/` si existe y el `venv` si no, así que la
misma carpeta sirve para desarrollar y para distribuir. Da igual si en la copia
se cuela `backend/venv/` con sus rutas de otra PC: el `.bat` ni lo mira
mientras exista `backend/python/`.

`backend/python/` **no va a git** (son ~48 MB de binarios que se vuelven a
bajar con el script). Ojo con eso: una carpeta recién clonada de GitHub **no**
lo trae, y hay que correr `preparar_distribucion.ps1` antes de llevarla.

### Actualizar el sistema en una PC que ya tiene datos

Se copia la carpeta encima **sin pisar dos cosas**:

- `backend/instance/compumas.db` — ahí están los clientes, equipos y trabajos.
- `backend/respaldos/` — las copias de esa PC.

Lo demás se reemplaza. **No hay que volver a meter los datos ni correr ningún
comando:** al abrir con doble clic, `run.py` respalda primero y después llama a
`actualizar_base()`, que aplica las migraciones que le falten a esa base y deja
lo que ya tenía adentro. Si la base ya está al día no hace nada y no dice nada;
si tuvo que actualizarla lo avisa en una línea. Si falla, el sistema **no
arranca**: con la base a medias cada pantalla daría un error distinto, así que
mejor que se note de una.

Por eso el orden en `run.py` es respaldo → actualización → servidor, y no otro.

## Pruebas

Hay pruebas con `pytest` en `backend/tests/`. Se corren **desde `backend/`**
(desde la raíz no encuentra el paquete `app`):

```powershell
venv\Scripts\python.exe -m pytest tests -q
```

Usan una base en memoria, así que nunca tocan `instance/compumas.db`.
`conftest.py` arma un taller mínimo (un cliente con su equipo, un par de
partes en el inventario) que las pruebas reutilizan.

Cuando termines un módulo, verifica que funciona de verdad: agrega pruebas
para los flujos principales, y además corre el servidor y pruébalo con `curl`
o en el navegador. No dependas de "debería funcionar" — confírmalo con una
ejecución real. Si para probar en el navegador necesitas datos, acuérdate de
que `instance/compumas.db` es la base de desarrollo: sácale una copia antes y
restáurala al terminar, para no dejar registros de prueba adentro.

## Convenciones

- Nombres de tablas, modelos y campos en español, consistentes con este documento.
- Commits pequeños y descriptivos en español (ej. "agrega CRUD de clientes").
- Antes de crear un endpoint nuevo, revisa si ya existe algo parecido.

## Cómo trabajar en este proyecto

- Avanza en pasos chicos y verificables: no generes todo el backend o todo
  el frontend de una sola vez. Empieza por `GET /health`, confirma que
  levanta, luego modelos + migraciones, luego seed, luego CRUD de clientes,
  y así sucesivamente — verificando cada módulo antes de seguir.
- Si algo de este documento entra en conflicto con lo que pide el usuario
  en el chat, pregunta antes de asumir cuál gana.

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
├── .claude/
│   └── skills/
│       └── hallmark/          # skill de diseño anti-AI-slop (ver sección abajo)
└── backend/
    ├── venv/                  # entorno virtual, no se sube a git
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
        │   ├── fonts/               # IBM Plex Mono/Sans en .woff2, autoalojadas
        │   ├── js/
        │   └── img/
        └── templates/
            ├── base.html
            ├── dashboard.html
            ├── clientes/
            ├── equipos/
            └── trabajos/
```

## Modelo de datos completo

| Tabla | Campos |
|---|---|
| `clientes` | id, nombre, telefono, nit (nullable — no todos facturan), estado (activo/dado_de_baja) |
| `sucursales` | id, cliente_id (FK), nombre, direccion — un cliente puede tener varias |
| `categorias_equipo` | id, nombre — catálogo editable (computadora, laptop, impresora, consola, UPS...) |
| `plantilla_campos` | id, categoria_id (FK), nombre_campo, tipo_dato, orden — define qué campos le tocan a cada categoría |
| `equipos` | id, codigo_unico, sucursal_id (FK), categoria_id (FK), marca_modelo, ubicacion, estado (activo/dado_de_baja), especificaciones (JSON, según la plantilla de su categoría), intervalo_mantenimiento_meses (nullable) |
| `tipos_servicio` | id, nombre, es_mantenimiento (bool) — catálogo editable (mantenimiento preventivo, correctivo, reparación, instalación de programas, instalación de SO, venta de equipo, instalación de cable de red...) |
| `trabajos` | id, equipo_id (FK), tipo_servicio_id (FK), fecha, descripcion, precio_cobrado, costo_terceros, tercero_nombre (nullable), costo_materiales, estado_pago (pagado/pendiente), es_garantia (bool), editado_despues_de_pago (bool) |
| `personas` | id, nombre — catálogo de quienes reciben parte de la ganancia (hoy: José Carlos y Jonathan; ampliable) |
| `distribucion_ganancia` | id, trabajo_id (FK), persona_id (FK), monto |
| `inventario_partes` | id, nombre, categoria, cantidad_disponible, cantidad_minima, costo_unitario |

## Reglas de negocio que no debes romper

- Nunca borres físicamente un `equipo` o `cliente` — usa el campo `estado`.
- El código único de equipo (`CM-0001`, `CM-0002`...) se genera automático,
  nunca lo escribe el usuario a mano, y nunca se repite (`unique=True`).
- `ganancia_neta` de un trabajo = `precio_cobrado - costo_terceros - costo_materiales`.
  No se guarda en la base, se calcula al vuelo.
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

**Pendiente:** los catálogos (categorías con su plantilla, tipos de servicio,
personas) tienen API completa pero **todavía no tienen pantalla**. Hoy solo se
editan llamando a la API. Falta una página de ajustes para que José Carlos
pueda agregar un tipo de servicio o cambiar los campos de una categoría sin
depender de Jonathan.

**Instalación en la PC de José Carlos:** usar `requirements.lock.txt`
(versiones fijas, las que se probaron) en vez de `requirements.txt`.

**Endpoints necesarios** (Blueprints por módulo en `app/routes/`):
- CRUD completo (listar, ver uno, crear, editar, dar de baja) para:
  `clientes`, `sucursales`, `equipos`, `trabajos`, `personas`, `inventario_partes`
- `GET /health` → `{"status": "ok"}` (ruta de prueba, primer paso a construir)
- `GET /api/dashboard` → trabajos pendientes de cobro, últimos trabajos
- `GET /api/equipos/<id>/historial` → trabajos de ese equipo, por fecha
- `GET /api/clientes/<id>/equipos` → equipos de un cliente (vía sus sucursales)
- `GET /api/categorias_equipo/<id>/plantilla` → campos de esa categoría (para el formulario dinámico)
- `PUT /api/categorias_equipo/<id>/plantilla` → reemplaza la lista completa de campos
- `POST /api/{clientes,equipos}/<id>/baja` y `/reactivar` → baja lógica, nunca DELETE
- `POST /api/trabajos/<id>/pagar` y `/pendiente` → cambiar estado de cobro
- `GET /api/reportes/mensual?mes=AAAA-MM` → ingresos, terceros, materiales, ganancia neta, reparto por persona y detalle de terceros del mes
- `POST /api/respaldo` → copia la base a `respaldos/`; `GET` lista las copias
- `POST /api/trabajos/<id>/revisado` → quita la marca de editado-después-de-cobrado

**Convenciones de la API:**
- Errores: `{"error": "mensaje en español"}` con 400, 404, 405 o 409.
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
  --color-grafito: #15171a;
  --color-verde-pcb: #3e7c59;
  /* ... el resto de la paleta ... */
  --font-mono: "IBM Plex Mono", ui-monospace, monospace;
  --font-sans: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
}
```

El nombre de la variable genera las utilidades: `--color-verde-pcb` produce
`bg-verde-pcb`, `text-verde-pcb`, `border-verde-pcb`.

**Ojo con `@apply` en v4:** solo acepta utilidades de Tailwind, no clases
propias. `.estado-pagado { @apply estado ... }` falla al compilar — hay que
repetir las utilidades base en cada variante.

**Fuentes — offline, no CDN.** Los `.woff2` de IBM Plex Mono e IBM Plex Sans
ya están en `app/static/fonts/` junto con su licencia OFL. Se declaran con
`@font-face` en `input.css` **después** del `@import "tailwindcss"` (un
`@import` de CSS tiene que ir de primero, así que el orden del v3 ya no
aplica).

**Build** (desde `backend/`):
```powershell
# desarrollo (deja corriendo en su propia terminal):
.\tailwindcss.exe -i ./app/static/css/input.css -o ./app/static/css/tailwind.css --watch

# antes de dar por terminada una versión:
.\tailwindcss.exe -i ./app/static/css/input.css -o ./app/static/css/tailwind.css --minify
```

**`base.html`:**
```html
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <title>{% block title %}Compumás{% endblock %}</title>
    <link rel="stylesheet" href="{{ url_for('static', filename='css/tailwind.css') }}">
</head>
<body class="bg-grafito text-blanco-calido font-sans min-h-screen">
    <nav class="border-b border-grafito-claro bg-grafito">
        <div class="max-w-6xl mx-auto px-4 py-3 flex items-center gap-6">
            <a href="/" class="font-mono text-verde-pcb font-semibold tracking-tight">Compumás</a>
            <div class="flex gap-4 text-sm text-peltre">
                <a href="/clientes" class="hover:text-blanco-calido transition-colors">Clientes</a>
                <a href="/equipos" class="hover:text-blanco-calido transition-colors">Equipos</a>
                <a href="/trabajos" class="hover:text-blanco-calido transition-colors">Trabajos</a>
            </div>
        </div>
    </nav>
    <main class="max-w-6xl mx-auto px-4 py-6">
        {% block content %}{% endblock %}
    </main>
    {% block scripts %}{% endblock %}
</body>
</html>
```

**Consumir el backend (Fetch API)** — ejemplo, `static/js/clientes.js`:
```javascript
async function cargarClientes() {
    const respuesta = await fetch('/api/clientes');
    const clientes = await respuesta.json();
    const tabla = document.getElementById('tabla-clientes');
    tabla.innerHTML = '';
    clientes.forEach(cliente => {
        tabla.innerHTML += `
            <tr class="border-b border-grafito-claro hover:bg-grafito-claro/50">
                <td class="py-2 px-3">${cliente.nombre}</td>
                <td class="py-2 px-3 text-peltre">${cliente.telefono ?? ''}</td>
                <td class="py-2 px-3 font-mono text-sm text-peltre">${cliente.nit ?? '—'}</td>
                <td class="py-2 px-3"><a href="/clientes/${cliente.id}" class="text-verde-pcb hover:underline">Ver</a></td>
            </tr>`;
    });
}
document.addEventListener('DOMContentLoaded', cargarClientes);
```

---

## Dirección de diseño

> **El sistema de diseño vivo está en [`design.md`](design.md), en la raíz del
> proyecto. Ese archivo manda.** Toda pantalla nueva lo lee antes de escribir
> código, y si el sistema tiene que crecer se enmienda ahí, no por página.
> Esta sección queda como el porqué; `design.md` tiene el qué.

El usuario pidió explícitamente una interfaz **bonita y moderna que evite el
"AI slop"**. Evita activamente estos tres patrones genéricos:
1. Fondo crema/hueso + serif de alto contraste + acento terracota/naranja.
2. Fondo casi negro + un solo acento verde-neón o rojo-vibrante.
3. Layout "periódico": líneas finas por todos lados, cero bordes redondeados.

**El concepto:** la interfaz como una ficha de servicio / etiqueta de taller.
Compumás ya usa etiquetas físicas con códigos únicos (`CM-0001`) pegadas en
cada equipo — la interfaz es una extensión digital de eso, no un dashboard
de SaaS genérico.

**La primera versión cayó justo en el anti-patrón 2** (todo grafito con un
acento verde) y el usuario la rechazó. La corrección, ya aplicada: el grafito
es **la mesa de trabajo** (fondo, navegación, pie) y todo el contenido vive
sobre **papel** — hojas cálidas con tinta oscura. Los datos van sobre papel,
la herramienta es de grafito. No volver a poner contenido sobre grafito.

**Paleta** (usa exactamente estos tokens, ya están en el `@theme` de `input.css`):
`grafito` fondo principal · `grafito-claro` superficies/tarjetas/filas ·
`verde-pcb` acento primario (bordes, foco) · `ambar` estados de
advertencia/pendiente · `blanco-calido` texto principal · `peltre` texto secundario.

Hay dos derivados del verde, y existen por legibilidad, no por gusto:
`verde-pcb-claro` (#5FA37B) para **texto y enlaces**, porque el `verde-pcb`
original sobre `grafito` da 3.6:1 de contraste y no llega al mínimo de 4.5:1;
y `verde-pcb-oscuro` (#2F5F44) para **fondo de botón**, para que la etiqueta
en `blanco-calido` encima se lea. El `verde-pcb` original sigue mandando en
bordes y en el badge, donde el contraste de texto no aplica.

**Clases propias ya definidas** en `input.css` (@layer components), usalas en
vez de repetir utilidades: `.badge-codigo` y `.badge-codigo-grande` (el
elemento firma), `.ficha` y `.ficha-destacada` (superficies), `.etiqueta-seccion`
(rótulo mono pequeño), `.campo` y `.campo-etiqueta` (formularios), `.boton`,
`.boton-secundario`, `.boton-peligro`, `.enlace`, `.tabla`, `.cifra`
(mono + tabular-nums), y `.estado-pagado` / `.estado-pendiente` /
`.estado-garantia` / `.estado-baja`.

**Tipografía:** `IBM Plex Mono` para códigos, cifras, tablas y encabezados
(carácter técnico/datasheet). `IBM Plex Sans` para párrafos y formularios
(misma familia tipográfica, combinan a propósito).

**Elemento firma:** el badge del código único de equipo. Fuente `font-mono`,
fondo `grafito-claro`, borde delgado `verde-pcb`, esquinas apenas
redondeadas (`rounded-sm`, nunca `rounded-full`), como si fuera la etiqueta
física que ya usan. Aparece en toda la interfaz donde se muestre un equipo.

```html
<span class="inline-flex items-center gap-1 font-mono text-sm px-2 py-1
             bg-grafito-claro border border-verde-pcb/40 rounded-sm text-verde-pcb">
  CM-0001
</span>
```

**Restraint:** gasta el atrevimiento visual en el badge y la tipografía —
todo lo demás (formularios, tablas, navegación) tranquilo y disciplinado.
Nada de animaciones decorativas, gradientes gratuitos, ni iconografía de
stock sin razón. Estados de la interfaz (pagado/pendiente, garantía,
activo/baja) se comunican con color con propósito, no con badges random.
Responsive incluso en ventana angosta, foco de teclado siempre visible.

---

## Formulario dinámico de equipos

No es un formulario fijo — cambia según la categoría elegida, porque cada
categoría tiene su propia lista de campos en `plantilla_campos`.

1. El usuario elige categoría en un `<select>`
2. Al cambiar, `fetch('/api/categorias_equipo/<id>/plantilla')`
3. Con la respuesta, se generan `<input>` dinámicos en un contenedor vacío
4. Al guardar, esos valores van empaquetados en `especificaciones` del `POST /api/equipos`

```javascript
document.getElementById('select-categoria').addEventListener('change', async (e) => {
    const respuesta = await fetch(`/api/categorias_equipo/${e.target.value}/plantilla`);
    const campos = await respuesta.json();
    const contenedor = document.getElementById('campos-dinamicos');
    contenedor.innerHTML = '';
    campos.forEach(campo => {
        contenedor.innerHTML += `
            <div class="mb-4">
                <label class="block text-sm text-peltre mb-1">${campo.nombre_campo}</label>
                <input type="${campo.tipo_dato === 'numero' ? 'number' : 'text'}"
                       class="w-full bg-grafito-claro border border-peltre/30 rounded-sm px-3 py-2
                              text-blanco-calido focus:outline-none focus:border-verde-pcb"
                       data-nombre="${campo.nombre_campo}">
            </div>`;
    });
});
```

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

## Empaquetado final

La meta es que José Carlos abra el sistema con doble clic, sin terminal —
probablemente un `.bat` que active el entorno virtual, levante Flask, y
abra el navegador, o un `.exe` con PyInstaller más adelante. Por eso: usa
siempre rutas relativas (nunca `C:\Users\...` absolutas), y no asumas que
el usuario correrá comandos de Python a mano.

## Pruebas

Cuando termines un módulo CRUD, verifica que funciona de verdad: corre el
servidor y prueba los endpoints con `curl` tú mismo (tienes acceso a
terminal), o escribe pruebas simples con `pytest` para los flujos
principales. No dependas de "debería funcionar" — confírmalo con una
ejecución real.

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

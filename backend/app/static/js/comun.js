/* Utilidades que usan todas las páginas: llamadas al backend, avisos en
   pantalla, formato, y las piezas visuales que se repiten. */

/* --- Llamadas al backend ------------------------------------------------ */

/* Devuelve siempre { ok, estado, datos } — nunca lanza excepción, para que
   cada página decida qué mensaje mostrar. */
async function api(metodo, ruta, datos) {
    try {
        const respuesta = await fetch(ruta, {
            method: metodo,
            headers: { 'Content-Type': 'application/json' },
            body: datos === undefined ? undefined : JSON.stringify(datos),
        });
        const texto = await respuesta.text();
        const cuerpo = texto ? JSON.parse(texto) : null;
        return { ok: respuesta.ok, estado: respuesta.status, datos: cuerpo };
    } catch (e) {
        return {
            ok: false,
            estado: 0,
            datos: { error: 'No se pudo comunicar con el sistema. ¿Se cerró la ventana negra?' },
        };
    }
}

function mensajeDeError(respuesta, respaldo) {
    if (respuesta.datos && respuesta.datos.error) return respuesta.datos.error;
    return respaldo || 'No se pudo completar la acción.';
}

/* --- Avisos en pantalla ------------------------------------------------- */

const ESTILOS_AVISO = {
    ok: 'aviso aviso-ok',
    error: 'aviso aviso-alerta',
    aviso: 'aviso aviso-alerta',
};

/* Aviso que sobrevive a un cambio de página. Sin esto, al guardar y salir de
   la pantalla el mensaje desaparecía antes de que alcanzara a leerse. */
const AVISOS_PENDIENTES = 'compumas:avisos';

function avisarDespuesDeNavegar(mensaje, tipo = 'ok') {
    const cola = JSON.parse(sessionStorage.getItem(AVISOS_PENDIENTES) || '[]');
    cola.push({ mensaje, tipo });
    sessionStorage.setItem(AVISOS_PENDIENTES, JSON.stringify(cola));
}

function mostrarAvisosPendientes() {
    const cola = JSON.parse(sessionStorage.getItem(AVISOS_PENDIENTES) || '[]');
    sessionStorage.removeItem(AVISOS_PENDIENTES);
    for (const aviso of cola) avisar(aviso.mensaje, aviso.tipo);
}

function avisar(mensaje, tipo = 'ok') {
    const contenedor = document.getElementById('avisos');
    if (!contenedor) return;
    const caja = document.createElement('div');
    caja.className = ESTILOS_AVISO[tipo] || ESTILOS_AVISO.ok;
    caja.textContent = mensaje;
    contenedor.appendChild(caja);
    // Los errores se quedan más tiempo: hay algo que leer y entender.
    setTimeout(() => caja.remove(), tipo === 'ok' ? 3500 : 8000);
}

/* --- Formato ------------------------------------------------------------ */

function escapar(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');
}

/* Un guion largo cuando no hay dato. Nunca un número de ejemplo. */
function oGuion(valor) {
    const texto = escapar(valor);
    return texto === '' ? '<span class="text-gray-400">—</span>' : texto;
}

function quetzales(cantidad) {
    const numero = Number(cantidad || 0);
    return 'Q ' + numero.toLocaleString('es-GT', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun',
               'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/* Se parte el texto a mano en vez de usar new Date(iso): el navegador lo
   interpretaría como UTC y en Guatemala mostraría el día anterior. */
function fechaLegible(iso) {
    if (!iso) return '—';
    const [anio, mes, dia] = iso.split('-').map(Number);
    if (!anio) return escapar(iso);
    return `${dia} ${MESES[mes - 1]} ${anio}`;
}

function hoyISO() {
    const ahora = new Date();
    const mes = String(ahora.getMonth() + 1).padStart(2, '0');
    const dia = String(ahora.getDate()).padStart(2, '0');
    return `${ahora.getFullYear()}-${mes}-${dia}`;
}

/* Cuántos días pasaron desde una fecha, en días enteros. */
function diasDesde(iso) {
    if (!iso) return null;
    const [anio, mes, dia] = iso.split('-').map(Number);
    if (!anio) return null;
    const hoy = new Date();
    const desde = new Date(anio, mes - 1, dia);
    const inicioDeHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    return Math.round((inicioDeHoy - desde) / 86400000);
}

/* «hoy», «ayer», «hace 4 días», «hace 3 meses». Para columnas donde importa
   qué tan viejo es algo, no la fecha exacta. */
function haceCuanto(iso) {
    const dias = diasDesde(iso);
    if (dias === null) return '—';
    if (dias <= 0) return 'hoy';
    if (dias === 1) return 'ayer';
    if (dias < 31) return `hace ${dias} días`;
    const meses = Math.round(dias / 30);
    return meses === 1 ? 'hace 1 mes' : `hace ${meses} meses`;
}

/* --- Piezas visuales que se repiten ------------------------------------- */

/* El código de la etiqueta física pegada al equipo. */
function badgeCodigo(codigo, grande = false) {
    const clase = grande
        ? 'codigo-equipo text-[15px] px-3 py-1.5 rounded-[9px] border-[1.5px]'
        : 'codigo-equipo';
    return `<span class="${clase}">${escapar(codigo)}</span>`;
}

/* Una insignia de estado. El punto de color adelante es lo que se ve de reojo
   al recorrer la tabla; el texto es para confirmarlo. */
function insignia(texto, tono = 'gris', conPunto = true) {
    return `<span class="insignia-${tono}">` +
           (conPunto ? '<span class="punto"></span>' : '') +
           `${escapar(texto)}</span>`;
}

/* Las iniciales del cliente o de la persona, en vez de una foto que no hay.
   Se toman la primera y la última palabra con peso —«Farmacia La Bendición»
   da FB, no FL—: así dos clientes que empiezan igual no salen iguales. */
const PALABRAS_SIN_PESO = ['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'da'];

function iniciales(nombre) {
    const palabras = String(nombre || '')
        .split(/\s+/)
        .filter(p => p && !PALABRAS_SIN_PESO.includes(p.toLowerCase()));
    if (!palabras.length) return '?';
    const letras = palabras.length === 1
        ? palabras[0].slice(0, 2)
        : palabras[0][0] + palabras[palabras.length - 1][0];
    return letras.toUpperCase();
}

function avatarIniciales(nombre, clase = 'w-9 h-9 text-[13px]') {
    return `<span class="iniciales ${clase}">${escapar(iniciales(nombre))}</span>`;
}

function estadoPagoHtml(trabajo) {
    const marca = trabajo.editado_despues_de_pago
        ? ' <span class="insignia-roja ml-1" title="Se le cambiaron cifras después de cobrarlo">Editado</span>'
        : '';
    if (trabajo.es_garantia) return insignia('En garantía', 'gris') + marca;
    if (trabajo.estado_pago === 'pagado') return insignia('Cobrado', 'verde') + marca;

    const dias = diasDesde(trabajo.fecha);
    const espera = dias && dias > 0 ? ` · ${dias} d` : '';
    return insignia('Pendiente' + espera, dias > 7 ? 'roja' : 'ambar') + marca;
}

function estadoEquipoHtml(estado) {
    return estado === 'dado_de_baja'
        ? insignia('De baja', 'gris')
        : insignia('Activo', 'verde');
}

/* Estado del mantenimiento programado de un equipo. */
function mantenimientoHtml(mantenimiento) {
    if (!mantenimiento) return '';
    switch (mantenimiento.estado) {
        case 'vencido':
            return insignia(`Vencido ${Math.abs(mantenimiento.dias)} días`, 'roja');
        case 'proximo':
            return insignia(`En ${mantenimiento.dias} días`, 'ambar');
        case 'sin_registro':
            return insignia('Nunca se le ha hecho', 'roja');
        case 'al_dia':
            return insignia('Al día', 'verde');
        default:
            return insignia('Sin programar', 'gris');
    }
}

/* Fila de "no hay nada todavía", con el mismo ancho que la tabla. */
function filaVacia(columnas, mensaje) {
    return `<tr><td colspan="${columnas}" class="py-12 px-5 text-center text-gray-500">
                ${escapar(mensaje)}</td></tr>`;
}

/* --- Alta rápida en una ventana ----------------------------------------- */

/* Abre una ventana con unos pocos campos, guarda contra la API, y devuelve
   lo que quedó grabado (o null si se canceló).

   Existe para que registrar un equipo de un cliente nuevo no obligue a salir
   del formulario, perder lo escrito, dar de alta al cliente en otra pantalla
   y volver a empezar. Solo para registros de pocos campos: un equipo lleva
   campos que cambian según su categoría y no cabe aquí.

   campos: [{ nombre, etiqueta, tipo, obligatorio, placeholder, ayuda }] */
function altaRapida({ titulo, campos, ruta, textoBoton = 'Guardar', datosFijos = {} }) {
    return new Promise((resolver) => {
        const ventana = document.createElement('dialog');
        ventana.className = 'ventana';
        ventana.innerHTML = `
            <form method="dialog">
                <div class="ventana-encabezado">
                    <h2 class="font-semibold text-gray-900">${escapar(titulo)}</h2>
                    <button type="button" class="boton-icono" data-cerrar
                            aria-label="Cerrar">✕</button>
                </div>
                <div class="ventana-cuerpo">
                    ${campos.map((campo, i) => `
                        <div>
                            <label class="campo-etiqueta" for="alta-${i}">
                                ${escapar(campo.etiqueta)}</label>
                            <input class="campo" id="alta-${i}"
                                   name="${escapar(campo.nombre)}"
                                   type="${campo.tipo || 'text'}"
                                   ${campo.obligatorio ? 'required' : ''}
                                   maxlength="255"
                                   placeholder="${escapar(campo.placeholder || '')}">
                            ${campo.ayuda
                                ? `<p class="campo-ayuda">${escapar(campo.ayuda)}</p>`
                                : ''}
                        </div>`).join('')}
                </div>
                <div class="ventana-pie">
                    <button type="button" class="boton-suave" data-cerrar>Cancelar</button>
                    <button type="submit" class="boton" data-guardar>
                        ${escapar(textoBoton)}</button>
                </div>
            </form>`;
        document.body.appendChild(ventana);

        /* Se cierra y se contesta en el mismo paso, sin colgarse del evento
           'close' del <dialog>: hay navegadores donde .close() no lo dispara
           y la ventana se quedaba pegada al documento con quien la abrió
           esperando para siempre. */
        let cerrada = false;
        const cerrar = (resultado) => {
            if (cerrada) return;
            cerrada = true;
            ventana.close();
            // Se quita del documento después, no en el mismo instante: si se
            // arranca de una la ventana desaparece de golpe y se pierde la
            // animación de salida.
            setTimeout(() => ventana.remove(), 250);
            resolver(resultado || null);
        };

        for (const boton of ventana.querySelectorAll('[data-cerrar]')) {
            boton.addEventListener('click', () => cerrar(null));
        }
        // La tecla Escape, por las dos vías: el evento propio del <dialog> y
        // la tecla suelta, porque tampoco en todos lados llega la primera.
        ventana.addEventListener('cancel', (evento) => {
            evento.preventDefault();
            cerrar(null);
        });
        ventana.addEventListener('keydown', (evento) => {
            if (evento.key === 'Escape') {
                evento.preventDefault();
                cerrar(null);
            }
        });

        ventana.querySelector('form').addEventListener('submit', async (evento) => {
            // Sin esto el <form method="dialog"> cierra la ventana antes de
            // que se alcance a guardar.
            evento.preventDefault();
            const boton = ventana.querySelector('[data-guardar]');
            const datos = { ...datosFijos };
            for (const entrada of ventana.querySelectorAll('[name]')) {
                datos[entrada.name] = entrada.value.trim();
            }

            boton.disabled = true;
            const respuesta = await api('POST', ruta, datos);
            boton.disabled = false;

            if (!respuesta.ok) {
                avisar(mensajeDeError(respuesta, 'No se pudo guardar.'), 'error');
                return;
            }
            cerrar(respuesta.datos);
        });

        ventana.showModal();
        const primero = ventana.querySelector('input');
        if (primero) primero.focus();
    });
}

/* --- Atajos ------------------------------------------------------------- */

function $(selector) {
    return document.querySelector(selector);
}

/* Lee un formulario como objeto, usando el name de cada campo. */
function leerFormulario(formulario) {
    const datos = {};
    for (const campo of formulario.querySelectorAll('[name]')) {
        datos[campo.name] = campo.type === 'checkbox' ? campo.checked : campo.value;
    }
    return datos;
}

/* --- Cromo compartido --------------------------------------------------- */

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
                      'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function fechaDeHoyLarga() {
    const hoy = new Date();
    return `${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES_LARGOS[hoy.getMonth()]}`;
}

/* Las cuentas del menú lateral y el aviso del respaldo. Se piden en todas las
   pantallas, así que salen de `/api/resumen`, que solo hace tres cuentas. */
async function cargarResumenDelCromo() {
    const respuesta = await api('GET', '/api/resumen');
    if (!respuesta.ok) return;
    const d = respuesta.datos;

    const cuenta = (id, cantidad, clases) => {
        const caja = $(id);
        if (!caja) return;
        caja.classList.toggle('hidden', !cantidad);
        if (cantidad) {
            caja.textContent = cantidad;
            caja.className = `cuenta-lateral ${clases}`;
        }
    };
    cuenta('#cuenta-trabajos', d.trabajos_pendientes, 'bg-amber-100 text-amber-800');
    cuenta('#cuenta-inventario', d.inventario_bajo, 'bg-red-100 text-red-800');

    const punto = $('#punto-respaldo');
    const texto = $('#texto-respaldo');
    const detalle = $('#detalle-respaldo');
    if (!punto) return;

    if (!d.respaldo) {
        punto.className = 'w-2 h-2 rounded-full bg-amber-600 flex-none';
        texto.textContent = 'Sin respaldo todavía';
        detalle.textContent = 'se hace solo al abrir el sistema';
        return;
    }
    // El respaldo corre al abrir el sistema: si el último no es de hoy, es que
    // lleva días abierto y conviene que se note.
    const deHoy = d.respaldo.fecha.slice(0, 10) === hoyISO();
    punto.className = `w-2 h-2 rounded-full flex-none ${deHoy ? 'bg-green-600' : 'bg-amber-600'}`;
    texto.textContent = deHoy ? 'Respaldo del día hecho' : 'Último respaldo';
    detalle.textContent =
        `${fechaLegible(d.respaldo.fecha.slice(0, 10))} ${d.respaldo.fecha.slice(11, 16)}` +
        ` · conserva ${d.respaldo.cantidad}`;
}

/* --- Buscador general --------------------------------------------------- */

/* En el taller se llega buscando «la de la farmacia» o el código pegado al
   equipo, no navegando el menú. Este cuadro busca en las tres cosas a la vez
   y lleva directo a la ficha. */
const BUSQUEDA_MINIMA = 2;
let ventanaBuscador = null;
let temporizadorBuscador = null;

function armarBuscador() {
    const ventana = document.createElement('dialog');
    ventana.className = 'ventana w-[min(38rem,calc(100vw-2rem))]';
    ventana.innerHTML = `
        <div class="flex items-center gap-3 px-4 h-14 border-b-[1.5px] border-gray-200">
            <svg class="w-5 h-5 flex-none text-gray-500" fill="none" stroke="currentColor"
                 viewBox="0 0 24 24" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                      d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
            </svg>
            <input type="search" id="buscador-general" autocomplete="off"
                   class="flex-1 min-w-0 border-0 bg-transparent p-0 text-[15px] font-medium
                          text-gray-900 placeholder:font-normal placeholder:text-gray-400
                          focus:outline-none focus:ring-0"
                   placeholder="Buscar cliente, equipo o trabajo…"
                   aria-label="Buscar en todo el sistema">
            <button type="button" class="boton-icono" data-cerrar-buscador
                    aria-label="Cerrar">✕</button>
        </div>
        <div id="resultados-buscador" class="max-h-[60vh] overflow-y-auto p-2"></div>
        <p class="px-4 py-2.5 border-t-[1.5px] border-gray-200 bg-gray-50 text-xs
                  text-gray-500">
            Escriba parte del nombre, del código o del teléfono. Enter abre el
            primer resultado.
        </p>`;
    document.body.appendChild(ventana);

    const entrada = ventana.querySelector('#buscador-general');
    ventana.querySelector('[data-cerrar-buscador]')
        .addEventListener('click', () => ventana.close());
    entrada.addEventListener('input', () => {
        clearTimeout(temporizadorBuscador);
        temporizadorBuscador = setTimeout(() => buscarEnTodo(entrada.value.trim()), 220);
    });
    entrada.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const primero = ventana.querySelector('#resultados-buscador a');
        if (primero) window.location.href = primero.getAttribute('href');
    });
    vaciarBuscador('Escriba para buscar.');
    return ventana;
}

function vaciarBuscador(mensaje) {
    const caja = $('#resultados-buscador');
    if (caja) {
        caja.innerHTML = `<p class="px-3 py-8 text-center text-sm text-gray-500">
                              ${escapar(mensaje)}</p>`;
    }
}

const RESULTADO = 'flex items-center gap-3 px-3 py-2.5 rounded-[9px] hover:bg-marca-50 ' +
                  'focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-500';

function grupoDeResultados(titulo, filas) {
    if (!filas.length) return '';
    return `<h3 class="rotulo-lateral">${escapar(titulo)}</h3>` + filas.join('');
}

async function buscarEnTodo(texto) {
    if (texto.length < BUSQUEDA_MINIMA) {
        vaciarBuscador('Escriba para buscar.');
        return;
    }
    const q = encodeURIComponent(texto);
    const [clientes, equipos, trabajos] = await Promise.all([
        api('GET', `/api/clientes?q=${q}`),
        api('GET', `/api/equipos?q=${q}`),
        api('GET', `/api/trabajos?q=${q}`),
    ]);

    const partes = [
        grupoDeResultados('Clientes', (clientes.datos || []).slice(0, 5).map(c => `
            <a href="/clientes/${c.id}" class="${RESULTADO}">
                ${avatarIniciales(c.nombre, 'w-8 h-8 text-xs')}
                <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold text-gray-900 truncate">
                        ${escapar(c.nombre)}</span>
                    <span class="block text-xs text-gray-500 truncate">
                        ${escapar(c.telefono || c.direccion || 'Sin teléfono anotado')}</span>
                </span>
            </a>`)),
        grupoDeResultados('Equipos', (equipos.datos || []).slice(0, 5).map(e => `
            <a href="/equipos/${e.id}" class="${RESULTADO}">
                ${badgeCodigo(e.codigo_unico)}
                <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold text-gray-900 truncate">
                        ${escapar(e.marca_modelo || 'Sin marca anotada')}</span>
                    <span class="block text-xs text-gray-500 truncate">
                        ${escapar(e.cliente_nombre || '')}</span>
                </span>
            </a>`)),
        grupoDeResultados('Trabajos', (trabajos.datos || []).slice(0, 5).map(t => `
            <a href="/trabajos/${t.id}/editar" class="${RESULTADO}">
                ${badgeCodigo(t.equipo_codigo)}
                <span class="min-w-0 flex-1">
                    <span class="block text-sm font-semibold text-gray-900 truncate">
                        ${escapar(t.tipo_servicio_nombre || 'Trabajo')}</span>
                    <span class="block text-xs text-gray-500 truncate">
                        ${fechaLegible(t.fecha)} · ${escapar(t.cliente_nombre || '')}</span>
                </span>
                <span class="cifra text-sm text-gray-700">${quetzales(t.total_cobrado)}</span>
            </a>`)),
    ].filter(Boolean);

    if (!partes.length) {
        vaciarBuscador(`Nada coincide con «${texto}».`);
        return;
    }
    $('#resultados-buscador').innerHTML = partes.join('');
}

function abrirBuscador() {
    if (!ventanaBuscador) ventanaBuscador = armarBuscador();
    ventanaBuscador.showModal();
    const entrada = ventanaBuscador.querySelector('#buscador-general');
    entrada.value = '';
    vaciarBuscador('Escriba para buscar.');
    entrada.focus();
}

function prepararBuscador() {
    for (const id of ['#btn-buscar', '#btn-buscar-chico']) {
        const boton = $(id);
        if (boton) boton.addEventListener('click', abrirBuscador);
    }
    document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            abrirBuscador();
        }
    });
}

/* El menú lateral se esconde en pantallas angostas y se abre con el botón. */
function prepararMenuLateral() {
    const boton = $('#btn-menu');
    const menu = $('#menu-lateral');
    const fondo = $('#fondo-menu');
    if (!boton || !menu || !fondo) return;

    const abrir = () => {
        menu.classList.remove('-translate-x-full');
        fondo.classList.remove('hidden');
        boton.setAttribute('aria-expanded', 'true');
    };
    const cerrar = () => {
        menu.classList.add('-translate-x-full');
        fondo.classList.add('hidden');
        boton.setAttribute('aria-expanded', 'false');
    };

    boton.addEventListener('click', () => {
        if (boton.getAttribute('aria-expanded') === 'true') cerrar(); else abrir();
    });
    fondo.addEventListener('click', cerrar);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') cerrar();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    mostrarAvisosPendientes();
    prepararMenuLateral();
    prepararBuscador();
    cargarResumenDelCromo();
    const fecha = $('#fecha-hoy');
    if (fecha) fecha.textContent = fechaDeHoyLarga();
});

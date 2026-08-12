/* Utilidades que usan todas las páginas: llamadas al backend, avisos en
   pantalla, y las piezas visuales que se repiten (el badge del código, los
   estados, las cifras). */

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

/* Saca el mensaje de error de una respuesta, con un respaldo entendible. */
function mensajeDeError(respuesta, respaldo) {
    if (respuesta.datos && respuesta.datos.error) return respuesta.datos.error;
    return respaldo || 'No se pudo completar la acción.';
}

/* --- Avisos en pantalla ------------------------------------------------- */

const ESTILOS_AVISO = {
    ok: 'border-l-verde-pcb text-blanco-calido',
    error: 'border-l-ambar text-blanco-calido',
    aviso: 'border-l-ambar text-blanco-calido',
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
    caja.className =
        'ficha border-l-4 px-4 py-3 text-sm shadow-lg ' + (ESTILOS_AVISO[tipo] || ESTILOS_AVISO.ok);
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

/* Un guion largo cuando no hay dato, para que la tabla no quede con huecos. */
function oGuion(valor) {
    const texto = escapar(valor);
    return texto === '' ? '<span class="text-peltre">—</span>' : texto;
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

/* --- Piezas visuales que se repiten ------------------------------------- */

/* El elemento firma: la etiqueta que ya está pegada al equipo físico. */
function badgeCodigo(codigo, grande = false) {
    const clase = grande ? 'badge-codigo-grande' : 'badge-codigo';
    return `<span class="${clase}">${escapar(codigo)}</span>`;
}

function estadoPagoHtml(trabajo) {
    if (trabajo.es_garantia) {
        return '<span class="estado-garantia">Garantía</span>';
    }
    return trabajo.estado_pago === 'pagado'
        ? '<span class="estado-pagado">Pagado</span>'
        : '<span class="estado-pendiente">Pendiente</span>';
}

function estadoEquipoHtml(estado) {
    return estado === 'dado_de_baja'
        ? '<span class="estado-baja">De baja</span>'
        : '<span class="estado-pagado">Activo</span>';
}

/* Fila de "no hay nada todavía", con el mismo ancho que la tabla. */
function filaVacia(columnas, mensaje) {
    return `<tr><td colspan="${columnas}" class="py-8 px-3 text-center text-peltre">
                ${escapar(mensaje)}</td></tr>`;
}

/* --- Atajos ------------------------------------------------------------- */

function $(selector) {
    return document.querySelector(selector);
}

document.addEventListener('DOMContentLoaded', mostrarAvisosPendientes);

/* Lee un formulario como objeto, usando el name de cada campo. */
function leerFormulario(formulario) {
    const datos = {};
    for (const campo of formulario.querySelectorAll('[name]')) {
        datos[campo.name] = campo.type === 'checkbox' ? campo.checked : campo.value;
    }
    return datos;
}

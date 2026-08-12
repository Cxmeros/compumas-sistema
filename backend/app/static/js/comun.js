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

/* --- Piezas visuales que se repiten ------------------------------------- */

/* El código de la etiqueta física pegada al equipo. */
function badgeCodigo(codigo, grande = false) {
    const clase = grande
        ? 'codigo-equipo text-base px-3 py-1'
        : 'codigo-equipo';
    return `<span class="${clase}">${escapar(codigo)}</span>`;
}

function estadoPagoHtml(trabajo) {
    const marca = trabajo.editado_despues_de_pago
        ? ' <span class="insignia-roja ml-1" title="Se le cambiaron cifras después de cobrarlo">Editado</span>'
        : '';
    if (trabajo.es_garantia) {
        return '<span class="insignia-gris">Garantía</span>' + marca;
    }
    return (trabajo.estado_pago === 'pagado'
        ? '<span class="insignia-verde">Cobrado</span>'
        : '<span class="insignia-ambar">Pendiente</span>') + marca;
}

function estadoEquipoHtml(estado) {
    return estado === 'dado_de_baja'
        ? '<span class="insignia-gris">De baja</span>'
        : '<span class="insignia-verde">Activo</span>';
}

/* Estado del mantenimiento programado de un equipo. */
function mantenimientoHtml(mantenimiento) {
    if (!mantenimiento) return '';
    switch (mantenimiento.estado) {
        case 'vencido':
            return `<span class="insignia-roja">Vencido hace ${Math.abs(mantenimiento.dias)} d</span>`;
        case 'proximo':
            return `<span class="insignia-ambar">En ${mantenimiento.dias} d</span>`;
        case 'sin_registro':
            return '<span class="insignia-roja">Nunca se le ha hecho</span>';
        case 'al_dia':
            return '<span class="insignia-verde">Al día</span>';
        default:
            return '<span class="text-gray-400">—</span>';
    }
}

/* Fila de "no hay nada todavía", con el mismo ancho que la tabla. */
function filaVacia(columnas, mensaje) {
    return `<tr><td colspan="${columnas}" class="py-10 px-5 text-center text-gray-500">
                ${escapar(mensaje)}</td></tr>`;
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
    const fecha = $('#fecha-hoy');
    if (fecha) fecha.textContent = fechaDeHoyLarga();
});

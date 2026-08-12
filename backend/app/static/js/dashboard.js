/* Pantalla de inicio: primero lo que hay que atender, después las cuentas. */

async function cargarDashboard() {
    const respuesta = await api('GET', '/api/dashboard');
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la pantalla de inicio.'), 'error');
        return;
    }
    const datos = respuesta.datos;

    pintarAtencion(datos);
    pintarPendientes(datos.trabajos_pendientes, datos.total_por_cobrar);
    pintarUltimos(datos.ultimos_trabajos);
    pintarMes(datos.mes);
}

/* --- Cola de atención ---------------------------------------------------
   Solo se dibuja lo que tiene contenido. Un bloque vacío que dice "no hay
   nada" cada día enseña a ignorar la zona. */
function pintarAtencion({ mantenimientos, inventario_bajo, trabajos_editados }) {
    const bloques = [];

    if (mantenimientos.length) {
        bloques.push(bloqueAlerta(
            'Mantenimientos por atender',
            `${mantenimientos.length} equipo(s)`,
            mantenimientos.map(m => `
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                    <a href="/equipos/${m.id}">${badgeCodigo(m.codigo_unico)}</a>
                    <span class="text-sm">${escapar(m.marca_modelo || 'Sin marca anotada')}</span>
                    <span class="text-sm text-tinta-2">${escapar(m.cliente_nombre || '')}</span>
                    <span class="ml-auto">${mantenimientoHtml(m)}</span>
                </li>`).join('')
        ));
    }

    if (inventario_bajo.length) {
        bloques.push(bloqueAlerta(
            'Se están acabando',
            `${inventario_bajo.length} parte(s)`,
            inventario_bajo.map(p => `
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                    <span class="text-sm font-medium">${escapar(p.nombre)}</span>
                    <span class="text-sm text-tinta-2">${escapar(p.categoria || '')}</span>
                    <span class="ml-auto cifra text-sm">
                        quedan ${p.cantidad_disponible} · mínimo ${p.cantidad_minima}
                    </span>
                </li>`).join(''),
            '/inventario'
        ));
    }

    if (trabajos_editados.length) {
        bloques.push(bloqueAlerta(
            'Cobrados que se editaron después',
            `${trabajos_editados.length} trabajo(s)`,
            trabajos_editados.map(t => `
                <li class="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                    <a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a>
                    <span class="text-sm">${escapar(t.tipo_servicio_nombre || '')}</span>
                    <span class="text-sm text-tinta-2">${fechaLegible(t.fecha)}</span>
                    <span class="ml-auto flex items-center gap-2">
                        <span class="cifra text-sm">${quetzales(t.precio_cobrado)}</span>
                        <a href="/trabajos/${t.id}/editar" class="boton-suave boton-fila">Revisar</a>
                    </span>
                </li>`).join('')
        ));
    }

    $('#atencion').innerHTML = bloques.join('');
}

function bloqueAlerta(titulo, conteo, filas, enlace) {
    return `
        <section class="hoja hoja-filo-alerta p-4 sm:p-5">
            <div class="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                <h2 class="titulo-bloque">${escapar(titulo)}</h2>
                <span class="rotulo">${escapar(conteo)}</span>
            </div>
            <ul class="divide-y divide-papel-3/50">${filas}</ul>
            ${enlace ? `<a href="${enlace}" class="enlace text-sm inline-block mt-3">Ir al inventario</a>` : ''}
        </section>`;
}

/* --- Por cobrar ---------------------------------------------------------- */
function pintarPendientes(trabajos, total) {
    const cuerpo = $('#tabla-pendientes');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'No hay nada pendiente de cobro. Todo al día.');
        return;
    }

    const filas = trabajos.map(t => `
        <tr>
            <td class="cifra text-sm text-tinta-2 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td class="text-sm">${oGuion(t.cliente_nombre)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.precio_cobrado)}</td>
            <td class="text-right">
                ${t.es_garantia
                    ? '<span class="sello-garantia">Garantía</span>'
                    : `<button type="button" class="boton-suave boton-fila"
                               data-pagar="${t.id}">Marcar cobrado</button>`}
            </td>
        </tr>`).join('');

    // Cierre de cuenta con doble regla, como en una factura.
    const total_ = `
        <tr class="fila-total">
            <td colspan="4" class="rotulo">Total por cobrar</td>
            <td class="text-right cifra-grande whitespace-nowrap">${quetzales(total)}</td>
            <td></td>
        </tr>`;

    cuerpo.innerHTML = filas + total_;

    for (const boton of cuerpo.querySelectorAll('[data-pagar]')) {
        boton.addEventListener('click', () => marcarCobrado(boton.dataset.pagar));
    }
}

function pintarUltimos(trabajos) {
    const cuerpo = $('#tabla-ultimos');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(5, 'Todavía no hay trabajos registrados.');
        return;
    }
    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-sm text-tinta-2 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
        </tr>`).join('');
}

function pintarMes(mes) {
    $('#mes-ganancia').textContent = quetzales(mes.ganancia_neta);
    $('#mes-ingresos').textContent = quetzales(mes.ingresos);
    $('#mes-terceros').textContent = quetzales(mes.costo_terceros);
    $('#mes-materiales').textContent = quetzales(mes.costo_materiales);
    $('#mes-trabajos').textContent = mes.cantidad_trabajos;
}

async function marcarCobrado(trabajoId) {
    const respuesta = await api('POST', `/api/trabajos/${trabajoId}/pagar`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo marcar como cobrado.'), 'error');
        return;
    }
    avisar('Trabajo marcado como cobrado.');
    cargarDashboard();
}

async function hacerRespaldo() {
    const boton = $('#btn-respaldo');
    boton.disabled = true;
    boton.textContent = 'Respaldando…';
    const respuesta = await api('POST', '/api/respaldo');
    boton.disabled = false;
    boton.textContent = 'Hacer respaldo ahora';
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo hacer el respaldo.'), 'error');
        return;
    }
    avisar(respuesta.datos.mensaje);
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
                      'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

document.addEventListener('DOMContentLoaded', () => {
    const hoy = new Date();
    $('#fecha-hoy').textContent =
        `${DIAS[hoy.getDay()]} ${hoy.getDate()} de ${MESES_LARGOS[hoy.getMonth()]}`;

    cargarDashboard();
    $('#btn-respaldo').addEventListener('click', hacerRespaldo);
});

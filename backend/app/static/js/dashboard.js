/* Pantalla de inicio: las cifras del mes, lo que hay que atender, y el
   movimiento reciente del taller. */

async function cargarDashboard() {
    const respuesta = await api('GET', '/api/dashboard');
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la pantalla de inicio.'), 'error');
        return;
    }
    const datos = respuesta.datos;

    $('#dato-por-cobrar').textContent = quetzales(datos.total_por_cobrar);
    $('#dato-ganancia').textContent = quetzales(datos.mes.ganancia_neta);
    $('#dato-trabajos').textContent = datos.mes.cantidad_trabajos;
    $('#dato-equipos').textContent = datos.resumen.equipos_activos;

    pintarMantenimientos(datos.mantenimientos);
    pintarInventarioBajo(datos.inventario_bajo);
    pintarEditados(datos.trabajos_editados);
    pintarPendientes(datos.trabajos_pendientes, datos.total_por_cobrar);
    pintarUltimos(datos.ultimos_trabajos);
}

/* Un bloque de aviso vacío que aparece todos los días enseña a ignorar la
   zona, así que solo se muestra cuando de verdad hay algo. */
function alternarBloque(idBloque, idConteo, cantidad, texto) {
    $(idBloque).classList.toggle('hidden', cantidad === 0);
    if (cantidad) $(idConteo).textContent = texto;
}

const FILA = 'flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3';

function pintarMantenimientos(equipos) {
    alternarBloque('#bloque-mantenimientos', '#conteo-mantenimientos',
                   equipos.length, `${equipos.length} equipo(s)`);
    if (!equipos.length) return;

    $('#lista-mantenimientos').innerHTML = equipos.map(e => `
        <li class="${FILA}">
            <a href="/equipos/${e.id}">${badgeCodigo(e.codigo_unico)}</a>
            <span class="text-sm font-medium text-gray-900">
                ${escapar(e.marca_modelo || 'Sin marca anotada')}</span>
            <span class="text-sm text-gray-500">${escapar(e.cliente_nombre || '')}</span>
            <span class="ml-auto flex items-center gap-2">
                ${mantenimientoHtml(e)}
                <a href="/trabajos/nuevo?equipo_id=${e.id}"
                   class="boton-suave boton-fila">Registrar</a>
            </span>
        </li>`).join('');
}

function pintarInventarioBajo(partes) {
    alternarBloque('#bloque-inventario', '#conteo-inventario',
                   partes.length, `${partes.length} parte(s)`);
    if (!partes.length) return;

    $('#lista-inventario').innerHTML = partes.map(p => `
        <li class="${FILA}">
            <span class="text-sm font-medium text-gray-900">${escapar(p.nombre)}</span>
            <span class="text-sm text-gray-500">${escapar(p.categoria || '')}</span>
            <span class="ml-auto text-sm">
                <span class="insignia-roja">Quedan ${p.cantidad_disponible}</span>
                <span class="text-gray-500 ml-2">mínimo ${p.cantidad_minima}</span>
            </span>
        </li>`).join('');
}

function pintarEditados(trabajos) {
    alternarBloque('#bloque-editados', '#conteo-editados',
                   trabajos.length, `${trabajos.length} trabajo(s)`);
    if (!trabajos.length) return;

    $('#lista-editados').innerHTML = trabajos.map(t => `
        <li class="${FILA}">
            <a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a>
            <span class="text-sm text-gray-900">${escapar(t.tipo_servicio_nombre || '')}</span>
            <span class="text-sm text-gray-500">${fechaLegible(t.fecha)}</span>
            <span class="ml-auto flex items-center gap-3">
                <span class="cifra text-sm text-gray-900">${quetzales(t.precio_cobrado)}</span>
                <a href="/trabajos/${t.id}/editar" class="boton-suave boton-fila">Revisar</a>
            </span>
        </li>`).join('');
}

function pintarPendientes(trabajos, total) {
    const cuerpo = $('#tabla-pendientes');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'No hay nada pendiente de cobro. Todo al día.');
        return;
    }

    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-gray-500 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${oGuion(t.cliente_nombre)}</td>
            <td>${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right font-medium text-gray-900 whitespace-nowrap">
                ${quetzales(t.precio_cobrado)}</td>
            <td class="text-right">
                ${t.es_garantia
                    ? '<span class="insignia-gris">Garantía</span>'
                    : `<button type="button" class="boton-exito boton-fila"
                               data-pagar="${t.id}">Marcar cobrado</button>`}
            </td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td colspan="4">Total por cobrar</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(total)}</td>
            <td></td>
        </tr>`;

    for (const boton of cuerpo.querySelectorAll('[data-pagar]')) {
        boton.addEventListener('click', () => marcarCobrado(boton.dataset.pagar));
    }
}

function pintarUltimos(trabajos) {
    const cuerpo = $('#tabla-ultimos');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'Todavía no hay trabajos registrados.');
        return;
    }
    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-gray-500 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${oGuion(t.cliente_nombre)}</td>
            <td>${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
        </tr>`).join('');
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
    const respuesta = await api('POST', '/api/respaldo');
    boton.disabled = false;
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo hacer el respaldo.'), 'error');
        return;
    }
    avisar(respuesta.datos.mensaje);
}

document.addEventListener('DOMContentLoaded', () => {
    cargarDashboard();
    $('#btn-respaldo').addEventListener('click', hacerRespaldo);
});

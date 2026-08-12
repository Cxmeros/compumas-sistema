/* Pantalla de inicio: lo que hay por cobrar y lo último que se trabajó. */

async function cargarDashboard() {
    const respuesta = await api('GET', '/api/dashboard');
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la pantalla de inicio.'), 'error');
        return;
    }
    const datos = respuesta.datos;

    $('#dato-por-cobrar').textContent = quetzales(datos.total_por_cobrar);
    $('#dato-ganancia').textContent = quetzales(datos.resumen.ganancia_del_mes);
    $('#dato-trabajos-mes').textContent = datos.resumen.trabajos_del_mes;
    $('#dato-equipos').textContent = datos.resumen.equipos_activos;

    pintarPendientes(datos.trabajos_pendientes);
    pintarUltimos(datos.ultimos_trabajos);
}

function pintarPendientes(trabajos) {
    const cuerpo = $('#tabla-pendientes');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'No hay nada pendiente de cobro. Todo al día.');
        return;
    }
    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-sm text-peltre whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${oGuion(t.cliente_nombre)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.precio_cobrado)}</td>
            <td class="text-right">
                ${t.es_garantia
                    ? '<span class="estado-garantia">Garantía</span>'
                    : `<button type="button" class="boton-secundario text-xs px-3 py-1"
                               data-pagar="${t.id}">Marcar cobrado</button>`}
            </td>
        </tr>`).join('');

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
            <td class="cifra text-sm text-peltre whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${oGuion(t.cliente_nombre)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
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
    boton.textContent = 'Respaldando…';
    const respuesta = await api('POST', '/api/respaldo');
    boton.disabled = false;
    boton.textContent = 'Hacer respaldo';
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo hacer el respaldo.'), 'error');
        return;
    }
    avisar(respuesta.datos.mensaje + ' Está en la carpeta respaldos.');
}

document.addEventListener('DOMContentLoaded', () => {
    cargarDashboard();
    $('#btn-respaldo').addEventListener('click', hacerRespaldo);
});

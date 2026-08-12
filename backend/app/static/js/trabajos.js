/* Lista de trabajos, filtrable por cobro, garantía y fechas. */

async function cargarTrabajos() {
    const parametros = new URLSearchParams();
    if ($('#filtro-pago').value) parametros.set('estado_pago', $('#filtro-pago').value);
    if ($('#filtro-garantia').value) parametros.set('es_garantia', $('#filtro-garantia').value);
    if ($('#filtro-desde').value) parametros.set('desde', $('#filtro-desde').value);
    if ($('#filtro-hasta').value) parametros.set('hasta', $('#filtro-hasta').value);

    const respuesta = await api('GET', '/api/trabajos?' + parametros.toString());
    const cuerpo = $('#tabla-trabajos');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(8, 'No se pudo cargar la lista de trabajos.');
        return;
    }

    const trabajos = respuesta.datos;
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(8, 'Ningún trabajo coincide con estos filtros.');
        return;
    }

    const cobrables = trabajos.filter(t => !t.es_garantia);
    const cobrado = cobrables.reduce((s, t) => s + Number(t.precio_cobrado || 0), 0);
    const ganancia = cobrables.reduce((s, t) => s + Number(t.ganancia_neta || 0), 0);

    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-sm text-gray-500 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td class="text-sm">${oGuion(t.cliente_nombre)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.precio_cobrado)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
            <td class="text-right whitespace-nowrap">
                <a href="/trabajos/${t.id}/editar" class="boton-suave boton-fila">Editar</a>
                ${!t.es_garantia && t.estado_pago === 'pendiente'
                    ? `<button type="button" class="boton-suave boton-fila ml-1"
                               data-pagar="${t.id}">Cobrado</button>`
                    : ''}
            </td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td colspan="4" class="text-sm text-gray-500">
                ${trabajos.length} trabajo(s) · las garantías no suman
            </td>
            <td class="text-right whitespace-nowrap">${quetzales(cobrado)}</td>
            <td class="text-right whitespace-nowrap">${quetzales(ganancia)}</td>
            <td colspan="2"></td>
        </tr>`;

    for (const boton of cuerpo.querySelectorAll('[data-pagar]')) {
        boton.addEventListener('click', async () => {
            const respuesta = await api('POST', `/api/trabajos/${boton.dataset.pagar}/pagar`);
            if (!respuesta.ok) {
                avisar(mensajeDeError(respuesta, 'No se pudo marcar como cobrado.'), 'error');
                return;
            }
            avisar('Trabajo marcado como cobrado.');
            cargarTrabajos();
        });
    }

}

document.addEventListener('DOMContentLoaded', () => {
    // La pantalla de inicio enlaza aquí con el filtro de pendientes puesto.
    const parametros = new URLSearchParams(window.location.search);
    if (parametros.get('estado_pago')) {
        $('#filtro-pago').value = parametros.get('estado_pago');
    }

    cargarTrabajos();

    for (const id of ['#filtro-pago', '#filtro-garantia', '#filtro-desde', '#filtro-hasta']) {
        $(id).addEventListener('change', cargarTrabajos);
    }
});

/* Lista de trabajos, filtrable por estado de cobro y por fechas. */

/* Los cuatro estados en que se mira la lista. Se pusieron como pastillas y no
   como dos selects porque son las cuatro preguntas que se hacen de verdad:
   qué falta cobrar, qué ya se cobró, qué fue garantía, y todo junto. */
const FILTROS = {
    '': {},
    por_cobrar: { estado_pago: 'pendiente', es_garantia: '0' },
    cobrados: { estado_pago: 'pagado', es_garantia: '0' },
    garantia: { es_garantia: '1' },
};

let filtroActivo = '';

async function cargarTrabajos() {
    const parametros = new URLSearchParams(FILTROS[filtroActivo]);
    if ($('#filtro-desde').value) parametros.set('desde', $('#filtro-desde').value);
    if ($('#filtro-hasta').value) parametros.set('hasta', $('#filtro-hasta').value);

    const respuesta = await api('GET', '/api/trabajos?' + parametros.toString());
    const cuerpo = $('#tabla-trabajos');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(7, 'No se pudo cargar la lista de trabajos.');
        return;
    }

    const trabajos = respuesta.datos;
    pintarResumen(trabajos);

    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(7, 'Ningún trabajo coincide con estos filtros.');
        return;
    }

    const cobrables = trabajos.filter(t => !t.es_garantia);
    const cobrado = cobrables.reduce((s, t) => s + Number(t.total_cobrado || 0), 0);
    const ganancia = cobrables.reduce((s, t) => s + Number(t.ganancia_neta || 0), 0);

    cuerpo.innerHTML = trabajos.map(t => {
        const dias = diasDesde(t.fecha) || 0;
        const espera = t.estado_pago === 'pendiente' && !t.es_garantia;
        const riel = espera ? (dias > 7 ? 'riel-rojo' : 'riel-ambar') : '';
        return `
        <tr class="${riel} cursor-pointer" data-abrir="${t.id}">
            <td class="cifra text-[13px] font-medium text-gray-600">
                ${fechaLegible(t.fecha)}</td>
            <td>${badgeCodigo(t.equipo_codigo)}</td>
            <td>
                <p class="text-sm font-semibold text-gray-900 truncate">
                    ${escapar(t.cliente_nombre || 'Sin cliente')}</p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-0.5 truncate">
                    ${escapar(t.tipo_servicio_nombre || 'Sin servicio anotado')}</p>
            </td>
            <td class="cifra text-right font-semibold ${
                espera ? 'text-gray-400' : 'text-gray-900'}">
                ${espera ? '—' : quetzales(t.total_cobrado)}</td>
            <td class="cifra text-right font-semibold">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
            <td class="text-right">
                ${espera
                    ? `<button type="button" class="boton-suave boton-fila"
                               data-pagar="${t.id}">Cobrado</button>`
                    : ''}
            </td>
        </tr>`;
    }).join('') + `
        <tr class="fila-total">
            <td colspan="3">${trabajos.length} trabajo(s) · las garantías no suman</td>
            <td class="cifra text-right">${quetzales(cobrado)}</td>
            <td class="cifra text-right">${quetzales(ganancia)}</td>
            <td colspan="2"></td>
        </tr>`;

    // La fila entera abre el trabajo: es lo que se quiere hacer nueve de cada
    // diez veces. El botón de cobrar se saca del paso para que no lo dispare.
    for (const fila of cuerpo.querySelectorAll('[data-abrir]')) {
        fila.addEventListener('click', (evento) => {
            if (evento.target.closest('[data-pagar]')) return;
            window.location.href = `/trabajos/${fila.dataset.abrir}/editar`;
        });
    }
    for (const boton of cuerpo.querySelectorAll('[data-pagar]')) {
        boton.addEventListener('click', async () => {
            const respuesta = await api('POST', `/api/trabajos/${boton.dataset.pagar}/pagar`);
            if (!respuesta.ok) {
                avisar(mensajeDeError(respuesta, 'No se pudo marcar como cobrado.'), 'error');
                return;
            }
            avisar('Trabajo marcado como cobrado.');
            cargarTrabajos();
            cargarResumenDelCromo();
        });
    }
}

function pintarResumen(trabajos) {
    const porCobrar = trabajos
        .filter(t => !t.es_garantia && t.estado_pago === 'pendiente')
        .reduce((s, t) => s + Number(t.total_cobrado || 0), 0);

    $('#resumen-lista').textContent = trabajos.length
        ? `${trabajos.length} trabajo(s) · ${quetzales(porCobrar)} por cobrar`
        : 'Sin trabajos en este filtro.';
    $('#conteo-lista').textContent = `${trabajos.length} en la lista`;
}

function elegirFiltro(valor) {
    filtroActivo = valor;
    for (const boton of document.querySelectorAll('[data-filtro]')) {
        boton.className = boton.dataset.filtro === valor ? 'pastilla-activa' : 'pastilla';
    }
    cargarTrabajos();
}

document.addEventListener('DOMContentLoaded', () => {
    // La pantalla de inicio enlaza aquí con el filtro de pendientes puesto.
    const parametros = new URLSearchParams(window.location.search);
    const inicial = parametros.get('estado_pago') === 'pendiente' ? 'por_cobrar' : '';
    elegirFiltro(inicial);

    for (const boton of document.querySelectorAll('[data-filtro]')) {
        boton.addEventListener('click', () => elegirFiltro(boton.dataset.filtro));
    }
    for (const id of ['#filtro-desde', '#filtro-hasta']) {
        $(id).addEventListener('change', cargarTrabajos);
    }
});

/* Ficha de equipo: la etiqueta, sus especificaciones y todo lo que se le ha
   hecho, de lo más reciente a lo más viejo. */

let equipoActual = null;

async function cargarEquipo() {
    const respuesta = await api('GET', `/api/equipos/${EQUIPO_ID}/historial`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar el equipo.'), 'error');
        return;
    }
    const { equipo, trabajos } = respuesta.datos;
    equipoActual = equipo;

    document.title = `${equipo.codigo_unico} · Compumás`;
    $('#badge-equipo').innerHTML = badgeCodigo(equipo.codigo_unico, true);
    $('#marca-modelo').textContent = equipo.marca_modelo || 'Sin marca ni modelo anotados';

    // Categoría, cliente y ubicación en una línea: es como se nombra el equipo
    // al hablar de él, y así no ocupa una tabla de datos aparte.
    const donde = [
        equipo.categoria_nombre,
        equipo.cliente_nombre,
        equipo.sucursal_nombre !== 'Principal' ? equipo.sucursal_nombre : null,
        equipo.ubicacion,
    ].filter(Boolean);
    $('#linea-ubicacion').innerHTML = equipo.cliente_id
        ? donde.map(p => p === equipo.cliente_nombre
            ? `<a href="/clientes/${equipo.cliente_id}" class="enlace">${escapar(p)}</a>`
            : escapar(p)).join(' · ')
        : escapar(donde.join(' · '));

    $('#dato-mantenimiento').innerHTML = mantenimientoHtml(equipo.mantenimiento);
    $('#dato-estado').innerHTML = equipo.estado === 'dado_de_baja'
        ? insignia('De baja', 'gris')
        : '';

    $('#btn-editar').href = `/equipos/${equipo.id}/editar`;
    $('#btn-trabajo').href = `/trabajos/nuevo?equipo_id=${equipo.id}`;
    $('#btn-estado').textContent = equipo.estado === 'activo' ? 'Dar de baja' : 'Reactivar';

    pintarEspecificaciones(equipo);
    pintarMantenimiento(equipo);
    pintarHistorial(trabajos);
}

function pintarMantenimiento(equipo) {
    const bloque = $('#bloque-mantenimiento');
    const m = equipo.mantenimiento || {};

    if (m.estado === 'sin_programar') {
        bloque.innerHTML = `
            <p class="text-[12.5px] font-medium text-gray-500">
                A este equipo no se le programa mantenimiento.
                <a href="/equipos/${equipo.id}/editar" class="enlace">Programarle uno</a>.
            </p>`;
        return;
    }

    const cada = `cada ${equipo.intervalo_mantenimiento_meses} mes(es)`;

    if (m.estado === 'sin_registro') {
        bloque.innerHTML = `
            <p class="text-[12.5px] font-medium text-gray-500">
                Mantenimiento ${escapar(cada)}. La cuenta arranca cuando se le anote
                el primero.
            </p>`;
        return;
    }

    bloque.innerHTML = `
        <p class="text-[12.5px] font-medium text-gray-500">
            Mantenimiento ${escapar(cada)} · último ${fechaLegible(m.ultimo)} ·
            le toca <span class="font-semibold text-gray-700">${fechaLegible(m.proximo)}</span>
        </p>`;
}

const FILA_DATO = 'flex items-center justify-between gap-3 px-[18px] py-3 ' +
                  'border-b border-gray-100 last:border-b-0';

function pintarEspecificaciones(equipo) {
    const contenedor = $('#especificaciones');
    // Manda el orden de la plantilla de la categoría, no el orden del JSON:
    // así dos equipos de la misma categoría se leen igual.
    const campos = equipo.campos_plantilla || [];
    const valores = equipo.especificaciones || {};

    const filas = campos.map(campo => ({
        nombre: campo.nombre_campo,
        valor: valores[campo.nombre_campo],
    }));

    // Datos que quedaron de una categoría anterior y ya no están en la
    // plantilla: se muestran igual para no esconder información.
    for (const [nombre, valor] of Object.entries(valores)) {
        if (!campos.some(c => c.nombre_campo === nombre)) {
            filas.push({ nombre, valor, fuera: true });
        }
    }

    if (!filas.length) {
        contenedor.innerHTML = `<p class="px-[18px] py-8 text-center text-sm text-gray-500">
            Esta categoría no tiene campos definidos todavía.</p>`;
        return;
    }

    contenedor.innerHTML = filas.map(f => `
        <div class="${FILA_DATO}">
            <span class="text-[13px] font-medium text-gray-600">
                ${escapar(f.nombre)}${f.fuera
                    ? ' <span class="text-red-800">(fuera de la plantilla)</span>'
                    : ''}</span>
            <span class="text-sm font-semibold text-right ${
                f.valor ? 'font-mono text-gray-900' : 'text-gray-400'}">
                ${f.valor ? escapar(f.valor) : 'Sin anotar'}</span>
        </div>`).join('');
}

/* Qué repuestos se le pusieron al equipo ese día. Es media razón para tener
   el historial: saber qué lleva puesto el equipo, no solo qué se cobró. */
function partesDelTrabajo(trabajo) {
    if (!trabajo.partes || !trabajo.partes.length) return '';
    return ' · ' + trabajo.partes
        .map(p => `${escapar(p.parte_nombre)} ×${p.cantidad}`)
        .join(', ');
}

/* El historial va como línea de tiempo y no como tabla: se lee de arriba
   abajo, que es como se cuenta lo que le ha pasado al equipo. */
function pintarHistorial(trabajos) {
    const caja = $('#lista-historial');
    if (!trabajos.length) {
        caja.innerHTML = `<p class="px-[18px] py-8 text-center text-sm text-gray-500">
            A este equipo todavía no se le ha hecho ningún trabajo.</p>`;
        $('#resumen-historial').textContent = '';
        return;
    }

    caja.innerHTML = trabajos.map(t => {
        const punto = t.es_garantia
            ? 'bg-gray-400'
            : (t.estado_pago === 'pagado' ? 'bg-green-600' : 'bg-amber-600');
        const detalle = t.descripcion || '';
        return `
        <a href="/trabajos/${t.id}/editar"
           class="flex gap-3 px-[18px] py-3 border-b border-gray-100 last:border-b-0
                  hover:bg-gray-50 transition-colors">
            <span class="w-2.5 h-2.5 rounded-full flex-none mt-1.5 ${punto}"></span>
            <span class="flex-1 min-w-0">
                <span class="flex items-center justify-between gap-3">
                    <span class="text-sm font-semibold text-gray-900 truncate">
                        ${escapar(t.tipo_servicio_nombre || 'Trabajo')}</span>
                    <span class="cifra text-[13.5px] font-semibold">
                        ${quetzales(t.total_cobrado)}</span>
                </span>
                <span class="block text-[12.5px] font-medium text-gray-500 mt-1 truncate">
                    ${fechaLegible(t.fecha)}${detalle ? ' · ' + escapar(detalle) : ''}${partesDelTrabajo(t)}
                </span>
            </span>
        </a>`;
    }).join('');

    // Los trabajos en garantía no cuentan como ingreso.
    const cobrables = trabajos.filter(t => !t.es_garantia);
    const total = cobrables.reduce((suma, t) => suma + Number(t.total_cobrado || 0), 0);
    const garantias = trabajos.length - cobrables.length;
    $('#resumen-historial').textContent =
        `${trabajos.length} trabajo(s) · ${quetzales(total)}` +
        (garantias ? ` · ${garantias} en garantía` : '');
}

async function cambiarEstadoEquipo() {
    const accion = equipoActual.estado === 'activo' ? 'baja' : 'reactivar';
    if (accion === 'baja' &&
        !confirm('¿Dar de baja este equipo?\n\nNo se borra nada: su historial de trabajos ' +
                 'se conserva, solo deja de aparecer entre los equipos activos.')) {
        return;
    }
    const respuesta = await api('POST', `/api/equipos/${EQUIPO_ID}/${accion}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cambiar el estado del equipo.'), 'error');
        return;
    }
    avisar(accion === 'baja' ? 'Equipo dado de baja.' : 'Equipo reactivado.');
    cargarEquipo();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarEquipo();
    $('#btn-estado').addEventListener('click', cambiarEstadoEquipo);
});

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
    $('#linea-ubicacion').textContent = equipo.ubicacion
        ? `Ubicado en ${equipo.ubicacion}`
        : '';

    $('#dato-categoria').innerHTML = oGuion(equipo.categoria_nombre);
    $('#dato-cliente').innerHTML = equipo.cliente_id
        ? `<a href="/clientes/${equipo.cliente_id}" class="enlace">${escapar(equipo.cliente_nombre)}</a>`
        : '<span class="text-gray-500">—</span>';
    $('#dato-sucursal').innerHTML = oGuion(equipo.sucursal_nombre);
    $('#dato-estado').innerHTML = estadoEquipoHtml(equipo.estado);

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
            <p class="text-sm text-gray-500">
                A este equipo no se le programa mantenimiento.
            </p>
            <a href="/equipos/${equipo.id}/editar" class="enlace text-sm inline-block mt-2">
                Programarle uno
            </a>`;
        return;
    }

    const cada = `Cada ${equipo.intervalo_mantenimiento_meses} mes(es)`;

    if (m.estado === 'sin_registro') {
        bloque.innerHTML = `
            <div>${mantenimientoHtml(m)}</div>
            <p class="text-sm mt-3">
                Tiene mantenimiento programado, pero todavía no se le ha registrado
                ninguno. La cuenta arranca cuando se le anote el primero.
            </p>
            <p class="text-sm text-gray-500 mt-3">${escapar(cada)}</p>`;
        return;
    }

    bloque.innerHTML = `
        <div>${mantenimientoHtml(m)}</div>
        <dl class="mt-4 flex flex-col gap-3">
            <div>
                <dt class="text-sm text-gray-500">Último</dt>
                <dd class="cifra mt-0.5">${fechaLegible(m.ultimo)}</dd>
            </div>
            <div>
                <dt class="text-sm text-gray-500">Le toca</dt>
                <dd class="cifra mt-0.5">${fechaLegible(m.proximo)}</dd>
            </div>
            <div>
                <dt class="text-sm text-gray-500">Frecuencia</dt>
                <dd class="text-sm mt-0.5">${escapar(cada)}</dd>
            </div>
        </dl>`;
}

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
        contenedor.innerHTML =
            '<p class="text-gray-500">Esta categoría no tiene campos definidos todavía.</p>';
        return;
    }

    contenedor.innerHTML = filas.map(f => `
        <div>
            <dt class="text-sm text-gray-500">${escapar(f.nombre)}${f.fuera
                ? ' <span class="text-red-600 normal-case tracking-normal">(fuera de la plantilla)</span>'
                : ''}</dt>
            <dd class="mt-1 font-mono text-sm">${f.valor ? escapar(f.valor)
                : '<span class="text-gray-500">Sin anotar</span>'}</dd>
        </div>`).join('');
}

/* Qué repuestos se le pusieron al equipo ese día. Es media razón para tener
   el historial: saber qué lleva puesto el equipo, no solo qué se cobró. */
function partesDelTrabajo(trabajo) {
    if (!trabajo.partes || !trabajo.partes.length) return '';
    const lista = trabajo.partes
        .map(p => `${escapar(p.parte_nombre)} ×${p.cantidad}`)
        .join(', ');
    return `<p class="text-xs text-gray-500 mt-1">Partes: ${lista}</p>`;
}

function pintarHistorial(trabajos) {
    const cuerpo = $('#tabla-historial');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'A este equipo todavía no se le ha hecho ningún trabajo.');
        $('#resumen-historial').textContent = '';
        return;
    }

    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-sm text-gray-500 whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="text-sm">${oGuion(t.descripcion)}${partesDelTrabajo(t)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.precio_cobrado)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
        </tr>`).join('');

    // Los trabajos en garantía no cuentan como ingreso.
    const cobrables = trabajos.filter(t => !t.es_garantia);
    const total = cobrables.reduce((suma, t) => suma + Number(t.precio_cobrado || 0), 0);
    const garantias = trabajos.length - cobrables.length;
    $('#resumen-historial').textContent =
        `${trabajos.length} trabajo(s) · ${quetzales(total)} facturado` +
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

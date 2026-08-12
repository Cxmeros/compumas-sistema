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
        : '<span class="text-peltre">—</span>';
    $('#dato-sucursal').innerHTML = oGuion(equipo.sucursal_nombre);
    $('#dato-estado').innerHTML = estadoEquipoHtml(equipo.estado);

    $('#btn-editar').href = `/equipos/${equipo.id}/editar`;
    $('#btn-trabajo').href = `/trabajos/nuevo?equipo_id=${equipo.id}`;
    $('#btn-estado').textContent = equipo.estado === 'activo' ? 'Dar de baja' : 'Reactivar';

    pintarEspecificaciones(equipo);
    pintarHistorial(trabajos);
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
            '<p class="text-peltre">Esta categoría no tiene campos definidos todavía.</p>';
        return;
    }

    contenedor.innerHTML = filas.map(f => `
        <div>
            <dt class="etiqueta-seccion">${escapar(f.nombre)}${f.fuera
                ? ' <span class="text-ambar normal-case tracking-normal">(fuera de la plantilla)</span>'
                : ''}</dt>
            <dd class="mt-1 font-mono text-sm">${f.valor ? escapar(f.valor)
                : '<span class="text-peltre">Sin anotar</span>'}</dd>
        </div>`).join('');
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
            <td class="cifra text-sm text-peltre whitespace-nowrap">${fechaLegible(t.fecha)}</td>
            <td class="text-sm">${oGuion(t.tipo_servicio_nombre)}</td>
            <td class="text-sm">${oGuion(t.descripcion)}</td>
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

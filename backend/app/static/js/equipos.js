/* Lista de equipos con buscador y filtros. */

let temporizadorBusqueda = null;

async function cargarCategorias() {
    const respuesta = await api('GET', '/api/categorias_equipo');
    if (!respuesta.ok) return;
    const select = $('#filtro-categoria');
    for (const categoria of respuesta.datos) {
        const opcion = document.createElement('option');
        opcion.value = categoria.id;
        opcion.textContent = categoria.nombre;
        select.appendChild(opcion);
    }
}

async function cargarEquipos() {
    const parametros = new URLSearchParams();
    const busqueda = $('#buscador').value.trim();
    if (busqueda) parametros.set('q', busqueda);
    if ($('#filtro-categoria').value) parametros.set('categoria_id', $('#filtro-categoria').value);
    if ($('#filtro-estado').value) parametros.set('estado', $('#filtro-estado').value);

    const respuesta = await api('GET', '/api/equipos?' + parametros.toString());
    const cuerpo = $('#tabla-equipos');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(5, 'No se pudo cargar la lista de equipos.');
        return;
    }

    const equipos = respuesta.datos;
    pintarResumen(equipos);

    if (!equipos.length) {
        cuerpo.innerHTML = filaVacia(
            5,
            busqueda ? 'Ningún equipo coincide con esa búsqueda.' : 'Todavía no hay equipos registrados.'
        );
        return;
    }

    cuerpo.innerHTML = equipos.map(e => {
        const estado = e.mantenimiento ? e.mantenimiento.estado : null;
        const riel = estado === 'vencido' || estado === 'sin_registro'
            ? 'riel-rojo'
            : (estado === 'proximo' ? 'riel-ambar' : '');
        // La sucursal solo se nombra cuando el cliente tiene más de un local:
        // en los demás casos se llama «Principal» y no dice nada.
        const local = e.sucursal_nombre && e.sucursal_nombre !== 'Principal'
            ? e.sucursal_nombre
            : null;
        return `
        <tr class="${riel} cursor-pointer" data-abrir="${e.id}">
            <td>${badgeCodigo(e.codigo_unico)}</td>
            <td>
                <p class="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <span class="truncate">
                        ${escapar(e.marca_modelo || 'Sin marca anotada')}</span>
                    ${e.estado === 'dado_de_baja' ? insignia('De baja', 'gris') : ''}
                </p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-0.5">
                    ${escapar(e.categoria_nombre || 'Sin categoría')}</p>
            </td>
            <td class="text-sm font-medium whitespace-nowrap">
                ${e.cliente_id
                    ? `<a href="/clientes/${e.cliente_id}" class="enlace">${escapar(e.cliente_nombre)}</a>`
                    : '<span class="text-gray-400">—</span>'}</td>
            <td class="text-[13.5px] font-medium text-gray-600 whitespace-nowrap">
                ${oGuion(e.ubicacion)}
                ${local ? `<span class="block text-xs text-gray-500 mt-0.5">${escapar(local)}</span>` : ''}
            </td>
            <td>${mantenimientoHtml(e.mantenimiento)}</td>
        </tr>`;
    }).join('');

    for (const fila of cuerpo.querySelectorAll('[data-abrir]')) {
        fila.addEventListener('click', (evento) => {
            if (evento.target.closest('a')) return;
            window.location.href = `/equipos/${fila.dataset.abrir}`;
        });
    }
}

function pintarResumen(equipos) {
    const vencidos = equipos.filter(
        e => e.mantenimiento &&
             (e.mantenimiento.estado === 'vencido' || e.mantenimiento.estado === 'sin_registro')
    ).length;
    const partes = [`${equipos.length} equipo(s) en la lista`];
    if (vencidos) partes.push(`${vencidos} con mantenimiento vencido`);
    $('#resumen-lista').textContent = partes.join(' · ');
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarCategorias();
    cargarEquipos();

    $('#filtro-categoria').addEventListener('change', cargarEquipos);
    $('#filtro-estado').addEventListener('change', cargarEquipos);
    $('#buscador').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(cargarEquipos, 250);
    });
});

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
        cuerpo.innerHTML = filaVacia(7, 'No se pudo cargar la lista de equipos.');
        return;
    }

    const equipos = respuesta.datos;
    if (!equipos.length) {
        cuerpo.innerHTML = filaVacia(
            7,
            busqueda ? 'Ningún equipo coincide con esa búsqueda.' : 'Todavía no hay equipos registrados.'
        );
        return;
    }

    cuerpo.innerHTML = equipos.map(e => `
        <tr>
            <td><a href="/equipos/${e.id}">${badgeCodigo(e.codigo_unico)}</a></td>
            <td class="text-sm">${oGuion(e.categoria_nombre)}</td>
            <td>
                <a href="/equipos/${e.id}" class="enlace">${escapar(e.marca_modelo || 'Sin marca anotada')}</a>
            </td>
            <td class="text-sm">${e.cliente_id
                ? `<a href="/clientes/${e.cliente_id}" class="enlace">${escapar(e.cliente_nombre)}</a>`
                : '<span class="text-gray-500">—</span>'}</td>
            <td class="text-sm text-gray-500">${oGuion(e.sucursal_nombre)}</td>
            <td>${mantenimientoHtml(e.mantenimiento)}</td>
            <td>${estadoEquipoHtml(e.estado)}</td>
        </tr>`).join('');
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

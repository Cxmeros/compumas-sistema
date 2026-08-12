/* Ficha de cliente: sus datos, sus sucursales, y los equipos de cada una. */

async function cargarFicha() {
    const respuesta = await api('GET', `/api/clientes/${CLIENTE_ID}/equipos`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la ficha del cliente.'), 'error');
        return;
    }
    const { cliente, sucursales } = respuesta.datos;

    document.title = `${cliente.nombre} · Compumás`;
    $('#nombre-cliente').textContent = cliente.nombre;
    $('#dato-telefono').innerHTML = oGuion(cliente.telefono);
    $('#dato-direccion').innerHTML = oGuion(cliente.direccion);
    $('#dato-nit').innerHTML = oGuion(cliente.nit);
    $('#dato-estado').innerHTML = estadoEquipoHtml(cliente.estado);
    $('#dato-equipos').textContent =
        sucursales.reduce((total, s) => total + s.equipos.length, 0);

    pintarSucursales(sucursales);
}

function pintarSucursales(sucursales) {
    const contenedor = $('#sucursales');
    if (!sucursales.length) {
        contenedor.innerHTML =
            '<p class="text-gray-500">Este cliente todavía no tiene sucursales. ' +
            'Agrega una para poder registrarle equipos.</p>';
        return;
    }

    contenedor.innerHTML = sucursales.map(s => `
        <article class="tarjeta overflow-hidden">
            <div class="flex flex-wrap items-start justify-between gap-3 p-4">
                <div>
                    <h3 class="font-semibold text-gray-900">${escapar(s.nombre)}</h3>
                    <p class="text-sm text-gray-500 mt-0.5">${oGuion(s.direccion)}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" class="boton-suave boton-fila"
                            data-editar-sucursal="${s.id}">Editar</button>
                    <a href="/equipos/nuevo?sucursal_id=${s.id}"
                       class="boton boton-fila">Agregar equipo</a>
                </div>
            </div>
            ${s.equipos.length ? tablaEquipos(s.equipos) : `
                <p class="px-4 pb-4 text-sm text-gray-500">Sin equipos registrados en esta sucursal.</p>`}
        </article>`).join('');

    for (const boton of contenedor.querySelectorAll('[data-editar-sucursal]')) {
        const sucursal = sucursales.find(s => String(s.id) === boton.dataset.editarSucursal);
        boton.addEventListener('click', () => abrirFormularioSucursal(sucursal));
    }
}

function tablaEquipos(equipos) {
    return `
        <div class="overflow-x-auto">
            <table class="tabla min-w-[34rem]">
                <thead>
                    <tr>
                        <th>Código</th>
                        <th>Categoría</th>
                        <th>Marca y modelo</th>
                        <th>Ubicación</th>
                        <th>Estado</th>
                    </tr>
                </thead>
                <tbody>
                    ${equipos.map(e => `
                        <tr>
                            <td><a href="/equipos/${e.id}">${badgeCodigo(e.codigo_unico)}</a></td>
                            <td class="text-sm">${oGuion(e.categoria_nombre)}</td>
                            <td>${oGuion(e.marca_modelo)}</td>
                            <td class="text-sm text-gray-500">${oGuion(e.ubicacion)}</td>
                            <td>${estadoEquipoHtml(e.estado)}</td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
}

function abrirFormularioSucursal(sucursal) {
    const formulario = $('#form-sucursal');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = sucursal ? sucursal.id : '';
    formulario.elements.nombre.value = sucursal ? sucursal.nombre : '';
    formulario.elements.direccion.value = (sucursal && sucursal.direccion) || '';
    $('#titulo-sucursal').textContent = sucursal
        ? `Editando la sucursal ${sucursal.nombre}`
        : 'Nueva sucursal';
    formulario.elements.nombre.focus();
}

async function guardarSucursal(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;
    datos.cliente_id = CLIENTE_ID;

    const respuesta = id
        ? await api('PUT', `/api/sucursales/${id}`, datos)
        : await api('POST', '/api/sucursales', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar la sucursal.'), 'error');
        return;
    }
    avisar(id ? 'Sucursal actualizada.' : 'Sucursal agregada.');
    formulario.classList.add('hidden');
    formulario.reset();
    cargarFicha();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarFicha();
    $('#btn-nueva-sucursal').addEventListener('click', () => abrirFormularioSucursal(null));
    $('#btn-cancelar-sucursal').addEventListener('click', () => {
        $('#form-sucursal').classList.add('hidden');
        $('#form-sucursal').reset();
    });
    $('#form-sucursal').addEventListener('submit', guardarSucursal);
});

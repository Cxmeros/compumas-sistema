/* Lista de clientes: buscador, alta y edición en el mismo formulario. */

let temporizadorBusqueda = null;

async function cargarClientes() {
    const busqueda = $('#buscador').value.trim();
    const verBajas = $('#ver-bajas').checked;

    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);
    if (!verBajas) parametros.set('estado', 'activo');

    const respuesta = await api('GET', '/api/clientes?' + parametros.toString());
    const cuerpo = $('#tabla-clientes');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(5, 'No se pudo cargar la lista de clientes.');
        return;
    }

    const clientes = respuesta.datos;
    if (!clientes.length) {
        cuerpo.innerHTML = filaVacia(
            5,
            busqueda ? 'Ningún cliente coincide con esa búsqueda.' : 'Todavía no hay clientes.'
        );
        return;
    }

    cuerpo.innerHTML = clientes.map(c => `
        <tr>
            <td>
                <a href="/clientes/${c.id}" class="enlace font-medium">${escapar(c.nombre)}</a>
            </td>
            <td class="cifra text-sm">${oGuion(c.telefono)}</td>
            <td class="cifra text-sm text-peltre">${oGuion(c.nit)}</td>
            <td>${c.estado === 'activo'
                    ? '<span class="estado-pagado">Activo</span>'
                    : '<span class="estado-baja">De baja</span>'}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-secundario text-xs px-3 py-1"
                        data-editar="${c.id}">Editar</button>
                ${c.estado === 'activo'
                    ? `<button type="button" class="boton-peligro text-xs px-3 py-1 ml-1"
                               data-baja="${c.id}">Dar de baja</button>`
                    : `<button type="button" class="boton-secundario text-xs px-3 py-1 ml-1"
                               data-reactivar="${c.id}">Reactivar</button>`}
            </td>
        </tr>`).join('');

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const cliente = clientes.find(c => String(c.id) === boton.dataset.editar);
        boton.addEventListener('click', () => abrirFormulario(cliente));
    }
    for (const boton of cuerpo.querySelectorAll('[data-baja]')) {
        boton.addEventListener('click', () => cambiarEstado(boton.dataset.baja, 'baja'));
    }
    for (const boton of cuerpo.querySelectorAll('[data-reactivar]')) {
        boton.addEventListener('click', () => cambiarEstado(boton.dataset.reactivar, 'reactivar'));
    }
}

function abrirFormulario(cliente) {
    const formulario = $('#form-cliente');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = cliente ? cliente.id : '';
    formulario.elements.nombre.value = cliente ? cliente.nombre : '';
    formulario.elements.telefono.value = (cliente && cliente.telefono) || '';
    formulario.elements.nit.value = (cliente && cliente.nit) || '';
    $('#titulo-form').textContent = cliente ? `Editando a ${cliente.nombre}` : 'Nuevo cliente';
    formulario.elements.nombre.focus();
}

function cerrarFormulario() {
    $('#form-cliente').classList.add('hidden');
    $('#form-cliente').reset();
}

async function guardarCliente(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;

    const respuesta = id
        ? await api('PUT', `/api/clientes/${id}`, datos)
        : await api('POST', '/api/clientes', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar el cliente.'), 'error');
        return;
    }
    avisar(id ? 'Cliente actualizado.' : 'Cliente agregado.');
    cerrarFormulario();
    cargarClientes();
}

async function cambiarEstado(clienteId, accion) {
    if (accion === 'baja' &&
        !confirm('¿Dar de baja a este cliente?\n\nNo se borra nada: sus equipos y su ' +
                 'historial se conservan, solo deja de aparecer en la lista.')) {
        return;
    }
    const respuesta = await api('POST', `/api/clientes/${clienteId}/${accion}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cambiar el estado del cliente.'), 'error');
        return;
    }
    avisar(accion === 'baja' ? 'Cliente dado de baja.' : 'Cliente reactivado.');
    cargarClientes();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarClientes();

    $('#btn-nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', cerrarFormulario);
    $('#form-cliente').addEventListener('submit', guardarCliente);
    $('#ver-bajas').addEventListener('change', cargarClientes);

    // Se espera a que deje de escribir para no pedir en cada tecla.
    $('#buscador').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(cargarClientes, 250);
    });
});

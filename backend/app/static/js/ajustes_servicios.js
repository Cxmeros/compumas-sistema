/* Tipos de servicio: el catálogo que alimenta el formulario de trabajo. */

let servicios = [];

async function cargarServicios() {
    const respuesta = await api('GET', '/api/tipos_servicio');
    const cuerpo = $('#tabla-servicios');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(4, 'No se pudieron cargar los tipos de servicio.');
        return;
    }

    servicios = respuesta.datos;
    if (!servicios.length) {
        cuerpo.innerHTML = filaVacia(4, 'Todavía no hay tipos de servicio.');
        return;
    }

    cuerpo.innerHTML = servicios.map(s => `
        <tr class="${s.es_mantenimiento ? 'riel-marca' : ''}">
            <td class="text-sm font-semibold text-gray-900">${escapar(s.nombre)}</td>
            <td>${s.es_mantenimiento
                    ? insignia('Sí, reinicia el reloj', 'azul')
                    : insignia('No', 'gris', false)}</td>
            <td class="cifra text-right font-semibold">${s.cantidad_trabajos}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${s.id}">Editar</button>
                <button type="button" class="boton-riesgo boton-fila ml-1"
                        data-borrar="${s.id}"
                        ${s.cantidad_trabajos
                            ? 'disabled title="Ya se usó en trabajos registrados"' : ''}>
                    Eliminar
                </button>
            </td>
        </tr>`).join('');

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const servicio = servicios.find(s => s.id === Number(boton.dataset.editar));
        boton.addEventListener('click', () => abrirFormulario(servicio));
    }
    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const servicio = servicios.find(s => s.id === Number(boton.dataset.borrar));
        boton.addEventListener('click', () => borrarServicio(servicio));
    }
}

function abrirFormulario(servicio) {
    const formulario = $('#form-servicio');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = servicio ? servicio.id : '';
    formulario.elements.nombre.value = servicio ? servicio.nombre : '';
    formulario.elements.es_mantenimiento.checked = servicio ? servicio.es_mantenimiento : false;
    $('#titulo-form').textContent = servicio
        ? `Editando ${servicio.nombre}`
        : 'Nuevo tipo de servicio';
    formulario.elements.nombre.focus();
}

function cerrarFormulario() {
    $('#form-servicio').classList.add('hidden');
    $('#form-servicio').reset();
}

async function guardarServicio(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;

    const respuesta = id
        ? await api('PUT', `/api/tipos_servicio/${id}`, datos)
        : await api('POST', '/api/tipos_servicio', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar el tipo de servicio.'), 'error');
        return;
    }
    avisar(id ? 'Tipo de servicio actualizado.' : 'Tipo de servicio agregado.');
    cerrarFormulario();
    cargarServicios();
}

async function borrarServicio(servicio) {
    if (!confirm(`¿Eliminar «${servicio.nombre}»?`)) return;
    const respuesta = await api('DELETE', `/api/tipos_servicio/${servicio.id}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar el tipo de servicio.'), 'error');
        return;
    }
    avisar('Tipo de servicio eliminado.');
    cargarServicios();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarServicios();
    $('#btn-nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', cerrarFormulario);
    $('#form-servicio').addEventListener('submit', guardarServicio);
});

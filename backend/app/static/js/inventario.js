/* Inventario de partes: alta, edición y baja en la misma pantalla. */

let temporizadorBusqueda = null;

async function cargarInventario() {
    const busqueda = $('#buscador').value.trim();
    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);

    const respuesta = await api('GET', '/api/inventario?' + parametros.toString());
    const cuerpo = $('#tabla-inventario');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(6, 'No se pudo cargar el inventario.');
        return;
    }

    const partes = respuesta.datos;
    if (!partes.length) {
        cuerpo.innerHTML = filaVacia(
            6,
            busqueda ? 'Ninguna parte coincide con esa búsqueda.' : 'El inventario está vacío.'
        );
        $('#total-inventario').textContent = '';
        return;
    }

    cuerpo.innerHTML = partes.map(p => `
        <tr>
            <td class="font-medium">${escapar(p.nombre)}</td>
            <td class="text-sm text-peltre">${oGuion(p.categoria)}</td>
            <td class="cifra text-right ${p.cantidad_disponible === 0 ? 'text-ambar' : ''}">
                ${p.cantidad_disponible}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(p.costo_unitario)}</td>
            <td class="cifra text-right whitespace-nowrap text-peltre">
                ${quetzales(p.cantidad_disponible * p.costo_unitario)}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-secundario text-xs px-3 py-1"
                        data-editar="${p.id}">Editar</button>
                <button type="button" class="boton-peligro text-xs px-3 py-1 ml-1"
                        data-borrar="${p.id}">Eliminar</button>
            </td>
        </tr>`).join('');

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const parte = partes.find(p => String(p.id) === boton.dataset.editar);
        boton.addEventListener('click', () => abrirFormulario(parte));
    }
    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const parte = partes.find(p => String(p.id) === boton.dataset.borrar);
        boton.addEventListener('click', () => borrarParte(parte));
    }

    const total = partes.reduce((s, p) => s + p.cantidad_disponible * p.costo_unitario, 0);
    $('#total-inventario').textContent =
        `${partes.length} parte(s) · ${quetzales(total)} en existencia`;
}

function abrirFormulario(parte) {
    const formulario = $('#form-parte');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = parte ? parte.id : '';
    formulario.elements.nombre.value = parte ? parte.nombre : '';
    formulario.elements.categoria.value = (parte && parte.categoria) || '';
    formulario.elements.cantidad_disponible.value = parte ? parte.cantidad_disponible : '';
    formulario.elements.costo_unitario.value = parte ? parte.costo_unitario : '';
    $('#titulo-form').textContent = parte ? `Editando ${parte.nombre}` : 'Nueva parte';
    formulario.elements.nombre.focus();
}

function cerrarFormulario() {
    $('#form-parte').classList.add('hidden');
    $('#form-parte').reset();
}

async function guardarParte(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;
    datos.cantidad_disponible = datos.cantidad_disponible || 0;
    datos.costo_unitario = datos.costo_unitario || 0;

    const respuesta = id
        ? await api('PUT', `/api/inventario/${id}`, datos)
        : await api('POST', '/api/inventario', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar la parte.'), 'error');
        return;
    }
    avisar(id ? 'Parte actualizada.' : 'Parte agregada al inventario.');
    cerrarFormulario();
    cargarInventario();
}

async function borrarParte(parte) {
    if (!confirm(`¿Eliminar «${parte.nombre}» del inventario?`)) return;
    const respuesta = await api('DELETE', `/api/inventario/${parte.id}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar la parte.'), 'error');
        return;
    }
    avisar('Parte eliminada del inventario.');
    cargarInventario();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarInventario();
    $('#btn-nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', cerrarFormulario);
    $('#form-parte').addEventListener('submit', guardarParte);
    $('#buscador').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(cargarInventario, 250);
    });
});

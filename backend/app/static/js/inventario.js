/* Inventario de partes: alta, edición y baja en la misma pantalla. */

let temporizadorBusqueda = null;

async function cargarInventario() {
    const busqueda = $('#buscador').value.trim();
    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);

    const respuesta = await api('GET', '/api/inventario?' + parametros.toString());
    const cuerpo = $('#tabla-inventario');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(8, 'No se pudo cargar el inventario.');
        return;
    }

    const partes = respuesta.datos;
    if (!partes.length) {
        cuerpo.innerHTML = filaVacia(
            8,
            busqueda ? 'Ninguna parte coincide con esa búsqueda.' : 'El inventario está vacío.'
        );
        $('#total-inventario').textContent = '';
        return;
    }

    const total = partes.reduce((s, p) => s + p.cantidad_disponible * p.costo_unitario, 0);

    cuerpo.innerHTML = partes.map(p => `
        <tr>
            <td class="font-medium">${escapar(p.nombre)}</td>
            <td class="text-sm text-gray-500">${oGuion(p.categoria)}</td>
            <td class="text-right whitespace-nowrap">
                ${p.esta_baja
                    ? `<span class="insignia-roja">${p.cantidad_disponible}</span>`
                    : `<span class="cifra">${p.cantidad_disponible}</span>`}
            </td>
            <td class="cifra text-right text-gray-500">
                ${p.cantidad_minima ? p.cantidad_minima : '—'}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(p.costo_unitario)}</td>
            <td class="cifra text-right whitespace-nowrap">
                ${p.precio_venta
                    ? quetzales(p.precio_venta)
                    : '<span class="insignia-ambar">Sin precio</span>'}</td>
            <td class="cifra text-right whitespace-nowrap text-gray-500">
                ${quetzales(p.cantidad_disponible * p.costo_unitario)}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${p.id}">Editar</button>
                <button type="button" class="boton-riesgo boton-fila ml-1"
                        data-borrar="${p.id}">Eliminar</button>
            </td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td colspan="6" class="text-sm text-gray-500">${partes.length} parte(s) registradas</td>
            <td class="text-right whitespace-nowrap">${quetzales(total)}</td>
            <td></td>
        </tr>`;

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const parte = partes.find(p => String(p.id) === boton.dataset.editar);
        boton.addEventListener('click', () => abrirFormulario(parte));
    }
    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const parte = partes.find(p => String(p.id) === boton.dataset.borrar);
        boton.addEventListener('click', () => borrarParte(parte));
    }
}

function abrirFormulario(parte) {
    const formulario = $('#form-parte');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = parte ? parte.id : '';
    formulario.elements.nombre.value = parte ? parte.nombre : '';
    formulario.elements.categoria.value = (parte && parte.categoria) || '';
    formulario.elements.cantidad_disponible.value = parte ? parte.cantidad_disponible : '';
    formulario.elements.cantidad_minima.value = parte ? parte.cantidad_minima : '';
    formulario.elements.costo_unitario.value = parte ? parte.costo_unitario : '';
    formulario.elements.precio_venta.value = parte ? parte.precio_venta : '';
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
    datos.cantidad_minima = datos.cantidad_minima || 0;
    datos.costo_unitario = datos.costo_unitario || 0;
    datos.precio_venta = datos.precio_venta || 0;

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

/* Alta y edición de una parte del inventario.

   El panel de la derecha muestra la ganancia por unidad mientras se escribe:
   es la pregunta que se está contestando al ponerle precio a un repuesto, y
   antes había que sacarla a mano. */

const formulario = () => $('#form-parte');

function valorNumerico(id) {
    return Number($(id).value || 0);
}

function actualizarResumen() {
    const costo = valorNumerico('#parte-costo');
    const precio = valorNumerico('#parte-precio');
    const existencia = valorNumerico('#parte-cantidad');
    const minimo = valorNumerico('#parte-minima');
    const ganancia = precio - costo;

    $('#ganancia-unidad').textContent = quetzales(ganancia);
    $('#ganancia-unidad').className =
        'cifra text-[32px] font-semibold tracking-[-.02em] mt-1.5 ' +
        (ganancia < 0 ? 'text-red-800' : 'text-green-700');

    $('#margen-unidad').textContent = precio > 0
        ? `margen ${(ganancia / precio * 100).toFixed(1)}% sobre el precio`
        : 'Falta el precio de venta';

    const filas = [
        ['Valor en existencia', quetzales(existencia * costo)],
        ['Unidades registradas', String(existencia)],
        ['Avisa al llegar a', minimo ? String(minimo) : 'no avisa'],
    ];
    $('#resumen-parte').innerHTML = filas.map(([rotulo, valor]) => `
        <div class="flex items-center justify-between gap-3 text-[13px] font-medium
                    text-gray-600">
            <span>${escapar(rotulo)}</span>
            <span class="cifra font-semibold text-gray-900">${escapar(valor)}</span>
        </div>`).join('');
}

/* Las categorías que ya se usan, para no volver a escribirlas ni terminar con
   «memoria», «Memoria» y «memorias» como tres cosas distintas. */
async function cargarCategorias(actual) {
    const respuesta = await api('GET', '/api/inventario');
    if (!respuesta.ok) return;

    const nombres = [...new Set(
        respuesta.datos.map(p => (p.categoria || '').trim()).filter(Boolean)
    )].sort();
    if (!nombres.length) {
        $('#chips-categoria').classList.add('hidden');
        return;
    }

    const pintar = () => {
        const elegida = $('#parte-categoria').value.trim().toLowerCase();
        $('#chips-categoria').innerHTML = nombres.map(n => `
            <button type="button" data-categoria="${escapar(n)}"
                    class="${n.toLowerCase() === elegida ? 'pastilla-activa' : 'pastilla'}">
                ${escapar(n)}</button>`).join('');
        for (const boton of $('#chips-categoria').querySelectorAll('[data-categoria]')) {
            boton.addEventListener('click', () => {
                $('#parte-categoria').value = boton.dataset.categoria;
                pintar();
            });
        }
    };
    pintar();
    $('#parte-categoria').addEventListener('input', pintar);
    if (actual) pintar();
}

async function cargarParte() {
    const respuesta = await api('GET', `/api/inventario/${PARTE_ID}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la parte.'), 'error');
        return;
    }
    const p = respuesta.datos;
    $('#parte-nombre').value = p.nombre;
    $('#parte-categoria').value = p.categoria || '';
    $('#parte-costo').value = p.costo_unitario;
    $('#parte-precio').value = p.precio_venta;
    $('#parte-cantidad').value = p.cantidad_disponible;
    $('#parte-minima').value = p.cantidad_minima;
    document.title = `${p.nombre} · Compumás`;
    actualizarResumen();
}

async function guardarParte(evento) {
    evento.preventDefault();
    const datos = leerFormulario(formulario());
    datos.cantidad_disponible = datos.cantidad_disponible || 0;
    datos.cantidad_minima = datos.cantidad_minima || 0;
    datos.costo_unitario = datos.costo_unitario || 0;
    datos.precio_venta = datos.precio_venta || 0;

    const boton = $('#btn-guardar');
    boton.disabled = true;
    const respuesta = PARTE_ID
        ? await api('PUT', `/api/inventario/${PARTE_ID}`, datos)
        : await api('POST', '/api/inventario', datos);
    boton.disabled = false;

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar la parte.'), 'error');
        return;
    }
    avisarDespuesDeNavegar(PARTE_ID ? 'Parte actualizada.' : 'Parte agregada al inventario.');
    window.location.href = '/inventario';
}

async function eliminarParte() {
    if (!confirm('¿Eliminar esta parte del inventario?')) return;
    const respuesta = await api('DELETE', `/api/inventario/${PARTE_ID}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar la parte.'), 'error');
        return;
    }
    avisarDespuesDeNavegar('Parte eliminada del inventario.');
    window.location.href = '/inventario';
}

document.addEventListener('DOMContentLoaded', async () => {
    // Los botones de − y + son para corregir la existencia de una en una, que
    // es como se cuenta en la bodega.
    for (const boton of document.querySelectorAll('[data-paso]')) {
        boton.addEventListener('click', () => {
            const campo = $(`#${boton.dataset.campo}`);
            const nuevo = Number(campo.value || 0) + Number(boton.dataset.paso);
            campo.value = Math.max(0, nuevo);
            actualizarResumen();
        });
    }
    for (const id of ['#parte-costo', '#parte-precio', '#parte-cantidad', '#parte-minima']) {
        $(id).addEventListener('input', actualizarResumen);
    }
    formulario().addEventListener('submit', guardarParte);
    const borrar = $('#btn-eliminar');
    if (borrar) borrar.addEventListener('click', eliminarParte);

    if (PARTE_ID) await cargarParte();
    await cargarCategorias(PARTE_ID);
    actualizarResumen();
});

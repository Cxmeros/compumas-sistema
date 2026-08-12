/* Formulario de equipo. No es un formulario fijo: los campos de abajo salen
   de la plantilla de la categoría elegida. */

let sucursalesPorCliente = {};
/* Lo ya guardado, para no perderlo al repintar los campos dinámicos. */
let especificacionesActuales = {};

async function cargarClientesYSucursales() {
    const [respClientes, respSucursales] = await Promise.all([
        api('GET', '/api/clientes?estado=activo'),
        api('GET', '/api/sucursales'),
    ]);
    if (!respClientes.ok || !respSucursales.ok) {
        avisar('No se pudieron cargar los clientes.', 'error');
        return;
    }

    sucursalesPorCliente = {};
    for (const sucursal of respSucursales.datos) {
        (sucursalesPorCliente[sucursal.cliente_id] ||= []).push(sucursal);
    }

    const select = $('#select-cliente');
    for (const cliente of respClientes.datos) {
        const opcion = document.createElement('option');
        opcion.value = cliente.id;
        opcion.textContent = cliente.nombre;
        select.appendChild(opcion);
    }
}

function pintarSucursales(clienteId, sucursalElegida) {
    const select = $('#select-sucursal');
    const sucursales = sucursalesPorCliente[clienteId] || [];
    select.innerHTML = '';
    select.disabled = !sucursales.length;

    if (!sucursales.length) {
        select.innerHTML =
            '<option value="">Este cliente no tiene sucursales todavía</option>';
        return;
    }

    select.appendChild(new Option('Elegí una sucursal…', ''));
    for (const sucursal of sucursales) {
        select.appendChild(new Option(sucursal.nombre, sucursal.id));
    }
    if (sucursalElegida) select.value = sucursalElegida;
}

async function cargarCategorias() {
    const respuesta = await api('GET', '/api/categorias_equipo');
    if (!respuesta.ok) return;
    const select = $('#select-categoria');
    for (const categoria of respuesta.datos) {
        select.appendChild(new Option(categoria.nombre, categoria.id));
    }
}

async function pintarCamposDinamicos(categoriaId) {
    const contenedor = $('#campos-dinamicos');
    contenedor.innerHTML = '';
    if (!categoriaId) return;

    const respuesta = await api('GET', `/api/categorias_equipo/${categoriaId}/plantilla`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudieron cargar los campos de la categoría.'), 'error');
        return;
    }

    const campos = respuesta.datos;
    if (!campos.length) {
        contenedor.innerHTML =
            '<p class="text-gray-500 sm:col-span-2 lg:col-span-3">Esta categoría no tiene ' +
            'campos definidos. Se puede guardar el equipo igual.</p>';
        return;
    }

    contenedor.innerHTML = campos.map(campo => `
        <div>
            <label class="campo-etiqueta" for="spec-${campo.id}">${escapar(campo.nombre_campo)}</label>
            <input type="${campo.tipo_dato === 'numero' ? 'number' : 'text'}"
                   id="spec-${campo.id}"
                   class="campo font-mono"
                   data-nombre="${escapar(campo.nombre_campo)}"
                   value="${escapar(especificacionesActuales[campo.nombre_campo] || '')}">
        </div>`).join('');
}

function leerEspecificaciones() {
    const valores = {};
    for (const entrada of document.querySelectorAll('#campos-dinamicos [data-nombre]')) {
        const valor = entrada.value.trim();
        if (valor) valores[entrada.dataset.nombre] = valor;
    }
    return valores;
}

async function cargarEquipoExistente() {
    const respuesta = await api('GET', `/api/equipos/${EQUIPO_ID}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar el equipo.'), 'error');
        return;
    }
    const equipo = respuesta.datos;
    especificacionesActuales = equipo.especificaciones || {};

    $('#badge-equipo').innerHTML = badgeCodigo(equipo.codigo_unico, true);
    $('#select-cliente').value = equipo.cliente_id || '';
    pintarSucursales(equipo.cliente_id, equipo.sucursal_id);
    $('#campo-marca').value = equipo.marca_modelo || '';
    $('#campo-ubicacion').value = equipo.ubicacion || '';
    $('#campo-intervalo').value = equipo.intervalo_mantenimiento_meses || '';
    $('#select-categoria').value = equipo.categoria_id;
    await pintarCamposDinamicos(equipo.categoria_id);
}

async function guardarEquipo(evento) {
    evento.preventDefault();
    const datos = {
        sucursal_id: $('#select-sucursal').value,
        categoria_id: $('#select-categoria').value,
        marca_modelo: $('#campo-marca').value,
        ubicacion: $('#campo-ubicacion').value,
        especificaciones: leerEspecificaciones(),
        intervalo_mantenimiento_meses: $('#campo-intervalo').value,
    };

    if (!datos.sucursal_id) {
        avisar('Falta elegir la sucursal donde está el equipo.', 'error');
        return;
    }

    const boton = $('#btn-guardar');
    boton.disabled = true;
    const respuesta = EQUIPO_ID
        ? await api('PUT', `/api/equipos/${EQUIPO_ID}`, datos)
        : await api('POST', '/api/equipos', datos);
    boton.disabled = false;

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar el equipo.'), 'error');
        return;
    }
    // El código recién generado se ve en la ficha, que es a donde va.
    avisarDespuesDeNavegar(
        EQUIPO_ID
            ? 'Equipo actualizado.'
            : `Equipo registrado con el código ${respuesta.datos.codigo_unico}.`
    );
    window.location.href = `/equipos/${respuesta.datos.id}`;
}

document.addEventListener('DOMContentLoaded', async () => {
    await Promise.all([cargarClientesYSucursales(), cargarCategorias()]);

    if (EQUIPO_ID) {
        await cargarEquipoExistente();
    } else {
        // Si se llegó desde "Agregar equipo" en la ficha de un cliente, la
        // sucursal ya viene decidida.
        const sucursalId = new URLSearchParams(window.location.search).get('sucursal_id');
        if (sucursalId) {
            for (const [clienteId, sucursales] of Object.entries(sucursalesPorCliente)) {
                if (sucursales.some(s => String(s.id) === sucursalId)) {
                    $('#select-cliente').value = clienteId;
                    pintarSucursales(clienteId, sucursalId);
                    break;
                }
            }
        }
    }

    $('#select-cliente').addEventListener('change', (e) => {
        pintarSucursales(e.target.value, null);
    });
    $('#select-categoria').addEventListener('change', (e) => {
        // Lo ya escrito se conserva si el campo existe también en la
        // categoría nueva.
        especificacionesActuales = { ...especificacionesActuales, ...leerEspecificaciones() };
        pintarCamposDinamicos(e.target.value);
    });
    $('#form-equipo').addEventListener('submit', guardarEquipo);
});

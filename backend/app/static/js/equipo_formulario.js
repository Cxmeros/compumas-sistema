/* Formulario de equipo. No es un formulario fijo: los campos de abajo salen
   de la plantilla de la categoría elegida. */

let sucursalesPorCliente = {};
let clientesPorId = {};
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

    clientesPorId = {};
    const select = $('#select-cliente');
    for (const cliente of respClientes.datos) {
        clientesPorId[cliente.id] = cliente;
        const opcion = document.createElement('option');
        opcion.value = cliente.id;
        opcion.textContent = cliente.nombre;
        select.appendChild(opcion);
    }
}

/* Casi todos los clientes son una persona con una sola direccion. Preguntar
   en que sucursal cuando solo hay una es un paso vacio, asi que el campo se
   esconde y se elige solo; aparece nada mas cuando el cliente tiene varios
   locales. */
function pintarSucursales(clienteId, sucursalElegida) {
    const select = $('#select-sucursal');
    const bloque = $('#bloque-sucursal');
    const sucursales = sucursalesPorCliente[clienteId] || [];
    const varias = sucursales.length > 1;

    select.innerHTML = '';
    select.appendChild(new Option('Seleccione una sucursal…', ''));
    for (const sucursal of sucursales) {
        select.appendChild(new Option(sucursal.nombre, sucursal.id));
    }

    // Un cliente sin ninguna sucursal solo puede venir de datos viejos: ahi
    // si hay que mostrar el campo para que se pueda agregar una.
    bloque.classList.toggle('hidden', Boolean(clienteId) && sucursales.length === 1);
    select.required = Boolean(clienteId);

    if (sucursalElegida) {
        select.value = sucursalElegida;
    } else if (sucursales.length === 1) {
        select.value = sucursales[0].id;
    }

    const ayuda = $('#ayuda-cliente');
    const cliente = clientesPorId[clienteId];
    if (varias) {
        ayuda.textContent = `Este cliente tiene ${sucursales.length} locales.`;
    } else if (cliente && cliente.direccion) {
        ayuda.textContent = `Dirección: ${cliente.direccion}`;
    } else {
        ayuda.textContent = '';
    }
}

/* Alta de cliente sin salir del formulario: al volver queda seleccionado y
   con su sucursal lista, asi que se puede seguir con el equipo. */
async function nuevoClienteRapido() {
    const cliente = await altaRapida({
        titulo: 'Registrar cliente',
        ruta: '/api/clientes',
        textoBoton: 'Guardar cliente',
        campos: [
            { nombre: 'nombre', etiqueta: 'Nombre', obligatorio: true,
              placeholder: 'Ferretería El Tornillo' },
            { nombre: 'telefono', etiqueta: 'Teléfono', placeholder: '5555-1234' },
            { nombre: 'direccion', etiqueta: 'Dirección',
              placeholder: '4a calle 5-20 zona 1' },
        ],
    });
    if (!cliente) return;

    $('#select-cliente').innerHTML = '<option value="">Seleccione un cliente…</option>';
    await cargarClientesYSucursales();
    $('#select-cliente').value = cliente.id;
    pintarSucursales(String(cliente.id), null);
    avisar(`Cliente «${cliente.nombre}» registrado.`);
}

async function nuevaSucursalRapida() {
    const clienteId = $('#select-cliente').value;
    if (!clienteId) {
        avisar('Seleccione primero el cliente al que pertenece la sucursal.', 'error');
        return;
    }
    const sucursal = await altaRapida({
        titulo: 'Agregar sucursal',
        ruta: '/api/sucursales',
        textoBoton: 'Guardar sucursal',
        datosFijos: { cliente_id: Number(clienteId) },
        campos: [
            { nombre: 'nombre', etiqueta: 'Nombre del local', obligatorio: true,
              placeholder: 'Sucursal zona 4' },
            { nombre: 'direccion', etiqueta: 'Dirección' },
        ],
    });
    if (!sucursal) return;

    (sucursalesPorCliente[clienteId] ||= []).push(sucursal);
    pintarSucursales(clienteId, sucursal.id);
    avisar(`Sucursal «${sucursal.nombre}» agregada.`);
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

    if (!$('#select-cliente').value) {
        avisar('Falta seleccionar el cliente dueño del equipo.', 'error');
        return;
    }
    if (!datos.sucursal_id) {
        avisar('Falta seleccionar la sucursal donde está el equipo.', 'error');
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
    avisarDespuesDeNavegar(
        EQUIPO_ID
            ? 'Equipo actualizado.'
            : `Equipo registrado con el código ${respuesta.datos.codigo_unico}.`
    );

    // Si se llegó desde "Registrar equipo" dentro de otro formulario, se
    // regresa ahí con el equipo nuevo ya elegido en vez de irse a su ficha.
    const volver = paginaDeRegreso();
    if (volver) {
        window.location.href = `${volver}?equipo_id=${respuesta.datos.id}`;
        return;
    }
    // El código recién generado se ve en la ficha, que es a donde va.
    window.location.href = `/equipos/${respuesta.datos.id}`;
}

/* Solo se aceptan rutas internas: nunca se manda al usuario fuera del
   sistema por lo que venga escrito en la barra de direcciones. */
function paginaDeRegreso() {
    const volver = new URLSearchParams(window.location.search).get('volver');
    return volver && /^\/[a-z/]*$/.test(volver) ? volver : null;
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

    const volver = paginaDeRegreso();
    if (volver) $('#btn-cancelar-equipo').href = volver;

    $('#select-cliente').addEventListener('change', (e) => {
        pintarSucursales(e.target.value, null);
    });
    $('#btn-nuevo-cliente').addEventListener('click', nuevoClienteRapido);
    $('#btn-nueva-sucursal').addEventListener('click', nuevaSucursalRapida);
    $('#select-categoria').addEventListener('change', (e) => {
        // Lo ya escrito se conserva si el campo existe también en la
        // categoría nueva.
        especificacionesActuales = { ...especificacionesActuales, ...leerEspecificaciones() };
        pintarCamposDinamicos(e.target.value);
    });
    $('#form-equipo').addEventListener('submit', guardarEquipo);
});

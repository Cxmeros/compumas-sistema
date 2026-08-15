/* Lista de clientes: buscador, filtros, alta y edición en el mismo
   formulario. */

let temporizadorBusqueda = null;
let filtroActivo = '';
let letraActiva = '';
let clientesCargados = [];

async function cargarClientes() {
    const busqueda = $('#buscador').value.trim();
    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);
    // Los dados de baja solo salen cuando se piden: el resto del tiempo
    // estorban la lista de todos los días.
    if (filtroActivo !== 'bajas') parametros.set('estado', 'activo');

    const respuesta = await api('GET', '/api/clientes?' + parametros.toString());
    if (!respuesta.ok) {
        $('#tabla-clientes').innerHTML = filaVacia(6, 'No se pudo cargar la lista de clientes.');
        return;
    }
    clientesCargados = respuesta.datos;
    pintarLetras();
    pintarClientes();
}

/* Los filtros de saldo y de inicial se aplican sobre lo ya traído: son
   preguntas sobre la misma lista, no otra consulta a la base. */
function clientesVisibles() {
    return clientesCargados.filter(c => {
        if (filtroActivo === 'saldo' && !(c.por_cobrar > 0)) return false;
        if (filtroActivo === 'bajas' && c.estado !== 'dado_de_baja') return false;
        if (letraActiva && iniciales(c.nombre)[0] !== letraActiva) return false;
        return true;
    });
}

function pintarLetras() {
    const presentes = new Set(clientesCargados.map(c => iniciales(c.nombre)[0]));
    const alfabeto = 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ'.split('');
    const boton = (texto, valor, activa, usable) => {
        const base = 'min-w-[30px] h-[30px] px-1.5 rounded-[7px] border-[1.5px] ' +
                     'font-mono text-xs font-semibold transition-colors';
        if (activa) return `<button type="button" data-letra="${valor}"
            class="${base} border-marca-600 bg-marca-600 text-white">${texto}</button>`;
        if (!usable) return `<span class="${base} inline-flex items-center justify-center
            border-gray-200 bg-gray-50 text-gray-400" aria-hidden="true">${texto}</span>`;
        return `<button type="button" data-letra="${valor}"
            class="${base} border-gray-200 bg-white text-gray-700
                   hover:border-marca-400">${texto}</button>`;
    };

    $('#letras').innerHTML =
        boton('Todas', '', letraActiva === '', true) +
        alfabeto.map(l => boton(l, l, letraActiva === l, presentes.has(l))).join('');

    for (const b of $('#letras').querySelectorAll('[data-letra]')) {
        b.addEventListener('click', () => {
            letraActiva = b.dataset.letra;
            pintarLetras();
            pintarClientes();
        });
    }
}

function pintarClientes() {
    const clientes = clientesVisibles();
    const cuerpo = $('#tabla-clientes');

    const equipos = clientes.reduce((s, c) => s + (c.cantidad_equipos || 0), 0);
    const saldo = clientes.reduce((s, c) => s + Number(c.por_cobrar || 0), 0);
    $('#resumen-lista').textContent =
        `${clientes.length} cliente(s) · ${equipos} equipo(s) · ${quetzales(saldo)} por cobrar`;

    if (!clientes.length) {
        cuerpo.innerHTML = filaVacia(6, $('#buscador').value.trim() || filtroActivo || letraActiva
            ? 'Ningún cliente coincide con lo que se pidió.'
            : 'Todavía no hay clientes.');
        return;
    }

    cuerpo.innerHTML = clientes.map(c => `
        <tr class="${c.por_cobrar > 0 ? 'riel-ambar' : ''}">
            <td>
                <div class="flex items-center gap-3">
                    ${avatarIniciales(c.nombre)}
                    <div class="min-w-0">
                        <a href="/clientes/${c.id}"
                           class="block text-sm font-semibold text-gray-900 truncate
                                  hover:text-marca-700">${escapar(c.nombre)}</a>
                        <p class="text-[12.5px] font-medium text-gray-500 mt-0.5 truncate">
                            ${escapar(c.direccion || 'Sin dirección anotada')}</p>
                    </div>
                </div>
            </td>
            <td class="cifra text-[13px] font-medium text-gray-700">${oGuion(c.telefono)}</td>
            <td class="cifra text-right font-semibold">${c.cantidad_equipos || 0}</td>
            <td class="text-[13.5px] font-medium text-gray-600 whitespace-nowrap">
                ${c.ultima_visita ? haceCuanto(c.ultima_visita) : '<span class="text-gray-400">nunca</span>'}</td>
            <td class="cifra text-right font-semibold ${
                c.por_cobrar > 0 ? 'text-amber-800' : 'text-gray-400'}">
                ${c.por_cobrar > 0 ? quetzales(c.por_cobrar) : '—'}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${c.id}">Editar</button>
                ${c.estado === 'activo'
                    ? `<button type="button" class="boton-riesgo boton-fila ml-1"
                               data-baja="${c.id}">Dar de baja</button>`
                    : `<button type="button" class="boton-suave boton-fila ml-1"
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
    formulario.elements.direccion.value = (cliente && cliente.direccion) || '';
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

function elegirFiltro(valor) {
    const cambiaLaConsulta = (filtroActivo === 'bajas') !== (valor === 'bajas');
    filtroActivo = valor;
    for (const boton of document.querySelectorAll('[data-filtro]')) {
        boton.className = boton.dataset.filtro === valor ? 'pastilla-activa' : 'pastilla';
    }
    if (cambiaLaConsulta) cargarClientes(); else pintarClientes();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarClientes();

    $('#btn-nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', cerrarFormulario);
    $('#form-cliente').addEventListener('submit', guardarCliente);
    for (const boton of document.querySelectorAll('[data-filtro]')) {
        boton.addEventListener('click', () => elegirFiltro(boton.dataset.filtro));
    }

    // Se espera a que deje de escribir para no pedir en cada tecla.
    $('#buscador').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(cargarClientes, 250);
    });
});

/* Ficha de cliente: sus datos, sus sucursales, y los equipos de cada una. */

async function cargarFicha() {
    // Los trabajos del cliente van en la misma carga: son los que arman las
    // cuentas de arriba (cuánto se le ha facturado y cuánto falta cobrarle),
    // que es lo primero que se busca al abrir su ficha.
    const [respEquipos, respTrabajos] = await Promise.all([
        api('GET', `/api/clientes/${CLIENTE_ID}/equipos`),
        api('GET', `/api/trabajos?cliente_id=${CLIENTE_ID}`),
    ]);
    if (!respEquipos.ok) {
        avisar(mensajeDeError(respEquipos, 'No se pudo cargar la ficha del cliente.'), 'error');
        return;
    }
    const { cliente, sucursales } = respEquipos.datos;

    document.title = `${cliente.nombre} · Compumás`;
    $('#nombre-cliente').textContent = cliente.nombre;
    $('#avatar-cliente').innerHTML =
        avatarIniciales(cliente.nombre, 'w-[52px] h-[52px] text-[17px] rounded-xl');
    $('#linea-contacto').textContent = [
        cliente.direccion, cliente.telefono, cliente.nit ? `NIT ${cliente.nit}` : null,
    ].filter(Boolean).join(' · ') || 'Sin datos de contacto anotados';
    $('#dato-estado').innerHTML = cliente.estado === 'dado_de_baja'
        ? insignia('De baja', 'gris')
        : '';

    // La primera sucursal es a la que se le agrega un equipo desde el botón de
    // arriba; con varias, el botón de cada sucursal es el que decide.
    const primera = sucursales[0];
    $('#btn-nuevo-equipo').href = primera
        ? `/equipos/nuevo?sucursal_id=${primera.id}`
        : '/equipos/nuevo';

    pintarCuentas(sucursales, respTrabajos.ok ? respTrabajos.datos : []);
    pintarSucursales(sucursales);
}

function pintarCuentas(sucursales, trabajos) {
    const equipos = sucursales.reduce((total, s) => total + s.equipos.length, 0);
    const cobrables = trabajos.filter(t => !t.es_garantia);
    const facturado = cobrables.reduce((s, t) => s + Number(t.total_cobrado || 0), 0);
    const porCobrar = cobrables
        .filter(t => t.estado_pago === 'pendiente')
        .reduce((s, t) => s + Number(t.total_cobrado || 0), 0);

    const tarjetas = [
        { rotulo: 'Equipos', valor: String(equipos), acento: 'acento-marca', tono: '' },
        { rotulo: 'Trabajos', valor: String(trabajos.length), acento: 'acento-gris', tono: '' },
        { rotulo: 'Facturado', valor: quetzales(facturado), acento: 'acento-verde',
          tono: '' },
        { rotulo: 'Por cobrar', valor: quetzales(porCobrar), acento: 'acento-ambar',
          tono: porCobrar > 0 ? 'text-amber-800' : 'text-gray-400' },
    ];
    $('#cuentas-cliente').innerHTML = tarjetas.map(t => `
        <div class="tarjeta ${t.acento} p-4">
            <p class="text-[12.5px] font-semibold text-gray-600">${escapar(t.rotulo)}</p>
            <p class="cifra-grande mt-2 text-[26px] ${t.tono}">${escapar(t.valor)}</p>
        </div>`).join('');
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
            <div class="tarjeta-titulo justify-between">
                <div class="min-w-0">
                    <h2>${escapar(s.nombre)}</h2>
                    <p class="text-[12.5px] font-medium text-gray-500 mt-0.5">
                        ${oGuion(s.direccion)}</p>
                </div>
                <div class="flex flex-wrap gap-2">
                    <button type="button" class="boton-suave boton-fila"
                            data-editar-sucursal="${s.id}">Editar</button>
                    <a href="/equipos/nuevo?sucursal_id=${s.id}"
                       class="boton boton-fila">Agregar equipo</a>
                </div>
            </div>
            ${s.equipos.length ? tablaEquipos(s.equipos) : `
                <p class="px-[18px] py-8 text-center text-sm text-gray-500">
                    Sin equipos registrados en esta sucursal.</p>`}
        </article>`).join('');

    for (const boton of contenedor.querySelectorAll('[data-editar-sucursal]')) {
        const sucursal = sucursales.find(s => String(s.id) === boton.dataset.editarSucursal);
        boton.addEventListener('click', () => abrirFormularioSucursal(sucursal));
    }
    for (const fila of contenedor.querySelectorAll('[data-abrir]')) {
        fila.addEventListener('click', () => {
            window.location.href = `/equipos/${fila.dataset.abrir}`;
        });
    }
}

function tablaEquipos(equipos) {
    return `
        <div class="overflow-x-auto">
            <table class="tabla min-w-[34rem]">
                <thead>
                    <tr>
                        <th>Código</th>
                        <th class="columna-ancha">Equipo</th>
                        <th>Ubicación</th>
                        <th>Estado</th>
                    </tr>
                </thead>
                <tbody>
                    ${equipos.map(e => `
                        <tr class="cursor-pointer" data-abrir="${e.id}">
                            <td>${badgeCodigo(e.codigo_unico)}</td>
                            <td>
                                <p class="text-sm font-semibold text-gray-900">
                                    ${escapar(e.marca_modelo || 'Sin marca anotada')}</p>
                                <p class="text-[12.5px] font-medium text-gray-500 mt-0.5">
                                    ${escapar(e.categoria_nombre || 'Sin categoría')}</p>
                            </td>
                            <td class="text-[13.5px] font-medium text-gray-600">
                                ${oGuion(e.ubicacion)}</td>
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

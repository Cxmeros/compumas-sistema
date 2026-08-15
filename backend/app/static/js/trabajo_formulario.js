/* Formulario de trabajo: el equipo, lo que se cobró, y cómo se reparte.

   La ganancia neta y la suma repartida se recalculan mientras se escribe,
   para que José Carlos vea al momento si se está repartiendo de más. */

let todosLosEquipos = [];
let personas = [];
/* El inventario tal como está ahora, para saber qué existencia hay al
   momento de agregar una parte. */
let inventario = [];
/* Las partes que lleva este trabajo: { parte_id, nombre, cantidad, costo_unitario }. */
let partesUsadas = [];

function numero(entrada) {
    const valor = parseFloat(entrada.value);
    return Number.isFinite(valor) ? valor : 0;
}

async function cargarListas() {
    const [respEquipos, respServicios, respPersonas, respInventario] = await Promise.all([
        api('GET', '/api/equipos'),
        api('GET', '/api/tipos_servicio'),
        api('GET', '/api/personas'),
        api('GET', '/api/inventario'),
    ]);
    if (!respEquipos.ok || !respServicios.ok || !respPersonas.ok || !respInventario.ok) {
        avisar('No se pudieron cargar los datos del formulario.', 'error');
        return;
    }

    inventario = respInventario.datos;
    pintarPartesDisponibles();

    todosLosEquipos = respEquipos.datos;
    pintarEquipos('');

    for (const servicio of respServicios.datos) {
        $('#select-servicio').appendChild(new Option(servicio.nombre, servicio.id));
    }

    personas = respPersonas.datos;
    $('#reparto').innerHTML = personas.map(p => `
        <div>
            <label class="campo-etiqueta" for="reparto-${p.id}">${escapar(p.nombre)}</label>
            <div class="campo-quetzales">
                <span>Q</span>
                <input id="reparto-${p.id}" type="number" step="0.01" min="0"
                       inputmode="decimal" placeholder="0.00" data-persona="${p.id}">
            </div>
        </div>`).join('');

    for (const entrada of document.querySelectorAll('[data-persona]')) {
        entrada.addEventListener('input', recalcular);
    }
}

/* De qué equipo se trata, en una línea, para confirmar antes de guardar que
   el trabajo se le está anotando al equipo correcto. */
function pintarEquipoElegido() {
    const caja = $('#equipo-elegido');
    const equipo = todosLosEquipos.find(e => String(e.id) === $('#select-equipo').value);
    if (!equipo) {
        caja.innerHTML = '';
        return;
    }
    const ubicacion = [equipo.cliente_nombre, equipo.ubicacion].filter(Boolean).join(' · ');
    caja.innerHTML = `
        <div class="flex items-center gap-3 px-3.5 py-2.5 rounded-[9px] border-[1.5px]
                    border-marca-300 bg-marca-50">
            ${badgeCodigo(equipo.codigo_unico)}
            <span class="min-w-0 flex-1">
                <span class="block text-sm font-semibold text-gray-900 truncate">
                    ${escapar(equipo.marca_modelo || 'Sin marca anotada')}</span>
                <span class="block text-[12.5px] font-medium text-gray-600 truncate">
                    ${escapar(ubicacion || 'Sin cliente')}</span>
            </span>
        </div>`;
}

function pintarEquipos(filtro, equipoElegido) {
    const select = $('#select-equipo');
    const texto = filtro.trim().toLowerCase();
    const visibles = texto
        ? todosLosEquipos.filter(e =>
              `${e.codigo_unico} ${e.marca_modelo || ''} ${e.cliente_nombre || ''}`
                  .toLowerCase()
                  .includes(texto))
        : todosLosEquipos;

    select.innerHTML = '';
    select.appendChild(new Option(
        visibles.length ? 'Seleccione un equipo…' : 'Ningún equipo coincide con esa búsqueda', ''));
    for (const equipo of visibles) {
        const partes = [equipo.codigo_unico];
        if (equipo.marca_modelo) partes.push(equipo.marca_modelo);
        if (equipo.cliente_nombre) partes.push(equipo.cliente_nombre);
        select.appendChild(new Option(partes.join('  ·  '), equipo.id));
    }
    if (equipoElegido) select.value = equipoElegido;
}

/* --- Partes del inventario ---------------------------------------------- */

function pintarPartesDisponibles() {
    const select = $('#select-parte');
    const elegida = select.value;
    select.innerHTML = '';
    select.appendChild(new Option(
        inventario.length
            ? 'Seleccione una parte…'
            : 'El inventario está vacío todavía', ''));
    for (const parte of inventario) {
        select.appendChild(new Option(
            `${parte.nombre}  ·  stock ${parte.cantidad_disponible}`, parte.id));
    }
    select.value = elegida;
}

/* Lo que las partes le costaron a Compumás. */
function costoPartes() {
    return partesUsadas.reduce((suma, p) => suma + p.costo_unitario * p.cantidad, 0);
}

/* Lo que se le cobra al cliente por ellas. */
function ventaPartes() {
    return partesUsadas.reduce((suma, p) => suma + p.precio_unitario * p.cantidad, 0);
}

function pintarPartesUsadas() {
    const caja = $('#partes-usadas');
    if (!partesUsadas.length) {
        caja.innerHTML = `<p class="text-sm font-medium text-gray-500 px-3.5 py-4
                                    border-[1.5px] border-dashed border-gray-300
                                    rounded-[9px] text-center">
            Este trabajo no lleva partes del inventario.</p>`;
        recalcular();
        return;
    }

    caja.innerHTML = `
        <div class="overflow-x-auto border-[1.5px] border-gray-200 rounded-[9px]">
            <table class="tabla min-w-[520px]">
                <thead>
                    <tr>
                        <th class="columna-ancha">Parte</th>
                        <th class="text-right">Cantidad</th>
                        <th class="text-right">Costo c/u</th>
                        <th class="text-right">Precio c/u</th>
                        <th class="text-right">Se le cobra</th>
                        <th><span class="sr-only">Quitar</span></th>
                    </tr>
                </thead>
                <tbody>
                    ${partesUsadas.map(parte => `
                        <tr>
                            <td class="text-sm font-semibold text-gray-900">
                                ${escapar(parte.nombre)}</td>
                            <td class="cifra text-right font-semibold">${parte.cantidad}</td>
                            <td class="cifra text-right text-gray-500">
                                ${quetzales(parte.costo_unitario)}</td>
                            <td class="text-right">
                                <label class="sr-only" for="precio-${parte.parte_id}">
                                    Precio de ${escapar(parte.nombre)}</label>
                                <input class="campo cifra text-right w-28 ml-auto min-h-0 h-9 py-0"
                                       id="precio-${parte.parte_id}" type="number"
                                       min="0" step="0.01" inputmode="decimal"
                                       value="${parte.precio_unitario}"
                                       data-precio="${parte.parte_id}">
                            </td>
                            <td class="cifra text-right font-semibold">
                                ${quetzales(parte.precio_unitario * parte.cantidad)}</td>
                            <td class="text-right">
                                <button type="button" class="boton-suave boton-fila"
                                        data-quitar="${parte.parte_id}">Quitar</button>
                            </td>
                        </tr>`).join('')}
                    <tr class="fila-total">
                        <td colspan="2">Repuestos</td>
                        <td class="cifra text-right">${quetzales(costoPartes())}</td>
                        <td></td>
                        <td class="cifra text-right">${quetzales(ventaPartes())}</td>
                        <td></td>
                    </tr>
                </tbody>
            </table>
        </div>
        <p class="campo-ayuda">
            El precio sale del inventario. Si a este cliente se le hizo otro precio,
            cámbielo aquí: solo afecta a este trabajo.
        </p>`;

    for (const boton of caja.querySelectorAll('[data-quitar]')) {
        boton.addEventListener('click', () => quitarParte(Number(boton.dataset.quitar)));
    }
    // El precio se escribe sin volver a dibujar la tabla, para no perder el
    // cursor a media cifra; solo se actualizan los totales.
    for (const entrada of caja.querySelectorAll('[data-precio]')) {
        entrada.addEventListener('input', () => {
            const parte = partesUsadas.find(
                p => p.parte_id === Number(entrada.dataset.precio));
            parte.precio_unitario = numero(entrada);
            entrada.closest('tr').querySelector('td:nth-child(5)').textContent =
                quetzales(parte.precio_unitario * parte.cantidad);
            caja.querySelector('.fila-total td:nth-child(5)').textContent =
                quetzales(ventaPartes());
            recalcular();
        });
    }
    recalcular();
}

function agregarParte() {
    const parteId = Number($('#select-parte').value);
    if (!parteId) {
        avisar('Elija primero qué parte se usó.', 'error');
        return;
    }
    const cantidad = Math.trunc(numero($('#campo-cantidad-parte')));
    if (cantidad < 1) {
        avisar('La cantidad de la parte tiene que ser de al menos una unidad.', 'error');
        return;
    }

    const parte = inventario.find(p => p.id === parteId);
    const yaEsta = partesUsadas.find(p => p.parte_id === parteId);
    // La misma parte dos veces es una sola línea con más unidades: así lo
    // pide el backend y así se lee mejor.
    if (yaEsta) {
        yaEsta.cantidad += cantidad;
    } else {
        partesUsadas.push({
            parte_id: parteId,
            nombre: parte.nombre,
            cantidad,
            costo_unitario: parte.costo_unitario,
            precio_unitario: parte.precio_venta,
        });
        if (!parte.precio_venta) {
            avisar(`${parte.nombre} no tiene precio de venta en el inventario. ` +
                   'Escríbalo en la columna «Precio c/u» o se le va gratis al cliente.',
                   'aviso');
        }
    }

    $('#select-parte').value = '';
    $('#campo-cantidad-parte').value = 1;
    limpiarFaltantes();
    pintarPartesUsadas();
}

function quitarParte(parteId) {
    partesUsadas = partesUsadas.filter(p => p.parte_id !== parteId);
    limpiarFaltantes();
    pintarPartesUsadas();
}

/* --- Cuando el inventario no alcanza ------------------------------------ */

function limpiarFaltantes() {
    $('#faltantes').innerHTML = '';
}

/* El trabajo no se guarda si no hay existencia. Para no dejar a José Carlos
   atorado cuando lo que está mal es el inventario y no el trabajo, el aviso
   trae de una vez con qué corregirlo. */
function mostrarFaltantes(faltantes) {
    $('#faltantes').innerHTML = `
        <div class="mt-4 rounded-[9px] border-[1.5px] border-red-300 bg-red-50 p-4">
            <p class="text-sm font-semibold text-red-800">
                No hay existencia suficiente para guardar el trabajo.</p>
            <ul class="mt-2 text-sm font-medium text-red-800 list-disc list-inside">
                ${faltantes.map(f => `<li>${escapar(f.nombre)}: quedan
                    ${f.disponible} y hacen falta ${f.necesita}</li>`).join('')}
            </ul>
            <button type="button" class="boton-suave boton-fila mt-3" id="btn-corregir">
                Corregir existencia
            </button>
        </div>`;
    $('#btn-corregir').addEventListener('click', () => corregirExistencia(faltantes));
}

/* Pregunta cuántas unidades hay de verdad en la bodega, lo guarda en el
   inventario, y reintenta el guardado. */
async function corregirExistencia(faltantes) {
    const ventana = document.createElement('dialog');
    ventana.className = 'ventana';
    ventana.innerHTML = `
        <form method="dialog">
            <div class="ventana-encabezado">
                <h2 class="font-semibold text-gray-900">Corregir existencia</h2>
                <button type="button" class="boton-icono" data-cerrar
                        aria-label="Cerrar">✕</button>
            </div>
            <div class="ventana-cuerpo">
                <p class="text-sm text-gray-600">
                    Escriba cuántas unidades hay de verdad en la bodega. Se corrige
                    el inventario y se vuelve a guardar el trabajo.
                </p>
                ${faltantes.map((f, i) => `
                    <div>
                        <label class="campo-etiqueta" for="existencia-${i}">
                            ${escapar(f.nombre)}</label>
                        <input class="campo cifra" id="existencia-${i}" type="number"
                               min="0" step="1" inputmode="numeric"
                               value="${f.necesita}" data-parte="${f.parte_id}">
                        <p class="campo-ayuda">El sistema tiene anotadas
                            ${f.disponible}.</p>
                    </div>`).join('')}
            </div>
            <div class="ventana-pie">
                <button type="button" class="boton-suave" data-cerrar>Cancelar</button>
                <button type="submit" class="boton" data-guardar>
                    Guardar existencia</button>
            </div>
        </form>`;
    document.body.appendChild(ventana);

    let cerrada = false;
    const cerrar = () => {
        if (cerrada) return;
        cerrada = true;
        ventana.close();
        ventana.remove();
    };
    for (const boton of ventana.querySelectorAll('[data-cerrar]')) {
        boton.addEventListener('click', cerrar);
    }
    ventana.addEventListener('cancel', (evento) => {
        evento.preventDefault();
        cerrar();
    });

    ventana.querySelector('form').addEventListener('submit', async (evento) => {
        evento.preventDefault();
        const boton = ventana.querySelector('[data-guardar]');
        boton.disabled = true;

        for (const entrada of ventana.querySelectorAll('[data-parte]')) {
            const respuesta = await api('PUT', `/api/inventario/${entrada.dataset.parte}`,
                                        { cantidad_disponible: entrada.value || 0 });
            if (!respuesta.ok) {
                avisar(mensajeDeError(respuesta, 'No se pudo corregir la existencia.'),
                       'error');
                boton.disabled = false;
                return;
            }
        }
        cerrar();

        const listado = await api('GET', '/api/inventario');
        if (listado.ok) {
            inventario = listado.datos;
            pintarPartesDisponibles();
        }
        limpiarFaltantes();
        avisar('Existencia corregida.');
        guardarTrabajo();
    });

    ventana.showModal();
    const primero = ventana.querySelector('input');
    if (primero) primero.focus();
}

/* Una línea del desglose del panel. `signo` marca lo que resta. */
function lineaDesglose(rotulo, monto, signo = '', destacada = false) {
    const apagada = monto === 0 && !destacada;
    return `
        <div class="flex items-center justify-between gap-3 text-[13px] ${
            destacada
                ? 'pt-2.5 border-t-[1.5px] border-gray-200 font-semibold text-gray-900'
                : `font-medium ${apagada ? 'text-gray-400' : 'text-gray-700'}`}">
            <span>${escapar(rotulo)}</span>
            <span class="cifra font-semibold">${signo}${quetzales(monto)}</span>
        </div>`;
}

function recalcular() {
    const servicio = numero($('#campo-precio'));
    const repuestos = ventaPartes();
    const cobrado = servicio + repuestos;

    const terceros = numero($('#campo-terceros'));
    const sueltos = numero($('#campo-materiales'));
    const costoDePartes = costoPartes();
    const ganancia = cobrado - terceros - sueltos - costoDePartes;

    const gananciaTexto = $('#ganancia-neta');
    gananciaTexto.textContent = quetzales(ganancia);
    gananciaTexto.className =
        'cifra text-[32px] font-semibold tracking-[-.02em] mt-1.5 ' +
        (ganancia < 0 ? 'text-red-800' : 'text-green-700');

    // La resta completa, en el orden en que se piensa: lo que entra arriba,
    // lo que sale abajo. La venta de repuestos solo aparece si hubo.
    $('#desglose-cobro').innerHTML =
        lineaDesglose('Precio del servicio', servicio) +
        (repuestos ? lineaDesglose('Venta de repuestos', repuestos) : '') +
        (repuestos ? lineaDesglose('Se le cobra al cliente', cobrado, '', true) : '') +
        lineaDesglose('Partes del inventario', costoDePartes, '− ') +
        lineaDesglose('Otros materiales', sueltos, '− ') +
        lineaDesglose('Costo de terceros', terceros, '− ');

    let repartido = 0;
    for (const entrada of document.querySelectorAll('[data-persona]')) {
        repartido += numero(entrada);
    }

    const resumen = $('#resumen-reparto');
    if (!repartido) {
        resumen.textContent = '';
        resumen.className = 'text-sm';
        return;
    }
    // Se avisa, nunca se bloquea: la decisión es de José Carlos.
    const excede = repartido > cobrado || repartido > ganancia;
    resumen.textContent =
        `Repartido ${quetzales(repartido)} de ${quetzales(ganancia)} de ganancia` +
        (excede ? ' — es más de lo que quedó' : '');
    resumen.className = 'text-sm font-semibold ' +
        (excede ? 'text-red-800' : 'text-gray-500');
}

/* Un tipo de servicio son dos datos, así que se da de alta aquí mismo. Si
   además reinicia el conteo del mantenimiento, eso se marca en Ajustes: es
   una decisión que conviene tomar viendo todo el catálogo junto. */
async function nuevoServicioRapido() {
    const servicio = await altaRapida({
        titulo: 'Nuevo tipo de servicio',
        ruta: '/api/tipos_servicio',
        textoBoton: 'Guardar servicio',
        campos: [
            { nombre: 'nombre', etiqueta: 'Nombre del servicio', obligatorio: true,
              placeholder: 'Cambio de pantalla',
              ayuda: 'Si este servicio reinicia el conteo del mantenimiento ' +
                     'programado, márquelo después en Ajustes › Tipos de servicio.' },
        ],
    });
    if (!servicio) return;

    $('#select-servicio').appendChild(new Option(servicio.nombre, servicio.id));
    $('#select-servicio').value = servicio.id;
    avisar(`Tipo de servicio «${servicio.nombre}» agregado.`);
}

/* El equipo no cabe en una ventana: lleva los campos de su categoría, y su
   cliente puede ser nuevo también. En vez de encimar ventanas, se guarda lo
   que ya se llevaba escrito, se va al formulario de equipo, y al guardarlo
   se regresa aquí con el equipo nuevo ya elegido. */
const BORRADOR = 'compumas:borrador-trabajo';

function irARegistrarEquipo() {
    const borrador = {
        tipo_servicio_id: $('#select-servicio').value,
        fecha: $('#campo-fecha').value,
        descripcion: $('#campo-descripcion').value,
        precio_cobrado: $('#campo-precio').value,
        costo_materiales: $('#campo-materiales').value,
        costo_terceros: $('#campo-terceros').value,
        tercero_nombre: $('#campo-tercero-nombre').value,
        pagado: $('#campo-pagado').checked,
        garantia: $('#campo-garantia').checked,
        partes: partesUsadas,
        reparto: {},
    };
    for (const entrada of document.querySelectorAll('[data-persona]')) {
        if (entrada.value) borrador.reparto[entrada.dataset.persona] = entrada.value;
    }
    sessionStorage.setItem(BORRADOR, JSON.stringify(borrador));
    window.location.href = '/equipos/nuevo?volver=/trabajos/nuevo';
}

function recuperarBorrador() {
    const guardado = sessionStorage.getItem(BORRADOR);
    sessionStorage.removeItem(BORRADOR);
    if (!guardado) return;

    const borrador = JSON.parse(guardado);
    $('#select-servicio').value = borrador.tipo_servicio_id || '';
    $('#campo-fecha').value = borrador.fecha || hoyISO();
    $('#campo-descripcion').value = borrador.descripcion || '';
    $('#campo-precio').value = borrador.precio_cobrado || '';
    $('#campo-materiales').value = borrador.costo_materiales || '';
    $('#campo-terceros').value = borrador.costo_terceros || '';
    $('#campo-tercero-nombre').value = borrador.tercero_nombre || '';
    $('#campo-pagado').checked = Boolean(borrador.pagado);
    $('#campo-garantia').checked = Boolean(borrador.garantia);
    partesUsadas = borrador.partes || [];
    pintarPartesUsadas();
    for (const [personaId, monto] of Object.entries(borrador.reparto || {})) {
        const entrada = document.querySelector(`[data-persona="${personaId}"]`);
        if (entrada) entrada.value = monto;
    }
    alternarNotaGarantia();
}

async function cargarTrabajoExistente() {
    const respuesta = await api('GET', `/api/trabajos/${TRABAJO_ID}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar el trabajo.'), 'error');
        return;
    }
    const trabajo = respuesta.datos;

    $('#select-equipo').value = trabajo.equipo_id;
    $('#select-servicio').value = trabajo.tipo_servicio_id;
    $('#campo-fecha').value = trabajo.fecha || hoyISO();
    $('#campo-descripcion').value = trabajo.descripcion || '';
    $('#campo-precio').value = trabajo.precio_cobrado || '';
    $('#campo-materiales').value = trabajo.costo_materiales || '';
    $('#campo-terceros').value = trabajo.costo_terceros || '';
    $('#campo-tercero-nombre').value = trabajo.tercero_nombre || '';
    $('#campo-pagado').checked = trabajo.estado_pago === 'pagado';
    $('#campo-garantia').checked = trabajo.es_garantia;

    if (trabajo.editado_despues_de_pago) {
        $('#marca-editado').innerHTML = `
            <div class="flex items-center gap-3">
                <span class="insignia-roja">Editado después de cobrado</span>
                <button type="button" class="boton-suave boton-fila"
                        id="btn-revisado">Ya lo revisé</button>
            </div>`;
        $('#btn-revisado').addEventListener('click', quitarMarca);
    }

    for (const linea of trabajo.distribucion || []) {
        const entrada = document.querySelector(`[data-persona="${linea.persona_id}"]`);
        if (entrada) entrada.value = linea.monto;
    }

    // Con el costo y el precio que tenían el día que se usaron, no los de hoy.
    partesUsadas = (trabajo.partes || []).map(p => ({
        parte_id: p.parte_id,
        nombre: p.parte_nombre,
        cantidad: p.cantidad,
        costo_unitario: p.costo_unitario,
        precio_unitario: p.precio_unitario,
    }));
    pintarPartesUsadas();

    pintarEquipoElegido();
    alternarNotaGarantia();
    recalcular();
}

function alternarNotaGarantia() {
    $('#nota-garantia').classList.toggle('hidden', !$('#campo-garantia').checked);
    // Un trabajo de garantía no se cobra: la casilla de cobro sale del paso.
    const pagado = $('#campo-pagado');
    pagado.disabled = $('#campo-garantia').checked;
    if (pagado.disabled) pagado.checked = false;
}

/* Se llama desde el submit del formulario y también al reintentar después de
   corregir la existencia, que no trae evento. */
async function guardarTrabajo(evento) {
    if (evento) evento.preventDefault();

    if (!$('#select-equipo').value) {
        avisar('Falta elegir a qué equipo se le hizo el trabajo.', 'error');
        return;
    }

    const distribucion = [];
    for (const entrada of document.querySelectorAll('[data-persona]')) {
        const monto = numero(entrada);
        if (monto > 0) {
            distribucion.push({ persona_id: Number(entrada.dataset.persona), monto });
        }
    }

    const datos = {
        equipo_id: $('#select-equipo').value,
        tipo_servicio_id: $('#select-servicio').value,
        fecha: $('#campo-fecha').value || hoyISO(),
        descripcion: $('#campo-descripcion').value,
        precio_cobrado: $('#campo-precio').value || 0,
        costo_materiales: $('#campo-materiales').value || 0,
        costo_terceros: $('#campo-terceros').value || 0,
        tercero_nombre: $('#campo-tercero-nombre').value,
        estado_pago: $('#campo-pagado').checked ? 'pagado' : 'pendiente',
        es_garantia: $('#campo-garantia').checked,
        distribucion,
        partes: partesUsadas.map(p => ({
            parte_id: p.parte_id,
            cantidad: p.cantidad,
            precio_unitario: p.precio_unitario,
        })),
    };

    const boton = $('#btn-guardar');
    boton.disabled = true;
    const respuesta = TRABAJO_ID
        ? await api('PUT', `/api/trabajos/${TRABAJO_ID}`, datos)
        : await api('POST', '/api/trabajos', datos);
    boton.disabled = false;

    // El inventario no alcanzó: no se guardó nada y hay que resolverlo antes
    // de seguir.
    if (respuesta.estado === 409 && respuesta.datos && respuesta.datos.faltantes) {
        mostrarFaltantes(respuesta.datos.faltantes);
        avisar(respuesta.datos.error, 'error');
        return;
    }

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar el trabajo.'), 'error');
        return;
    }

    // El trabajo sí se guardó; los avisos son advertencias, no errores. Se
    // encolan para que se vean ya en la lista, después de la redirección.
    avisarDespuesDeNavegar(TRABAJO_ID ? 'Trabajo actualizado.' : 'Trabajo registrado.');
    for (const aviso of respuesta.datos.avisos || []) {
        avisarDespuesDeNavegar(aviso, 'aviso');
    }
    window.location.href = '/trabajos';
}

async function quitarMarca() {
    const respuesta = await api('POST', `/api/trabajos/${TRABAJO_ID}/revisado`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo quitar la marca.'), 'error');
        return;
    }
    $('#marca-editado').innerHTML = '';
    avisar('Marca quitada. El trabajo ya no aparece como pendiente de revisar.');
}


async function eliminarTrabajo() {
    if (!confirm('¿Eliminar este trabajo?\n\nEsto sí borra el registro por completo ' +
                 'y no se puede deshacer.')) {
        return;
    }
    const respuesta = await api('DELETE', `/api/trabajos/${TRABAJO_ID}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar el trabajo.'), 'error');
        return;
    }
    window.location.href = '/trabajos';
}

document.addEventListener('DOMContentLoaded', async () => {
    await cargarListas();

    pintarPartesUsadas();

    if (TRABAJO_ID) {
        await cargarTrabajoExistente();
    } else {
        $('#campo-fecha').value = hoyISO();
        // Lo que se estaba escribiendo antes de salir a registrar el equipo.
        recuperarBorrador();
        // Si se llegó desde la ficha de un equipo, o de vuelta de registrar
        // uno, ya viene elegido.
        const equipoId = new URLSearchParams(window.location.search).get('equipo_id');
        if (equipoId) $('#select-equipo').value = equipoId;
        pintarEquipoElegido();
        recalcular();
    }

    $('#filtro-equipo').addEventListener('input', (e) => {
        pintarEquipos(e.target.value, $('#select-equipo').value);
        pintarEquipoElegido();
    });
    $('#select-equipo').addEventListener('change', pintarEquipoElegido);
    for (const id of ['#campo-precio', '#campo-terceros', '#campo-materiales']) {
        $(id).addEventListener('input', recalcular);
    }
    $('#campo-garantia').addEventListener('change', alternarNotaGarantia);
    $('#btn-agregar-parte').addEventListener('click', agregarParte);
    // Enter en la cantidad agrega la parte; sin esto enviaría el formulario
    // entero con la parte todavía sin agregar.
    $('#campo-cantidad-parte').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            agregarParte();
        }
    });
    $('#btn-nuevo-servicio').addEventListener('click', nuevoServicioRapido);
    $('#btn-nuevo-equipo').addEventListener('click', irARegistrarEquipo);
    $('#form-trabajo').addEventListener('submit', guardarTrabajo);

    const botonEliminar = $('#btn-eliminar');
    if (botonEliminar) botonEliminar.addEventListener('click', eliminarTrabajo);
});

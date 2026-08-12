/* Formulario de trabajo: el equipo, lo que se cobró, y cómo se reparte.

   La ganancia neta y la suma repartida se recalculan mientras se escribe,
   para que José Carlos vea al momento si se está repartiendo de más. */

let todosLosEquipos = [];
let personas = [];

function numero(entrada) {
    const valor = parseFloat(entrada.value);
    return Number.isFinite(valor) ? valor : 0;
}

async function cargarListas() {
    const [respEquipos, respServicios, respPersonas] = await Promise.all([
        api('GET', '/api/equipos'),
        api('GET', '/api/tipos_servicio'),
        api('GET', '/api/personas'),
    ]);
    if (!respEquipos.ok || !respServicios.ok || !respPersonas.ok) {
        avisar('No se pudieron cargar los datos del formulario.', 'error');
        return;
    }

    todosLosEquipos = respEquipos.datos;
    pintarEquipos('');

    for (const servicio of respServicios.datos) {
        $('#select-servicio').appendChild(new Option(servicio.nombre, servicio.id));
    }

    personas = respPersonas.datos;
    $('#reparto').innerHTML = personas.map(p => `
        <div>
            <label class="campo-etiqueta" for="reparto-${p.id}">${escapar(p.nombre)}</label>
            <input class="campo cifra" id="reparto-${p.id}" type="number" step="0.01" min="0"
                   inputmode="decimal" placeholder="0.00" data-persona="${p.id}">
        </div>`).join('');

    for (const entrada of document.querySelectorAll('[data-persona]')) {
        entrada.addEventListener('input', recalcular);
    }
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

function recalcular() {
    const precio = numero($('#campo-precio'));
    const terceros = numero($('#campo-terceros'));
    const materiales = numero($('#campo-materiales'));
    const ganancia = precio - terceros - materiales;

    const gananciaTexto = $('#ganancia-neta');
    gananciaTexto.textContent = quetzales(ganancia);
    gananciaTexto.classList.toggle('text-red-600', ganancia < 0);

    let repartido = 0;
    for (const entrada of document.querySelectorAll('[data-persona]')) {
        repartido += numero(entrada);
    }

    const resumen = $('#resumen-reparto');
    if (!repartido) {
        resumen.textContent = '';
        resumen.className = 'cifra text-sm';
        return;
    }
    // Se avisa, nunca se bloquea: la decisión es de José Carlos.
    const excede = repartido > precio || repartido > ganancia;
    resumen.textContent =
        `Repartido ${quetzales(repartido)} de ${quetzales(ganancia)} de ganancia` +
        (excede ? ' — es más de lo que quedó' : '');
    resumen.className = 'cifra text-sm ' + (excede ? 'text-red-600' : 'text-gray-500');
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

async function guardarTrabajo(evento) {
    evento.preventDefault();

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
    };

    const boton = $('#btn-guardar');
    boton.disabled = true;
    const respuesta = TRABAJO_ID
        ? await api('PUT', `/api/trabajos/${TRABAJO_ID}`, datos)
        : await api('POST', '/api/trabajos', datos);
    boton.disabled = false;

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
        recalcular();
    }

    $('#filtro-equipo').addEventListener('input', (e) => {
        pintarEquipos(e.target.value, $('#select-equipo').value);
    });
    for (const id of ['#campo-precio', '#campo-terceros', '#campo-materiales']) {
        $(id).addEventListener('input', recalcular);
    }
    $('#campo-garantia').addEventListener('change', alternarNotaGarantia);
    $('#btn-nuevo-servicio').addEventListener('click', nuevoServicioRapido);
    $('#btn-nuevo-equipo').addEventListener('click', irARegistrarEquipo);
    $('#form-trabajo').addEventListener('submit', guardarTrabajo);

    const botonEliminar = $('#btn-eliminar');
    if (botonEliminar) botonEliminar.addEventListener('click', eliminarTrabajo);
});

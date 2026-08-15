/* Pantalla de inicio: las cifras del mes, lo que hay que atender, y el
   movimiento reciente del taller. */

async function cargarDashboard() {
    const respuesta = await api('GET', '/api/dashboard');
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar la pantalla de inicio.'), 'error');
        return;
    }
    const datos = respuesta.datos;

    pintarCifras(datos);
    pintarResumenDelDia(datos);
    pintarMantenimientos(datos.mantenimientos);
    pintarInventarioBajo(datos.inventario_bajo);
    pintarEditados(datos.trabajos_editados);
    pintarPendientes(datos.trabajos_pendientes, datos.total_por_cobrar);
    pintarUltimos(datos.ultimos_trabajos);
}

/* El pie de cada tarjeta dice por qué esa cifra importa hoy. Cuando no hay
   nada que decir se queda vacío, no se rellena con una frase de adorno. */
function pintarCifras(d) {
    $('#dato-por-cobrar').textContent = quetzales(d.total_por_cobrar);
    $('#dato-ganancia').textContent = quetzales(d.mes.ganancia_neta);
    $('#dato-trabajos').textContent = d.mes.cantidad_trabajos;
    $('#dato-equipos').textContent = d.resumen.equipos_activos;

    const cobrables = d.trabajos_pendientes.filter(t => !t.es_garantia);
    const masViejo = cobrables.reduce(
        (peor, t) => Math.max(peor, diasDesde(t.fecha) || 0), 0);
    pie('#pie-por-cobrar',
        cobrables.length
            ? `${cobrables.length} trabajo(s) · el más viejo ${masViejo} días`
            : 'Todo cobrado',
        cobrables.length ? 'text-amber-800' : 'text-green-700');

    // Contra el mes pasado: una ganancia suelta no dice si se va mejor o peor.
    const antes = d.mes_anterior ? d.mes_anterior.ganancia_neta : 0;
    const ahora = d.mes.ganancia_neta;
    let textoGanancia = 'El mes pasado no hubo ganancia registrada';
    let tonoGanancia = 'text-gray-600';
    if (antes > 0) {
        const cambio = Math.round(((ahora - antes) / antes) * 100);
        textoGanancia = `${cambio >= 0 ? '+' : ''}${cambio}% contra el mes pasado`;
        tonoGanancia = cambio >= 0 ? 'text-green-700' : 'text-red-800';
    }
    pie('#pie-ganancia', textoGanancia, tonoGanancia);

    const enGarantia = d.mes.cantidad_garantias;
    pie('#pie-trabajos',
        enGarantia ? `${enGarantia} en garantía, no suman al ingreso` : 'Ninguno en garantía',
        'text-gray-600');

    const porAtender = d.mantenimientos.filter(m => m.estado === 'vencido').length;
    pie('#pie-equipos',
        porAtender ? `${porAtender} con mantenimiento vencido` : 'Ninguno vencido',
        porAtender ? 'text-red-800' : 'text-gray-600');
}

function pie(id, texto, tono) {
    const caja = $(id);
    caja.textContent = texto;
    caja.className = 'mt-2.5 pt-2.5 border-t-[1.5px] border-gray-200 text-xs ' +
                     `font-semibold ${tono}`;
}

function pintarResumenDelDia(d) {
    const partes = [];
    const pendientes = d.trabajos_pendientes.filter(t => !t.es_garantia).length;
    if (pendientes) partes.push(`${pendientes} trabajo(s) por entregar`);
    if (d.inventario_bajo.length) {
        partes.push(`${d.inventario_bajo.length} parte(s) por debajo del mínimo`);
    }
    if (d.mantenimientos.length) {
        partes.push(`${d.mantenimientos.length} equipo(s) esperando mantenimiento`);
    }
    $('#resumen-dia').textContent = partes.length
        ? partes.join(' · ')
        : 'Nada pendiente por hoy.';
}

/* Una lista de aviso vacía que aparece todos los días enseña a ignorar la
   zona, así que cuando no hay nada se dice y ya. */
const FILA_LISTA = 'flex items-center justify-between gap-3 px-[18px] py-3 ' +
                   'border-b border-gray-100 last:border-b-0';

function sinNada(mensaje) {
    return `<p class="px-[18px] py-8 text-center text-sm text-gray-500">
                ${escapar(mensaje)}</p>`;
}

function pintarMantenimientos(equipos) {
    if (!equipos.length) {
        $('#lista-mantenimientos').innerHTML = sinNada('Ningún equipo espera mantenimiento.');
        return;
    }
    $('#lista-mantenimientos').innerHTML = equipos.map(e => `
        <div class="${FILA_LISTA}">
            <div class="min-w-0">
                <p class="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <a href="/equipos/${e.id}">${badgeCodigo(e.codigo_unico)}</a>
                    <span class="truncate">${escapar(e.marca_modelo || 'Sin marca anotada')}</span>
                </p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-1 truncate">
                    ${escapar(e.cliente_nombre || 'Sin cliente')}</p>
            </div>
            ${mantenimientoHtml(e)}
        </div>`).join('');
}

function pintarInventarioBajo(partes) {
    if (!partes.length) {
        $('#lista-inventario').innerHTML = sinNada('Ninguna parte está por debajo del mínimo.');
        return;
    }
    $('#lista-inventario').innerHTML = partes.map(p => `
        <div class="${FILA_LISTA}">
            <div class="min-w-0">
                <p class="text-sm font-semibold text-gray-900 truncate">
                    ${escapar(p.nombre)}</p>
                <p class="text-xs font-medium text-gray-500 mt-1">
                    mínimo ${p.cantidad_minima}</p>
            </div>
            ${p.cantidad_disponible === 0
                ? insignia('0 · se acabó', 'roja')
                : insignia(`${p.cantidad_disponible} en existencia`, 'ambar')}
        </div>`).join('');
}

function pintarEditados(trabajos) {
    $('#bloque-editados').classList.toggle('hidden', !trabajos.length);
    if (!trabajos.length) return;

    $('#conteo-editados').textContent = `${trabajos.length} por revisar`;
    $('#lista-editados').innerHTML = trabajos.map(t => `
        <div class="${FILA_LISTA}">
            <div class="min-w-0">
                <p class="flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a>
                    <span class="truncate">${escapar(t.tipo_servicio_nombre || '')}</span>
                </p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-1">
                    ${fechaLegible(t.fecha)} · ${quetzales(t.total_cobrado)}</p>
            </div>
            <a href="/trabajos/${t.id}/editar" class="boton-suave boton-fila">Revisar</a>
        </div>`).join('');
}

/* Cuánto lleva esperando un trabajo sin entregar. El color sube de tono con
   los días: a la semana ya es un problema. */
function esperaHtml(fecha) {
    const dias = diasDesde(fecha);
    if (dias === null) return '<span class="text-gray-400">—</span>';
    const tono = dias > 7 ? 'text-red-800' : (dias > 2 ? 'text-amber-800' : 'text-gray-600');
    const fondo = dias > 7 ? 'bg-red-600' : (dias > 2 ? 'bg-amber-700' : 'bg-gray-400');
    const texto = dias <= 0 ? 'hoy' : (dias === 1 ? '1 día' : `${dias} días`);
    return `<span class="inline-flex items-center gap-2 whitespace-nowrap text-[13px]
                         font-semibold ${tono}">
                <span class="w-[7px] h-[7px] rounded-full flex-none ${fondo}"></span>
                ${texto}</span>`;
}

/* Cliente arriba y servicio abajo, en la misma celda: es como se lee de un
   vistazo —de quién es y qué se le hizo— sin dos columnas separadas. */
function clienteYServicio(t) {
    return `<div class="min-w-0">
                <p class="text-sm font-semibold text-gray-900 truncate">
                    ${escapar(t.cliente_nombre || 'Sin cliente')}</p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-0.5 truncate">
                    ${escapar(t.tipo_servicio_nombre || 'Sin servicio anotado')}</p>
            </div>`;
}

function pintarPendientes(trabajos, total) {
    const cuerpo = $('#tabla-pendientes');
    const conteo = $('#conteo-pendientes');
    conteo.classList.toggle('hidden', !trabajos.length);
    conteo.textContent = trabajos.length;

    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(5, 'No hay trabajos pendientes de entrega.');
        return;
    }

    cuerpo.innerHTML = trabajos.map(t => {
        const dias = diasDesde(t.fecha) || 0;
        const riel = dias > 7 ? 'riel-rojo' : (dias > 2 ? 'riel-ambar' : '');
        return `
        <tr class="${riel}">
            <td>${esperaHtml(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${clienteYServicio(t)}</td>
            <td class="cifra text-right font-semibold text-gray-900">
                ${quetzales(t.total_cobrado)}</td>
            <td class="text-right">
                ${t.es_garantia
                    ? insignia('En garantía', 'gris')
                    : `<button type="button" class="boton-suave boton-fila"
                               data-pagar="${t.id}">Marcar cobrado</button>`}
            </td>
        </tr>`;
    }).join('') + `
        <tr class="fila-total">
            <td colspan="3">Total por cobrar</td>
            <td class="cifra text-right">${quetzales(total)}</td>
            <td></td>
        </tr>`;

    for (const boton of cuerpo.querySelectorAll('[data-pagar]')) {
        boton.addEventListener('click', () => marcarCobrado(boton.dataset.pagar));
    }
}

function pintarUltimos(trabajos) {
    const cuerpo = $('#tabla-ultimos');
    if (!trabajos.length) {
        cuerpo.innerHTML = filaVacia(6, 'Todavía no hay trabajos registrados.');
        return;
    }
    cuerpo.innerHTML = trabajos.map(t => `
        <tr>
            <td class="cifra text-[13px] font-medium text-gray-600">
                ${fechaLegible(t.fecha)}</td>
            <td><a href="/equipos/${t.equipo_id}">${badgeCodigo(t.equipo_codigo)}</a></td>
            <td>${clienteYServicio(t)}</td>
            <td class="cifra text-right font-semibold">${quetzales(t.total_cobrado)}</td>
            <td class="cifra text-right font-semibold">${quetzales(t.ganancia_neta)}</td>
            <td>${estadoPagoHtml(t)}</td>
        </tr>`).join('');
}

async function marcarCobrado(trabajoId) {
    const respuesta = await api('POST', `/api/trabajos/${trabajoId}/pagar`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo marcar como cobrado.'), 'error');
        return;
    }
    avisar('Trabajo marcado como cobrado.');
    cargarDashboard();
    cargarResumenDelCromo();
}

async function hacerRespaldo() {
    const boton = $('#btn-respaldo');
    boton.disabled = true;
    const respuesta = await api('POST', '/api/respaldo');
    boton.disabled = false;
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo hacer el respaldo.'), 'error');
        return;
    }
    avisar(respuesta.datos.mensaje);
    cargarResumenDelCromo();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarDashboard();
    $('#btn-respaldo').addEventListener('click', hacerRespaldo);
});

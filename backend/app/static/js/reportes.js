/* Reporte mensual de ganancia.

   Este es el motivo por el que existe el sistema: los pagos a terceros se
   estaban comiendo el margen sin que nadie lo viera. Aquí quedan a la vista
   en la misma resta. */

const MESES_DEL_ANIO = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
                        'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function nombreDelMes(valor) {
    const [anio, mes] = valor.split('-').map(Number);
    return `${MESES_DEL_ANIO[mes - 1]} de ${anio}`;
}

let selectorLleno = false;

async function cargarReporte(mes) {
    const ruta = mes ? `/api/reportes/mensual?mes=${mes}` : '/api/reportes/mensual';
    const respuesta = await api('GET', ruta);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo cargar el reporte.'), 'error');
        return;
    }
    const d = respuesta.datos;

    if (!selectorLleno) llenarSelector(d);

    document.title = `Ganancia de ${nombreDelMes(d.mes)} · Compumás`;
    $('#fila-ingresos').textContent = quetzales(d.ingresos);
    // Cuánto de lo que entró fue por vender repuestos, que es otro negocio
    // distinto al del servicio.
    $('#detalle-ingresos').textContent = d.ingresos_partes
        ? `${quetzales(d.ingresos_partes)} en repuestos, que dejaron ` +
          `${quetzales(d.ganancia_partes)}`
        : '';
    $('#fila-terceros').textContent = quetzales(d.costo_terceros);
    $('#fila-materiales').textContent = quetzales(d.costo_materiales);
    // El desglose solo aparece si dice algo nuevo: cuando todo salió del
    // inventario, repetir la cifra de arriba no aporta.
    let detalle = '';
    if (d.costo_partes && d.costo_materiales_sueltos) {
        detalle = `${quetzales(d.costo_partes)} del inventario`;
    } else if (d.costo_partes) {
        detalle = 'Todo del inventario';
    }
    $('#detalle-materiales').textContent = detalle;
    $('#ganancia-neta').textContent = quetzales(d.ganancia_neta);

    pintarReparto(d);
    pintarTerceros(d.terceros_detalle);
    pintarNotas(d);
}

function llenarSelector(d) {
    const select = $('#selector-mes');
    const meses = d.meses_disponibles.slice();
    // El mes en curso va en la lista aunque todavía no tenga ningún trabajo.
    if (!meses.some(m => m.valor === d.mes)) {
        meses.unshift({ valor: d.mes });
    }
    select.innerHTML = '';
    for (const m of meses) {
        select.appendChild(new Option(nombreDelMes(m.valor), m.valor));
    }
    select.value = d.mes;
    selectorLleno = true;
}

function pintarReparto(d) {
    const cuerpo = $('#tabla-reparto');
    $('#nota-reparto').textContent =
        `Queda para el taller: ${quetzales(d.sin_repartir)}.`;

    if (!d.reparto.length) {
        cuerpo.innerHTML = filaVacia(2, 'Este mes no se repartió ganancia.');
        return;
    }
    cuerpo.innerHTML = d.reparto.map(r => `
        <tr>
            <td class="font-medium text-gray-900">${escapar(r.nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(r.monto)}</td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td>Repartido</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(d.repartido)}</td>
        </tr>`;
}

function pintarTerceros(terceros) {
    const cuerpo = $('#tabla-terceros');
    if (!terceros.length) {
        cuerpo.innerHTML = filaVacia(2, 'Este mes no se pagó nada a terceros.');
        return;
    }
    const total = terceros.reduce((s, t) => s + t.monto, 0);
    cuerpo.innerHTML = terceros.map(t => `
        <tr>
            <td class="font-medium text-gray-900">${escapar(t.nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.monto)}</td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td>Total a terceros</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(total)}</td>
        </tr>`;
}

/* Lo que puede hacer que este número no sea el definitivo. */
function pintarNotas(d) {
    const notas = [];
    const caja = (texto) =>
        `<div class="tarjeta border-l-4 border-l-amber-500 p-4 text-sm text-gray-700">${texto}</div>`;

    const resumen = [`${d.cantidad_trabajos} trabajo(s) contabilizados en el mes`];
    if (d.cantidad_garantias) {
        resumen.push(`${d.cantidad_garantias} en garantía, no contabilizados como ingreso`);
    }

    if (d.por_cobrar > 0) {
        notas.push(caja(
            `De los ingresos de este mes, <strong class="cifra">${quetzales(d.por_cobrar)}</strong> ` +
            'todavía está pendiente de entrega. La ganancia de arriba ya lo incluye. ' +
            '<a href="/trabajos?estado_pago=pendiente" class="enlace">' +
            'Ver trabajos pendientes</a>.'));
    }

    if (d.trabajos_editados_despues_de_pago > 0) {
        notas.push(caja(
            `${d.trabajos_editados_despues_de_pago} trabajo(s) de este mes se editaron ` +
            'después de haberse cobrado. Conviene revisarlos antes de cerrar el mes.'));
    }

    if (d.sin_repartir < 0) {
        notas.push(caja(
            'El reparto de este mes supera la ganancia neta por ' +
            `<strong class="cifra">${quetzales(Math.abs(d.sin_repartir))}</strong>.`));
    }

    notas.push(
        `<p class="text-sm text-gray-500">${escapar(resumen.join(' · '))}</p>`);

    $('#notas-mes').innerHTML = notas.join('');
}

document.addEventListener('DOMContentLoaded', () => {
    cargarReporte(null);
    $('#selector-mes').addEventListener('change', (e) => cargarReporte(e.target.value));
});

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
    $('#resumen-mes').textContent =
        `${d.cantidad_trabajos} trabajo(s) contabilizados en ${nombreDelMes(d.mes)}` +
        (d.cantidad_garantias ? ` · ${d.cantidad_garantias} en garantía` : '');

    pintarCuentas(d);
    pintarADondeFue(d);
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

/* Las cuatro cifras del mes, en el orden de la resta: lo que entró, lo que se
   fue, y lo que quedó. */
function pintarCuentas(d) {
    // Cuánto de lo que entró fue por vender repuestos, que es otro negocio
    // distinto al del servicio.
    let pieIngresos = `${quetzales(d.ingresos_servicios)} de servicio`;
    if (d.ingresos_partes) {
        pieIngresos += ` · ${quetzales(d.ingresos_partes)} en repuestos`;
    }

    let pieMateriales = '';
    if (d.costo_partes && d.costo_materiales_sueltos) {
        pieMateriales = `${quetzales(d.costo_partes)} del inventario`;
    } else if (d.costo_partes) {
        pieMateriales = 'todo del inventario';
    } else if (d.costo_materiales_sueltos) {
        pieMateriales = 'todo comprado suelto';
    }

    const cuentas = [
        { rotulo: 'Ingresos', valor: quetzales(d.ingresos), acento: 'acento-marca',
          tono: 'text-gray-900', pie: pieIngresos },
        { rotulo: 'Pagos a terceros', valor: quetzales(d.costo_terceros),
          acento: 'acento-ambar', tono: 'text-gray-900',
          pie: d.terceros_detalle.length
              ? `${d.terceros_detalle.length} tercero(s)`
              : 'nada este mes' },
        { rotulo: 'Materiales', valor: quetzales(d.costo_materiales), acento: 'acento-gris',
          tono: 'text-gray-900', pie: pieMateriales },
        { rotulo: 'Ganancia neta', valor: quetzales(d.ganancia_neta), acento: 'acento-verde',
          tono: d.ganancia_neta < 0 ? 'text-red-800' : 'text-green-700',
          pie: `${quetzales(d.sin_repartir)} queda para el taller` },
    ];

    $('#cuentas-mes').innerHTML = cuentas.map(c => `
        <div class="tarjeta ${c.acento} p-4">
            <p class="text-[12.5px] font-semibold text-gray-600">${escapar(c.rotulo)}</p>
            <p class="cifra-grande mt-2 text-[27px] ${c.tono}">${escapar(c.valor)}</p>
            <p class="text-xs font-medium text-gray-500 mt-1.5">${escapar(c.pie || '')}&nbsp;</p>
        </div>`).join('');
}

/* La barra dice de un vistazo qué se comió el ingreso del mes: es la pregunta
   que originó el sistema, y una tabla de cifras no la contesta tan rápido. */
function pintarADondeFue(d) {
    const bloque = $('#bloque-reparto-ingreso');
    if (d.ingresos <= 0) {
        bloque.classList.add('hidden');
        return;
    }
    bloque.classList.remove('hidden');
    $('#total-ingresos').textContent = `Ingresos ${quetzales(d.ingresos)}`;

    const partes = [
        { rotulo: 'Ganancia neta', monto: Math.max(d.ganancia_neta, 0), color: 'bg-green-600',
          punto: 'bg-green-600' },
        { rotulo: 'Materiales', monto: d.costo_materiales, color: 'bg-gray-500',
          punto: 'bg-gray-500' },
        { rotulo: 'Terceros', monto: d.costo_terceros, color: 'bg-amber-600',
          punto: 'bg-amber-600' },
    ].filter(p => p.monto > 0);

    const total = partes.reduce((s, p) => s + p.monto, 0) || 1;
    $('#barra-ingreso').innerHTML = partes.map(p =>
        `<div class="${p.color}" style="width:${(p.monto / total * 100).toFixed(1)}%"></div>`
    ).join('');

    $('#leyenda-ingreso').innerHTML = partes.map(p => `
        <span class="flex items-center gap-2 text-[13px] font-medium text-gray-700">
            <span class="w-2.5 h-2.5 rounded-[3px] ${p.punto}"></span>
            ${escapar(p.rotulo)}
            <span class="cifra font-semibold text-gray-900">${quetzales(p.monto)}</span>
        </span>`).join('');
}

function pintarReparto(d) {
    const cuerpo = $('#tabla-reparto');
    $('#nota-reparto').textContent = `taller ${quetzales(d.sin_repartir)}`;

    if (!d.reparto.length) {
        cuerpo.innerHTML = filaVacia(2, 'Este mes no se repartió ganancia.');
        return;
    }
    cuerpo.innerHTML = d.reparto.map(r => `
        <tr>
            <td>
                <span class="flex items-center gap-3">
                    ${avatarIniciales(r.nombre, 'w-8 h-8 text-xs')}
                    <span class="text-sm font-semibold text-gray-900">
                        ${escapar(r.nombre)}</span>
                </span>
            </td>
            <td class="cifra text-right font-semibold">${quetzales(r.monto)}</td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td>Repartido</td>
            <td class="cifra text-right">${quetzales(d.repartido)}</td>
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
            <td class="text-sm font-semibold text-gray-900">${escapar(t.nombre)}</td>
            <td class="cifra text-right font-semibold">${quetzales(t.monto)}</td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td>Total a terceros</td>
            <td class="cifra text-right">${quetzales(total)}</td>
        </tr>`;
}

/* Lo que puede hacer que este número no sea el definitivo. */
function pintarNotas(d) {
    const notas = [];
    const caja = (texto) => `<div class="nota">${texto}</div>`;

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

    $('#notas-mes').innerHTML = notas.join('');
}

document.addEventListener('DOMContentLoaded', () => {
    cargarReporte(null);
    $('#selector-mes').addEventListener('change', (e) => cargarReporte(e.target.value));
});

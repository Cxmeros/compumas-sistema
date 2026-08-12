/* Reporte mensual de ganancia.

   Este es el motivo por el que existe el sistema: los pagos a terceros se
   estaban comiendo el margen sin que nadie lo viera. Aquí quedan a la vista
   en la misma resta. */

const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
                      'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

function nombreDelMes(valor) {
    const [anio, mes] = valor.split('-').map(Number);
    return `${MESES_LARGOS[mes - 1]} de ${anio}`;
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

    $('#etiqueta-mes').textContent = nombreDelMes(d.mes);
    $('#ganancia-neta').textContent = quetzales(d.ganancia_neta);
    $('#sin-repartir').textContent = quetzales(d.sin_repartir);

    $('#fila-ingresos').textContent = quetzales(d.ingresos);
    $('#fila-terceros').textContent = d.costo_terceros ? '− ' + quetzales(d.costo_terceros) : quetzales(0);
    $('#fila-materiales').textContent = d.costo_materiales ? '− ' + quetzales(d.costo_materiales) : quetzales(0);
    $('#fila-ganancia').textContent = quetzales(d.ganancia_neta);

    const partes = [`${d.cantidad_trabajos} trabajo(s) cobrables`];
    if (d.cantidad_garantias) partes.push(`${d.cantidad_garantias} en garantía (no cuentan)`);
    $('#linea-resumen').textContent = partes.join(' · ');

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
    if (!d.reparto.length) {
        cuerpo.innerHTML = filaVacia(2, 'Este mes no se repartió ganancia.');
        return;
    }
    const filas = d.reparto.map(r => `
        <tr>
            <td>${escapar(r.nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(r.monto)}</td>
        </tr>`).join('');
    cuerpo.innerHTML = filas + `
        <tr class="fila-total">
            <td class="rotulo">Repartido</td>
            <td class="text-right whitespace-nowrap">${quetzales(d.repartido)}</td>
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
            <td>${escapar(t.nombre)}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(t.monto)}</td>
        </tr>`).join('') + `
        <tr class="fila-total">
            <td class="rotulo">Total a terceros</td>
            <td class="text-right whitespace-nowrap">${quetzales(total)}</td>
        </tr>`;
}

/* Las dos cosas que pueden hacer que este número no sea el definitivo. */
function pintarNotas(d) {
    const notas = [];

    if (d.por_cobrar > 0) {
        notas.push(`
            <div class="hoja hoja-filo-alerta p-4 text-sm">
                De lo que entró este mes,
                <strong class="cifra">${quetzales(d.por_cobrar)}</strong>
                todavía está pendiente de cobro. La ganancia de arriba lo cuenta
                como si ya hubiera entrado.
                <a href="/trabajos?estado_pago=pendiente" class="enlace">Ver qué falta cobrar</a>.
            </div>`);
    }

    if (d.trabajos_editados_despues_de_pago > 0) {
        notas.push(`
            <div class="hoja hoja-filo-alerta p-4 text-sm">
                ${d.trabajos_editados_despues_de_pago} trabajo(s) de este mes se
                editaron después de haberse cobrado. Vale la pena revisarlos antes
                de dar los números por cerrados.
            </div>`);
    }

    if (d.sin_repartir < 0) {
        notas.push(`
            <div class="hoja hoja-filo-alerta p-4 text-sm">
                El reparto de este mes supera la ganancia neta por
                <strong class="cifra">${quetzales(Math.abs(d.sin_repartir))}</strong>.
            </div>`);
    }

    $('#notas-mes').innerHTML = notas.join('');
}

document.addEventListener('DOMContentLoaded', () => {
    cargarReporte(null);
    $('#selector-mes').addEventListener('change', (e) => cargarReporte(e.target.value));
});

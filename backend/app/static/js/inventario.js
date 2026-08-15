/* Inventario de partes: lo que hay, lo que se está acabando, y cuánto vale. */

let temporizadorBusqueda = null;
let soloBajas = false;

/* La barra de existencia: verde cuando sobra, ámbar cuando llegó justo al
   mínimo, y roja cuando ya bajó de ahí. Sin mínimo anotado no hay contra qué
   comparar, así que sale llena y en gris. */
function barraStock(parte) {
    const minimo = parte.cantidad_minima || 0;
    if (!minimo) {
        return { ancho: '100%', color: 'bg-gray-300', tono: 'text-gray-900', riel: '' };
    }
    if (parte.cantidad_disponible < minimo) {
        const proporcion = Math.round(parte.cantidad_disponible / minimo * 100);
        return {
            ancho: `${proporcion}%`, color: 'bg-red-600', tono: 'text-red-800',
            riel: 'riel-rojo',
        };
    }
    if (parte.cantidad_disponible === minimo) {
        return {
            ancho: '100%', color: 'bg-amber-600', tono: 'text-amber-800',
            riel: 'riel-ambar',
        };
    }
    return { ancho: '100%', color: 'bg-green-600', tono: 'text-gray-900', riel: '' };
}

async function cargarInventario() {
    const busqueda = $('#buscador').value.trim();
    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);
    if (soloBajas) parametros.set('solo_bajas', '1');

    const respuesta = await api('GET', '/api/inventario?' + parametros.toString());
    const cuerpo = $('#tabla-inventario');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(6, 'No se pudo cargar el inventario.');
        return;
    }

    const partes = respuesta.datos;
    const total = partes.reduce((s, p) => s + p.cantidad_disponible * p.costo_unitario, 0);
    const bajas = partes.filter(p => p.esta_baja).length;
    $('#resumen-lista').textContent = partes.length
        ? `${partes.length} parte(s) · valor ${quetzales(total)}` +
          (bajas ? ` · ${bajas} por debajo del mínimo` : '')
        : 'El inventario está vacío.';

    if (!partes.length) {
        cuerpo.innerHTML = filaVacia(
            6,
            busqueda || soloBajas
                ? 'Ninguna parte coincide con lo que se pidió.'
                : 'El inventario está vacío.'
        );
        return;
    }

    cuerpo.innerHTML = partes.map(p => {
        const barra = barraStock(p);
        return `
        <tr class="${barra.riel}">
            <td>
                <p class="text-sm font-semibold text-gray-900">${escapar(p.nombre)}</p>
                <p class="text-[12.5px] font-medium text-gray-500 mt-0.5">
                    ${escapar(p.categoria || 'Sin categoría')}</p>
            </td>
            <td class="text-right">
                <span class="inline-flex items-center gap-2.5">
                    <span class="barra"><span class="${barra.color}"
                          style="width:${barra.ancho}"></span></span>
                    <span class="cifra text-sm font-semibold ${barra.tono} min-w-[26px]
                                 text-right">${p.cantidad_disponible}</span>
                    <span class="cifra text-xs font-medium text-gray-400 min-w-[36px]
                                 text-left">/ ${p.cantidad_minima || '—'}</span>
                </span>
            </td>
            <td class="cifra text-right text-[13.5px] text-gray-600">
                ${quetzales(p.costo_unitario)}</td>
            <td class="cifra text-right text-[13.5px]">
                ${p.precio_venta
                    ? quetzales(p.precio_venta)
                    : insignia('Sin precio', 'ambar')}</td>
            <td class="cifra text-right font-semibold">
                ${quetzales(p.cantidad_disponible * p.costo_unitario)}</td>
            <td class="text-right whitespace-nowrap">
                <a href="/inventario/${p.id}/editar" class="boton-suave boton-fila">Editar</a>
                <button type="button" class="boton-riesgo boton-fila ml-1"
                        data-borrar="${p.id}">Eliminar</button>
            </td>
        </tr>`;
    }).join('') + `
        <tr class="fila-total">
            <td colspan="4">Valor total del inventario</td>
            <td class="cifra text-right">${quetzales(total)}</td>
            <td></td>
        </tr>`;

    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const parte = partes.find(p => String(p.id) === boton.dataset.borrar);
        boton.addEventListener('click', () => borrarParte(parte));
    }
}

async function borrarParte(parte) {
    if (!confirm(`¿Eliminar «${parte.nombre}» del inventario?`)) return;
    const respuesta = await api('DELETE', `/api/inventario/${parte.id}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar la parte.'), 'error');
        return;
    }
    avisar('Parte eliminada del inventario.');
    cargarInventario();
    cargarResumenDelCromo();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarInventario();
    $('#btn-bajas').addEventListener('click', () => {
        soloBajas = !soloBajas;
        $('#btn-bajas').className = soloBajas ? 'pastilla-activa' : 'pastilla';
        cargarInventario();
    });
    $('#buscador').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(cargarInventario, 250);
    });
});

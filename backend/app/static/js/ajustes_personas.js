/* Personas que reciben parte de la ganancia. */

let personas = [];

async function cargarPersonas() {
    const respuesta = await api('GET', '/api/personas');
    const cuerpo = $('#lista-personas');
    if (!respuesta.ok) {
        cuerpo.innerHTML = '<p class="text-gray-500">No se pudieron cargar las personas.</p>';
        return;
    }

    personas = respuesta.datos;
    if (!personas.length) {
        cuerpo.innerHTML = '<p class="text-gray-500">Todavía no hay personas registradas.</p>';
        return;
    }

    // Una tarjeta por persona en vez de una fila: son dos o tres, y lo que se
    // mira es cuánto lleva recibida cada una, no comparar columnas.
    cuerpo.innerHTML = personas.map(p => `
        <article class="tarjeta p-4">
            <div class="flex items-center gap-3">
                ${avatarIniciales(p.nombre, 'w-[42px] h-[42px] text-[15px] rounded-[11px]')}
                <div class="flex-1 min-w-0">
                    <p class="text-[15px] font-bold text-gray-900 truncate">
                        ${escapar(p.nombre)}</p>
                    <p class="text-[12.5px] font-medium text-gray-500 mt-0.5">
                        ${p.cantidad_repartos
                            ? 'Participa en el reparto'
                            : 'Todavía sin repartos'}</p>
                </div>
            </div>
            <div class="flex gap-6 mt-3.5 pt-3 border-t-[1.5px] border-gray-200">
                <div>
                    <p class="text-[11.5px] font-semibold text-gray-500">Recibido en total</p>
                    <p class="cifra text-[17px] font-semibold mt-0.5">
                        ${quetzales(p.total_recibido)}</p>
                </div>
                <div>
                    <p class="text-[11.5px] font-semibold text-gray-500">Trabajos</p>
                    <p class="cifra text-[17px] font-semibold mt-0.5">
                        ${p.cantidad_repartos}</p>
                </div>
            </div>
            <div class="flex flex-wrap gap-2 mt-3.5">
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${p.id}">Renombrar</button>
                <button type="button" class="boton-riesgo boton-fila"
                        data-borrar="${p.id}"
                        ${p.cantidad_repartos
                            ? 'disabled title="Ya participa en repartos registrados"' : ''}>
                    Eliminar
                </button>
            </div>
        </article>`).join('');

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const persona = personas.find(p => p.id === Number(boton.dataset.editar));
        boton.addEventListener('click', () => abrirFormulario(persona));
    }
    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const persona = personas.find(p => p.id === Number(boton.dataset.borrar));
        if (!boton.disabled) boton.addEventListener('click', () => borrarPersona(persona));
    }
}

function abrirFormulario(persona) {
    const formulario = $('#form-persona');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = persona ? persona.id : '';
    formulario.elements.nombre.value = persona ? persona.nombre : '';
    $('#titulo-form').textContent = persona
        ? `Renombrar a ${persona.nombre}`
        : 'Nueva persona';
    formulario.elements.nombre.focus();
}

function cerrarFormulario() {
    $('#form-persona').classList.add('hidden');
    $('#form-persona').reset();
}

async function guardarPersona(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;

    const respuesta = id
        ? await api('PUT', `/api/personas/${id}`, datos)
        : await api('POST', '/api/personas', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar la persona.'), 'error');
        return;
    }
    avisar(id ? 'Persona renombrada.' : 'Persona agregada.');
    cerrarFormulario();
    cargarPersonas();
}

async function borrarPersona(persona) {
    if (!confirm(`¿Eliminar a ${persona.nombre}?`)) return;
    const respuesta = await api('DELETE', `/api/personas/${persona.id}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar a la persona.'), 'error');
        return;
    }
    avisar('Persona eliminada.');
    cargarPersonas();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarPersonas();
    $('#btn-nuevo').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', cerrarFormulario);
    $('#form-persona').addEventListener('submit', guardarPersona);
});

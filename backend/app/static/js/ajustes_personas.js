/* Personas que reciben parte de la ganancia. */

let personas = [];

async function cargarPersonas() {
    const respuesta = await api('GET', '/api/personas');
    const cuerpo = $('#tabla-personas');
    if (!respuesta.ok) {
        cuerpo.innerHTML = filaVacia(4, 'No se pudieron cargar las personas.');
        return;
    }

    personas = respuesta.datos;
    if (!personas.length) {
        cuerpo.innerHTML = filaVacia(4, 'Todavía no hay personas registradas.');
        return;
    }

    cuerpo.innerHTML = personas.map(p => `
        <tr>
            <td class="font-medium text-gray-900">${escapar(p.nombre)}</td>
            <td class="cifra text-right">${p.cantidad_repartos}</td>
            <td class="cifra text-right whitespace-nowrap">${quetzales(p.total_recibido)}</td>
            <td class="text-right whitespace-nowrap">
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${p.id}">Renombrar</button>
                <button type="button" class="boton-riesgo boton-fila ml-1"
                        data-borrar="${p.id}"
                        ${p.cantidad_repartos
                            ? 'disabled title="Ya participa en repartos registrados"' : ''}>
                    Eliminar
                </button>
            </td>
        </tr>`).join('');

    for (const boton of cuerpo.querySelectorAll('[data-editar]')) {
        const persona = personas.find(p => p.id === Number(boton.dataset.editar));
        boton.addEventListener('click', () => abrirFormulario(persona));
    }
    for (const boton of cuerpo.querySelectorAll('[data-borrar]')) {
        const persona = personas.find(p => p.id === Number(boton.dataset.borrar));
        boton.addEventListener('click', () => borrarPersona(persona));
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

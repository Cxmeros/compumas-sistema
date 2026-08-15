/* Categorías de equipo y sus campos.

   Los campos se editan todos juntos y se guardan de un solo golpe: el usuario
   reordena y borra filas antes de decidir, y el backend reemplaza la lista
   completa (PUT .../plantilla). */

let categorias = [];
let categoriaElegida = null;
/* La plantilla que está en la base, para poder deshacer y para saber si hay
   cambios sin guardar. */
let camposGuardados = [];

async function cargarCategorias() {
    const respuesta = await api('GET', '/api/categorias_equipo');
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudieron cargar las categorías.'), 'error');
        return;
    }
    categorias = respuesta.datos;
    pintarCategorias();
}

function pintarCategorias() {
    const lista = $('#lista-categorias');
    if (!categorias.length) {
        lista.innerHTML =
            '<li class="px-5 py-10 text-center text-gray-500">Todavía no hay categorías.</li>';
        return;
    }

    lista.innerHTML = categorias.map(c => `
        <li class="flex items-center gap-2 px-3 py-2.5 border-b border-gray-100 last:border-b-0
                   ${c.id === categoriaElegida ? 'bg-marca-100 riel-marca' : ''}">
                <button type="button" data-elegir="${c.id}"
                        aria-label="Ver los campos de ${escapar(c.nombre)}"
                        aria-current="${c.id === categoriaElegida ? 'true' : 'false'}"
                        class="flex-1 min-w-0 text-left px-2 py-1 rounded-lg
                               focus:outline-none focus-visible:ring-2 focus-visible:ring-marca-500">
                    <span class="block truncate ${c.id === categoriaElegida
                        ? 'font-bold text-marca-700' : 'font-medium text-gray-900'}">
                        ${escapar(c.nombre)}</span>
                    <span class="block text-xs font-medium text-gray-500 mt-0.5">
                        ${c.cantidad_campos} campo(s) · ${c.cantidad_equipos} equipo(s)
                    </span>
                </button>
                <button type="button" class="boton-suave boton-fila"
                        data-editar="${c.id}">Renombrar</button>
                <button type="button" class="boton-icono text-red-800 hover:bg-red-50"
                        data-borrar="${c.id}" aria-label="Eliminar ${escapar(c.nombre)}"
                        ${c.cantidad_equipos ? 'disabled title="La usan equipos registrados"' : ''}>
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                    </svg>
                </button>
        </li>`).join('');

    for (const boton of lista.querySelectorAll('[data-elegir]')) {
        boton.addEventListener('click', () => elegirCategoria(Number(boton.dataset.elegir)));
    }
    for (const boton of lista.querySelectorAll('[data-editar]')) {
        const categoria = categorias.find(c => c.id === Number(boton.dataset.editar));
        boton.addEventListener('click', () => abrirFormulario(categoria));
    }
    for (const boton of lista.querySelectorAll('[data-borrar]')) {
        const categoria = categorias.find(c => c.id === Number(boton.dataset.borrar));
        boton.addEventListener('click', () => borrarCategoria(categoria));
    }
}

/* --- Elegir una categoría ------------------------------------------------ */

async function elegirCategoria(id) {
    if (hayCambiosSinGuardar() &&
        !confirm('Hay cambios sin guardar en los campos. ¿Salir sin guardarlos?')) {
        return;
    }

    categoriaElegida = id;
    const categoria = categorias.find(c => c.id === id);
    pintarCategorias();

    const respuesta = await api('GET', `/api/categorias_equipo/${id}/plantilla`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudieron cargar los campos.'), 'error');
        return;
    }

    camposGuardados = respuesta.datos.map(c => ({
        nombre_campo: c.nombre_campo,
        tipo_dato: c.tipo_dato,
    }));

    $('#titulo-campos').textContent = `Campos de ${categoria.nombre}`;
    $('#ayuda-campos').textContent =
        'Estos son los datos que se van a pedir al registrar un equipo de esta categoría.';
    $('#editor-campos').classList.remove('hidden');

    pintarCampos(camposGuardados);
}

/* --- Editor de campos ---------------------------------------------------- */

function pintarCampos(campos) {
    $('#filas-campos').innerHTML = campos.map((campo, i) => filaCampo(campo, i)).join('');
    conectarFilas();
    actualizarEstado();
}

function filaCampo(campo, indice) {
    // Las etiquetas van escondidas: con una fila por campo, repetir «Nombre
    // del campo» y «Tipo» en cada una llena la pantalla de rótulos y no
    // agrega nada. El lector de pantalla sí las lee.
    return `
        <div class="flex flex-wrap items-center gap-2" data-fila="${indice}">
            <div class="flex-1 min-w-[10rem]">
                <label class="sr-only" for="campo-nombre-${indice}">
                    Nombre del campo ${indice + 1}</label>
                <input class="campo min-h-0 h-10 py-0" id="campo-nombre-${indice}"
                       data-nombre maxlength="80"
                       value="${escapar(campo.nombre_campo)}"
                       placeholder="Procesador, número de serie…">
            </div>
            <div class="w-[135px]">
                <label class="sr-only" for="campo-tipo-${indice}">
                    Tipo del campo ${indice + 1}</label>
                <select class="campo min-h-0 h-10 py-0" id="campo-tipo-${indice}" data-tipo>
                    <option value="texto" ${campo.tipo_dato === 'texto' ? 'selected' : ''}>Texto</option>
                    <option value="numero" ${campo.tipo_dato === 'numero' ? 'selected' : ''}>Número</option>
                </select>
            </div>
            <div class="flex gap-1">
                <button type="button" class="boton-icono" data-subir aria-label="Subir el campo">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M5 15l7-7 7 7"></path></svg>
                </button>
                <button type="button" class="boton-icono" data-bajar aria-label="Bajar el campo">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M19 9l-7 7-7-7"></path></svg>
                </button>
                <button type="button" class="boton-icono text-red-800 hover:bg-red-50"
                        data-quitar aria-label="Quitar el campo">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                              d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                </button>
            </div>
        </div>`;
}

function conectarFilas() {
    const filas = [...document.querySelectorAll('[data-fila]')];
    filas.forEach((fila, i) => {
        fila.querySelector('[data-subir]').disabled = i === 0;
        fila.querySelector('[data-bajar]').disabled = i === filas.length - 1;

        fila.querySelector('[data-subir]').addEventListener('click', () => mover(i, -1));
        fila.querySelector('[data-bajar]').addEventListener('click', () => mover(i, 1));
        fila.querySelector('[data-quitar]').addEventListener('click', () => quitar(i));
        for (const entrada of fila.querySelectorAll('[data-nombre], [data-tipo]')) {
            entrada.addEventListener('input', actualizarEstado);
        }
    });

    const vacio = filas.length === 0;
    $('#sin-campos').classList.toggle('hidden', !vacio);
}

function leerCampos() {
    return [...document.querySelectorAll('[data-fila]')].map(fila => ({
        nombre_campo: fila.querySelector('[data-nombre]').value.trim(),
        tipo_dato: fila.querySelector('[data-tipo]').value,
    }));
}

function mover(indice, direccion) {
    const campos = leerCampos();
    const destino = indice + direccion;
    [campos[indice], campos[destino]] = [campos[destino], campos[indice]];
    pintarCampos(campos);
}

function quitar(indice) {
    const campos = leerCampos();
    campos.splice(indice, 1);
    pintarCampos(campos);
}

function agregarCampo() {
    const campos = leerCampos();
    campos.push({ nombre_campo: '', tipo_dato: 'texto' });
    pintarCampos(campos);
    // El foco va al campo nuevo para poder escribir de una vez.
    const entradas = document.querySelectorAll('[data-nombre]');
    if (entradas.length) entradas[entradas.length - 1].focus();
}

function hayCambiosSinGuardar() {
    if (categoriaElegida === null) return false;
    return JSON.stringify(leerCampos()) !== JSON.stringify(camposGuardados);
}

function actualizarEstado() {
    const cambiado = hayCambiosSinGuardar();
    $('#estado-campos').textContent = cambiado ? 'Hay cambios sin guardar.' : '';
    $('#estado-campos').className = cambiado
        ? 'text-sm text-amber-700 font-medium'
        : 'text-sm text-gray-500';
    $('#btn-deshacer-campos').disabled = !cambiado;
}

async function guardarCampos() {
    const campos = leerCampos();

    if (campos.some(c => !c.nombre_campo)) {
        avisar('Hay un campo sin nombre. Escribilo o quitá esa fila.', 'error');
        return;
    }

    const boton = $('#btn-guardar-campos');
    boton.disabled = true;
    const respuesta = await api(
        'PUT', `/api/categorias_equipo/${categoriaElegida}/plantilla`, { campos });
    boton.disabled = false;

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudieron guardar los campos.'), 'error');
        return;
    }

    camposGuardados = respuesta.datos.map(c => ({
        nombre_campo: c.nombre_campo,
        tipo_dato: c.tipo_dato,
    }));
    pintarCampos(camposGuardados);
    avisar('Campos guardados.');
    cargarCategorias();
}

/* --- Alta, renombrado y borrado de la categoría -------------------------- */

function abrirFormulario(categoria) {
    const formulario = $('#form-categoria');
    formulario.classList.remove('hidden');
    formulario.elements.id.value = categoria ? categoria.id : '';
    formulario.elements.nombre.value = categoria ? categoria.nombre : '';
    $('#titulo-form').textContent = categoria
        ? `Renombrar ${categoria.nombre}`
        : 'Nueva categoría';
    formulario.elements.nombre.focus();
}

async function guardarCategoria(evento) {
    evento.preventDefault();
    const formulario = evento.target;
    const datos = leerFormulario(formulario);
    const id = datos.id;
    delete datos.id;

    const respuesta = id
        ? await api('PUT', `/api/categorias_equipo/${id}`, datos)
        : await api('POST', '/api/categorias_equipo', datos);

    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo guardar la categoría.'), 'error');
        return;
    }

    avisar(id ? 'Categoría renombrada.' : 'Categoría agregada.');
    formulario.classList.add('hidden');
    formulario.reset();
    await cargarCategorias();

    // Una categoría nueva nace sin campos: se abre de una vez para llenarla.
    if (!id) elegirCategoria(respuesta.datos.id);
}

async function borrarCategoria(categoria) {
    if (!confirm(`¿Eliminar la categoría «${categoria.nombre}»?\n\n` +
                 'Se van con ella sus campos. Esto no se puede deshacer.')) {
        return;
    }
    const respuesta = await api('DELETE', `/api/categorias_equipo/${categoria.id}`);
    if (!respuesta.ok) {
        avisar(mensajeDeError(respuesta, 'No se pudo eliminar la categoría.'), 'error');
        return;
    }
    avisar('Categoría eliminada.');
    if (categoriaElegida === categoria.id) {
        categoriaElegida = null;
        camposGuardados = [];
        $('#editor-campos').classList.add('hidden');
        $('#titulo-campos').textContent = 'Campos';
        $('#ayuda-campos').textContent =
            'Seleccione una categoría de la lista para editar sus campos.';
    }
    cargarCategorias();
}

document.addEventListener('DOMContentLoaded', () => {
    cargarCategorias();

    $('#btn-nueva').addEventListener('click', () => abrirFormulario(null));
    $('#btn-cancelar').addEventListener('click', () => {
        $('#form-categoria').classList.add('hidden');
        $('#form-categoria').reset();
    });
    $('#form-categoria').addEventListener('submit', guardarCategoria);

    $('#btn-agregar-campo').addEventListener('click', agregarCampo);
    $('#btn-guardar-campos').addEventListener('click', guardarCampos);
    $('#btn-deshacer-campos').addEventListener('click', () => pintarCampos(camposGuardados));

    // Salir de la página con cambios sin guardar avisa antes.
    window.addEventListener('beforeunload', (e) => {
        if (hayCambiosSinGuardar()) e.preventDefault();
    });
});

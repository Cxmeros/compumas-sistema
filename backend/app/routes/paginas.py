"""Las páginas que ve el usuario.

Cada plantilla se sirve casi vacía y se llena con Fetch API desde el
JavaScript de la página. Aquí solo se decide qué plantilla toca y qué
sección del menú se marca como activa.
"""

from flask import Blueprint, render_template

bp = Blueprint("paginas", __name__)


@bp.get("/")
def dashboard():
    return render_template("dashboard.html", seccion="inicio")


@bp.get("/clientes")
def clientes():
    return render_template("clientes/lista.html", seccion="clientes")


@bp.get("/clientes/<int:cliente_id>")
def cliente(cliente_id):
    return render_template(
        "clientes/ficha.html", seccion="clientes", cliente_id=cliente_id
    )


@bp.get("/equipos")
def equipos():
    return render_template("equipos/lista.html", seccion="equipos")


@bp.get("/equipos/nuevo")
def equipo_nuevo():
    return render_template("equipos/formulario.html", seccion="equipos", equipo_id=None)


@bp.get("/equipos/<int:equipo_id>")
def equipo(equipo_id):
    return render_template("equipos/ficha.html", seccion="equipos", equipo_id=equipo_id)


@bp.get("/equipos/<int:equipo_id>/editar")
def equipo_editar(equipo_id):
    return render_template(
        "equipos/formulario.html", seccion="equipos", equipo_id=equipo_id
    )


@bp.get("/trabajos")
def trabajos():
    return render_template("trabajos/lista.html", seccion="trabajos")


@bp.get("/trabajos/nuevo")
def trabajo_nuevo():
    return render_template(
        "trabajos/formulario.html", seccion="trabajos", trabajo_id=None
    )


@bp.get("/trabajos/<int:trabajo_id>/editar")
def trabajo_editar(trabajo_id):
    return render_template(
        "trabajos/formulario.html", seccion="trabajos", trabajo_id=trabajo_id
    )


@bp.get("/inventario")
def inventario():
    return render_template("inventario/lista.html", seccion="inventario")


@bp.get("/inventario/nueva")
def parte_nueva():
    return render_template("inventario/formulario.html", seccion="inventario", parte_id=None)


@bp.get("/inventario/<int:parte_id>/editar")
def parte_editar(parte_id):
    return render_template(
        "inventario/formulario.html", seccion="inventario", parte_id=parte_id
    )


@bp.get("/reportes")
def reportes():
    return render_template("reportes/mensual.html", seccion="reportes")


# --- Ajustes: los catálogos que José Carlos edita sin depender de nadie ----


@bp.get("/ajustes/categorias")
def ajustes_categorias():
    return render_template("ajustes/categorias.html", seccion="ajustes_categorias")


@bp.get("/ajustes/servicios")
def ajustes_servicios():
    return render_template("ajustes/servicios.html", seccion="ajustes_servicios")


@bp.get("/ajustes/personas")
def ajustes_personas():
    return render_template("ajustes/personas.html", seccion="ajustes_personas")

"""Catálogos editables: categorías de equipo (con su plantilla de campos) y
tipos de servicio."""

from flask import Blueprint, jsonify

from app.extensions import db
from app.models import CategoriaEquipo, Equipo, PlantillaCampo, TipoServicio, Trabajo
from app.routes._comun import (
    FALTA,
    DatoInvalido,
    asignar,
    booleano,
    cuerpo,
    entero,
    error,
    obtener_o_404,
    opcion,
    texto,
)

TIPOS_DATO = ("texto", "numero")

bp_categorias = Blueprint("categorias", __name__, url_prefix="/api/categorias_equipo")
bp_tipos = Blueprint("tipos_servicio", __name__, url_prefix="/api/tipos_servicio")


# --- Categorías de equipo -------------------------------------------------


@bp_categorias.get("")
def listar_categorias():
    """Cada categoría con cuántos equipos la usan y cuántos campos tiene, para
    que la pantalla de ajustes pueda avisar antes de intentar borrarla."""
    filas = (
        db.session.query(CategoriaEquipo, db.func.count(Equipo.id))
        .outerjoin(Equipo, Equipo.categoria_id == CategoriaEquipo.id)
        .group_by(CategoriaEquipo.id)
        .order_by(CategoriaEquipo.nombre)
        .all()
    )
    return jsonify(
        [
            dict(categoria.to_dict(), cantidad_equipos=cuantos,
                 cantidad_campos=len(categoria.campos))
            for categoria, cuantos in filas
        ]
    )


@bp_categorias.get("/<int:categoria_id>/plantilla")
def plantilla(categoria_id):
    """Los campos que le tocan a esta categoría. Lo consume el formulario
    dinámico de equipos."""
    categoria = obtener_o_404(CategoriaEquipo, categoria_id, "la categoría")
    return jsonify([c.to_dict() for c in categoria.campos])


@bp_categorias.post("")
def crear_categoria():
    datos = cuerpo()
    nombre = texto(datos, "nombre", "el nombre de la categoría", obligatorio=True, maximo=80)
    if CategoriaEquipo.query.filter_by(nombre=nombre).first():
        return error(f"Ya existe una categoría llamada «{nombre}».", 409)
    categoria = CategoriaEquipo(nombre=nombre)
    db.session.add(categoria)
    db.session.commit()
    return jsonify(categoria.to_dict()), 201


@bp_categorias.put("/<int:categoria_id>")
def editar_categoria(categoria_id):
    categoria = obtener_o_404(CategoriaEquipo, categoria_id, "la categoría")
    datos = cuerpo()
    nombre = texto(
        datos, "nombre", "el nombre de la categoría", obligatorio="nombre" in datos, maximo=80
    )
    if nombre is not None and nombre != categoria.nombre:
        if CategoriaEquipo.query.filter_by(nombre=nombre).first():
            return error(f"Ya existe una categoría llamada «{nombre}».", 409)
    asignar(categoria, "nombre", nombre)
    db.session.commit()
    return jsonify(categoria.to_dict())


@bp_categorias.delete("/<int:categoria_id>")
def eliminar_categoria(categoria_id):
    categoria = obtener_o_404(CategoriaEquipo, categoria_id, "la categoría")
    cantidad = Equipo.query.filter_by(categoria_id=categoria.id).count()
    if cantidad:
        return error(
            f"No se puede eliminar la categoría porque {cantidad} equipo(s) la usan.",
            409,
        )
    db.session.delete(categoria)
    db.session.commit()
    return jsonify({"mensaje": "Categoría eliminada."})


@bp_categorias.put("/<int:categoria_id>/plantilla")
def guardar_plantilla(categoria_id):
    """Reemplaza la lista completa de campos de la categoría.

    Se manda la lista entera y no campo por campo, porque en la interfaz el
    usuario reordena y borra filas antes de guardar una sola vez.
    """
    categoria = obtener_o_404(CategoriaEquipo, categoria_id, "la categoría")
    datos = cuerpo()
    campos = datos.get("campos")
    if not isinstance(campos, list):
        raise DatoInvalido("Hay que enviar la lista de campos de la categoría.")

    nuevos = []
    vistos = set()
    for posicion, campo in enumerate(campos):
        if not isinstance(campo, dict):
            raise DatoInvalido("Uno de los campos no tiene el formato esperado.")
        nombre = texto(campo, "nombre_campo", "el nombre del campo", obligatorio=True, maximo=80)
        if nombre.lower() in vistos:
            raise DatoInvalido(f"El campo «{nombre}» está repetido en la categoría.")
        vistos.add(nombre.lower())
        tipo = opcion(campo, "tipo_dato", "el tipo de dato", TIPOS_DATO)
        orden = entero(campo, "orden", "el orden", minimo=0)
        nuevos.append(
            PlantillaCampo(
                categoria_id=categoria.id,
                nombre_campo=nombre,
                tipo_dato="texto" if tipo is FALTA else tipo,
                # Sin orden explícito, manda la posición en la lista enviada.
                orden=posicion if orden is FALTA else orden,
            )
        )

    for viejo in list(categoria.campos):
        db.session.delete(viejo)
    db.session.flush()
    db.session.add_all(nuevos)
    db.session.commit()
    return jsonify([c.to_dict() for c in categoria.campos])


# --- Tipos de servicio ----------------------------------------------------


@bp_tipos.get("")
def listar_tipos():
    filas = (
        db.session.query(TipoServicio, db.func.count(Trabajo.id))
        .outerjoin(Trabajo, Trabajo.tipo_servicio_id == TipoServicio.id)
        .group_by(TipoServicio.id)
        .order_by(TipoServicio.nombre)
        .all()
    )
    return jsonify(
        [dict(tipo.to_dict(), cantidad_trabajos=cuantos) for tipo, cuantos in filas]
    )


@bp_tipos.post("")
def crear_tipo():
    datos = cuerpo()
    nombre = texto(datos, "nombre", "el nombre del servicio", obligatorio=True, maximo=80)
    if TipoServicio.query.filter_by(nombre=nombre).first():
        return error(f"Ya existe un tipo de servicio llamado «{nombre}».", 409)
    tipo = TipoServicio(nombre=nombre)
    asignar(
        tipo,
        "es_mantenimiento",
        booleano(datos, "es_mantenimiento", "si reinicia el mantenimiento"),
    )
    db.session.add(tipo)
    db.session.commit()
    return jsonify(tipo.to_dict()), 201


@bp_tipos.put("/<int:tipo_id>")
def editar_tipo(tipo_id):
    tipo = obtener_o_404(TipoServicio, tipo_id, "el tipo de servicio")
    datos = cuerpo()
    nombre = texto(
        datos, "nombre", "el nombre del servicio", obligatorio="nombre" in datos, maximo=80
    )
    if nombre is not None and nombre != tipo.nombre:
        if TipoServicio.query.filter_by(nombre=nombre).first():
            return error(f"Ya existe un tipo de servicio llamado «{nombre}».", 409)
    asignar(tipo, "nombre", nombre)
    asignar(
        tipo,
        "es_mantenimiento",
        booleano(datos, "es_mantenimiento", "si reinicia el mantenimiento"),
    )
    db.session.commit()
    return jsonify(tipo.to_dict())


@bp_tipos.delete("/<int:tipo_id>")
def eliminar_tipo(tipo_id):
    tipo = obtener_o_404(TipoServicio, tipo_id, "el tipo de servicio")
    cantidad = Trabajo.query.filter_by(tipo_servicio_id=tipo.id).count()
    if cantidad:
        return error(
            f"No se puede eliminar el tipo de servicio porque {cantidad} trabajo(s) lo usan.",
            409,
        )
    db.session.delete(tipo)
    db.session.commit()
    return jsonify({"mensaje": "Tipo de servicio eliminado."})

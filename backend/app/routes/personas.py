"""Personas que reciben parte de la ganancia de los trabajos."""

from flask import Blueprint, jsonify

from app.extensions import db
from app.models import DistribucionGanancia, Persona
from app.routes._comun import asignar, cuerpo, error, obtener_o_404, texto

bp = Blueprint("personas", __name__, url_prefix="/api/personas")


@bp.get("")
def listar():
    """Cada persona con en cuántos repartos participa y cuánto lleva recibido
    en total. Sirve para saber a quién sí se puede borrar."""
    filas = (
        db.session.query(
            Persona,
            db.func.count(DistribucionGanancia.id),
            db.func.coalesce(db.func.sum(DistribucionGanancia.monto), 0),
        )
        .outerjoin(DistribucionGanancia, DistribucionGanancia.persona_id == Persona.id)
        .group_by(Persona.id)
        .order_by(Persona.nombre)
        .all()
    )
    return jsonify(
        [
            dict(persona.to_dict(), cantidad_repartos=cuantos, total_recibido=float(total))
            for persona, cuantos, total in filas
        ]
    )


@bp.get("/<int:persona_id>")
def ver(persona_id):
    persona = obtener_o_404(Persona, persona_id, "la persona")
    return jsonify(persona.to_dict())


@bp.post("")
def crear():
    datos = cuerpo()
    nombre = texto(datos, "nombre", "el nombre de la persona", obligatorio=True, maximo=120)
    if Persona.query.filter_by(nombre=nombre).first():
        return error(f"Ya existe una persona llamada «{nombre}».", 409)
    persona = Persona(nombre=nombre)
    db.session.add(persona)
    db.session.commit()
    return jsonify(persona.to_dict()), 201


@bp.put("/<int:persona_id>")
def editar(persona_id):
    persona = obtener_o_404(Persona, persona_id, "la persona")
    datos = cuerpo()
    nombre = texto(
        datos, "nombre", "el nombre de la persona", obligatorio="nombre" in datos, maximo=120
    )
    if nombre is not None and nombre != persona.nombre:
        if Persona.query.filter_by(nombre=nombre).first():
            return error(f"Ya existe una persona llamada «{nombre}».", 409)
    asignar(persona, "nombre", nombre)
    db.session.commit()
    return jsonify(persona.to_dict())


@bp.delete("/<int:persona_id>")
def eliminar(persona_id):
    """No se borra si ya participó en algún reparto: eso cambiaría cuentas
    que ya se dieron por cerradas."""
    persona = obtener_o_404(Persona, persona_id, "la persona")
    cantidad = DistribucionGanancia.query.filter_by(persona_id=persona.id).count()
    if cantidad:
        return error(
            f"No se puede eliminar a {persona.nombre} porque ya participa en el "
            f"reparto de {cantidad} trabajo(s).",
            409,
        )
    db.session.delete(persona)
    db.session.commit()
    return jsonify({"mensaje": "Persona eliminada."})

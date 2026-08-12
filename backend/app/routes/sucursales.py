"""Sucursales de un cliente."""

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import Cliente, Equipo, Sucursal
from app.routes._comun import (
    asignar,
    cuerpo,
    error,
    obtener_o_404,
    referencia,
    texto,
)

bp = Blueprint("sucursales", __name__, url_prefix="/api/sucursales")


@bp.get("")
def listar():
    consulta = Sucursal.query
    cliente_id = request.args.get("cliente_id", type=int)
    if cliente_id:
        consulta = consulta.filter(Sucursal.cliente_id == cliente_id)
    return jsonify([s.to_dict() for s in consulta.order_by(Sucursal.nombre).all()])


@bp.get("/<int:sucursal_id>")
def ver(sucursal_id):
    sucursal = obtener_o_404(Sucursal, sucursal_id, "la sucursal")
    datos = sucursal.to_dict()
    datos["cliente_nombre"] = sucursal.cliente.nombre if sucursal.cliente else None
    return jsonify(datos)


@bp.post("")
def crear():
    datos = cuerpo()
    sucursal = Sucursal(
        cliente_id=referencia(datos, "cliente_id", "el cliente", Cliente, obligatorio=True),
        nombre=texto(datos, "nombre", "el nombre de la sucursal", obligatorio=True, maximo=120),
    )
    asignar(sucursal, "direccion", texto(datos, "direccion", "la dirección", maximo=255))
    db.session.add(sucursal)
    db.session.commit()
    return jsonify(sucursal.to_dict()), 201


@bp.put("/<int:sucursal_id>")
def editar(sucursal_id):
    sucursal = obtener_o_404(Sucursal, sucursal_id, "la sucursal")
    datos = cuerpo()
    asignar(
        sucursal,
        "nombre",
        texto(datos, "nombre", "el nombre de la sucursal", obligatorio="nombre" in datos, maximo=120),
    )
    asignar(sucursal, "direccion", texto(datos, "direccion", "la dirección", maximo=255))
    asignar(sucursal, "cliente_id", referencia(datos, "cliente_id", "el cliente", Cliente))
    db.session.commit()
    return jsonify(sucursal.to_dict())


@bp.delete("/<int:sucursal_id>")
def eliminar(sucursal_id):
    """Solo se puede borrar una sucursal vacía: si tiene equipos, borrarla
    dejaría ese historial colgando."""
    sucursal = obtener_o_404(Sucursal, sucursal_id, "la sucursal")
    cantidad = Equipo.query.filter_by(sucursal_id=sucursal.id).count()
    if cantidad:
        return error(
            f"No se puede eliminar la sucursal porque tiene {cantidad} equipo(s) "
            "registrados. Primero mueve o da de baja esos equipos.",
            409,
        )
    db.session.delete(sucursal)
    db.session.commit()
    return jsonify({"mensaje": "Sucursal eliminada."})

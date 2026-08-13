"""Inventario de partes y repuestos del taller."""

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import InventarioParte, TrabajoParte
from app.routes._comun import (
    Conflicto,
    asignar,
    cuerpo,
    dinero,
    entero,
    obtener_o_404,
    texto,
)

bp = Blueprint("inventario", __name__, url_prefix="/api/inventario")


@bp.get("")
def listar():
    consulta = InventarioParte.query
    busqueda = (request.args.get("q") or "").strip()
    if busqueda:
        patron = f"%{busqueda}%"
        consulta = consulta.filter(
            db.or_(
                InventarioParte.nombre.ilike(patron),
                InventarioParte.categoria.ilike(patron),
            )
        )
    if request.args.get("solo_bajas") in ("1", "true", "si"):
        consulta = consulta.filter(
            InventarioParte.cantidad_minima > 0,
            InventarioParte.cantidad_disponible <= InventarioParte.cantidad_minima,
        )
    partes = consulta.order_by(InventarioParte.nombre).all()
    return jsonify([p.to_dict() for p in partes])


@bp.get("/<int:parte_id>")
def ver(parte_id):
    parte = obtener_o_404(InventarioParte, parte_id, "la parte")
    return jsonify(parte.to_dict())


@bp.post("")
def crear():
    datos = cuerpo()
    parte = InventarioParte(
        nombre=texto(datos, "nombre", "el nombre de la parte", obligatorio=True, maximo=160)
    )
    asignar(parte, "categoria", texto(datos, "categoria", "la categoría", maximo=80))
    asignar(
        parte,
        "cantidad_disponible",
        entero(datos, "cantidad_disponible", "la cantidad disponible", minimo=0),
    )
    asignar(
        parte,
        "cantidad_minima",
        entero(datos, "cantidad_minima", "la cantidad mínima", minimo=0),
    )
    asignar(parte, "costo_unitario", dinero(datos, "costo_unitario", "el costo unitario"))
    asignar(parte, "precio_venta", dinero(datos, "precio_venta", "el precio de venta"))
    db.session.add(parte)
    db.session.commit()
    return jsonify(parte.to_dict()), 201


@bp.put("/<int:parte_id>")
def editar(parte_id):
    parte = obtener_o_404(InventarioParte, parte_id, "la parte")
    datos = cuerpo()
    asignar(
        parte,
        "nombre",
        texto(datos, "nombre", "el nombre de la parte", obligatorio="nombre" in datos, maximo=160),
    )
    asignar(parte, "categoria", texto(datos, "categoria", "la categoría", maximo=80))
    asignar(
        parte,
        "cantidad_disponible",
        entero(datos, "cantidad_disponible", "la cantidad disponible", minimo=0),
    )
    asignar(
        parte,
        "cantidad_minima",
        entero(datos, "cantidad_minima", "la cantidad mínima", minimo=0),
    )
    asignar(parte, "costo_unitario", dinero(datos, "costo_unitario", "el costo unitario"))
    asignar(parte, "precio_venta", dinero(datos, "precio_venta", "el precio de venta"))
    db.session.commit()
    return jsonify(parte.to_dict())


@bp.delete("/<int:parte_id>")
def eliminar(parte_id):
    parte = obtener_o_404(InventarioParte, parte_id, "la parte")

    # Una parte que ya se usó en un trabajo no se borra: se llevaría consigo
    # el historial de qué se le puso a ese equipo. Se deja en cero y ya.
    usada_en = TrabajoParte.query.filter_by(parte_id=parte.id).count()
    if usada_en:
        trabajos = "un trabajo" if usada_en == 1 else f"{usada_en} trabajos"
        raise Conflicto(
            f"{parte.nombre} no se puede eliminar porque ya se usó en "
            f"{trabajos} y quedaría incompleto el historial de esos equipos. "
            "Si ya no la maneja, deje la existencia en cero."
        )

    db.session.delete(parte)
    db.session.commit()
    return jsonify({"mensaje": "Parte eliminada del inventario."})

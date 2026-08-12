"""Resumen de la pantalla principal: lo que hay que atender hoy."""

from datetime import date

from flask import Blueprint, jsonify

from app.calculos import equipos_por_atender, resumen_mensual
from app.models import Cliente, Equipo, InventarioParte, Trabajo
from app.models.cliente import ESTADO_ACTIVO as CLIENTE_ACTIVO
from app.models.equipo import ESTADO_ACTIVO as EQUIPO_ACTIVO
from app.models.trabajo import CERO, ESTADO_PENDIENTE
from app.routes.trabajos import _con_nombres

bp = Blueprint("dashboard", __name__, url_prefix="/api")

ULTIMOS = 8


@bp.get("/dashboard")
def resumen():
    pendientes = (
        Trabajo.query.filter(Trabajo.estado_pago == ESTADO_PENDIENTE)
        .order_by(Trabajo.fecha.asc(), Trabajo.id.asc())
        .all()
    )
    # Un trabajo en garantía aparece en la lista para no perderlo de vista,
    # pero no suma al total por cobrar: no hay nada que cobrar ahí.
    total_por_cobrar = sum(
        (t.precio_cobrado or CERO for t in pendientes if not t.es_garantia), CERO
    )

    ultimos = (
        Trabajo.query.order_by(Trabajo.fecha.desc(), Trabajo.id.desc())
        .limit(ULTIMOS)
        .all()
    )

    hoy = date.today()
    mes = resumen_mensual(hoy.year, hoy.month)

    partes_bajas = (
        InventarioParte.query.filter(
            InventarioParte.cantidad_minima > 0,
            InventarioParte.cantidad_disponible <= InventarioParte.cantidad_minima,
        )
        .order_by(InventarioParte.cantidad_disponible, InventarioParte.nombre)
        .all()
    )

    editados = (
        Trabajo.query.filter(Trabajo.editado_despues_de_pago.is_(True))
        .order_by(Trabajo.fecha.desc())
        .all()
    )

    return jsonify(
        {
            "trabajos_pendientes": [
                _con_nombres(t, incluir_distribucion=False) for t in pendientes
            ],
            "total_por_cobrar": float(total_por_cobrar),
            "ultimos_trabajos": [
                _con_nombres(t, incluir_distribucion=False) for t in ultimos
            ],
            "mantenimientos": equipos_por_atender(hoy),
            "inventario_bajo": [p.to_dict() for p in partes_bajas],
            "trabajos_editados": [
                _con_nombres(t, incluir_distribucion=False) for t in editados
            ],
            "mes": mes,
            "resumen": {
                "clientes_activos": Cliente.query.filter_by(estado=CLIENTE_ACTIVO).count(),
                "equipos_activos": Equipo.query.filter_by(estado=EQUIPO_ACTIVO).count(),
                "trabajos_pendientes": len(pendientes),
            },
        }
    )

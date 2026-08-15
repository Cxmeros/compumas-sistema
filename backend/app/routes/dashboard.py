"""Resumen de la pantalla principal: lo que hay que atender hoy."""

from datetime import date

from flask import Blueprint, current_app, jsonify

from app.calculos import equipos_por_atender, resumen_mensual
from app.models import Cliente, Equipo, InventarioParte, Trabajo
from app.models.cliente import ESTADO_ACTIVO as CLIENTE_ACTIVO
from app.models.equipo import ESTADO_ACTIVO as EQUIPO_ACTIVO
from app.models.trabajo import CERO, ESTADO_PENDIENTE
from app.routes.respaldo import ultimo_respaldo
from app.routes.trabajos import _con_nombres

bp = Blueprint("dashboard", __name__, url_prefix="/api")

ULTIMOS = 8


def _mes_anterior(anio, mes):
    return (anio - 1, 12) if mes == 1 else (anio, mes - 1)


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
        (t.total_cobrado for t in pendientes if not t.es_garantia), CERO
    )

    ultimos = (
        Trabajo.query.order_by(Trabajo.fecha.desc(), Trabajo.id.desc())
        .limit(ULTIMOS)
        .all()
    )

    hoy = date.today()
    mes = resumen_mensual(hoy.year, hoy.month)
    # El mes pasado va junto al de ahora para que la tarjeta de ganancia pueda
    # decir si se está yendo mejor o peor, en vez de una cifra suelta.
    mes_pasado = resumen_mensual(*_mes_anterior(hoy.year, hoy.month))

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
                _con_nombres(t, incluir_detalle=False) for t in pendientes
            ],
            "total_por_cobrar": float(total_por_cobrar),
            "ultimos_trabajos": [
                _con_nombres(t, incluir_detalle=False) for t in ultimos
            ],
            "mantenimientos": equipos_por_atender(hoy),
            "inventario_bajo": [p.to_dict() for p in partes_bajas],
            "trabajos_editados": [
                _con_nombres(t, incluir_detalle=False) for t in editados
            ],
            "mes": mes,
            "mes_anterior": mes_pasado,
            "resumen": {
                "clientes_activos": Cliente.query.filter_by(estado=CLIENTE_ACTIVO).count(),
                "equipos_activos": Equipo.query.filter_by(estado=EQUIPO_ACTIVO).count(),
                "trabajos_pendientes": len(pendientes),
            },
        }
    )


@bp.get("/resumen")
def resumen_del_cromo():
    """Lo poco que el menú lateral necesita en todas las pantallas: cuánto hay
    por atender y si el respaldo del día ya se hizo.

    Va aparte de `/api/dashboard` a propósito: eso arma el reporte de dos meses
    completos y aquí solo hacen falta tres cuentas, y esto se pide en cada
    página que se abre.
    """
    return jsonify(
        {
            "trabajos_pendientes": Trabajo.query.filter(
                Trabajo.estado_pago == ESTADO_PENDIENTE
            ).count(),
            "inventario_bajo": InventarioParte.query.filter(
                InventarioParte.cantidad_minima > 0,
                InventarioParte.cantidad_disponible <= InventarioParte.cantidad_minima,
            ).count(),
            "trabajos_editados": Trabajo.query.filter(
                Trabajo.editado_despues_de_pago.is_(True)
            ).count(),
            "respaldo": ultimo_respaldo(current_app),
        }
    )

"""Resumen de la pantalla principal."""

from datetime import date

from flask import Blueprint, jsonify

from app.models import Cliente, Equipo, Trabajo
from app.models.cliente import ESTADO_ACTIVO as CLIENTE_ACTIVO
from app.models.equipo import ESTADO_ACTIVO as EQUIPO_ACTIVO
from app.models.trabajo import CERO, ESTADO_PENDIENTE
from app.routes.trabajos import _con_nombres

bp = Blueprint("dashboard", __name__, url_prefix="/api")

ULTIMOS = 10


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
    inicio_mes = hoy.replace(day=1)
    trabajos_del_mes = Trabajo.query.filter(
        Trabajo.fecha >= inicio_mes,
        Trabajo.fecha <= hoy,
        Trabajo.es_garantia.is_(False),
    ).all()

    return jsonify(
        {
            "trabajos_pendientes": [_con_nombres(t, incluir_distribucion=False) for t in pendientes],
            "total_por_cobrar": float(total_por_cobrar),
            "ultimos_trabajos": [
                _con_nombres(t, incluir_distribucion=False) for t in ultimos
            ],
            "resumen": {
                "clientes_activos": Cliente.query.filter_by(estado=CLIENTE_ACTIVO).count(),
                "equipos_activos": Equipo.query.filter_by(estado=EQUIPO_ACTIVO).count(),
                "trabajos_pendientes": len(pendientes),
                "trabajos_del_mes": len(trabajos_del_mes),
                "ingresos_del_mes": float(
                    sum((t.precio_cobrado or CERO for t in trabajos_del_mes), CERO)
                ),
                "ganancia_del_mes": float(
                    sum((t.ganancia_neta for t in trabajos_del_mes), CERO)
                ),
            },
        }
    )

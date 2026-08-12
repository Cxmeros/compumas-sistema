"""Reporte mensual de ganancia.

Es la vista que responde la pregunta que originó el sistema: de lo que entró
este mes, cuánto se fue en terceros y materiales, y cuánto quedó de verdad.
"""

from datetime import date

from flask import Blueprint, jsonify, request

from app.calculos import meses_con_trabajos, resumen_mensual
from app.routes._comun import DatoInvalido

bp = Blueprint("reportes", __name__, url_prefix="/api/reportes")


@bp.get("/mensual")
def mensual():
    """`?mes=2026-08`. Sin parámetro, el mes en curso."""
    texto_mes = (request.args.get("mes") or "").strip()
    if texto_mes:
        try:
            anio, mes = texto_mes.split("-")
            anio, mes = int(anio), int(mes)
            if not 1 <= mes <= 12:
                raise ValueError
        except ValueError:
            raise DatoInvalido("El mes debe venir como AAAA-MM, por ejemplo 2026-08.")
    else:
        hoy = date.today()
        anio, mes = hoy.year, hoy.month

    datos = resumen_mensual(anio, mes)
    datos["meses_disponibles"] = meses_con_trabajos()
    return jsonify(datos)

"""Cálculos que no viven en la base: mantenimientos programados y el
resumen de ganancia del mes.

Nada de esto se guarda. Se recalcula cada vez a partir de los trabajos, así
que corregir un trabajo viejo corrige también los totales y las fechas de
mantenimiento, sin dejar números viejos pegados.
"""

import calendar
from datetime import date
from decimal import Decimal

from app.extensions import db
from app.models import (
    DistribucionGanancia,
    Equipo,
    Persona,
    Sucursal,
    TipoServicio,
    Trabajo,
)
from app.models.equipo import ESTADO_ACTIVO
from app.models.trabajo import CERO, ESTADO_PENDIENTE

# Con cuántos días de anticipación se empieza a avisar de un mantenimiento.
DIAS_DE_AVISO = 30

SIN_PROGRAMAR = "sin_programar"
SIN_REGISTRO = "sin_registro"
VENCIDO = "vencido"
PROXIMO = "proximo"
AL_DIA = "al_dia"


def sumar_meses(fecha_base, meses):
    """Suma meses a una fecha. Si el día no existe en el mes destino (31 de
    enero + 1 mes), cae al último día de ese mes."""
    total = fecha_base.month - 1 + meses
    anio = fecha_base.year + total // 12
    mes = total % 12 + 1
    dia = min(fecha_base.day, calendar.monthrange(anio, mes)[1])
    return date(anio, mes, dia)


def estado_mantenimiento(equipo, hoy=None):
    """Cuándo le toca el próximo mantenimiento a un equipo.

    Se calcula desde el último trabajo cuyo tipo de servicio está marcado
    como mantenimiento, no desde una fecha guardada a mano.
    """
    hoy = hoy or date.today()
    intervalo = equipo.intervalo_mantenimiento_meses

    if not intervalo or intervalo <= 0:
        return {"estado": SIN_PROGRAMAR, "ultimo": None, "proximo": None, "dias": None}

    ultimo = (
        db.session.query(db.func.max(Trabajo.fecha))
        .join(TipoServicio, Trabajo.tipo_servicio_id == TipoServicio.id)
        .filter(Trabajo.equipo_id == equipo.id, TipoServicio.es_mantenimiento.is_(True))
        .scalar()
    )

    if ultimo is None:
        # Tiene intervalo pero nunca se le ha hecho uno: hay que atenderlo.
        return {"estado": SIN_REGISTRO, "ultimo": None, "proximo": None, "dias": None}

    proximo = sumar_meses(ultimo, intervalo)
    dias = (proximo - hoy).days

    if dias < 0:
        estado = VENCIDO
    elif dias <= DIAS_DE_AVISO:
        estado = PROXIMO
    else:
        estado = AL_DIA

    return {
        "estado": estado,
        "ultimo": ultimo.isoformat(),
        "proximo": proximo.isoformat(),
        "dias": dias,
    }


def equipos_por_atender(hoy=None):
    """Equipos activos con mantenimiento vencido, próximo, o nunca hecho.

    Salen ordenados por urgencia: primero lo más vencido.
    """
    hoy = hoy or date.today()
    pendientes = []

    equipos = (
        Equipo.query.filter(
            Equipo.estado == ESTADO_ACTIVO,
            Equipo.intervalo_mantenimiento_meses.isnot(None),
            Equipo.intervalo_mantenimiento_meses > 0,
        )
        .join(Sucursal, Equipo.sucursal_id == Sucursal.id)
        .all()
    )

    for equipo in equipos:
        info = estado_mantenimiento(equipo, hoy)
        if info["estado"] not in (VENCIDO, PROXIMO, SIN_REGISTRO):
            continue
        pendientes.append(
            {
                "id": equipo.id,
                "codigo_unico": equipo.codigo_unico,
                "marca_modelo": equipo.marca_modelo,
                "cliente_nombre": (
                    equipo.sucursal.cliente.nombre
                    if equipo.sucursal and equipo.sucursal.cliente
                    else None
                ),
                "sucursal_nombre": equipo.sucursal.nombre if equipo.sucursal else None,
                "intervalo_meses": equipo.intervalo_mantenimiento_meses,
                **info,
            }
        )

    # Sin registro va de primero (no se sabe hace cuánto), luego lo más vencido.
    def urgencia(item):
        if item["estado"] == SIN_REGISTRO:
            return (0, 0)
        return (1, item["dias"])

    pendientes.sort(key=urgencia)
    return pendientes


def _rango_del_mes(anio, mes):
    ultimo_dia = calendar.monthrange(anio, mes)[1]
    return date(anio, mes, 1), date(anio, mes, ultimo_dia)


def meses_con_trabajos():
    """Los meses que tienen al menos un trabajo, del más reciente al más
    viejo. Alimenta el selector del reporte."""
    fechas = db.session.query(Trabajo.fecha).distinct().all()
    meses = sorted({(f.year, f.month) for (f,) in fechas if f}, reverse=True)
    return [
        {"valor": f"{anio:04d}-{mes:02d}", "anio": anio, "mes": mes}
        for anio, mes in meses
    ]


def resumen_mensual(anio, mes):
    """La respuesta a la pregunta que originó el sistema: de lo que entró
    este mes, cuánto se fue en terceros y materiales, cuánto quedó de
    ganancia real, y a quién le tocó qué.
    """
    inicio, fin = _rango_del_mes(anio, mes)

    trabajos = (
        Trabajo.query.filter(Trabajo.fecha >= inicio, Trabajo.fecha <= fin)
        .order_by(Trabajo.fecha)
        .all()
    )
    cobrables = [t for t in trabajos if not t.es_garantia]

    # Lo cobrado al cliente es el servicio más los repuestos que se le
    # vendieron: `precio_cobrado` por sí solo se quedaría corto.
    ingresos = sum((t.total_cobrado for t in cobrables), CERO)
    servicios = sum((t.precio_cobrado or CERO for t in cobrables), CERO)
    venta_partes = sum((t.venta_partes for t in cobrables), CERO)
    terceros = sum((t.costo_terceros or CERO for t in cobrables), CERO)
    # El material se reporta junto —es lo que salió de la bolsa— pero se
    # desglosa: una parte se compró suelta para el trabajo y la otra salió de
    # la existencia que el taller ya tenía guardada.
    sueltos = sum((t.costo_materiales or CERO for t in cobrables), CERO)
    partes = sum((t.costo_partes for t in cobrables), CERO)
    materiales = sueltos + partes
    ganancia = ingresos - terceros - materiales

    por_cobrar = sum(
        (t.total_cobrado for t in cobrables if t.estado_pago == ESTADO_PENDIENTE),
        CERO,
    )

    # Reparto por persona dentro del mes.
    filas = (
        db.session.query(Persona.id, Persona.nombre, db.func.sum(DistribucionGanancia.monto))
        .join(DistribucionGanancia, DistribucionGanancia.persona_id == Persona.id)
        .join(Trabajo, DistribucionGanancia.trabajo_id == Trabajo.id)
        .filter(
            Trabajo.fecha >= inicio,
            Trabajo.fecha <= fin,
            Trabajo.es_garantia.is_(False),
        )
        .group_by(Persona.id, Persona.nombre)
        .order_by(db.func.sum(DistribucionGanancia.monto).desc())
        .all()
    )
    reparto = [
        {"persona_id": pid, "nombre": nombre, "monto": float(monto or CERO)}
        for pid, nombre, monto in filas
    ]
    repartido = sum((Decimal(str(r["monto"])) for r in reparto), CERO)

    # Los terceros que más se llevaron: es lo que se estaba perdiendo de vista.
    por_tercero = {}
    for t in cobrables:
        if (t.costo_terceros or CERO) > CERO:
            nombre = t.tercero_nombre or "Sin anotar quién"
            por_tercero[nombre] = por_tercero.get(nombre, CERO) + t.costo_terceros
    terceros_detalle = sorted(
        ({"nombre": n, "monto": float(m)} for n, m in por_tercero.items()),
        key=lambda x: x["monto"],
        reverse=True,
    )

    return {
        "mes": f"{anio:04d}-{mes:02d}",
        "anio": anio,
        "numero_mes": mes,
        "ingresos": float(ingresos),
        # De dónde vino lo cobrado: el servicio en sí, y el repuesto vendido.
        "ingresos_servicios": float(servicios),
        "ingresos_partes": float(venta_partes),
        "ganancia_partes": float(venta_partes - partes),
        "costo_terceros": float(terceros),
        "costo_materiales": float(materiales),
        "costo_materiales_sueltos": float(sueltos),
        "costo_partes": float(partes),
        "ganancia_neta": float(ganancia),
        "por_cobrar": float(por_cobrar),
        "repartido": float(repartido),
        # Lo que queda después del reparto: lo que realmente se quedó el taller.
        "sin_repartir": float(ganancia - repartido),
        "reparto": reparto,
        "terceros_detalle": terceros_detalle,
        "cantidad_trabajos": len(cobrables),
        "cantidad_garantias": len(trabajos) - len(cobrables),
        "trabajos_editados_despues_de_pago": sum(
            1 for t in trabajos if t.editado_despues_de_pago
        ),
    }

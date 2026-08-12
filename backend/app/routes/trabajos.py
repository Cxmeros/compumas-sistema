"""Trabajos hechos a un equipo, con su reparto de ganancia."""

from decimal import Decimal

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import (
    Cliente,
    DistribucionGanancia,
    Equipo,
    Persona,
    Sucursal,
    TipoServicio,
    Trabajo,
)
from app.models.trabajo import CERO, ESTADO_PAGADO, ESTADO_PENDIENTE
from app.routes._comun import (
    FALTA,
    DatoInvalido,
    asignar,
    booleano,
    cuerpo,
    dinero,
    fecha,
    obtener_o_404,
    opcion,
    referencia,
    texto,
)

ESTADOS_PAGO = (ESTADO_PAGADO, ESTADO_PENDIENTE)

bp = Blueprint("trabajos", __name__, url_prefix="/api/trabajos")


def _con_nombres(trabajo, incluir_distribucion=True):
    datos = trabajo.to_dict(incluir_distribucion=incluir_distribucion)
    datos["tipo_servicio_nombre"] = (
        trabajo.tipo_servicio.nombre if trabajo.tipo_servicio else None
    )
    equipo = trabajo.equipo
    datos["equipo_codigo"] = equipo.codigo_unico if equipo else None
    datos["equipo_marca_modelo"] = equipo.marca_modelo if equipo else None
    datos["cliente_nombre"] = (
        equipo.sucursal.cliente.nombre
        if equipo and equipo.sucursal and equipo.sucursal.cliente
        else None
    )
    return datos


def _leer_distribucion(datos):
    """Lee el reparto enviado. Devuelve una lista de (persona_id, monto)."""
    if "distribucion" not in datos:
        return FALTA
    lista = datos["distribucion"]
    if lista is None:
        return []
    if not isinstance(lista, list):
        raise DatoInvalido("El reparto de ganancia no tiene el formato esperado.")

    repartos = []
    personas_vistas = set()
    for fila in lista:
        if not isinstance(fila, dict):
            raise DatoInvalido("Una de las líneas del reparto no es válida.")
        persona_id = referencia(fila, "persona_id", "la persona", Persona, obligatorio=True)
        if persona_id in personas_vistas:
            persona = db.session.get(Persona, persona_id)
            raise DatoInvalido(
                f"{persona.nombre} aparece dos veces en el reparto. "
                "Deja una sola línea por persona."
            )
        personas_vistas.add(persona_id)
        monto = dinero(fila, "monto", "el monto del reparto")
        if monto is FALTA:
            monto = CERO
        repartos.append((persona_id, monto))
    return repartos


def _avisos_del_reparto(trabajo):
    """El reparto no se bloquea nunca: solo se avisa. José Carlos decide."""
    avisos = []
    total = trabajo.total_repartido
    if total > (trabajo.precio_cobrado or CERO):
        avisos.append(
            f"El reparto suma Q{total} y el precio cobrado es "
            f"Q{trabajo.precio_cobrado or CERO}. Se guardó de todos modos."
        )
    elif total > trabajo.ganancia_neta:
        avisos.append(
            f"El reparto suma Q{total} y la ganancia neta es solo "
            f"Q{trabajo.ganancia_neta}. Se guardó de todos modos."
        )
    return avisos


def _aplicar_distribucion(trabajo, repartos):
    trabajo.distribucion.clear()
    db.session.flush()
    for persona_id, monto in repartos:
        trabajo.distribucion.append(
            DistribucionGanancia(persona_id=persona_id, monto=monto)
        )


@bp.get("")
def listar():
    consulta = Trabajo.query

    estado_pago = request.args.get("estado_pago")
    if estado_pago:
        consulta = consulta.filter(Trabajo.estado_pago == estado_pago)

    garantia = request.args.get("es_garantia")
    if garantia is not None and garantia != "":
        consulta = consulta.filter(
            Trabajo.es_garantia.is_(garantia.lower() in ("1", "true", "si", "sí"))
        )

    equipo_id = request.args.get("equipo_id", type=int)
    if equipo_id:
        consulta = consulta.filter(Trabajo.equipo_id == equipo_id)

    cliente_id = request.args.get("cliente_id", type=int)
    if cliente_id:
        consulta = (
            consulta.join(Equipo, Trabajo.equipo_id == Equipo.id)
            .join(Sucursal, Equipo.sucursal_id == Sucursal.id)
            .filter(Sucursal.cliente_id == cliente_id)
        )

    desde = request.args.get("desde")
    hasta = request.args.get("hasta")
    if desde:
        consulta = consulta.filter(Trabajo.fecha >= fecha({"f": desde}, "f", "la fecha desde"))
    if hasta:
        consulta = consulta.filter(Trabajo.fecha <= fecha({"f": hasta}, "f", "la fecha hasta"))

    trabajos = consulta.order_by(Trabajo.fecha.desc(), Trabajo.id.desc()).all()
    return jsonify([_con_nombres(t) for t in trabajos])


@bp.get("/<int:trabajo_id>")
def ver(trabajo_id):
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    return jsonify(_con_nombres(trabajo))


@bp.post("")
def crear():
    datos = cuerpo()
    trabajo = Trabajo(
        equipo_id=referencia(datos, "equipo_id", "el equipo", Equipo, obligatorio=True),
        tipo_servicio_id=referencia(
            datos, "tipo_servicio_id", "el tipo de servicio", TipoServicio, obligatorio=True
        ),
    )
    _asignar_campos(trabajo, datos)

    repartos = _leer_distribucion(datos)
    db.session.add(trabajo)
    if repartos is not FALTA:
        db.session.flush()
        _aplicar_distribucion(trabajo, repartos)

    avisos = _avisos_del_reparto(trabajo)
    db.session.commit()

    respuesta = _con_nombres(trabajo)
    respuesta["avisos"] = avisos
    return jsonify(respuesta), 201


# Lo que, si cambia en un trabajo ya cobrado, mueve los números de fin de mes.
CAMPOS_SENSIBLES = (
    "equipo_id",
    "tipo_servicio_id",
    "fecha",
    "precio_cobrado",
    "costo_terceros",
    "tercero_nombre",
    "costo_materiales",
    "es_garantia",
)


def _foto_de_cifras(trabajo):
    return (
        {campo: getattr(trabajo, campo) for campo in CAMPOS_SENSIBLES},
        sorted((d.persona_id, d.monto) for d in trabajo.distribucion),
    )


@bp.put("/<int:trabajo_id>")
def editar(trabajo_id):
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    datos = cuerpo()

    # Se guarda cómo estaba antes para saber si de verdad cambió algo: abrir
    # el formulario y guardar sin tocar nada no debe dejar marca.
    estaba_cobrado = trabajo.estado_pago == ESTADO_PAGADO
    antes = _foto_de_cifras(trabajo)

    asignar(trabajo, "equipo_id", referencia(datos, "equipo_id", "el equipo", Equipo))
    asignar(
        trabajo,
        "tipo_servicio_id",
        referencia(datos, "tipo_servicio_id", "el tipo de servicio", TipoServicio),
    )
    _asignar_campos(trabajo, datos)

    repartos = _leer_distribucion(datos)
    if repartos is not FALTA:
        _aplicar_distribucion(trabajo, repartos)

    avisos = _avisos_del_reparto(trabajo)

    if estaba_cobrado and _foto_de_cifras(trabajo) != antes:
        trabajo.editado_despues_de_pago = True
        avisos.append(
            "Este trabajo ya estaba cobrado y se le cambiaron cifras. Queda "
            "marcado para que se note al revisar las cuentas del mes."
        )

    db.session.commit()

    respuesta = _con_nombres(trabajo)
    respuesta["avisos"] = avisos
    return jsonify(respuesta)


def _asignar_campos(trabajo, datos):
    asignar(trabajo, "fecha", fecha(datos, "fecha", "la fecha"))
    asignar(trabajo, "descripcion", texto(datos, "descripcion", "la descripción"))
    asignar(trabajo, "precio_cobrado", dinero(datos, "precio_cobrado", "el precio cobrado"))
    asignar(trabajo, "costo_terceros", dinero(datos, "costo_terceros", "el costo de terceros"))
    asignar(
        trabajo,
        "tercero_nombre",
        texto(datos, "tercero_nombre", "el nombre del tercero", maximo=120),
    )
    asignar(
        trabajo, "costo_materiales", dinero(datos, "costo_materiales", "el costo de materiales")
    )
    asignar(
        trabajo, "estado_pago", opcion(datos, "estado_pago", "el estado de pago", ESTADOS_PAGO)
    )
    asignar(trabajo, "es_garantia", booleano(datos, "es_garantia", "la garantía"))


@bp.post("/<int:trabajo_id>/pagar")
def marcar_pagado(trabajo_id):
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    trabajo.estado_pago = ESTADO_PAGADO
    db.session.commit()
    return jsonify(_con_nombres(trabajo))


@bp.post("/<int:trabajo_id>/pendiente")
def marcar_pendiente(trabajo_id):
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    trabajo.estado_pago = ESTADO_PENDIENTE
    db.session.commit()
    return jsonify(_con_nombres(trabajo))


@bp.post("/<int:trabajo_id>/revisado")
def quitar_marca_de_edicion(trabajo_id):
    """Una vez que José Carlos revisó el cambio y le cuadra, la marca se
    quita para que no quede como ruido permanente."""
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    trabajo.editado_despues_de_pago = False
    db.session.commit()
    return jsonify(_con_nombres(trabajo))


@bp.delete("/<int:trabajo_id>")
def eliminar(trabajo_id):
    """A diferencia de clientes y equipos, un trabajo mal anotado sí se borra:
    no es un registro físico que exista en el taller."""
    trabajo = obtener_o_404(Trabajo, trabajo_id, "el trabajo")
    db.session.delete(trabajo)
    db.session.commit()
    return jsonify({"mensaje": "Trabajo eliminado."})

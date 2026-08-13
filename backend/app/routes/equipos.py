"""Equipos: alta con código automático, edición, baja lógica e historial."""

from flask import Blueprint, jsonify, request

from app.calculos import estado_mantenimiento
from app.extensions import db
from app.models import CategoriaEquipo, Cliente, Equipo, Sucursal, Trabajo
from app.models.equipo import ESTADO_ACTIVO, ESTADO_BAJA, generar_codigo_unico
from app.routes._comun import (
    FALTA,
    DatoInvalido,
    asignar,
    cuerpo,
    entero,
    obtener_o_404,
    referencia,
    texto,
)


def _leer_intervalo(datos):
    """Vacío o cero significa "no le programes mantenimiento"."""
    if "intervalo_mantenimiento_meses" not in datos:
        return FALTA
    valor = datos["intervalo_mantenimiento_meses"]
    if valor is None or valor == "" or valor == 0 or valor == "0":
        return None
    meses = entero(
        datos, "intervalo_mantenimiento_meses", "el intervalo de mantenimiento", minimo=1
    )
    if meses > 120:
        raise DatoInvalido("El intervalo de mantenimiento no puede pasar de 120 meses.")
    return meses

bp = Blueprint("equipos", __name__, url_prefix="/api/equipos")


def _con_nombres(equipo):
    """El equipo más los nombres de su categoría, sucursal y cliente, para no
    obligar a la interfaz a pedir cada uno por aparte."""
    datos = equipo.to_dict()
    datos["categoria_nombre"] = equipo.categoria.nombre if equipo.categoria else None
    datos["sucursal_nombre"] = equipo.sucursal.nombre if equipo.sucursal else None
    datos["cliente_id"] = equipo.sucursal.cliente_id if equipo.sucursal else None
    datos["cliente_nombre"] = (
        equipo.sucursal.cliente.nombre
        if equipo.sucursal and equipo.sucursal.cliente
        else None
    )
    return datos


def _leer_especificaciones(datos):
    if "especificaciones" not in datos:
        return FALTA
    valor = datos["especificaciones"]
    if valor is None:
        return {}
    if not isinstance(valor, dict):
        raise DatoInvalido("Las especificaciones no tienen el formato esperado.")
    # Se guardan como texto para que el JSON de la base sea siempre parejo.
    return {str(k): ("" if v is None else str(v)) for k, v in valor.items()}


@bp.get("")
def listar():
    consulta = Equipo.query.join(Sucursal, Equipo.sucursal_id == Sucursal.id)

    estado = request.args.get("estado")
    if estado:
        consulta = consulta.filter(Equipo.estado == estado)

    categoria_id = request.args.get("categoria_id", type=int)
    if categoria_id:
        consulta = consulta.filter(Equipo.categoria_id == categoria_id)

    cliente_id = request.args.get("cliente_id", type=int)
    if cliente_id:
        consulta = consulta.filter(Sucursal.cliente_id == cliente_id)

    sucursal_id = request.args.get("sucursal_id", type=int)
    if sucursal_id:
        consulta = consulta.filter(Equipo.sucursal_id == sucursal_id)

    busqueda = (request.args.get("q") or "").strip()
    if busqueda:
        patron = f"%{busqueda}%"
        consulta = consulta.join(Cliente, Sucursal.cliente_id == Cliente.id).filter(
            db.or_(
                Equipo.codigo_unico.ilike(patron),
                Equipo.marca_modelo.ilike(patron),
                Equipo.ubicacion.ilike(patron),
                Cliente.nombre.ilike(patron),
            )
        )

    equipos = consulta.order_by(Equipo.codigo_unico).all()
    resultado = []
    for equipo in equipos:
        datos = _con_nombres(equipo)
        datos["mantenimiento"] = estado_mantenimiento(equipo)
        resultado.append(datos)
    return jsonify(resultado)


def _con_plantilla(equipo):
    """El equipo más los campos que le tocan por su categoría y el estado de
    su mantenimiento programado."""
    datos = _con_nombres(equipo)
    datos["campos_plantilla"] = [
        c.to_dict() for c in (equipo.categoria.campos if equipo.categoria else [])
    ]
    datos["mantenimiento"] = estado_mantenimiento(equipo)
    return datos


@bp.get("/<int:equipo_id>")
def ver(equipo_id):
    equipo = obtener_o_404(Equipo, equipo_id, "el equipo")
    return jsonify(_con_plantilla(equipo))


@bp.post("")
def crear():
    datos = cuerpo()
    equipo = Equipo(
        codigo_unico=generar_codigo_unico(),
        sucursal_id=referencia(datos, "sucursal_id", "la sucursal", Sucursal, obligatorio=True),
        categoria_id=referencia(
            datos, "categoria_id", "la categoría", CategoriaEquipo, obligatorio=True
        ),
        estado=ESTADO_ACTIVO,
        especificaciones={},
    )
    asignar(equipo, "marca_modelo", texto(datos, "marca_modelo", "la marca o modelo", maximo=160))
    asignar(equipo, "ubicacion", texto(datos, "ubicacion", "la ubicación", maximo=160))
    asignar(equipo, "especificaciones", _leer_especificaciones(datos))
    asignar(equipo, "intervalo_mantenimiento_meses", _leer_intervalo(datos))
    db.session.add(equipo)
    db.session.commit()
    return jsonify(_con_nombres(equipo)), 201


@bp.put("/<int:equipo_id>")
def editar(equipo_id):
    """El código único nunca se edita: es la etiqueta pegada al equipo."""
    equipo = obtener_o_404(Equipo, equipo_id, "el equipo")
    datos = cuerpo()
    asignar(equipo, "sucursal_id", referencia(datos, "sucursal_id", "la sucursal", Sucursal))
    asignar(
        equipo,
        "categoria_id",
        referencia(datos, "categoria_id", "la categoría", CategoriaEquipo),
    )
    asignar(equipo, "marca_modelo", texto(datos, "marca_modelo", "la marca o modelo", maximo=160))
    asignar(equipo, "ubicacion", texto(datos, "ubicacion", "la ubicación", maximo=160))
    asignar(equipo, "especificaciones", _leer_especificaciones(datos))
    asignar(equipo, "intervalo_mantenimiento_meses", _leer_intervalo(datos))
    db.session.commit()
    return jsonify(_con_nombres(equipo))


@bp.post("/<int:equipo_id>/baja")
def dar_de_baja(equipo_id):
    """Los equipos no se borran nunca: quedan dados de baja y conservan su
    historial de trabajos."""
    equipo = obtener_o_404(Equipo, equipo_id, "el equipo")
    equipo.estado = ESTADO_BAJA
    db.session.commit()
    return jsonify(_con_nombres(equipo))


@bp.post("/<int:equipo_id>/reactivar")
def reactivar(equipo_id):
    equipo = obtener_o_404(Equipo, equipo_id, "el equipo")
    equipo.estado = ESTADO_ACTIVO
    db.session.commit()
    return jsonify(_con_nombres(equipo))


@bp.get("/<int:equipo_id>/historial")
def historial(equipo_id):
    """Todos los trabajos del equipo, del más reciente al más viejo."""
    equipo = obtener_o_404(Equipo, equipo_id, "el equipo")
    trabajos = (
        Trabajo.query.filter_by(equipo_id=equipo.id)
        .order_by(Trabajo.fecha.desc(), Trabajo.id.desc())
        .all()
    )
    return jsonify(
        {
            "equipo": _con_plantilla(equipo),
            "trabajos": [
                dict(
                    t.to_dict(incluir_distribucion=True, incluir_partes=True),
                    tipo_servicio_nombre=t.tipo_servicio.nombre if t.tipo_servicio else None,
                )
                for t in trabajos
            ],
        }
    )

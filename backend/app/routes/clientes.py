"""Clientes: alta, edición, baja lógica, y sus equipos."""

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import Cliente, Equipo, Sucursal, Trabajo
from app.models.cliente import ESTADO_ACTIVO, ESTADO_BAJA
from app.models.equipo import ESTADO_ACTIVO as EQUIPO_ACTIVO
from app.models.trabajo import CERO, ESTADO_PENDIENTE
from app.routes._comun import asignar, cuerpo, obtener_o_404, texto

bp = Blueprint("clientes", __name__, url_prefix="/api/clientes")

# Casi todos los clientes son personas con una sola dirección, no empresas con
# varios locales. Para que no tengan que aprender qué es una sucursal, cada
# cliente nace con una y la dirección que se escribe en el formulario del
# cliente es la de ella. Las sucursales solo salen a la vista cuando un cliente
# de verdad tiene más de un local.
SUCURSAL_UNICA = "Principal"


def _sucursal_unica(cliente):
    """La sucursal del cliente cuando solo tiene una — la que sigue el mismo
    hilo que la dirección del cliente. Devuelve None si tiene varias, porque
    ahí ya no hay una sola dirección que sincronizar."""
    return cliente.sucursales[0] if len(cliente.sucursales) == 1 else None


def _cuentas_por_cliente():
    """Para cada cliente: cuántos equipos activos tiene, cuándo fue la última
    vez que se le hizo un trabajo, y cuánto le falta pagar.

    Va en la lista porque es lo que se anda buscando al abrirla —a quién hay
    que ir a cobrar—, y verlo obligaba a entrar cliente por cliente.
    """
    equipos = dict(
        db.session.query(Sucursal.cliente_id, db.func.count(Equipo.id))
        .join(Equipo, Equipo.sucursal_id == Sucursal.id)
        .filter(Equipo.estado == EQUIPO_ACTIVO)
        .group_by(Sucursal.cliente_id)
        .all()
    )
    visitas = dict(
        db.session.query(Sucursal.cliente_id, db.func.max(Trabajo.fecha))
        .join(Equipo, Equipo.sucursal_id == Sucursal.id)
        .join(Trabajo, Trabajo.equipo_id == Equipo.id)
        .group_by(Sucursal.cliente_id)
        .all()
    )

    # Lo pendiente se suma en Python y no en SQL porque `total_cobrado` es el
    # servicio más los repuestos vendidos, y eso se calcula en el modelo.
    # Solo pasan por aquí los trabajos sin cobrar, que son pocos por diseño.
    saldos = {}
    pendientes = (
        db.session.query(Trabajo, Sucursal.cliente_id)
        .join(Equipo, Trabajo.equipo_id == Equipo.id)
        .join(Sucursal, Equipo.sucursal_id == Sucursal.id)
        .filter(Trabajo.estado_pago == ESTADO_PENDIENTE, Trabajo.es_garantia.is_(False))
        .all()
    )
    for trabajo, cliente_id in pendientes:
        saldos[cliente_id] = saldos.get(cliente_id, CERO) + trabajo.total_cobrado

    return equipos, visitas, saldos


@bp.get("")
def listar():
    consulta = Cliente.query
    estado = request.args.get("estado")
    if estado:
        consulta = consulta.filter(Cliente.estado == estado)
    busqueda = (request.args.get("q") or "").strip()
    if busqueda:
        patron = f"%{busqueda}%"
        consulta = consulta.filter(
            db.or_(
                Cliente.nombre.ilike(patron),
                Cliente.telefono.ilike(patron),
                Cliente.direccion.ilike(patron),
                Cliente.nit.ilike(patron),
            )
        )
    equipos, visitas, saldos = _cuentas_por_cliente()
    resultado = []
    for cliente in consulta.order_by(Cliente.nombre).all():
        visita = visitas.get(cliente.id)
        resultado.append(
            dict(
                cliente.to_dict(),
                cantidad_equipos=equipos.get(cliente.id, 0),
                ultima_visita=visita.isoformat() if visita else None,
                por_cobrar=float(saldos.get(cliente.id, CERO)),
            )
        )
    return jsonify(resultado)


@bp.get("/<int:cliente_id>")
def ver(cliente_id):
    cliente = obtener_o_404(Cliente, cliente_id, "el cliente")
    datos = cliente.to_dict()
    datos["sucursales"] = [s.to_dict() for s in cliente.sucursales]
    return jsonify(datos)


@bp.post("")
def crear():
    datos = cuerpo()
    cliente = Cliente(
        nombre=texto(datos, "nombre", "el nombre del cliente", obligatorio=True, maximo=120),
        estado=ESTADO_ACTIVO,
    )
    asignar(cliente, "telefono", texto(datos, "telefono", "el teléfono", maximo=40))
    asignar(cliente, "direccion", texto(datos, "direccion", "la dirección", maximo=255))
    asignar(cliente, "nit", texto(datos, "nit", "el NIT", maximo=30))
    db.session.add(cliente)
    db.session.flush()
    db.session.add(
        Sucursal(
            cliente_id=cliente.id,
            nombre=SUCURSAL_UNICA,
            direccion=cliente.direccion,
        )
    )
    db.session.commit()
    return jsonify(cliente.to_dict()), 201


@bp.put("/<int:cliente_id>")
def editar(cliente_id):
    cliente = obtener_o_404(Cliente, cliente_id, "el cliente")
    datos = cuerpo()
    asignar(
        cliente,
        "nombre",
        texto(datos, "nombre", "el nombre del cliente", obligatorio="nombre" in datos, maximo=120),
    )
    asignar(cliente, "telefono", texto(datos, "telefono", "el teléfono", maximo=40))
    asignar(cliente, "direccion", texto(datos, "direccion", "la dirección", maximo=255))
    asignar(cliente, "nit", texto(datos, "nit", "el NIT", maximo=30))
    if "direccion" in datos:
        unica = _sucursal_unica(cliente)
        if unica is not None:
            unica.direccion = cliente.direccion
    db.session.commit()
    return jsonify(cliente.to_dict())


@bp.post("/<int:cliente_id>/baja")
def dar_de_baja(cliente_id):
    """Los clientes no se borran nunca: quedan dados de baja y su historial
    de equipos y trabajos se conserva."""
    cliente = obtener_o_404(Cliente, cliente_id, "el cliente")
    cliente.estado = ESTADO_BAJA
    db.session.commit()
    return jsonify(cliente.to_dict())


@bp.post("/<int:cliente_id>/reactivar")
def reactivar(cliente_id):
    cliente = obtener_o_404(Cliente, cliente_id, "el cliente")
    cliente.estado = ESTADO_ACTIVO
    db.session.commit()
    return jsonify(cliente.to_dict())


@bp.get("/<int:cliente_id>/equipos")
def equipos_del_cliente(cliente_id):
    """Todos los equipos del cliente, agrupados por sucursal."""
    cliente = obtener_o_404(Cliente, cliente_id, "el cliente")
    resultado = []
    for sucursal in cliente.sucursales:
        equipos = (
            Equipo.query.filter_by(sucursal_id=sucursal.id)
            .order_by(Equipo.codigo_unico)
            .all()
        )
        datos = sucursal.to_dict()
        datos["equipos"] = [
            dict(e.to_dict(), categoria_nombre=e.categoria.nombre if e.categoria else None)
            for e in equipos
        ]
        resultado.append(datos)
    return jsonify(
        {
            "cliente": cliente.to_dict(),
            "sucursales": resultado,
        }
    )

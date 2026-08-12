"""Clientes: alta, edición, baja lógica, y sus equipos."""

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import Cliente, Equipo, Sucursal
from app.models.cliente import ESTADO_ACTIVO, ESTADO_BAJA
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
    return jsonify([c.to_dict() for c in consulta.order_by(Cliente.nombre).all()])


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

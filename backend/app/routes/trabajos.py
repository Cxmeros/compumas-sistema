"""Trabajos hechos a un equipo, con su reparto de ganancia."""

from decimal import Decimal

from flask import Blueprint, jsonify, request

from app.extensions import db
from app.models import (
    Cliente,
    DistribucionGanancia,
    Equipo,
    InventarioParte,
    Persona,
    Sucursal,
    TipoServicio,
    Trabajo,
    TrabajoParte,
)
from app.models.trabajo import CERO, ESTADO_PAGADO, ESTADO_PENDIENTE
from app.routes._comun import (
    FALTA,
    Conflicto,
    DatoInvalido,
    asignar,
    booleano,
    cuerpo,
    dinero,
    entero,
    fecha,
    obtener_o_404,
    opcion,
    referencia,
    texto,
)

ESTADOS_PAGO = (ESTADO_PAGADO, ESTADO_PENDIENTE)

bp = Blueprint("trabajos", __name__, url_prefix="/api/trabajos")


def _con_nombres(trabajo, incluir_detalle=True):
    """El trabajo con los nombres que la pantalla necesita mostrar.

    El detalle son las líneas hijas —el reparto y las partes usadas—, que las
    listas de resumen no necesitan.
    """
    datos = trabajo.to_dict(
        incluir_distribucion=incluir_detalle, incluir_partes=incluir_detalle
    )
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
    if total > trabajo.total_cobrado:
        avisos.append(
            f"El reparto suma Q{total} y lo cobrado al cliente es "
            f"Q{trabajo.total_cobrado}. Se guardó de todos modos."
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


def _leer_partes(datos):
    """Lee las partes de inventario usadas.

    Devuelve una lista de (parte_id, cantidad, precio_unitario), donde el
    precio puede venir como FALTA: entonces manda el del catálogo.
    """
    if "partes" not in datos:
        return FALTA
    lista = datos["partes"]
    if lista is None:
        return []
    if not isinstance(lista, list):
        raise DatoInvalido("Las partes usadas no tienen el formato esperado.")

    lineas = []
    partes_vistas = set()
    for fila in lista:
        if not isinstance(fila, dict):
            raise DatoInvalido("Una de las líneas de partes no es válida.")
        parte_id = referencia(
            fila, "parte_id", "la parte del inventario", InventarioParte, obligatorio=True
        )
        parte = db.session.get(InventarioParte, parte_id)
        if parte_id in partes_vistas:
            raise DatoInvalido(
                f"{parte.nombre} aparece dos veces en las partes usadas. "
                "Sume las unidades en una sola línea."
            )
        partes_vistas.add(parte_id)

        cantidad = entero(fila, "cantidad", "la cantidad de la parte", minimo=1)
        if cantidad is FALTA:
            cantidad = 1
        if cantidad < 1:
            raise DatoInvalido(
                f"Falta decir cuántas unidades de {parte.nombre} se usaron. "
                "Si no se usó ninguna, quítela de la lista."
            )

        precio = dinero(fila, "precio_unitario", "el precio de la parte")
        lineas.append((parte_id, cantidad, precio))
    return lineas


def _unidades(cantidad):
    return f"{cantidad} unidad" if cantidad == 1 else f"{cantidad} unidades"


def _revisar_existencia(faltantes):
    """El trabajo no se guarda si el inventario no da. La pantalla recibe el
    detalle para poder ofrecer la corrección de la existencia en el momento.
    """
    if not faltantes:
        return
    detalle = "; ".join(
        f"de {f['nombre']} quedan {_unidades(f['disponible'])} y hacen falta "
        f"{_unidades(f['necesita'])}"
        for f in faltantes
    )
    raise Conflicto(
        f"No hay existencia suficiente en el inventario: {detalle}. "
        "Corrija la existencia o la cantidad usada y vuelva a guardar.",
        faltantes=faltantes,
    )


def _aplicar_partes(trabajo, lineas):
    """Deja el trabajo con exactamente las partes indicadas y mueve el
    inventario por la diferencia.

    Se trabaja por diferencia y no descontando de cero para que editar un
    trabajo devuelva al inventario lo que se le quita: quitar una parte que
    no se había usado tiene que reponer la existencia, no dejarla perdida.
    """
    antes = {p.parte_id: p for p in trabajo.partes}
    ahora = {parte_id: (cantidad, precio) for parte_id, cantidad, precio in lineas}

    faltantes = []
    for parte_id, (cantidad, _precio) in ahora.items():
        linea = antes.get(parte_id)
        pedidas = cantidad - (linea.cantidad if linea else 0)
        if pedidas <= 0:
            continue
        parte = db.session.get(InventarioParte, parte_id)
        if parte.cantidad_disponible < pedidas:
            faltantes.append(
                {
                    "parte_id": parte.id,
                    "nombre": parte.nombre,
                    "disponible": parte.cantidad_disponible,
                    "necesita": pedidas,
                }
            )
    _revisar_existencia(faltantes)

    for parte_id in set(antes) | set(ahora):
        parte = db.session.get(InventarioParte, parte_id)
        usadas_antes = antes[parte_id].cantidad if parte_id in antes else 0
        pedidas_ahora = ahora[parte_id][0] if parte_id in ahora else 0
        parte.cantidad_disponible -= pedidas_ahora - usadas_antes

    for parte_id, linea in antes.items():
        if parte_id not in ahora:
            trabajo.partes.remove(linea)

    for parte_id, (cantidad, precio) in ahora.items():
        parte = db.session.get(InventarioParte, parte_id)
        if parte_id in antes:
            # La línea que ya existía conserva el costo con el que se guardó;
            # el precio solo cambia si la pantalla mandó uno nuevo.
            antes[parte_id].cantidad = cantidad
            if precio is not FALTA:
                antes[parte_id].precio_unitario = precio
        else:
            trabajo.partes.append(
                TrabajoParte(
                    parte_id=parte_id,
                    cantidad=cantidad,
                    costo_unitario=parte.costo_unitario or CERO,
                    # Sin precio explícito manda el del catálogo.
                    precio_unitario=(
                        parte.precio_venta or CERO if precio is FALTA else precio
                    ),
                )
            )


def _devolver_partes_al_inventario(trabajo):
    """Regresa al inventario todo lo que el trabajo tenía tomado."""
    for linea in trabajo.partes:
        parte = db.session.get(InventarioParte, linea.parte_id)
        if parte is not None:
            parte.cantidad_disponible += linea.cantidad


def _avisos_del_inventario(trabajo):
    """Avisa cuando una parte usada dejó la existencia en el mínimo o abajo.

    Esto no bloquea nada: el trabajo ya se guardó y las partes ya salieron
    de la bodega. Es para que José Carlos sepa que toca reponer.
    """
    avisos = []
    for linea in trabajo.partes:
        parte = linea.parte or db.session.get(InventarioParte, linea.parte_id)
        if parte is None or not parte.esta_baja:
            continue
        if parte.cantidad_disponible == 0:
            avisos.append(f"Se acabó la existencia de {parte.nombre}.")
        else:
            avisos.append(
                f"Quedan {_unidades(parte.cantidad_disponible)} de {parte.nombre}: "
                "ya está en el mínimo."
            )
    return avisos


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
    busqueda = (request.args.get("q") or "").strip()

    # El equipo y su cliente se enganchan una sola vez aunque hagan falta para
    # las dos cosas: repetir el join duplicaría las filas del resultado.
    if cliente_id or busqueda:
        consulta = consulta.join(Equipo, Trabajo.equipo_id == Equipo.id).join(
            Sucursal, Equipo.sucursal_id == Sucursal.id
        )
    if cliente_id:
        consulta = consulta.filter(Sucursal.cliente_id == cliente_id)
    if busqueda:
        patron = f"%{busqueda}%"
        consulta = consulta.join(Cliente, Sucursal.cliente_id == Cliente.id).outerjoin(
            TipoServicio, Trabajo.tipo_servicio_id == TipoServicio.id
        ).filter(
            db.or_(
                Equipo.codigo_unico.ilike(patron),
                Equipo.marca_modelo.ilike(patron),
                Cliente.nombre.ilike(patron),
                Trabajo.descripcion.ilike(patron),
                Trabajo.tercero_nombre.ilike(patron),
                TipoServicio.nombre.ilike(patron),
            )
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
    partes = _leer_partes(datos)
    db.session.add(trabajo)
    db.session.flush()
    if repartos is not FALTA:
        _aplicar_distribucion(trabajo, repartos)
    if partes is not FALTA:
        _aplicar_partes(trabajo, partes)

    # Las partes ya están aplicadas: el aviso del reparto compara contra la
    # ganancia con el costo del inventario ya descontado.
    avisos = _avisos_del_reparto(trabajo) + _avisos_del_inventario(trabajo)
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
        # Las partes usadas también mueven la ganancia del mes: lo que
        # costaron y lo que se cobró por ellas.
        sorted((p.parte_id, p.cantidad, p.precio_unitario) for p in trabajo.partes),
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

    partes = _leer_partes(datos)
    if partes is not FALTA:
        _aplicar_partes(trabajo, partes)

    avisos = _avisos_del_reparto(trabajo) + _avisos_del_inventario(trabajo)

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
    # Si el trabajo nunca existió, las partes nunca salieron de la bodega.
    _devolver_partes_al_inventario(trabajo)
    devueltas = len(trabajo.partes)
    db.session.delete(trabajo)
    db.session.commit()

    mensaje = "Trabajo eliminado."
    if devueltas:
        mensaje += " Las partes que tenía anotadas volvieron al inventario."
    return jsonify({"mensaje": mensaje})

"""Ayudas compartidas por los blueprints.

Los mensajes de error los lee José Carlos directamente en pantalla, así que
van en español y sin vocabulario técnico: "Falta el nombre del cliente" en
vez de "field 'nombre' is required".
"""

from datetime import date
from decimal import Decimal, InvalidOperation

from flask import jsonify, render_template, request
from sqlalchemy.exc import IntegrityError

from app.extensions import db

# Marca "este campo no vino en la petición". Se distingue de None, que sí es
# un valor: mandar null borra el dato, no mandar nada lo deja como estaba.
FALTA = object()

CENTAVOS = Decimal("0.01")


class DatoInvalido(Exception):
    """Se convierte en una respuesta 400 con el mensaje tal cual."""

    def __init__(self, mensaje):
        super().__init__(mensaje)
        self.mensaje = mensaje


class Conflicto(Exception):
    """Se convierte en una respuesta 409: el dato está bien escrito, pero
    choca con el estado actual del sistema.

    Los datos extra viajan junto al mensaje para que la pantalla pueda
    ofrecer la corrección en el momento en vez de solo decir que no.
    """

    def __init__(self, mensaje, **extra):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.extra = extra


def error(mensaje, codigo=400):
    return jsonify({"error": mensaje}), codigo


def cuerpo():
    """Devuelve el JSON de la petición como diccionario."""
    datos = request.get_json(silent=True)
    if datos is None:
        return {}
    if not isinstance(datos, dict):
        raise DatoInvalido("Los datos enviados no tienen el formato esperado.")
    return datos


def asignar(objeto, atributo, valor):
    """Asigna solo si el campo venía en la petición."""
    if valor is not FALTA:
        setattr(objeto, atributo, valor)


def texto(datos, campo, etiqueta, obligatorio=False, maximo=None):
    if campo not in datos:
        if obligatorio:
            raise DatoInvalido(f"Falta {etiqueta}.")
        return FALTA
    valor = datos[campo]
    if valor is None:
        valor = ""
    if not isinstance(valor, str):
        raise DatoInvalido(f"{etiqueta.capitalize()} debe ser texto.")
    valor = valor.strip()
    if not valor:
        if obligatorio:
            raise DatoInvalido(f"{etiqueta.capitalize()} no puede quedar vacío.")
        return None
    if maximo and len(valor) > maximo:
        raise DatoInvalido(
            f"{etiqueta.capitalize()} es muy largo: máximo {maximo} caracteres."
        )
    return valor


def dinero(datos, campo, etiqueta):
    if campo not in datos:
        return FALTA
    valor = datos[campo]
    if valor is None or valor == "":
        return Decimal("0.00")
    if isinstance(valor, bool):
        raise DatoInvalido(f"{etiqueta.capitalize()} debe ser una cantidad.")
    try:
        cantidad = Decimal(str(valor)).quantize(CENTAVOS)
    except (InvalidOperation, ValueError):
        raise DatoInvalido(
            f"{etiqueta.capitalize()} debe ser una cantidad, por ejemplo 150.00."
        )
    if cantidad < 0:
        raise DatoInvalido(f"{etiqueta.capitalize()} no puede ser negativo.")
    return cantidad


def entero(datos, campo, etiqueta, minimo=None):
    if campo not in datos:
        return FALTA
    valor = datos[campo]
    if valor is None or valor == "":
        return 0
    if isinstance(valor, bool):
        raise DatoInvalido(f"{etiqueta.capitalize()} debe ser un número entero.")
    try:
        numero = int(valor)
    except (TypeError, ValueError):
        raise DatoInvalido(f"{etiqueta.capitalize()} debe ser un número entero.")
    if minimo is not None and numero < minimo:
        raise DatoInvalido(f"{etiqueta.capitalize()} no puede ser menor que {minimo}.")
    return numero


def booleano(datos, campo, etiqueta):
    if campo not in datos:
        return FALTA
    valor = datos[campo]
    if isinstance(valor, bool):
        return valor
    if isinstance(valor, str):
        limpio = valor.strip().lower()
        if limpio in ("true", "1", "si", "sí"):
            return True
        if limpio in ("false", "0", "no", ""):
            return False
    raise DatoInvalido(f"{etiqueta.capitalize()} solo puede ser sí o no.")


def fecha(datos, campo, etiqueta):
    if campo not in datos:
        return FALTA
    valor = datos[campo]
    if not valor:
        return date.today()
    if isinstance(valor, date):
        return valor
    try:
        return date.fromisoformat(str(valor))
    except ValueError:
        raise DatoInvalido(
            f"{etiqueta.capitalize()} debe tener el formato AAAA-MM-DD, "
            "por ejemplo 2026-08-11."
        )


def opcion(datos, campo, etiqueta, validas):
    if campo not in datos:
        return FALTA
    valor = datos[campo]
    if valor not in validas:
        opciones = " o ".join(validas)
        raise DatoInvalido(f"{etiqueta.capitalize()} solo puede ser {opciones}.")
    return valor


def referencia(datos, campo, etiqueta, modelo, obligatorio=False):
    """Valida que el id apunte a un registro que existe. Devuelve el id."""
    if campo not in datos:
        if obligatorio:
            raise DatoInvalido(f"Falta {etiqueta}.")
        return FALTA
    valor = datos[campo]
    if valor is None or valor == "":
        raise DatoInvalido(f"Falta {etiqueta}.")
    try:
        identificador = int(valor)
    except (TypeError, ValueError):
        raise DatoInvalido(f"{etiqueta.capitalize()} no es válido.")
    if db.session.get(modelo, identificador) is None:
        raise DatoInvalido(f"No se encontró {etiqueta}.")
    return identificador


def obtener_o_404(modelo, identificador, etiqueta):
    objeto = db.session.get(modelo, identificador)
    if objeto is None:
        raise DatoInvalido(f"No se encontró {etiqueta}.")
    return objeto


def registrar_errores(app):
    """Respuestas de error en JSON para todo lo que cuelgue de /api."""

    @app.errorhandler(DatoInvalido)
    def _dato_invalido(exc):
        codigo = 404 if exc.mensaje.startswith("No se encontró") else 400
        return error(exc.mensaje, codigo)

    @app.errorhandler(Conflicto)
    def _conflicto(exc):
        # Se deshace lo que la petición alcanzó a tocar: si el inventario no
        # alcanzaba, no puede quedar media existencia descontada.
        db.session.rollback()
        return jsonify({"error": exc.mensaje, **exc.extra}), 409

    @app.errorhandler(404)
    def _no_encontrado(_exc):
        if request.path.startswith("/api"):
            return error("Esa dirección no existe en el sistema.", 404)
        # Las páginas responden con una pantalla, no con JSON.
        return render_template("404.html", seccion=None), 404

    @app.errorhandler(405)
    def _metodo_no_permitido(_exc):
        return error("Esa acción no está permitida en esta dirección.", 405)

    @app.errorhandler(IntegrityError)
    def _choque_en_la_base(_exc):
        """Red de seguridad: si algo se le escapa a las validaciones, el
        usuario ve un mensaje entendible y no una pantalla de error."""
        db.session.rollback()
        return error(
            "No se pudo guardar porque el dato choca con otro que ya existe "
            "o que está en uso.",
            409,
        )

    @app.errorhandler(500)
    def _error_interno(_exc):
        db.session.rollback()
        return error(
            "Ocurrió un error inesperado y no se guardó nada. "
            "Vuelve a intentarlo.",
            500,
        )

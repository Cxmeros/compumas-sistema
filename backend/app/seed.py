"""Catálogos iniciales.

Se corre una sola vez con `flask seed`. Es idempotente: si un catálogo ya
tiene el registro, no lo duplica, así que se puede volver a correr sin miedo.
"""

import click

from app.extensions import db
from app.models import CategoriaEquipo, Persona, TipoServicio

CATEGORIAS_EQUIPO = [
    "Computadora",
    "Laptop",
    "Impresora",
    "Consola",
    "UPS",
]

TIPOS_SERVICIO = [
    "Mantenimiento preventivo",
    "Mantenimiento correctivo",
    "Reparación",
    "Instalación de programas",
    "Instalación de sistema operativo",
    "Venta de equipo",
    "Instalación de cable de red",
]

PERSONAS = [
    "José Carlos",
    "Jonathan",
]


def _agregar_faltantes(modelo, nombres):
    """Inserta solo los nombres que aún no existen. Devuelve cuántos agregó."""
    existentes = {n for (n,) in db.session.query(modelo.nombre).all()}
    nuevos = [modelo(nombre=n) for n in nombres if n not in existentes]
    db.session.add_all(nuevos)
    return len(nuevos)


def cargar_catalogos():
    """Carga los catálogos base y devuelve un resumen de lo agregado."""
    resumen = {
        "categorias_equipo": _agregar_faltantes(CategoriaEquipo, CATEGORIAS_EQUIPO),
        "tipos_servicio": _agregar_faltantes(TipoServicio, TIPOS_SERVICIO),
        "personas": _agregar_faltantes(Persona, PERSONAS),
    }
    db.session.commit()
    return resumen


def registrar_comandos(app):
    @app.cli.command("seed")
    def comando_seed():
        """Carga los catálogos iniciales en la base de datos."""
        resumen = cargar_catalogos()
        for catalogo, cantidad in resumen.items():
            click.echo(f"{catalogo}: {cantidad} registro(s) agregado(s)")
        if not any(resumen.values()):
            click.echo("Los catálogos ya estaban completos, no se agregó nada.")

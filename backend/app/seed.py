"""Catálogos iniciales.

Se corre una sola vez con `flask seed`. Es idempotente: si un catálogo ya
tiene el registro, no lo duplica, así que se puede volver a correr sin miedo.
"""

import click

from app.extensions import db
from app.models import CategoriaEquipo, Persona, PlantillaCampo, TipoServicio

CATEGORIAS_EQUIPO = [
    "Computadora",
    "Laptop",
    "Impresora",
    "Consola",
    "UPS",
]

# (nombre, reinicia el reloj del mantenimiento programado)
TIPOS_SERVICIO = [
    ("Mantenimiento preventivo", True),
    ("Mantenimiento correctivo", False),
    ("Reparación", False),
    ("Instalación de programas", False),
    ("Instalación de sistema operativo", False),
    ("Venta de equipo", False),
    ("Instalación de cable de red", False),
]

PERSONAS = [
    "José Carlos",
    "Jonathan",
]

# Punto de partida de los campos de cada categoría. José Carlos los edita
# después desde la interfaz: solo se cargan en categorías que aún no tienen
# ningún campo, así que retocarlos aquí no deshace lo que él haya cambiado.
PLANTILLAS = {
    "Computadora": [
        ("Procesador", "texto"),
        ("Memoria RAM", "texto"),
        ("Almacenamiento", "texto"),
        ("Sistema operativo", "texto"),
        ("Número de serie", "texto"),
    ],
    "Laptop": [
        ("Procesador", "texto"),
        ("Memoria RAM", "texto"),
        ("Almacenamiento", "texto"),
        ("Sistema operativo", "texto"),
        ("Tamaño de pantalla", "texto"),
        ("Número de serie", "texto"),
    ],
    "Impresora": [
        ("Tipo (tinta o láser)", "texto"),
        ("Conexión (USB, red, wifi)", "texto"),
        ("Modelo de cartucho o tóner", "texto"),
        ("Número de serie", "texto"),
    ],
    "Consola": [
        ("Modelo", "texto"),
        ("Almacenamiento", "texto"),
        ("Número de serie", "texto"),
    ],
    "UPS": [
        ("Capacidad en VA", "numero"),
        ("Cantidad de baterías", "numero"),
        ("Número de serie", "texto"),
    ],
}


def _agregar_faltantes(modelo, nombres):
    """Inserta solo los nombres que aún no existen. Devuelve cuántos agregó."""
    existentes = {n for (n,) in db.session.query(modelo.nombre).all()}
    nuevos = [modelo(nombre=n) for n in nombres if n not in existentes]
    db.session.add_all(nuevos)
    return len(nuevos)


def _agregar_tipos_servicio():
    existentes = {n for (n,) in db.session.query(TipoServicio.nombre).all()}
    nuevos = [
        TipoServicio(nombre=nombre, es_mantenimiento=es_mantenimiento)
        for nombre, es_mantenimiento in TIPOS_SERVICIO
        if nombre not in existentes
    ]
    db.session.add_all(nuevos)
    return len(nuevos)


def _cargar_plantillas():
    """Agrega los campos sugeridos solo a las categorías que están vacías."""
    agregados = 0
    for nombre_categoria, campos in PLANTILLAS.items():
        categoria = CategoriaEquipo.query.filter_by(nombre=nombre_categoria).first()
        if categoria is None or categoria.campos:
            continue
        for orden, (nombre_campo, tipo_dato) in enumerate(campos):
            db.session.add(
                PlantillaCampo(
                    categoria_id=categoria.id,
                    nombre_campo=nombre_campo,
                    tipo_dato=tipo_dato,
                    orden=orden,
                )
            )
            agregados += 1
    return agregados


def cargar_catalogos():
    """Carga los catálogos base y devuelve un resumen de lo agregado."""
    resumen = {
        "categorias_equipo": _agregar_faltantes(CategoriaEquipo, CATEGORIAS_EQUIPO),
        "tipos_servicio": _agregar_tipos_servicio(),
        "personas": _agregar_faltantes(Persona, PERSONAS),
    }
    # Las categorías tienen que existir antes de colgarles campos.
    db.session.flush()
    resumen["plantilla_campos"] = _cargar_plantillas()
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

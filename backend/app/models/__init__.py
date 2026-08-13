"""Todos los modelos se importan aquí para que Alembic los vea al generar
las migraciones.
"""

from app.models.cliente import Cliente, Sucursal
from app.models.equipo import (
    CategoriaEquipo,
    Equipo,
    PlantillaCampo,
    generar_codigo_unico,
)
from app.models.inventario import InventarioParte
from app.models.trabajo import (
    DistribucionGanancia,
    Persona,
    TipoServicio,
    Trabajo,
    TrabajoParte,
)

__all__ = [
    "CategoriaEquipo",
    "Cliente",
    "DistribucionGanancia",
    "Equipo",
    "InventarioParte",
    "Persona",
    "PlantillaCampo",
    "Sucursal",
    "TipoServicio",
    "Trabajo",
    "TrabajoParte",
    "generar_codigo_unico",
]

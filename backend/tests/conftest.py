"""Base común de las pruebas.

La base de datos va en memoria: las pruebas nunca tocan
`instance/compumas.db`, que es la base real de José Carlos.
"""

import pytest

from app import create_app
from app.config import Config
from app.extensions import db
from app.models import (
    CategoriaEquipo,
    Cliente,
    Equipo,
    InventarioParte,
    Persona,
    Sucursal,
    TipoServicio,
)


class ConfigPrueba(Config):
    SQLALCHEMY_DATABASE_URI = "sqlite:///:memory:"
    TESTING = True


@pytest.fixture
def app():
    aplicacion = create_app(ConfigPrueba)
    with aplicacion.app_context():
        db.create_all()
        yield aplicacion
        db.session.remove()
        db.drop_all()


@pytest.fixture
def cliente_http(app):
    return app.test_client()


@pytest.fixture
def taller(app):
    """Un taller mínimo pero completo: un equipo al que hacerle trabajos y
    partes en el inventario para usarle."""
    categoria = CategoriaEquipo(nombre="Impresora")
    cliente = Cliente(nombre="Ana López", telefono="55551234")
    db.session.add_all([categoria, cliente])
    db.session.flush()

    sucursal = Sucursal(cliente_id=cliente.id, nombre="Principal")
    db.session.add(sucursal)
    db.session.flush()

    equipo = Equipo(
        codigo_unico="CM-0001",
        sucursal_id=sucursal.id,
        categoria_id=categoria.id,
        marca_modelo="Epson L3110",
    )
    servicio = TipoServicio(nombre="Reparación", es_mantenimiento=False)
    # Costo lo que le costó a Compumás; precio lo que se le cobra al cliente.
    rodillo = InventarioParte(
        nombre="Rodillo de arrastre",
        cantidad_disponible=5,
        cantidad_minima=2,
        costo_unitario="40.00",
        precio_venta="100.00",
    )
    cable = InventarioParte(
        nombre="Cable de poder",
        cantidad_disponible=1,
        costo_unitario="25.00",
        precio_venta="60.00",
    )
    persona = Persona(nombre="José Carlos")
    db.session.add_all([equipo, servicio, rodillo, cable, persona])
    db.session.commit()

    return {
        "equipo_id": equipo.id,
        "servicio_id": servicio.id,
        "rodillo_id": rodillo.id,
        "cable_id": cable.id,
        "persona_id": persona.id,
    }


@pytest.fixture
def existencia():
    """Cuántas unidades quedan de una parte, releídas de la base."""

    def leer(parte_id):
        return db.session.get(InventarioParte, parte_id).cantidad_disponible

    return leer

"""Fábrica de la aplicación Flask (app factory)."""

from flask import Flask
from flask_cors import CORS

from app.config import Config
from app.extensions import db, migrate


def create_app(config_class=Config):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(config_class)

    CORS(app)
    db.init_app(app)
    # render_as_batch: SQLite no soporta ALTER TABLE completo, así que Alembic
    # recrea la tabla en cada cambio de modelo en vez de fallar.
    migrate.init_app(app, db, render_as_batch=True)

    # Importar los modelos para que Alembic los registre en los metadatos.
    from app import models  # noqa: F401

    registrar_blueprints(app)

    from app.routes._comun import registrar_errores

    registrar_errores(app)

    from app.seed import registrar_comandos

    registrar_comandos(app)

    return app


def registrar_blueprints(app):
    from app.routes import (
        catalogos,
        clientes,
        dashboard,
        equipos,
        health,
        inventario,
        paginas,
        personas,
        reportes,
        respaldo,
        sucursales,
        trabajos,
    )

    for blueprint in (
        paginas.bp,
        health.bp,
        clientes.bp,
        sucursales.bp,
        equipos.bp,
        trabajos.bp,
        personas.bp,
        inventario.bp,
        catalogos.bp_categorias,
        catalogos.bp_tipos,
        dashboard.bp,
        reportes.bp,
        respaldo.bp,
    ):
        app.register_blueprint(blueprint)

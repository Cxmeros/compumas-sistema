"""Fábrica de la aplicación Flask (app factory).

Los blueprints de cada módulo se van registrando aquí conforme se construyen.
"""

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

    from app.routes.health import bp as health_bp

    app.register_blueprint(health_bp)

    from app.seed import registrar_comandos

    registrar_comandos(app)

    return app

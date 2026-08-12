"""Fábrica de la aplicación Flask (app factory).

Por ahora solo registra la ruta de salud. Los modelos, las migraciones y los
demás blueprints se van agregando aquí conforme se construyan.
"""

from flask import Flask
from flask_cors import CORS

from app.config import Config


def create_app(config_class=Config):
    app = Flask(__name__, instance_relative_config=True)
    app.config.from_object(config_class)

    CORS(app)

    from app.routes.health import bp as health_bp

    app.register_blueprint(health_bp)

    return app

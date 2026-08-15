"""Punto de entrada del servidor.

Se puede correr con `flask run` o directamente con `python run.py`, que es lo
que hace el archivo Compumas.bat del doble clic.
"""

import os
import sys
from pathlib import Path

from app import create_app
from app.routes.respaldo import respaldar_al_arrancar

app = create_app()

# backend/migrations, calculado desde este archivo y no desde la carpeta en la
# que se esté parado: así funciona igual con doble clic que desde la terminal.
MIGRACIONES = Path(__file__).resolve().parent / "migrations"


def actualizar_base(app):
    """Pone la base al día con la versión del sistema que se acaba de abrir.

    Es lo que hace que actualizar el sistema en la PC de José Carlos sea copiar
    la carpeta encima y nada más: si la versión nueva trae tablas o columnas
    que su base no tiene, se agregan solas al abrir, conservando lo que ya
    tenía adentro. Si la base ya está al día —el caso de todos los días— no
    hace nada.

    Va después del respaldo a propósito: si algo saliera mal, la copia de
    antes de tocar la base ya está guardada.

    Devuelve False si no se pudo, y entonces el sistema no arranca: con la base
    a medias, cada pantalla daría un error distinto y sería peor.
    """
    from alembic.migration import MigrationContext
    from alembic.util.exc import CommandError
    from flask_migrate import upgrade
    from sqlalchemy.exc import SQLAlchemyError

    from app.extensions import db

    def version_de_la_base():
        with app.app_context(), db.engine.connect() as conexion:
            return MigrationContext.configure(conexion).get_current_revision()

    os.environ["COMPUMAS_MIGRACION_CALLADA"] = "1"
    try:
        antes = version_de_la_base()
        with app.app_context():
            upgrade(directory=str(MIGRACIONES))
        if version_de_la_base() != antes:
            print("  Base de datos actualizada a la versión nueva del sistema.")
    except (CommandError, SQLAlchemyError, OSError) as fallo:
        print()
        print("  No se pudo poner al día la base de datos:")
        print(f"    {fallo}")
        print()
        print("  Los datos NO se tocaron y el respaldo de hoy ya está hecho.")
        print("  Avisale a Jonathan antes de seguir usando el sistema.")
        print()
        return False
    return True


if __name__ == "__main__":
    # El respaldo va aquí y no dentro de create_app a propósito: así se hace
    # exactamente cuando José Carlos abre el sistema, y no en cada comando de
    # mantenimiento (`flask db upgrade`, `flask seed`) ni en las pruebas.
    respaldar_al_arrancar(app)

    if not actualizar_base(app):
        sys.exit(1)

    # En la PC de José Carlos el modo de depuración va apagado: el .bat pone
    # FLASK_DEBUG=0. Durante el desarrollo, el .env lo pone en 1.
    modo_depuracion = os.getenv("FLASK_DEBUG", "0") == "1"
    # El puerto es siempre el 5000 salvo que ya esté ocupado y se pase otro
    # por PORT — el .bat no lo usa, es solo para levantar una segunda copia
    # durante el desarrollo.
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5000")), debug=modo_depuracion)

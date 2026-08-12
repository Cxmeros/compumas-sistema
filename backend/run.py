"""Punto de entrada del servidor.

Se puede correr con `flask run` o directamente con `python run.py`, que es lo
que hace el archivo Compumas.bat del doble clic.
"""

import os

from app import create_app
from app.routes.respaldo import respaldar_al_arrancar

app = create_app()


if __name__ == "__main__":
    # El respaldo va aquí y no dentro de create_app a propósito: así se hace
    # exactamente cuando José Carlos abre el sistema, y no en cada comando de
    # mantenimiento (`flask db upgrade`, `flask seed`) ni en las pruebas.
    respaldar_al_arrancar(app)

    # En la PC de José Carlos el modo de depuración va apagado: el .bat pone
    # FLASK_DEBUG=0. Durante el desarrollo, el .env lo pone en 1.
    modo_depuracion = os.getenv("FLASK_DEBUG", "0") == "1"
    # El puerto es siempre el 5000 salvo que ya esté ocupado y se pase otro
    # por PORT — el .bat no lo usa, es solo para levantar una segunda copia
    # durante el desarrollo.
    app.run(host="127.0.0.1", port=int(os.getenv("PORT", "5000")), debug=modo_depuracion)

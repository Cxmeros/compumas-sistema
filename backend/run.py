"""Punto de entrada del servidor.

Se puede correr con `flask run` o directamente con `python run.py`, que es lo
que hace el archivo Compumas.bat del doble clic.
"""

import os

from app import create_app

app = create_app()


if __name__ == "__main__":
    # En la PC de José Carlos el modo de depuración va apagado: el .bat pone
    # FLASK_DEBUG=0. Durante el desarrollo, el .env lo pone en 1.
    modo_depuracion = os.getenv("FLASK_DEBUG", "0") == "1"
    app.run(host="127.0.0.1", port=5000, debug=modo_depuracion)

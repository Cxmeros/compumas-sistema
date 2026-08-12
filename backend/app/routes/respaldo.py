"""Respaldo de la base de datos.

Copia `instance/compumas.db` a `respaldos/compumas_AAAA-MM-DD.db`. Usa la
función de respaldo de SQLite en vez de copiar el archivo a lo bruto, porque
así la copia sale íntegra aunque el sistema esté escribiendo en ese momento.
"""

import sqlite3
from datetime import date
from pathlib import Path

from flask import Blueprint, current_app, jsonify

from app.routes._comun import error

bp = Blueprint("respaldo", __name__, url_prefix="/api/respaldo")

CARPETA_RESPALDOS = "respaldos"


def _ruta_base_de_datos():
    uri = current_app.config["SQLALCHEMY_DATABASE_URI"]
    if not uri.startswith("sqlite:///"):
        return None
    ruta = uri.removeprefix("sqlite:///")
    candidata = Path(ruta)
    if not candidata.is_absolute():
        # Las rutas relativas de SQLite cuelgan de la carpeta instance.
        candidata = Path(current_app.instance_path) / ruta
    return candidata


def _carpeta_respaldos():
    # backend/app/ -> backend/respaldos/
    carpeta = Path(current_app.root_path).parent / CARPETA_RESPALDOS
    carpeta.mkdir(exist_ok=True)
    return carpeta


def _nombre_libre(carpeta):
    """compumas_2026-08-11.db, y si ya existe, ..._2.db, ..._3.db."""
    base = f"compumas_{date.today().isoformat()}"
    destino = carpeta / f"{base}.db"
    intento = 2
    while destino.exists():
        destino = carpeta / f"{base}_{intento}.db"
        intento += 1
    return destino


@bp.post("")
def crear_respaldo():
    origen = _ruta_base_de_datos()
    if origen is None or not origen.exists():
        return error("No se encontró el archivo de la base de datos.", 500)

    carpeta = _carpeta_respaldos()
    destino = _nombre_libre(carpeta)

    conexion_origen = sqlite3.connect(origen)
    conexion_destino = sqlite3.connect(destino)
    try:
        with conexion_destino:
            conexion_origen.backup(conexion_destino)
    finally:
        conexion_destino.close()
        conexion_origen.close()

    return (
        jsonify(
            {
                "mensaje": f"Respaldo guardado como {destino.name}.",
                "archivo": destino.name,
                "carpeta": str(carpeta),
                "tamano_kb": round(destino.stat().st_size / 1024, 1),
            }
        ),
        201,
    )


@bp.get("")
def listar_respaldos():
    carpeta = _carpeta_respaldos()
    archivos = sorted(carpeta.glob("compumas_*.db"), reverse=True)
    return jsonify(
        [
            {
                "archivo": a.name,
                "tamano_kb": round(a.stat().st_size / 1024, 1),
                "fecha": date.fromtimestamp(a.stat().st_mtime).isoformat(),
            }
            for a in archivos
        ]
    )

"""Respaldo de la base de datos.

Corre solo cada vez que se abre el sistema — un botón que hay que acordarse
de presionar tarde o temprano no se usa. El botón manual sigue existiendo
para cuando se quiere una copia antes de hacer algo grande.

Copia con la función de respaldo de SQLite y no con una copia de archivo a
lo bruto, para que la copia salga íntegra aunque el sistema esté escribiendo.
"""

import sqlite3
from datetime import date, datetime
from pathlib import Path

from flask import Blueprint, current_app, jsonify

from app.routes._comun import error

bp = Blueprint("respaldo", __name__, url_prefix="/api/respaldo")

CARPETA_RESPALDOS = "respaldos"
# Cuántas copias se conservan. Las más viejas se van borrando solas para que
# la carpeta no crezca sin control en la PC del taller.
MAXIMO_RESPALDOS = 10


def _ruta_base_de_datos(app):
    uri = app.config["SQLALCHEMY_DATABASE_URI"]
    if not uri.startswith("sqlite:///"):
        return None
    ruta = Path(uri.removeprefix("sqlite:///"))
    if not ruta.is_absolute():
        # Las rutas relativas de SQLite cuelgan de la carpeta instance.
        ruta = Path(app.instance_path) / ruta
    return ruta


def _carpeta_respaldos(app):
    # backend/app/ -> backend/respaldos/
    carpeta = Path(app.root_path).parent / CARPETA_RESPALDOS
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


def _rotar(carpeta):
    """Deja solo las copias más recientes. Devuelve cuántas borró."""
    archivos = sorted(
        carpeta.glob("compumas_*.db"), key=lambda a: a.stat().st_mtime, reverse=True
    )
    sobrantes = archivos[MAXIMO_RESPALDOS:]
    for viejo in sobrantes:
        viejo.unlink(missing_ok=True)
    return len(sobrantes)


def copiar_base(app):
    """Hace la copia y rota las viejas. Devuelve (destino, borradas) o None
    si no hay base que copiar todavía."""
    origen = _ruta_base_de_datos(app)
    if origen is None or not origen.exists() or origen.stat().st_size == 0:
        return None

    carpeta = _carpeta_respaldos(app)
    destino = _nombre_libre(carpeta)

    conexion_origen = sqlite3.connect(origen)
    conexion_destino = sqlite3.connect(destino)
    try:
        with conexion_destino:
            conexion_origen.backup(conexion_destino)
    finally:
        conexion_destino.close()
        conexion_origen.close()

    return destino, _rotar(carpeta)


def respaldar_al_arrancar(app):
    """Se llama desde run.py al abrir el sistema. Si algo sale mal, el
    sistema arranca igual: no poder respaldar no es razón para dejar a José
    Carlos sin poder trabajar."""
    with app.app_context():
        try:
            resultado = copiar_base(app)
        except (sqlite3.Error, OSError) as fallo:
            print(f"  Aviso: no se pudo hacer el respaldo automático ({fallo}).")
            return None
    if resultado is None:
        return None
    destino, borradas = resultado
    print(f"  Respaldo automático: {destino.name}", end="")
    print(f" (se borraron {borradas} copias viejas)" if borradas else "")
    return destino


def ultimo_respaldo(app):
    """La copia más reciente y cuántas hay guardadas, para el aviso del menú
    lateral. Devuelve None si todavía no se ha hecho ninguna."""
    try:
        carpeta = _carpeta_respaldos(app)
        archivos = sorted(
            carpeta.glob("compumas_*.db"), key=lambda a: a.stat().st_mtime, reverse=True
        )
    except OSError:
        return None
    if not archivos:
        return None
    ultimo = archivos[0]
    return {
        "archivo": ultimo.name,
        "fecha": datetime.fromtimestamp(ultimo.stat().st_mtime).isoformat(
            timespec="minutes"
        ),
        "cantidad": len(archivos),
        "maximo": MAXIMO_RESPALDOS,
    }


@bp.post("")
def crear_respaldo():
    resultado = copiar_base(current_app)
    if resultado is None:
        return error("Todavía no hay base de datos que respaldar.", 409)

    destino, borradas = resultado
    mensaje = f"Respaldo guardado como {destino.name}."
    if borradas:
        mensaje += f" Se borraron {borradas} copia(s) vieja(s)."
    return (
        jsonify(
            {
                "mensaje": mensaje,
                "archivo": destino.name,
                "carpeta": str(destino.parent),
                "tamano_kb": round(destino.stat().st_size / 1024, 1),
            }
        ),
        201,
    )


@bp.get("")
def listar_respaldos():
    carpeta = _carpeta_respaldos(current_app)
    archivos = sorted(
        carpeta.glob("compumas_*.db"), key=lambda a: a.stat().st_mtime, reverse=True
    )
    return jsonify(
        {
            "maximo": MAXIMO_RESPALDOS,
            "carpeta": str(carpeta),
            "respaldos": [
                {
                    "archivo": a.name,
                    "tamano_kb": round(a.stat().st_size / 1024, 1),
                    "fecha": datetime.fromtimestamp(a.stat().st_mtime).isoformat(
                        timespec="minutes"
                    ),
                }
                for a in archivos
            ],
        }
    )

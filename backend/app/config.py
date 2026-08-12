"""Configuración de la aplicación.

Todo se lee del archivo .env que está junto a run.py. Las rutas se calculan
relativas a este archivo, nunca absolutas, para que el sistema siga
funcionando si la carpeta se mueve o se copia a otra PC.
"""

import os
from pathlib import Path

from dotenv import load_dotenv

# backend/app/config.py -> backend/
DIRECTORIO_BASE = Path(__file__).resolve().parent.parent

load_dotenv(DIRECTORIO_BASE / ".env")


class Config:
    SECRET_KEY = os.getenv("SECRET_KEY", "clave-de-desarrollo")
    SQLALCHEMY_DATABASE_URI = os.getenv("DATABASE_URL", "sqlite:///compumas.db")
    SQLALCHEMY_TRACK_MODIFICATIONS = False

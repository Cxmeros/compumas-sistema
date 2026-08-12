"""Ruta de salud: sirve para confirmar que el servidor está levantado."""

from flask import Blueprint, jsonify

bp = Blueprint("health", __name__)


@bp.get("/health")
def health():
    return jsonify({"status": "ok"})

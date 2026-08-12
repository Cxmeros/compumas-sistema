"""Partes y repuestos que el taller tiene en existencia."""

from decimal import Decimal

from app.extensions import db

CERO = Decimal("0.00")


class InventarioParte(db.Model):
    __tablename__ = "inventario_partes"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(160), nullable=False)
    # Texto libre (memoria, disco, cable...), no es la categoría de equipos.
    categoria = db.Column(db.String(80))
    cantidad_disponible = db.Column(db.Integer, nullable=False, default=0)
    costo_unitario = db.Column(db.Numeric(10, 2), nullable=False, default=CERO)

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "categoria": self.categoria,
            "cantidad_disponible": self.cantidad_disponible,
            "costo_unitario": float(self.costo_unitario or CERO),
        }

    def __repr__(self):
        return f"<InventarioParte {self.id} {self.nombre}>"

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
    # Cuando la existencia baja hasta aquí, el sistema avisa. Cero = no avisar.
    cantidad_minima = db.Column(db.Integer, nullable=False, default=0)
    costo_unitario = db.Column(db.Numeric(10, 2), nullable=False, default=CERO)

    @property
    def esta_baja(self):
        return self.cantidad_minima > 0 and self.cantidad_disponible <= self.cantidad_minima

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "categoria": self.categoria,
            "cantidad_disponible": self.cantidad_disponible,
            "cantidad_minima": self.cantidad_minima,
            "esta_baja": self.esta_baja,
            "costo_unitario": float(self.costo_unitario or CERO),
        }

    def __repr__(self):
        return f"<InventarioParte {self.id} {self.nombre}>"

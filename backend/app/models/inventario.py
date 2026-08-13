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
    # Lo que le costó la parte a Compumás.
    costo_unitario = db.Column(db.Numeric(10, 2), nullable=False, default=CERO)
    # Lo que se le cobra al cliente por ella. El repuesto no es solo un gasto:
    # se vende, y esa venta es parte de lo que se cobra por el trabajo. Sale
    # puesto solo al agregar la parte, pero el trabajo puede cambiarlo.
    precio_venta = db.Column(db.Numeric(10, 2), nullable=False, default=CERO)

    @property
    def esta_baja(self):
        return self.cantidad_minima > 0 and self.cantidad_disponible <= self.cantidad_minima

    @property
    def ganancia_unitaria(self):
        return (self.precio_venta or CERO) - (self.costo_unitario or CERO)

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "categoria": self.categoria,
            "cantidad_disponible": self.cantidad_disponible,
            "cantidad_minima": self.cantidad_minima,
            "esta_baja": self.esta_baja,
            "costo_unitario": float(self.costo_unitario or CERO),
            "precio_venta": float(self.precio_venta or CERO),
            "ganancia_unitaria": float(self.ganancia_unitaria),
        }

    def __repr__(self):
        return f"<InventarioParte {self.id} {self.nombre}>"

"""Clientes y sus sucursales."""

from app.extensions import db

ESTADO_ACTIVO = "activo"
ESTADO_BAJA = "dado_de_baja"


class Cliente(db.Model):
    __tablename__ = "clientes"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(120), nullable=False)
    telefono = db.Column(db.String(40))
    # La mayoría de clientes son personas con una sola dirección: la casa a
    # donde se va a traer el equipo. Vive aquí para no obligar a pensar en
    # sucursales, y se copia a la sucursal Principal (ver rutas de clientes).
    direccion = db.Column(db.String(255))
    # No todos los clientes facturan, así que el NIT puede quedar vacío.
    nit = db.Column(db.String(30))
    # Los clientes no se borran nunca, se dan de baja.
    estado = db.Column(db.String(20), nullable=False, default=ESTADO_ACTIVO)

    sucursales = db.relationship(
        "Sucursal", back_populates="cliente", order_by="Sucursal.nombre"
    )

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "telefono": self.telefono,
            "direccion": self.direccion,
            "nit": self.nit,
            "estado": self.estado,
        }

    def __repr__(self):
        return f"<Cliente {self.id} {self.nombre}>"


class Sucursal(db.Model):
    __tablename__ = "sucursales"

    id = db.Column(db.Integer, primary_key=True)
    cliente_id = db.Column(db.Integer, db.ForeignKey("clientes.id"), nullable=False)
    nombre = db.Column(db.String(120), nullable=False)
    direccion = db.Column(db.String(255))

    cliente = db.relationship("Cliente", back_populates="sucursales")
    equipos = db.relationship("Equipo", back_populates="sucursal")

    def to_dict(self):
        return {
            "id": self.id,
            "cliente_id": self.cliente_id,
            "nombre": self.nombre,
            "direccion": self.direccion,
        }

    def __repr__(self):
        return f"<Sucursal {self.id} {self.nombre}>"

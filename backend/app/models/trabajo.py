"""Trabajos hechos a un equipo, y el reparto de ganancia de cada uno."""

from datetime import date
from decimal import Decimal

from app.extensions import db

ESTADO_PAGADO = "pagado"
ESTADO_PENDIENTE = "pendiente"

# El dinero se guarda como Numeric para no arrastrar errores de redondeo de
# los flotantes al sumar precios, costos y repartos.
DINERO = db.Numeric(10, 2)
CERO = Decimal("0.00")


class TipoServicio(db.Model):
    __tablename__ = "tipos_servicio"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(80), nullable=False, unique=True)
    # Marca qué servicios reinician el reloj del mantenimiento programado.
    # Es una bandera y no una comparación por nombre para que renombrar el
    # servicio desde la interfaz no rompa el cálculo en silencio.
    es_mantenimiento = db.Column(db.Boolean, nullable=False, default=False)

    trabajos = db.relationship("Trabajo", back_populates="tipo_servicio")

    def to_dict(self):
        return {
            "id": self.id,
            "nombre": self.nombre,
            "es_mantenimiento": self.es_mantenimiento,
        }

    def __repr__(self):
        return f"<TipoServicio {self.id} {self.nombre}>"


class Persona(db.Model):
    """Quien recibe parte de la ganancia de un trabajo."""

    __tablename__ = "personas"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(120), nullable=False, unique=True)

    def to_dict(self):
        return {"id": self.id, "nombre": self.nombre}

    def __repr__(self):
        return f"<Persona {self.id} {self.nombre}>"


class Trabajo(db.Model):
    __tablename__ = "trabajos"

    id = db.Column(db.Integer, primary_key=True)
    equipo_id = db.Column(db.Integer, db.ForeignKey("equipos.id"), nullable=False)
    tipo_servicio_id = db.Column(
        db.Integer, db.ForeignKey("tipos_servicio.id"), nullable=False
    )
    fecha = db.Column(db.Date, nullable=False, default=date.today)
    descripcion = db.Column(db.Text)
    # Solo el servicio: la mano de obra, la revisión, la venta del equipo. Lo
    # que se cobra por los repuestos vive en cada línea de `trabajo_partes`, y
    # el total que ve el cliente es `total_cobrado`.
    precio_cobrado = db.Column(DINERO, nullable=False, default=CERO)
    costo_terceros = db.Column(DINERO, nullable=False, default=CERO)
    # Solo aplica cuando hubo costo de terceros.
    tercero_nombre = db.Column(db.String(120))
    costo_materiales = db.Column(DINERO, nullable=False, default=CERO)
    estado_pago = db.Column(db.String(20), nullable=False, default=ESTADO_PENDIENTE)
    # Un trabajo en garantía sigue en el historial del equipo, pero no cuenta
    # como ingreso en los reportes.
    es_garantia = db.Column(db.Boolean, nullable=False, default=False)
    # Se enciende si alguien cambia cifras de un trabajo que ya estaba
    # cobrado. Los números de fin de mes ya se habían dado por cerrados, así
    # que el cambio tiene que quedar visible.
    editado_despues_de_pago = db.Column(db.Boolean, nullable=False, default=False)

    equipo = db.relationship("Equipo", back_populates="trabajos")
    tipo_servicio = db.relationship("TipoServicio", back_populates="trabajos")
    distribucion = db.relationship(
        "DistribucionGanancia",
        back_populates="trabajo",
        cascade="all, delete-orphan",
    )
    partes = db.relationship(
        "TrabajoParte",
        back_populates="trabajo",
        cascade="all, delete-orphan",
    )

    @property
    def costo_partes(self):
        """Lo que le costaron a Compumás las partes sacadas del inventario."""
        return sum((p.subtotal_costo for p in self.partes), CERO)

    @property
    def venta_partes(self):
        """Lo que se le cobró al cliente por esas partes.

        El repuesto no es solo un gasto: se le vende. Sin esta suma, poner un
        rodillo de Q40 solo bajaba la ganancia y nunca la subía.
        """
        return sum((p.subtotal_venta for p in self.partes), CERO)

    @property
    def total_cobrado(self):
        """Todo lo que se le cobra al cliente: el servicio más los repuestos.

        `precio_cobrado` es solo el servicio. Este es el número que va en las
        listas y en los ingresos del mes.
        """
        return (self.precio_cobrado or CERO) + self.venta_partes

    @property
    def costo_materiales_total(self):
        """Todo lo gastado en material: lo comprado suelto más el inventario."""
        return (self.costo_materiales or CERO) + self.costo_partes

    @property
    def ganancia_neta(self):
        """No se guarda en la base: se calcula al vuelo cada vez."""
        return (
            self.total_cobrado
            - (self.costo_terceros or CERO)
            - self.costo_materiales_total
        )

    @property
    def total_repartido(self):
        return sum((d.monto or CERO for d in self.distribucion), CERO)

    def to_dict(self, incluir_distribucion=False, incluir_partes=False):
        datos = {
            "id": self.id,
            "equipo_id": self.equipo_id,
            "tipo_servicio_id": self.tipo_servicio_id,
            "fecha": self.fecha.isoformat() if self.fecha else None,
            "descripcion": self.descripcion,
            # Solo el servicio; el total que ve el cliente es total_cobrado.
            "precio_cobrado": float(self.precio_cobrado or CERO),
            "venta_partes": float(self.venta_partes),
            "total_cobrado": float(self.total_cobrado),
            "costo_terceros": float(self.costo_terceros or CERO),
            "tercero_nombre": self.tercero_nombre,
            # El campo escrito a mano: material comprado suelto, que no pasó
            # por el inventario. Las partes del inventario van aparte.
            "costo_materiales": float(self.costo_materiales or CERO),
            "costo_partes": float(self.costo_partes),
            "costo_materiales_total": float(self.costo_materiales_total),
            "estado_pago": self.estado_pago,
            "es_garantia": self.es_garantia,
            "editado_despues_de_pago": self.editado_despues_de_pago,
            "ganancia_neta": float(self.ganancia_neta),
        }
        if incluir_distribucion:
            datos["distribucion"] = [d.to_dict() for d in self.distribucion]
        if incluir_partes:
            datos["partes"] = [p.to_dict() for p in self.partes]
        return datos

    def __repr__(self):
        return f"<Trabajo {self.id} equipo={self.equipo_id}>"


class DistribucionGanancia(db.Model):
    """Cuánto le toca a cada persona de un trabajo.

    Los montos son libres por trabajo, nunca un porcentaje fijo: José Carlos
    decide cuánto le toca a cada quien al momento de cobrar.
    """

    __tablename__ = "distribucion_ganancia"

    id = db.Column(db.Integer, primary_key=True)
    trabajo_id = db.Column(db.Integer, db.ForeignKey("trabajos.id"), nullable=False)
    persona_id = db.Column(db.Integer, db.ForeignKey("personas.id"), nullable=False)
    monto = db.Column(DINERO, nullable=False, default=CERO)

    trabajo = db.relationship("Trabajo", back_populates="distribucion")
    persona = db.relationship("Persona")

    def to_dict(self):
        return {
            "id": self.id,
            "trabajo_id": self.trabajo_id,
            "persona_id": self.persona_id,
            "persona_nombre": self.persona.nombre if self.persona else None,
            "monto": float(self.monto or CERO),
        }

    def __repr__(self):
        return f"<DistribucionGanancia trabajo={self.trabajo_id} monto={self.monto}>"


class TrabajoParte(db.Model):
    """Una parte del inventario que se usó en un trabajo.

    Guardar aquí la línea sirve para dos cosas: descontar la existencia del
    inventario, y dejar anotado en el historial del equipo qué se le puso.
    """

    __tablename__ = "trabajo_partes"

    id = db.Column(db.Integer, primary_key=True)
    trabajo_id = db.Column(db.Integer, db.ForeignKey("trabajos.id"), nullable=False)
    parte_id = db.Column(
        db.Integer, db.ForeignKey("inventario_partes.id"), nullable=False
    )
    cantidad = db.Column(db.Integer, nullable=False, default=1)
    # Copia del costo que tenía la parte el día que se usó, no una lectura del
    # inventario. Si mañana el rodillo sube de Q40 a Q60, el trabajo de agosto
    # tiene que seguir mostrando Q40: si no, cambiarían solos los números de un
    # mes que ya se dio por cerrado. Lo mismo vale para el precio.
    costo_unitario = db.Column(DINERO, nullable=False, default=CERO)
    # Lo que se le cobró al cliente por cada unidad. Empieza en el precio del
    # catálogo, pero se puede ajustar aquí: a veces se le hace precio especial.
    precio_unitario = db.Column(DINERO, nullable=False, default=CERO)

    trabajo = db.relationship("Trabajo", back_populates="partes")
    parte = db.relationship("InventarioParte")

    @property
    def subtotal_costo(self):
        """Lo que le costó a Compumás."""
        return (self.costo_unitario or CERO) * (self.cantidad or 0)

    @property
    def subtotal_venta(self):
        """Lo que se le cobra al cliente."""
        return (self.precio_unitario or CERO) * (self.cantidad or 0)

    def to_dict(self):
        return {
            "id": self.id,
            "trabajo_id": self.trabajo_id,
            "parte_id": self.parte_id,
            "parte_nombre": self.parte.nombre if self.parte else None,
            "cantidad": self.cantidad,
            "costo_unitario": float(self.costo_unitario or CERO),
            "precio_unitario": float(self.precio_unitario or CERO),
            "subtotal_costo": float(self.subtotal_costo),
            "subtotal_venta": float(self.subtotal_venta),
        }

    def __repr__(self):
        return f"<TrabajoParte trabajo={self.trabajo_id} parte={self.parte_id}>"

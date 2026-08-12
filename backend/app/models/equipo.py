"""Equipos, sus categorías y la plantilla de campos de cada categoría."""

from app.extensions import db

ESTADO_ACTIVO = "activo"
ESTADO_BAJA = "dado_de_baja"

PREFIJO_CODIGO = "CM-"


class CategoriaEquipo(db.Model):
    __tablename__ = "categorias_equipo"

    id = db.Column(db.Integer, primary_key=True)
    nombre = db.Column(db.String(80), nullable=False, unique=True)

    campos = db.relationship(
        "PlantillaCampo",
        back_populates="categoria",
        order_by="PlantillaCampo.orden",
        # Los campos no viven sin su categoría: si se borra la categoría (solo
        # posible cuando ningún equipo la usa), se van con ella.
        cascade="all, delete-orphan",
    )
    equipos = db.relationship("Equipo", back_populates="categoria")

    def to_dict(self):
        return {"id": self.id, "nombre": self.nombre}

    def __repr__(self):
        return f"<CategoriaEquipo {self.id} {self.nombre}>"


class PlantillaCampo(db.Model):
    """Define qué campos le tocan a cada categoría de equipo.

    El formulario de equipo se arma leyendo estas filas, por eso `orden`
    manda en cómo se ven los campos en pantalla.
    """

    __tablename__ = "plantilla_campos"

    id = db.Column(db.Integer, primary_key=True)
    categoria_id = db.Column(
        db.Integer, db.ForeignKey("categorias_equipo.id"), nullable=False
    )
    nombre_campo = db.Column(db.String(80), nullable=False)
    # "texto" o "numero" — lo usa el formulario para elegir el tipo de input.
    tipo_dato = db.Column(db.String(20), nullable=False, default="texto")
    orden = db.Column(db.Integer, nullable=False, default=0)

    categoria = db.relationship("CategoriaEquipo", back_populates="campos")

    def to_dict(self):
        return {
            "id": self.id,
            "categoria_id": self.categoria_id,
            "nombre_campo": self.nombre_campo,
            "tipo_dato": self.tipo_dato,
            "orden": self.orden,
        }

    def __repr__(self):
        return f"<PlantillaCampo {self.id} {self.nombre_campo}>"


class Equipo(db.Model):
    __tablename__ = "equipos"

    id = db.Column(db.Integer, primary_key=True)
    codigo_unico = db.Column(db.String(20), nullable=False, unique=True)
    sucursal_id = db.Column(db.Integer, db.ForeignKey("sucursales.id"), nullable=False)
    categoria_id = db.Column(
        db.Integer, db.ForeignKey("categorias_equipo.id"), nullable=False
    )
    marca_modelo = db.Column(db.String(160))
    ubicacion = db.Column(db.String(160))
    # Los equipos no se borran nunca, se dan de baja.
    estado = db.Column(db.String(20), nullable=False, default=ESTADO_ACTIVO)
    # Valores de los campos de la plantilla de su categoría.
    especificaciones = db.Column(db.JSON, nullable=False, default=dict)
    # Cada cuántos meses toca mantenimiento preventivo. Vacío = no se le
    # programa mantenimiento; la próxima fecha no se guarda, se calcula a
    # partir del último mantenimiento hecho.
    intervalo_mantenimiento_meses = db.Column(db.Integer)

    sucursal = db.relationship("Sucursal", back_populates="equipos")
    categoria = db.relationship("CategoriaEquipo", back_populates="equipos")
    trabajos = db.relationship(
        "Trabajo", back_populates="equipo", order_by="Trabajo.fecha.desc()"
    )

    def to_dict(self):
        return {
            "id": self.id,
            "codigo_unico": self.codigo_unico,
            "sucursal_id": self.sucursal_id,
            "categoria_id": self.categoria_id,
            "marca_modelo": self.marca_modelo,
            "ubicacion": self.ubicacion,
            "estado": self.estado,
            "especificaciones": self.especificaciones or {},
            "intervalo_mantenimiento_meses": self.intervalo_mantenimiento_meses,
        }

    def __repr__(self):
        return f"<Equipo {self.codigo_unico}>"


def generar_codigo_unico():
    """Devuelve el siguiente código de etiqueta: CM-0001, CM-0002, ...

    Nunca lo escribe el usuario. Toma el número más alto que ya existe y le
    suma uno, así que los códigos de equipos dados de baja no se reciclan.
    """
    ultimo = (
        db.session.query(Equipo.codigo_unico)
        .order_by(Equipo.id.desc())
        .limit(1)
        .scalar()
    )
    siguiente = 1
    if ultimo:
        try:
            siguiente = int(ultimo.removeprefix(PREFIJO_CODIGO)) + 1
        except ValueError:
            # Código con formato inesperado: seguimos contando por cantidad.
            siguiente = db.session.query(Equipo).count() + 1
    return f"{PREFIJO_CODIGO}{siguiente:04d}"

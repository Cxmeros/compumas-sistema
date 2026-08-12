"""Instancias de las extensiones, separadas de la fábrica para evitar
importaciones circulares entre los modelos y la aplicación.
"""

from flask_migrate import Migrate
from flask_sqlalchemy import SQLAlchemy
from sqlalchemy import MetaData

# Nombres predecibles para llaves foráneas, índices y restricciones. SQLite no
# sabe modificar una tabla existente, así que Alembic tiene que recrearla en
# cada cambio de modelo; para poder hacerlo necesita saber cómo se llama cada
# restricción, y sin esta convención quedarían con nombres automáticos.
convencion_nombres = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}

db = SQLAlchemy(metadata=MetaData(naming_convention=convencion_nombres))
migrate = Migrate()

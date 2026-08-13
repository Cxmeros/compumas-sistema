"""Las partes del inventario que se usan en un trabajo.

Lo que se está protegiendo aquí es que la existencia del inventario siga
cuadrando con la realidad después de crear, corregir y borrar trabajos. Un
error silencioso en estas cuentas descuadra la bodega sin que nadie se dé
cuenta hasta que falta un repuesto.
"""

from app.extensions import db
from app.models import InventarioParte, Trabajo


def crear_trabajo(cliente_http, taller, partes=None, **extra):
    cuerpo = {
        "equipo_id": taller["equipo_id"],
        "tipo_servicio_id": taller["servicio_id"],
        "precio_cobrado": "300.00",
        **extra,
    }
    if partes is not None:
        cuerpo["partes"] = partes
    return cliente_http.post("/api/trabajos", json=cuerpo)


def test_usar_partes_descuenta_la_existencia(cliente_http, taller, existencia):
    respuesta = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 2}]
    )

    assert respuesta.status_code == 201
    assert existencia(taller["rodillo_id"]) == 3

    datos = respuesta.get_json()
    assert datos["costo_partes"] == 80.0
    # 300 cobrados - 80 de partes.
    assert datos["ganancia_neta"] == 220.0
    assert datos["partes"][0]["parte_nombre"] == "Rodillo de arrastre"


def test_el_costo_del_material_suelto_se_suma_al_de_las_partes(cliente_http, taller):
    respuesta = crear_trabajo(
        cliente_http,
        taller,
        partes=[{"parte_id": taller["rodillo_id"], "cantidad": 1}],
        costo_materiales="50.00",
    )

    datos = respuesta.get_json()
    assert datos["costo_materiales"] == 50.0
    assert datos["costo_partes"] == 40.0
    assert datos["costo_materiales_total"] == 90.0
    assert datos["ganancia_neta"] == 210.0


def test_sin_existencia_no_deja_guardar(cliente_http, taller, existencia):
    respuesta = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["cable_id"], "cantidad": 2}]
    )

    assert respuesta.status_code == 409
    datos = respuesta.get_json()
    assert "Cable de poder" in datos["error"]
    # La pantalla necesita el detalle para ofrecer corregir la existencia.
    assert datos["faltantes"][0]["disponible"] == 1
    assert datos["faltantes"][0]["necesita"] == 2

    # Ni el trabajo ni el descuento quedaron a medias.
    assert existencia(taller["cable_id"]) == 1
    assert Trabajo.query.count() == 0


def test_bajar_la_cantidad_devuelve_al_inventario(cliente_http, taller, existencia):
    creado = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 3}]
    ).get_json()
    assert existencia(taller["rodillo_id"]) == 2

    cliente_http.put(
        f"/api/trabajos/{creado['id']}",
        json={"partes": [{"parte_id": taller["rodillo_id"], "cantidad": 1}]},
    )

    assert existencia(taller["rodillo_id"]) == 4


def test_quitar_la_parte_devuelve_todo(cliente_http, taller, existencia):
    creado = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 2}]
    ).get_json()

    respuesta = cliente_http.put(f"/api/trabajos/{creado['id']}", json={"partes": []})

    assert respuesta.status_code == 200
    assert respuesta.get_json()["partes"] == []
    assert existencia(taller["rodillo_id"]) == 5


def test_no_mandar_partes_deja_las_que_ya_tenia(cliente_http, taller, existencia):
    """PUT es actualización parcial: guardar sin tocar las partes no puede
    devolverlas al inventario por su cuenta."""
    creado = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 2}]
    ).get_json()

    respuesta = cliente_http.put(
        f"/api/trabajos/{creado['id']}", json={"descripcion": "Se cambió el rodillo"}
    )

    assert len(respuesta.get_json()["partes"]) == 1
    assert existencia(taller["rodillo_id"]) == 3


def test_borrar_el_trabajo_devuelve_las_partes(cliente_http, taller, existencia):
    creado = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 2}]
    ).get_json()

    cliente_http.delete(f"/api/trabajos/{creado['id']}")

    assert existencia(taller["rodillo_id"]) == 5


def test_el_costo_queda_congelado_al_dia_que_se_uso(cliente_http, taller):
    """Si el repuesto sube de precio, el trabajo viejo tiene que seguir
    mostrando lo que costó ese día: si no, cambiarían solos los números de un
    mes ya cerrado."""
    creado = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 1}]
    ).get_json()

    cliente_http.put(
        f"/api/inventario/{taller['rodillo_id']}", json={"costo_unitario": "90.00"}
    )

    trabajo = cliente_http.get(f"/api/trabajos/{creado['id']}").get_json()
    assert trabajo["partes"][0]["costo_unitario"] == 40.0
    assert trabajo["costo_partes"] == 40.0


def test_avisa_cuando_la_existencia_queda_en_el_minimo(cliente_http, taller):
    respuesta = crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 3}]
    )

    avisos = " ".join(respuesta.get_json()["avisos"])
    assert "Rodillo de arrastre" in avisos


def test_la_misma_parte_dos_veces_se_rechaza(cliente_http, taller):
    respuesta = crear_trabajo(
        cliente_http,
        taller,
        partes=[
            {"parte_id": taller["rodillo_id"], "cantidad": 1},
            {"parte_id": taller["rodillo_id"], "cantidad": 2},
        ],
    )

    assert respuesta.status_code == 400
    assert "dos veces" in respuesta.get_json()["error"]


def test_no_se_borra_una_parte_ya_usada(cliente_http, taller):
    crear_trabajo(
        cliente_http, taller, partes=[{"parte_id": taller["rodillo_id"], "cantidad": 1}]
    )

    respuesta = cliente_http.delete(f"/api/inventario/{taller['rodillo_id']}")

    assert respuesta.status_code == 409
    assert db.session.get(InventarioParte, taller["rodillo_id"]) is not None


def test_las_partes_cuentan_en_el_reporte_del_mes(cliente_http, taller):
    crear_trabajo(
        cliente_http,
        taller,
        partes=[{"parte_id": taller["rodillo_id"], "cantidad": 2}],
        costo_materiales="10.00",
        fecha="2026-08-05",
    )

    reporte = cliente_http.get("/api/reportes/mensual?mes=2026-08").get_json()

    assert reporte["costo_partes"] == 80.0
    assert reporte["costo_materiales_sueltos"] == 10.0
    assert reporte["costo_materiales"] == 90.0
    assert reporte["ganancia_neta"] == 210.0


def test_cambiar_las_partes_de_un_trabajo_cobrado_deja_marca(cliente_http, taller):
    creado = crear_trabajo(
        cliente_http,
        taller,
        partes=[{"parte_id": taller["rodillo_id"], "cantidad": 1}],
        estado_pago="pagado",
    ).get_json()

    respuesta = cliente_http.put(
        f"/api/trabajos/{creado['id']}",
        json={"partes": [{"parte_id": taller["rodillo_id"], "cantidad": 2}]},
    )

    assert respuesta.get_json()["editado_despues_de_pago"] is True


def test_guardar_sin_tocar_nada_no_deja_marca(cliente_http, taller):
    creado = crear_trabajo(
        cliente_http,
        taller,
        partes=[{"parte_id": taller["rodillo_id"], "cantidad": 1}],
        estado_pago="pagado",
    ).get_json()

    respuesta = cliente_http.put(
        f"/api/trabajos/{creado['id']}",
        json={"partes": [{"parte_id": taller["rodillo_id"], "cantidad": 1}]},
    )

    assert respuesta.get_json()["editado_despues_de_pago"] is False

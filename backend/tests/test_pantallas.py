"""Lo que la interfaz nueva le pide al backend.

Son tres cosas que antes no existían: el resumen que alimenta el menú lateral
en todas las pantallas, la búsqueda de trabajos por texto que usa el buscador
general, y las cuentas que la lista de clientes muestra en sus columnas.
"""


def test_resumen_cuenta_lo_que_hay_por_atender(cliente_http, taller):
    # Un trabajo sin cobrar y una parte que se dejó por debajo del mínimo.
    cliente_http.post(
        "/api/trabajos",
        json={
            "equipo_id": taller["equipo_id"],
            "tipo_servicio_id": taller["servicio_id"],
            "fecha": "2026-08-10",
            "precio_cobrado": "300.00",
            "estado_pago": "pendiente",
            "partes": [{"parte_id": taller["rodillo_id"], "cantidad": 4}],
        },
    )

    datos = cliente_http.get("/api/resumen").get_json()

    assert datos["trabajos_pendientes"] == 1
    # Del rodillo quedaba 1 con mínimo 2: entra en la cuenta del inventario.
    assert datos["inventario_bajo"] == 1
    assert datos["trabajos_editados"] == 0
    # El respaldo se mira en la carpeta, no en la base: sin ninguna copia
    # hecha viene en nulo y la tarjeta del menú lo dice, en vez de inventarse
    # una fecha.
    assert "respaldo" in datos
    if datos["respaldo"] is not None:
        assert {"archivo", "fecha", "cantidad"} <= set(datos["respaldo"])


def test_buscar_trabajos_por_texto(cliente_http, taller):
    cliente_http.post(
        "/api/trabajos",
        json={
            "equipo_id": taller["equipo_id"],
            "tipo_servicio_id": taller["servicio_id"],
            "fecha": "2026-08-10",
            "descripcion": "Cambio de cabezal",
            "precio_cobrado": "300.00",
        },
    )

    # Por el nombre del cliente, por el código del equipo y por la descripción.
    for texto in ("López", "CM-0001", "cabezal", "Reparación"):
        encontrados = cliente_http.get(f"/api/trabajos?q={texto}").get_json()
        assert len(encontrados) == 1, f"no encontró el trabajo buscando «{texto}»"

    assert cliente_http.get("/api/trabajos?q=impresora de otro").get_json() == []


def test_buscar_no_duplica_al_filtrar_tambien_por_cliente(cliente_http, taller):
    """Los dos filtros necesitan el mismo equipo: si se engancha dos veces, el
    trabajo sale repetido en la lista."""
    cliente_http.post(
        "/api/trabajos",
        json={
            "equipo_id": taller["equipo_id"],
            "tipo_servicio_id": taller["servicio_id"],
            "fecha": "2026-08-10",
            "precio_cobrado": "300.00",
        },
    )
    equipo = cliente_http.get("/api/equipos").get_json()[0]

    encontrados = cliente_http.get(
        f"/api/trabajos?q=CM-0001&cliente_id={equipo['cliente_id']}"
    ).get_json()

    assert len(encontrados) == 1


def test_lista_de_clientes_trae_equipos_visita_y_saldo(cliente_http, taller):
    cliente_http.post(
        "/api/trabajos",
        json={
            "equipo_id": taller["equipo_id"],
            "tipo_servicio_id": taller["servicio_id"],
            "fecha": "2026-08-10",
            "precio_cobrado": "300.00",
            "estado_pago": "pendiente",
            # El repuesto también se le cobra, así que suma a lo pendiente.
            "partes": [{"parte_id": taller["rodillo_id"], "cantidad": 1}],
        },
    )

    cliente = cliente_http.get("/api/clientes").get_json()[0]

    assert cliente["cantidad_equipos"] == 1
    assert cliente["ultima_visita"] == "2026-08-10"
    assert cliente["por_cobrar"] == 400.0


def test_el_saldo_no_cuenta_las_garantias(cliente_http, taller):
    cliente_http.post(
        "/api/trabajos",
        json={
            "equipo_id": taller["equipo_id"],
            "tipo_servicio_id": taller["servicio_id"],
            "fecha": "2026-08-10",
            "precio_cobrado": "300.00",
            "estado_pago": "pendiente",
            "es_garantia": True,
        },
    )

    cliente = cliente_http.get("/api/clientes").get_json()[0]

    assert cliente["por_cobrar"] == 0.0


def test_las_pantallas_nuevas_de_inventario_responden(cliente_http, taller):
    assert cliente_http.get("/inventario/nueva").status_code == 200
    assert cliente_http.get(f"/inventario/{taller['rodillo_id']}/editar").status_code == 200

"""Flujo completo sin IA: mensaje -> ficha -> confirmación -> plan -> aprobación -> aviso."""
from datetime import date, timedelta

import pytest

from app import config, db, servicio_mensajes, servicio_planes

HOY = date(2026, 11, 30)          # lunes
MANANA = (HOY + timedelta(days=1)).isoformat()


@pytest.fixture(autouse=True)
def base_temporal(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "RUTA_BD", tmp_path / "prueba.db")
    monkeypatch.setattr(config, "EXTRACTOR", "reglas")
    servicio_mensajes.reiniciar_demo(HOY)


def _decir(productor, texto):
    return servicio_mensajes.recibir(productor, texto, HOY)["respuesta"]


def _cargas(productor):
    with db.sesion() as con:
        return [c for c in servicio_mensajes.listar_cargas(con) if c["productor_id"] == productor]


def test_mensaje_completo_pide_confirmacion_y_registra_con_el_si():
    respuesta = _decir("p07", "Para mañana tengo 40 cajas de tomate en Mairana")
    assert "¿Es correcto?" in respuesta and "40 cajas de tomate" in respuesta
    assert _cargas("p07")[0]["estado"] == "por_confirmar"      # todavía no registra
    assert "registrada" in _decir("p07", "sí")
    carga = _cargas("p07")[0]
    assert carga["estado"] == "confirmada" and carga["peso_kg"] == 800 and carga["fecha_recojo"] == MANANA


def test_mensaje_incompleto_pregunta_un_dato_a_la_vez():
    assert "lugar" in _decir("p07", "tengo 20 qq de papa")
    assert "día" in _decir("p07", "en Samaipata")
    assert "¿Es correcto?" in _decir("p07", "mañana")
    carga = _cargas("p07")[0]
    assert (carga["lugar_recojo"], carga["fecha_recojo"], carga["peso_kg"]) == ("samaipata", MANANA, 920)


def test_unidad_sin_factor_pide_el_peso():
    assert "kilos" in _decir("p07", "mañana mando 15 jabas de durazno desde Mairana")
    assert "¿Es correcto?" in _decir("p07", "unos 300")
    assert _cargas("p07")[0]["peso_kg"] == 300


def test_el_no_descarta_la_carga():
    _decir("p07", "Para mañana tengo 40 cajas de tomate en Mairana")
    _decir("p07", "no")
    assert _cargas("p07")[0]["estado"] == "cancelada"


def test_mensaje_que_no_es_oferta_no_crea_carga():
    _decir("p07", "alguien sabe a cómo está la caja de tomate en el Abasto?")
    assert _cargas("p07") == []


def test_plan_aprobado_avisa_y_la_consulta_usa_el_mismo_monto():
    _decir("p07", "Para mañana tengo 40 cajas de tomate en Mairana")
    _decir("p07", "si")
    with db.sesion() as con:
        plan = servicio_planes.armar(con, MANANA)
    assert plan["totales"]["cargas"] == 8
    assert plan["totales"]["costo_compartido_bs"] < plan["totales"]["costo_solo_bs"]
    parada = next(p for v in plan["viajes"] for p in v["paradas"] if p["productor_id"] == "p07")

    with db.sesion() as con:
        antes = len(servicio_mensajes.hilo(con, "p07"))
        servicio_planes.aprobar(con, plan["id"])
        despues = servicio_mensajes.hilo(con, "p07")
    assert len(despues) == antes + 1 and "Viaje aprobado" in despues[-1]["texto"]

    monto = f"{parada['monto_bs']:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")
    assert monto in _decir("p07", "cuánto me toca pagar?")


def test_cancelacion_pide_confirmacion():
    assert "¿Confirmas" in _decir("p01", "ya no voy a mandar la papa")
    assert "cancelada" in _decir("p01", "sí")
    assert _cargas("p01")[0]["estado"] == "cancelada"

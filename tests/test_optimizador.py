"""Pruebas del optimizador y del reparto con un corredor de ejemplo."""
from app.costos import Camion, Entorno, costo_solo, repartir
from app.optimizador import armar_viajes, costo_optimo_por_fuerza_bruta

KM = {"lejos": 200.0, "medio": 120.0, "cerca": 60.0, "mercado": 0.0}


def _km(a, b):
    return abs(KM[a] - KM[b])


ENTORNO = Entorno(
    diesel_bs_l=20.57,
    camiones=(Camion("chico", "Chico", 1000, 12), Camion("mediano", "Mediano", 5000, 20),
              Camion("grande", "Grande", 10000, 28)),
    km=_km,
)


def _cargas():
    return [
        {"id": 1, "localidad": "lejos", "peso_kg": 2500},
        {"id": 2, "localidad": "lejos", "peso_kg": 2000},
        {"id": 3, "localidad": "medio", "peso_kg": 1500},
        {"id": 4, "localidad": "cerca", "peso_kg": 800},
        {"id": 5, "localidad": "cerca", "peso_kg": 300},
    ]


def test_repartir_suma_exacta():
    montos = repartir(1000.0, [333.33, 333.33, 333.34])
    assert round(sum(montos), 2) == 1000.0


def test_los_montos_suman_el_costo_del_viaje():
    for viaje in armar_viajes(_cargas(), ENTORNO)["viajes"]:
        assert round(sum(p["monto_bs"] for p in viaje["paradas"]), 2) == viaje["costo_bs"]


def test_nadie_paga_mas_que_yendo_solo():
    for viaje in armar_viajes(_cargas(), ENTORNO)["viajes"]:
        for parada in viaje["paradas"]:
            assert parada["monto_bs"] <= parada["costo_solo_bs"] + 0.01


def test_ningun_camion_excede_su_capacidad():
    for viaje in armar_viajes(_cargas(), ENTORNO)["viajes"]:
        assert viaje["peso_kg"] <= viaje["camion"]["capacidad_kg"]


def test_recojo_del_mas_lejano_al_mas_cercano():
    viaje = armar_viajes(_cargas(), ENTORNO)["viajes"][0]
    distancias = [KM[loc] for loc in viaje["localidades"]]
    assert distancias == sorted(distancias, reverse=True)


def test_es_determinista():
    assert armar_viajes(_cargas(), ENTORNO) == armar_viajes(list(reversed(_cargas())), ENTORNO)


def test_carga_que_no_cabe_queda_sin_asignar():
    plan = armar_viajes([{"id": 9, "localidad": "medio", "peso_kg": 12000}], ENTORNO)
    assert plan["viajes"] == [] and len(plan["sin_asignar"]) == 1


def test_una_sola_carga_cuesta_lo_mismo_que_ir_solo():
    plan = armar_viajes([{"id": 1, "localidad": "medio", "peso_kg": 700}], ENTORNO)
    solo = costo_solo("medio", 700, ENTORNO)["costo_bs"]
    assert plan["viajes"][0]["costo_bs"] == round(solo, 2)
    assert plan["viajes"][0]["compartido"] is False


def test_no_comparte_cuando_no_conviene():
    # Dos cargas chicas y cercanas que juntas obligan a un camión más grande.
    cargas = [{"id": 1, "localidad": "cerca", "peso_kg": 900},
              {"id": 2, "localidad": "cerca", "peso_kg": 900}]
    plan = armar_viajes(cargas, ENTORNO)
    total = sum(v["costo_bs"] for v in plan["viajes"])
    solos = sum(costo_solo("cerca", 900, ENTORNO)["costo_bs"] for _ in cargas)
    assert total <= round(solos, 2) + 0.01


def test_heuristica_cerca_del_optimo():
    plan = armar_viajes(_cargas(), ENTORNO)
    heuristica = sum(v["costo_bs"] for v in plan["viajes"])
    optimo = costo_optimo_por_fuerza_bruta(_cargas(), ENTORNO)
    assert heuristica <= optimo * 1.15

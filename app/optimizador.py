"""Arma viajes compartidos. No usa IA: es un algoritmo determinista y auditable.

El corredor es prácticamente una sola carretera, así que el orden de recojo está
forzado (del punto más lejano al más cercano) y el problema se reduce a decidir
qué cargas van juntas en qué camión.
"""
from .costos import (Entorno, camion_para, costo_recorrido, costo_solo, km_ida,
                     ordenar_recojo, repartir)


def _costo_grupo(grupo: list[dict], entorno: Entorno) -> dict | None:
    peso = sum(c["peso_kg"] for c in grupo)
    camion = camion_para(peso, entorno)
    if camion is None:
        return None
    ida = km_ida([c["localidad"] for c in grupo], entorno)
    litros, bolivianos = costo_recorrido(2 * ida, camion, entorno)
    return {"camion": camion, "km_ida": ida, "km_total": 2 * ida,
            "litros": litros, "costo_bs": bolivianos, "peso_kg": peso}


def armar_viajes(cargas: list[dict], entorno: Entorno) -> dict:
    """Agrupa las cargas de un día en viajes.

    Cada carga es un dict con al menos: id, localidad, peso_kg.
    Devuelve {"viajes": [...], "sin_asignar": [...]}.
    """
    sin_asignar, pendientes = [], []
    for carga in cargas:
        solo = costo_solo(carga["localidad"], carga["peso_kg"], entorno)
        if solo is None:
            sin_asignar.append({**carga, "motivo": "Excede la capacidad del camión más grande"})
        else:
            pendientes.append({**carga, "_solo": solo})

    # Del más lejano al más cercano; a igual distancia, primero la carga más pesada.
    pendientes.sort(key=lambda c: (-entorno.km_destino(c["localidad"]), -c["peso_kg"], str(c["id"])))

    viajes = []
    while pendientes:
        # 1. Abre un viaje con la carga más lejana y lo llena con las que quepan.
        grupo, peso = [pendientes[0]], pendientes[0]["peso_kg"]
        for carga in pendientes[1:]:
            if peso + carga["peso_kg"] <= entorno.capacidad_maxima:
                grupo.append(carga)
                peso += carga["peso_kg"]

        # 2. Acepta el grupo solo si compartir cuesta menos que ir cada uno por su
        #    cuenta. Si no, saca la carga más cercana y vuelve a evaluar.
        while len(grupo) > 1:
            costo = _costo_grupo(grupo, entorno)
            if costo["costo_bs"] <= sum(c["_solo"]["costo_bs"] for c in grupo) + 1e-9:
                break
            grupo.pop()

        viajes.append(_construir_viaje(grupo, entorno))
        ids = {c["id"] for c in grupo}
        pendientes = [c for c in pendientes if c["id"] not in ids]

    return {"viajes": viajes, "sin_asignar": sin_asignar}


def _construir_viaje(grupo: list[dict], entorno: Entorno) -> dict:
    costo = _costo_grupo(grupo, entorno)
    solos = [c["_solo"]["costo_bs"] for c in grupo]
    montos = repartir(costo["costo_bs"], solos)
    orden = ordenar_recojo([c["localidad"] for c in grupo], entorno)
    paradas = []
    for carga, solo, monto in zip(grupo, solos, montos):
        limpia = {k: v for k, v in carga.items() if k != "_solo"}
        paradas.append({
            **limpia,
            "orden": orden.index(carga["localidad"]) + 1,
            "costo_solo_bs": round(solo, 2),
            "monto_bs": monto,
            "ahorro_bs": round(solo - monto, 2),
        })
    paradas.sort(key=lambda p: (p["orden"], str(p["id"])))
    camion = costo["camion"]
    return {
        "camion": {"id": camion.id, "alias": camion.alias,
                   "capacidad_kg": camion.capacidad_kg, "consumo_l_100km": camion.consumo_l_100km},
        "localidades": orden,
        "paradas": paradas,
        "compartido": len(grupo) > 1,
        "peso_kg": round(costo["peso_kg"], 1),
        "ocupacion_pct": round(100 * costo["peso_kg"] / camion.capacidad_kg, 1),
        "km_ida": round(costo["km_ida"], 1),
        "km_total": round(costo["km_total"], 1),
        "litros": round(costo["litros"], 1),
        "costo_bs": round(costo["costo_bs"], 2),
        "costo_solo_bs": round(sum(solos), 2),
    }


def costo_optimo_por_fuerza_bruta(cargas: list[dict], entorno: Entorno) -> float:
    """Costo mínimo probando todas las formas de agrupar. Solo para pocas cargas:
    sirve para medir qué tan lejos queda la heurística del óptimo."""
    cargas = [c for c in cargas if costo_solo(c["localidad"], c["peso_kg"], entorno)]
    mejor = [float("inf")]

    def costo_bloque(bloque):
        solos = sum(costo_solo(c["localidad"], c["peso_kg"], entorno)["costo_bs"] for c in bloque)
        junto = _costo_grupo(bloque, entorno)
        return min(solos, junto["costo_bs"]) if junto else solos

    def explorar(i, bloques):
        if i == len(cargas):
            mejor[0] = min(mejor[0], sum(costo_bloque(b) for b in bloques))
            return
        for bloque in bloques:
            bloque.append(cargas[i])
            explorar(i + 1, bloques)
            bloque.pop()
        bloques.append([cargas[i]])
        explorar(i + 1, bloques)
        bloques.pop()

    explorar(0, [])
    return mejor[0]

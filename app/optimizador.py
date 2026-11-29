"""Arma viajes compartidos. No usa IA: es un algoritmo determinista y auditable.

El corredor es prácticamente una sola carretera, así que el orden de recojo está
forzado (del punto más lejano al más cercano) y el problema se reduce a decidir
qué cargas van juntas en qué camión. Se resuelve en dos pasos: un agrupamiento
voraz y una búsqueda local que lo mejora.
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
    pendientes.sort(key=_orden_carga(entorno))

    grupos = _mejorar(_agrupar(pendientes, entorno), entorno)

    viajes = []
    for grupo in grupos:
        grupo.sort(key=_orden_carga(entorno))
        if _conviene_compartir(grupo, entorno):
            viajes.append(_construir_viaje(grupo, entorno))
        else:                       # compartir no baja el costo: cada uno va por su cuenta
            viajes.extend(_construir_viaje([carga], entorno) for carga in grupo)
    viajes.sort(key=lambda v: (-v["km_ida"], -v["peso_kg"], str(v["paradas"][0]["id"])))
    return {"viajes": viajes, "sin_asignar": sin_asignar}


def _orden_carga(entorno: Entorno):
    return lambda c: (-entorno.km_destino(c["localidad"]), -c["peso_kg"], str(c["id"]))


def _suma_solos(grupo: list[dict]) -> float:
    return sum(c["_solo"]["costo_bs"] for c in grupo)


def _conviene_compartir(grupo: list[dict], entorno: Entorno) -> bool:
    if len(grupo) < 2:
        return True
    junto = _costo_grupo(grupo, entorno)
    return junto is not None and junto["costo_bs"] <= _suma_solos(grupo) + 1e-9


def _costo_efectivo(grupo: list[dict], entorno: Entorno) -> float:
    """Lo que cuesta atender a un grupo: juntos si conviene; si no, cada uno solo."""
    if not grupo:
        return 0.0
    junto = _costo_grupo(grupo, entorno)
    solos = _suma_solos(grupo)
    return min(junto["costo_bs"], solos) if junto else solos


def _agrupar(pendientes: list[dict], entorno: Entorno) -> list[list[dict]]:
    """Paso 1, voraz: abre un viaje con la carga más lejana y lo llena con las que quepan."""
    pendientes = list(pendientes)
    grupos = []
    while pendientes:
        grupo, peso = [pendientes[0]], pendientes[0]["peso_kg"]
        for carga in pendientes[1:]:
            if peso + carga["peso_kg"] <= entorno.capacidad_maxima:
                grupo.append(carga)
                peso += carga["peso_kg"]
        # Si compartir cuesta más que ir solos, saca la carga más cercana y reevalúa.
        while not _conviene_compartir(grupo, entorno):
            grupo.pop()
        grupos.append(grupo)
        ids = {c["id"] for c in grupo}
        pendientes = [c for c in pendientes if c["id"] not in ids]
    return grupos


def _mejorar(grupos: list[list[dict]], entorno: Entorno) -> list[list[dict]]:
    """Paso 2, búsqueda local: mueve una carga a otro viaje, o la intercambia con
    otra, mientras eso baje el costo total. Termina porque cada cambio lo reduce."""
    grupos = [list(g) for g in grupos]
    while True:
        mejor_ahorro, mejor_cambio = 1e-6, None
        for i, origen in enumerate(grupos):
            for carga in origen:
                resto = [c for c in origen if c is not carga]
                # Mover la carga a otro viaje o a uno nuevo (j == len(grupos)).
                for j in range(len(grupos) + 1):
                    if j == i:
                        continue
                    destino = grupos[j] if j < len(grupos) else []
                    ahorro = (_costo_efectivo(origen, entorno) + _costo_efectivo(destino, entorno)
                              - _costo_efectivo(resto, entorno) - _costo_efectivo(destino + [carga], entorno))
                    if ahorro > mejor_ahorro:
                        mejor_ahorro, mejor_cambio = ahorro, ("mover", i, j, carga, None)
                # Intercambiarla con una carga de otro viaje.
                for j in range(i + 1, len(grupos)):
                    for otra in grupos[j]:
                        nuevo_i = resto + [otra]
                        nuevo_j = [c for c in grupos[j] if c is not otra] + [carga]
                        ahorro = (_costo_efectivo(origen, entorno) + _costo_efectivo(grupos[j], entorno)
                                  - _costo_efectivo(nuevo_i, entorno) - _costo_efectivo(nuevo_j, entorno))
                        if ahorro > mejor_ahorro:
                            mejor_ahorro, mejor_cambio = ahorro, ("cambiar", i, j, carga, otra)
        if mejor_cambio is None:
            return [g for g in grupos if g]
        tipo, i, j, carga, otra = mejor_cambio
        grupos[i] = [c for c in grupos[i] if c is not carga]
        if tipo == "mover":
            if j == len(grupos):
                grupos.append([])
            grupos[j].append(carga)
        else:
            grupos[j] = [c for c in grupos[j] if c is not otra] + [carga]
            grupos[i].append(otra)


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

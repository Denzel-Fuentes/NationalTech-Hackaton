"""Modelo de costo y regla de reparto. Funciones puras: sin base de datos ni red.

Solo se cuenta el diésel de ida y vuelta. Es un supuesto conservador: deja fuera
peajes, chofer y desgaste, que harían mayor el ahorro de compartir.
"""
from dataclasses import dataclass
from typing import Callable


@dataclass(frozen=True)
class Camion:
    id: str
    alias: str
    capacidad_kg: float
    consumo_l_100km: float


@dataclass(frozen=True)
class Entorno:
    """Todo lo que el cálculo necesita del mundo exterior."""
    diesel_bs_l: float
    camiones: tuple[Camion, ...]          # ordenados de menor a mayor capacidad
    km: Callable[[str, str], float]       # distancia por carretera entre dos puntos
    destino: str = "mercado"

    def km_destino(self, localidad: str) -> float:
        return self.km(localidad, self.destino)

    @property
    def capacidad_maxima(self) -> float:
        return self.camiones[-1].capacidad_kg


def camion_para(peso_kg: float, entorno: Entorno) -> Camion | None:
    """El vehículo más chico donde cabe el peso, o None si no cabe en ninguno."""
    for camion in entorno.camiones:
        if peso_kg <= camion.capacidad_kg:
            return camion
    return None


def ordenar_recojo(localidades: list[str], entorno: Entorno) -> list[str]:
    """Orden de recojo en un corredor lineal: del punto más lejano al más cercano."""
    unicas = sorted(set(localidades), key=lambda loc: (-entorno.km_destino(loc), loc))
    return unicas


def km_ida(localidades: list[str], entorno: Entorno) -> float:
    """Kilómetros desde el primer recojo hasta el destino, pasando por cada parada."""
    ruta = ordenar_recojo(localidades, entorno) + [entorno.destino]
    return sum(entorno.km(a, b) for a, b in zip(ruta, ruta[1:]))


def costo_recorrido(km_total: float, camion: Camion, entorno: Entorno) -> tuple[float, float]:
    """Devuelve (litros, bolivianos) de recorrer km_total con ese camión."""
    litros = km_total * camion.consumo_l_100km / 100
    return litros, litros * entorno.diesel_bs_l


def costo_solo(localidad: str, peso_kg: float, entorno: Entorno) -> dict | None:
    """Línea base: el productor manda su carga por su cuenta, ida y vuelta,
    en el vehículo más chico donde cabe."""
    camion = camion_para(peso_kg, entorno)
    if camion is None:
        return None
    km_total = 2 * entorno.km_destino(localidad)
    litros, bolivianos = costo_recorrido(km_total, camion, entorno)
    return {"camion": camion, "km_total": km_total, "litros": litros, "costo_bs": bolivianos}


def repartir(costo_total: float, costos_solo: list[float]) -> list[float]:
    """Reparte el costo del viaje en proporción a lo que cada uno pagaría solo.

    Propiedades: los montos suman el costo total, y si el viaje cuesta menos
    que la suma de ir solos, nadie paga más que yendo por su cuenta.
    """
    base = sum(costos_solo)
    if base <= 0:
        return [0.0 for _ in costos_solo]
    montos = [round(costo_total * solo / base, 2) for solo in costos_solo]
    # El residuo del redondeo va al que más paga, para que la suma sea exacta.
    residuo = round(costo_total - sum(montos), 2)
    if residuo:
        mayor = max(range(len(montos)), key=lambda i: montos[i])
        montos[mayor] = round(montos[mayor] + residuo, 2)
    return montos

"""Lee los catálogos guardados en datos/: localidades, distancias y parámetros."""
import json
import unicodedata
from functools import lru_cache

from . import config
from .costos import Camion, Entorno


def _leer(nombre: str) -> dict:
    return json.loads((config.DATOS / nombre).read_text(encoding="utf-8"))


def sin_tildes(texto: str) -> str:
    plano = unicodedata.normalize("NFD", texto.lower().strip())
    return "".join(c for c in plano if unicodedata.category(c) != "Mn")


@lru_cache
def localidades() -> list[dict]:
    """Localidades del corredor, de la más lejana a la más cercana al mercado."""
    return _leer("localidades.json")["localidades"]


@lru_cache
def mercado() -> dict:
    return _leer("localidades.json")["mercado"]


@lru_cache
def fuente_distancias() -> dict:
    return _leer("localidades.json")["fuente"]


@lru_cache
def corredor() -> dict:
    return _leer("corredor.geojson")


@lru_cache
def _matriz() -> tuple[dict, dict]:
    datos = _leer("matriz_distancias.json")
    return datos, {ident: i for i, ident in enumerate(datos["ids"])}


def km(origen: str, destino: str) -> float:
    datos, indice = _matriz()
    return datos["km"][indice[origen]][indice[destino]]


def minutos(origen: str, destino: str) -> float:
    datos, indice = _matriz()
    return datos["minutos"][indice[origen]][indice[destino]]


@lru_cache
def parametros() -> dict:
    return _leer("parametros.json")


@lru_cache
def semilla() -> dict:
    return _leer("semilla.json")


@lru_cache
def entorno() -> Entorno:
    p = parametros()
    camiones = sorted((Camion(**c) for c in p["camiones"]["lista"]), key=lambda c: c.capacidad_kg)
    return Entorno(diesel_bs_l=p["diesel_bs_por_litro"]["valor"], camiones=tuple(camiones), km=km)


def id_localidad(nombre: str | None) -> str | None:
    """Convierte 'Los Negros', 'los negros' o 'los_negros' en el id del catálogo."""
    if not nombre:
        return None
    buscado = sin_tildes(nombre).replace("_", " ").replace(" ", "")
    for loc in localidades():
        if buscado in (sin_tildes(loc["nombre"]).replace(" ", ""), loc["id"].replace("_", "")):
            return loc["id"]
    return None


def nombre_localidad(ident: str | None) -> str | None:
    for loc in localidades():
        if loc["id"] == ident:
            return loc["nombre"]
    return None


def factor_kg(unidad: str | None) -> tuple[float | None, bool]:
    """Devuelve (kilos por unidad, es_estimado). Sin factor conocido: (None, True)."""
    factores = parametros()["factores_kg"]
    if unidad in ("kg", "tonelada"):
        return factores["unidades"][unidad], False
    if unidad in factores["unidades"]:
        return factores["unidades"][unidad], True
    if unidad in factores["envases"]:
        return factores["envases"][unidad], True
    return None, True

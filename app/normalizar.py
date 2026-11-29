"""Normalización determinista de una ficha: sin IA, auditable y compartida por
los dos extractores (reglas y modelo de lenguaje)."""
import re
from datetime import date

from . import catalogos
from .catalogos import sin_tildes

UNIDADES = ["kg", "tonelada", "libra", "arroba", "quintal", "caja", "bolsa", "saco",
            "carga", "jaba", "cabeza", "unidad"]
TIPOS_MENSAJE = ["oferta_carga", "consulta_costo", "consulta_horario", "cancelacion", "otro"]
CAMPOS_OBLIGATORIOS = ["producto", "cantidad", "lugar_recojo", "fecha_recojo"]


def nombres_lugares() -> list[str]:
    return [loc["nombre"] for loc in catalogos.localidades()]


def calcular_peso(cantidad_valor, cantidad_unidad) -> tuple[float | None, bool]:
    """Kilos de la carga. Lo calcula el código, nunca el modelo."""
    if cantidad_valor is None or cantidad_unidad is None:
        return None, True
    factor, estimado = catalogos.factor_kg(cantidad_unidad)
    if factor is None:
        return None, True
    return round(float(cantidad_valor) * factor, 1), estimado


def _fecha_valida(texto) -> str | None:
    try:
        return date.fromisoformat(str(texto)).isoformat()
    except (TypeError, ValueError):
        return None


def _hora_valida(texto) -> str | None:
    coincide = re.fullmatch(r"(\d{1,2}):(\d{2})", str(texto or "").strip())
    if not coincide:
        return None
    horas, minutos = int(coincide.group(1)), int(coincide.group(2))
    return f"{horas:02d}:{minutos:02d}" if horas < 24 and minutos < 60 else None


def limpiar_ficha(ficha: dict, texto_original: str = "") -> dict:
    """Valida cada campo contra los catálogos. Lo que no pasa queda vacío:
    es la barrera contra datos inventados."""
    producto = sin_tildes(str(ficha.get("producto") or "")) or None

    try:
        cantidad = float(ficha.get("cantidad_valor")) if ficha.get("cantidad_valor") is not None else None
    except (TypeError, ValueError):
        cantidad = None
    if cantidad is not None and cantidad <= 0:
        cantidad = None
    unidad = ficha.get("cantidad_unidad") if ficha.get("cantidad_unidad") in UNIDADES else None

    lugar_id = catalogos.id_localidad(ficha.get("lugar_recojo"))
    lugar = catalogos.nombre_localidad(lugar_id)

    limpia = {
        "producto": producto,
        "cantidad_valor": int(cantidad) if cantidad is not None and cantidad == int(cantidad) else cantidad,
        "cantidad_unidad": unidad,
        "lugar_recojo": lugar,
        "fecha_recojo": _fecha_valida(ficha.get("fecha_recojo")),
        "hora_recojo": _hora_valida(ficha.get("hora_recojo")),
    }

    # Si el extractor entregó evidencia, debe aparecer literalmente en el mensaje.
    evidencia = ficha.get("evidencia") or {}
    if texto_original and evidencia:
        plano = sin_tildes(texto_original)
        for campo, claves in (("producto", ["producto"]), ("lugar_recojo", ["lugar_recojo"]),
                              ("fecha_recojo", ["fecha_recojo"]),
                              ("cantidad", ["cantidad_valor", "cantidad_unidad"])):
            cita = evidencia.get(campo)
            if cita and sin_tildes(str(cita)) not in plano:
                for clave in claves:
                    limpia[clave] = None
    return limpia


def campos_faltantes(ficha: dict) -> list[str]:
    faltan = []
    if not ficha.get("producto"):
        faltan.append("producto")
    if ficha.get("cantidad_valor") is None or not ficha.get("cantidad_unidad"):
        faltan.append("cantidad")
    if not ficha.get("lugar_recojo"):
        faltan.append("lugar_recojo")
    if not ficha.get("fecha_recojo"):
        faltan.append("fecha_recojo")
    return faltan


def normalizar_resultado(crudo: dict, texto_original: str, extractor: str) -> dict:
    """Deja el resultado de cualquier extractor en el mismo formato."""
    tipo = crudo.get("tipo_mensaje") if crudo.get("tipo_mensaje") in TIPOS_MENSAJE else "otro"
    fichas = []
    if tipo == "oferta_carga":
        fichas = [limpiar_ficha(f, texto_original) for f in (crudo.get("fichas") or [])]
        if not fichas:
            fichas = [limpiar_ficha({}, texto_original)]
    faltan = sorted({campo for ficha in fichas for campo in campos_faltantes(ficha)},
                    key=CAMPOS_OBLIGATORIOS.index)
    return {
        "tipo_mensaje": tipo,
        "idioma": crudo.get("idioma") if crudo.get("idioma") in ("es", "en") else "es",
        "fichas": fichas,
        "campos_faltantes": faltan,
        "extractor": extractor,
    }

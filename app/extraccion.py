"""Elige el extractor: modelo de lenguaje con respaldo en reglas.

Si el modelo falla (sin conexión, sin clave, límite de uso), el sistema sigue
funcionando con las reglas y lo avisa en pantalla.
"""
from datetime import date

import anthropic

from . import config, extraccion_ia, extraccion_reglas


def modo_activo() -> str:
    if config.EXTRACTOR == "reglas":
        return "reglas"
    if config.EXTRACTOR == "ia" or config.hay_clave_ia():
        return "ia"
    return "reglas"


def extraer(texto: str, hoy: date, modo: str | None = None) -> dict:
    modo = modo or modo_activo()
    if modo == "reglas":
        return extraccion_reglas.extraer(texto, hoy)
    try:
        return extraccion_ia.extraer(texto, hoy)
    except anthropic.AuthenticationError:
        motivo = "la clave del modelo no es válida"
    except anthropic.RateLimitError:
        motivo = "el modelo alcanzó su límite de uso"
    except anthropic.APIStatusError as error:
        motivo = f"el modelo respondió con error {error.status_code}"
    except anthropic.APIConnectionError:
        motivo = "no hay conexión con el modelo"
    except Exception as error:  # credenciales ausentes, respuesta sin datos, etc.
        motivo = f"el modelo no está disponible ({type(error).__name__})"
    resultado = extraccion_reglas.extraer(texto, hoy)
    resultado["aviso"] = f"Se usaron las reglas porque {motivo}."
    return resultado

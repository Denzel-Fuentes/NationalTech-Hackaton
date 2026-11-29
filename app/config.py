"""Configuración: rutas del proyecto y variables de entorno."""
import os
from pathlib import Path

from dotenv import load_dotenv

RAIZ = Path(__file__).resolve().parent.parent
load_dotenv(RAIZ / ".env")

DATOS = RAIZ / "datos"
WEB = RAIZ / "web"
EVALUACION = RAIZ / "evaluacion"

# La base queda fuera de la carpeta del proyecto para evitar bloqueos de
# carpetas sincronizadas en la nube.
RUTA_BD = Path(os.getenv("RUTA_BD") or Path.home() / ".viajes_compartidos" / "app.db")

MODELO_IA = os.getenv("MODELO_IA", "claude-opus-5-5")
EXTRACTOR = os.getenv("EXTRACTOR", "auto")  # auto | ia | reglas


def hay_clave_ia() -> bool:
    return bool(os.getenv("ANTHROPIC_API_KEY"))

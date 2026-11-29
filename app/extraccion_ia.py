"""Extractor con modelo de lenguaje (Claude).

La IA se usa solo aquí: para entender texto libre. Su salida pasa después por la
misma validación determinista que las reglas (normalizar.py), y los kilos, los
costos y los montos nunca los calcula el modelo.
"""
import time
from datetime import date
from typing import Literal, Optional

import anthropic
from pydantic import BaseModel

from . import config
from .normalizar import nombres_lugares, normalizar_resultado

DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"]


class Evidencia(BaseModel):
    producto: Optional[str]
    cantidad: Optional[str]
    lugar_recojo: Optional[str]
    fecha_recojo: Optional[str]


class Ficha(BaseModel):
    producto: Optional[str]
    cantidad_valor: Optional[float]
    cantidad_unidad: Optional[Literal["kg", "tonelada", "libra", "arroba", "quintal", "caja",
                                      "bolsa", "saco", "carga", "jaba", "cabeza", "unidad"]]
    lugar_recojo: Optional[str]
    fecha_recojo: Optional[str]
    hora_recojo: Optional[str]
    evidencia: Evidencia


class Extraccion(BaseModel):
    tipo_mensaje: Literal["oferta_carga", "consulta_costo", "consulta_horario", "cancelacion", "otro"]
    idioma: Literal["es", "en"]
    fichas: list[Ficha]


def _instrucciones() -> str:
    lugares = ", ".join(nombres_lugares())
    return f"""Lees mensajes que productores agrícolas de los valles cruceños (Bolivia) envían al \
coordinador de su grupo para mandar carga al mercado mayorista de Santa Cruz. Los mensajes son \
informales, con errores de tipeo, abreviaturas y unidades locales. Algunos llegan en inglés.

Tu única tarea es convertir cada mensaje en datos estructurados. Otro programa valida tu salida y \
hace todos los cálculos, así que un campo vacío es mejor que un valor supuesto: el sistema le \
preguntará al productor lo que falte.

Tipo de mensaje:
- oferta_carga: el productor avisa que tiene carga para enviar.
- consulta_costo: pregunta cuánto le toca pagar por su envío.
- consulta_horario: pregunta a qué hora pasan a recoger.
- cancelacion: avisa que ya no enviará una carga.
- otro: cualquier otra cosa (saludos, precios del mercado, estado del camino). Mencionar un \
producto o un lugar no convierte un mensaje en oferta.

Para una oferta_carga, devuelve una ficha por cada producto distinto. Para los demás tipos, la \
lista de fichas va vacía.

Campos de la ficha:
- producto: en español, minúsculas, singular y sin tildes (tomate, papa, cebolla, zapallo, sandia, \
durazno, frutilla, pimenton, arveja). Corrige errores de tipeo evidentes y traduce si viene en inglés.
- cantidad_valor y cantidad_unidad: tal como lo dijo el productor, sin convertir a kilos. Unidades \
válidas: kg, tonelada, libra, arroba (@), quintal (qq), caja, bolsa, saco, carga, jaba, cabeza, \
unidad. "1.200 kg" son mil doscientos. Si da un rango o una cantidad aproximada entre dos valores \
("30 o 40 cajas"), deja cantidad_valor vacío.
- lugar_recojo: una de estas localidades, escrita exactamente así: {lugares}. Si nombra otro lugar \
o ninguno, deja el campo vacío.
- fecha_recojo: en formato AAAA-MM-DD, resuelta contra la fecha del mensaje. "mañana" es el día \
siguiente; "pasado mañana", dos días después; un día de la semana es su próxima ocurrencia \
estrictamente posterior a la fecha del mensaje; "el 5" es el día 5 del mes en curso, o del \
siguiente si ya pasó. Si la expresión admite más de una fecha o no hay fecha, deja el campo vacío.
- hora_recojo: HH:MM en 24 horas, solo si el productor la dijo.
- evidencia: para producto, cantidad, lugar_recojo y fecha_recojo, copia el fragmento literal del \
mensaje del que sale el valor. Si el campo queda vacío, su evidencia también.

idioma: "es" o "en", según el idioma en que escribió el productor."""


def extraer(texto: str, hoy: date) -> dict:
    """Llama al modelo y devuelve el resultado en el formato común.
    Lanza una excepción de anthropic si la llamada falla; quien llama decide el respaldo."""
    cliente = anthropic.Anthropic()
    inicio = time.perf_counter()
    respuesta = cliente.messages.parse(
        model=config.MODELO_IA,
        max_tokens=8000,
        system=_instrucciones(),
        messages=[{
            "role": "user",
            "content": f"Fecha del mensaje: {hoy.isoformat()} ({DIAS[hoy.weekday()]}).\n\nMensaje:\n{texto}",
        }],
        output_format=Extraccion,
    )
    if respuesta.stop_reason == "refusal" or respuesta.parsed_output is None:
        raise RuntimeError("El modelo no devolvió una extracción")

    crudo = respuesta.parsed_output.model_dump()
    resultado = normalizar_resultado(crudo, texto, "ia")
    resultado["uso"] = {
        "tokens_entrada": respuesta.usage.input_tokens,
        "tokens_salida": respuesta.usage.output_tokens,
        "segundos": round(time.perf_counter() - inicio, 2),
        "modelo": config.MODELO_IA,
    }
    return resultado

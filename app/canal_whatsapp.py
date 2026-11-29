"""Canal de WhatsApp por el entorno de pruebas de Twilio.

Recibe los mensajes por un webhook y responde por la API de Twilio. El teléfono
del productor se guarda solo para poder contestarle: nunca se envía al modelo de
lenguaje ni se muestra completo en pantalla.
"""
import base64
import hashlib
import hmac
import os
import urllib.error
import urllib.parse
import urllib.request
from xml.sax.saxutils import escape

API = "https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"


def _cuenta() -> tuple[str, str]:
    return os.getenv("TWILIO_ACCOUNT_SID", ""), os.getenv("TWILIO_AUTH_TOKEN", "")


def remitente() -> str:
    """Número desde el que responde el asistente (el del entorno de pruebas)."""
    return os.getenv("TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886")


def url_publica() -> str:
    return os.getenv("URL_PUBLICA", "").rstrip("/")


def puede_enviar() -> bool:
    sid, token = _cuenta()
    return bool(sid and token)


def firma_valida(url: str, campos: dict[str, str], firma: str) -> bool:
    """Comprueba que el mensaje viene de Twilio: HMAC-SHA1 de la URL seguida de
    los campos ordenados, con el token de la cuenta como clave."""
    _, token = _cuenta()
    datos = url + "".join(clave + campos[clave] for clave in sorted(campos))
    esperada = base64.b64encode(
        hmac.new(token.encode("utf-8"), datos.encode("utf-8"), hashlib.sha1).digest()).decode()
    return hmac.compare_digest(esperada, firma)


def twiml(texto: str | None = None) -> str:
    """Respuesta al webhook. Con texto, Twilio lo envía como mensaje; vacía, no envía nada."""
    cuerpo = f"<Message>{escape(texto)}</Message>" if texto else ""
    return f'<?xml version="1.0" encoding="UTF-8"?><Response>{cuerpo}</Response>'


def enviar(numero: str, texto: str) -> bool:
    """Envía un mensaje al productor. Devuelve False si no hay cuenta o si falla."""
    sid, token = _cuenta()
    if not (sid and token):
        return False
    datos = urllib.parse.urlencode({"From": remitente(), "To": numero, "Body": texto}).encode("utf-8")
    peticion = urllib.request.Request(API.format(sid=sid), data=datos)
    credencial = base64.b64encode(f"{sid}:{token}".encode("utf-8")).decode()
    peticion.add_header("Authorization", f"Basic {credencial}")
    try:
        with urllib.request.urlopen(peticion, timeout=15) as respuesta:
            return 200 <= respuesta.status < 300
    except (urllib.error.URLError, TimeoutError):
        return False


def alias_de(numero: str) -> str:
    """Alias que se muestra en pantalla: solo los últimos cuatro dígitos."""
    return f"Productor WhatsApp ···{numero[-4:]}"

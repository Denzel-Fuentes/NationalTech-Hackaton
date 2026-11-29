"""Canal de WhatsApp: firma, respuesta al webhook y asociación número-productor."""
import base64
import hashlib
import hmac

import pytest

from app import canal_whatsapp, config, db, servicio_mensajes

NUMERO = "whatsapp:+59170000123"


@pytest.fixture(autouse=True)
def base_temporal(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "RUTA_BD", tmp_path / "prueba.db")
    monkeypatch.setattr(config, "EXTRACTOR", "reglas")
    servicio_mensajes.reiniciar_demo()


def test_twiml_escapa_el_texto():
    assert "<Message>2 &lt; 3 &amp; listo</Message>" in canal_whatsapp.twiml("2 < 3 & listo")
    assert "<Message>" not in canal_whatsapp.twiml()


def test_firma_valida_y_firma_alterada(monkeypatch):
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "secreto")
    url = "https://ejemplo.test/api/webhooks/whatsapp"
    campos = {"From": NUMERO, "Body": "hola"}
    # Firma calculada aparte, como la arma el proveedor: URL + campos ordenados.
    datos = url + "Body" + "hola" + "From" + NUMERO
    firma = base64.b64encode(hmac.new(b"secreto", datos.encode(), hashlib.sha1).digest()).decode()
    assert canal_whatsapp.firma_valida(url, campos, firma)
    assert not canal_whatsapp.firma_valida(url, {**campos, "Body": "otro"}, firma)


def test_sin_cuenta_no_envia(monkeypatch):
    monkeypatch.delenv("TWILIO_ACCOUNT_SID", raising=False)
    monkeypatch.delenv("TWILIO_AUTH_TOKEN", raising=False)
    assert canal_whatsapp.puede_enviar() is False
    assert canal_whatsapp.enviar(NUMERO, "hola") is False


def test_un_numero_nuevo_crea_un_productor_con_alias():
    primero = servicio_mensajes.productor_de_contacto(NUMERO)
    assert servicio_mensajes.productor_de_contacto(NUMERO) == primero     # se reutiliza
    with db.sesion() as con:
        alias = con.execute("SELECT alias FROM productores WHERE id = ?", (primero,)).fetchone()["alias"]
        assert servicio_mensajes.numero_de(con, primero) == NUMERO
    assert alias.endswith("0123") and "5917" not in alias                # no muestra el número completo


def test_el_productor_de_whatsapp_sigue_el_mismo_flujo():
    productor = servicio_mensajes.productor_de_contacto(NUMERO)
    respuesta = servicio_mensajes.recibir(productor, "mañana tengo 500 kilos de papa en Comarapa")["respuesta"]
    assert "¿Es correcto?" in respuesta
    assert "registrada" in servicio_mensajes.recibir(productor, "si")["respuesta"]

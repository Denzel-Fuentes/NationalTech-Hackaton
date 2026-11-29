"""API y servidor de las pantallas.

Arranque:  uvicorn app.main:app --port 8000
"""
import json
import urllib.parse
from datetime import date, timedelta

from fastapi import BackgroundTasks, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import canal_whatsapp, catalogos, config, db, extraccion, servicio_mensajes, servicio_planes

app = FastAPI(title="Viajes compartidos de los valles al mercado mayorista")


class MensajeEntrante(BaseModel):
    productor_id: str
    texto: str


class CambiosCarga(BaseModel):
    producto: str | None = None
    cantidad_valor: float | None = None
    cantidad_unidad: str | None = None
    peso_kg: float | None = None
    lugar_recojo: str | None = None
    fecha_recojo: str | None = None
    estado: str | None = None


class PedidoPlan(BaseModel):
    fecha: str


@app.on_event("startup")
def al_arrancar() -> None:
    servicio_mensajes.asegurar_datos()


@app.get("/api/salud")
def salud() -> dict:
    return {"extractor": extraccion.modo_activo(), "modelo": config.MODELO_IA,
            "hoy": date.today().isoformat(),
            "whatsapp": {"puede_enviar": canal_whatsapp.puede_enviar(),
                         "verifica_firma": bool(canal_whatsapp.url_publica())}}


@app.get("/api/catalogos")
def ver_catalogos() -> dict:
    with db.sesion() as con:
        productores = [dict(f) for f in con.execute("SELECT * FROM productores ORDER BY id")]
    parametros = catalogos.parametros()
    return {
        "localidades": catalogos.localidades(), "mercado": catalogos.mercado(),
        "fuente_distancias": catalogos.fuente_distancias(),
        "camiones": parametros["camiones"], "diesel": parametros["diesel_bs_por_litro"],
        "productores": productores,
        "hoy": date.today().isoformat(),
        "manana": (date.today() + timedelta(days=1)).isoformat(),
    }


@app.get("/api/corredor")
def ver_corredor() -> dict:
    return catalogos.corredor()


@app.post("/api/mensajes")
def recibir_mensaje(mensaje: MensajeEntrante) -> dict:
    """Entrada del chat web. Un adaptador de WhatsApp llamaría al mismo servicio."""
    if not mensaje.texto.strip():
        raise HTTPException(400, "El mensaje está vacío")
    try:
        return servicio_mensajes.recibir(mensaje.productor_id, mensaje.texto.strip())
    except ValueError as error:
        raise HTTPException(404, str(error))


def _atender_whatsapp(productor_id: str, numero: str, texto: str) -> None:
    respuesta = servicio_mensajes.recibir(productor_id, texto)["respuesta"]
    canal_whatsapp.enviar(numero, respuesta)


@app.post("/api/webhooks/whatsapp")
async def webhook_whatsapp(request: Request, tareas: BackgroundTasks) -> Response:
    """Entrada de WhatsApp (Twilio). Usa el mismo servicio que el chat web."""
    cuerpo = (await request.body()).decode("utf-8")
    campos = {clave: valores[0] for clave, valores
              in urllib.parse.parse_qs(cuerpo, keep_blank_values=True).items()}
    if canal_whatsapp.url_publica() and canal_whatsapp.puede_enviar():
        firma = request.headers.get("X-Twilio-Signature", "")
        if not canal_whatsapp.firma_valida(canal_whatsapp.url_publica() + request.url.path, campos, firma):
            raise HTTPException(403, "Firma no válida")

    numero, texto = campos.get("From", ""), campos.get("Body", "").strip()
    if not numero.startswith("whatsapp:"):
        raise HTTPException(400, "Mensaje sin remitente de WhatsApp")

    def xml(contenido: str) -> Response:
        return Response(content=contenido, media_type="application/xml")

    if not texto:
        return xml(canal_whatsapp.twiml("Por ahora solo puedo leer mensajes de texto."))
    productor_id = servicio_mensajes.productor_de_contacto(numero)
    if canal_whatsapp.puede_enviar():
        # Contesta el webhook de inmediato y responde aparte: entender el mensaje
        # con el modelo puede tardar más que el tiempo que espera el proveedor.
        tareas.add_task(_atender_whatsapp, productor_id, numero, texto)
        return xml(canal_whatsapp.twiml())
    return xml(canal_whatsapp.twiml(servicio_mensajes.recibir(productor_id, texto)["respuesta"]))


@app.get("/api/mensajes")
def ver_hilo(productor_id: str) -> list[dict]:
    with db.sesion() as con:
        return servicio_mensajes.hilo(con, productor_id)


@app.get("/api/cargas")
def ver_cargas(fecha: str | None = None) -> list[dict]:
    with db.sesion() as con:
        return servicio_mensajes.listar_cargas(con, fecha)


@app.patch("/api/cargas/{carga_id}")
def corregir_carga(carga_id: int, cambios: CambiosCarga) -> dict:
    with db.sesion() as con:
        try:
            carga = servicio_mensajes.actualizar_carga(con, carga_id, cambios.model_dump(exclude_unset=True))
        except ValueError as error:
            raise HTTPException(400, str(error))
    if carga is None:
        raise HTTPException(404, "Carga no encontrada")
    return carga


@app.post("/api/planes")
def armar_plan(pedido: PedidoPlan) -> dict:
    with db.sesion() as con:
        return servicio_planes.armar(con, pedido.fecha)


@app.get("/api/planes/ultimo")
def ver_ultimo_plan(fecha: str) -> dict | None:
    with db.sesion() as con:
        return servicio_planes.ultimo(con, fecha)


@app.post("/api/planes/{plan_id}/aprobar")
def aprobar_plan(plan_id: int, tareas: BackgroundTasks) -> dict:
    with db.sesion() as con:
        resultado = servicio_planes.aprobar(con, plan_id)
        if resultado is None:
            raise HTTPException(404, "Plan no encontrado")
        plan, avisos = resultado
        # Los productores que escribieron por WhatsApp reciben su aviso por ese canal.
        for productor_id, texto in avisos:
            numero = servicio_mensajes.numero_de(con, productor_id)
            if numero:
                tareas.add_task(canal_whatsapp.enviar, numero, texto)
    return plan


@app.post("/api/demo/reiniciar")
def reiniciar() -> dict:
    servicio_mensajes.reiniciar_demo()
    return {"ok": True}


@app.get("/api/evaluacion")
def ver_evaluacion() -> dict | None:
    archivo = config.EVALUACION / "resultados" / "extraccion.json"
    return json.loads(archivo.read_text(encoding="utf-8")) if archivo.exists() else None


@app.get("/")
def panel() -> FileResponse:
    return FileResponse(config.WEB / "index.html")


@app.get("/chat")
def chat() -> FileResponse:
    return FileResponse(config.WEB / "chat.html")


app.mount("/web", StaticFiles(directory=config.WEB), name="web")

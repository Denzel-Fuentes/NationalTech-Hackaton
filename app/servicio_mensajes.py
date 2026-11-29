"""Conversación con el productor.

El modelo de lenguaje solo entiende el texto. Lo que pasa después lo decide este
código, con reglas fijas: preguntar el dato que falta, pedir confirmación antes
de registrar y responder consultas con números que salen de la base de datos.
"""
import json
import re
from datetime import date, timedelta

from . import canal_whatsapp, catalogos, db, extraccion, extraccion_reglas, servicio_planes, textos
from .catalogos import sin_tildes
from .normalizar import calcular_peso, campos_faltantes, limpiar_ficha, nombres_lugares

AFIRMACIONES = {"si", "sip", "ok", "okay", "correcto", "dale", "ya", "claro", "confirmo", "exacto",
                "yes", "yep", "yeah", "correct", "right"}
NEGACIONES = {"no", "nop", "nope", "incorrecto", "mal"}
ESTADOS_VIVOS = ("incompleta", "por_confirmar", "confirmada")


def _si_o_no(texto: str) -> bool | None:
    palabras = re.findall(r"[a-z]+", sin_tildes(texto))
    if not palabras or len(palabras) > 4:
        return None
    if palabras[0] in AFIRMACIONES:
        return True
    if palabras[0] in NEGACIONES:
        return False
    return None


def _primer_numero(texto: str) -> float | None:
    coincide = re.search(r"\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?", texto)
    return extraccion_reglas._numero(coincide.group(0)) if coincide else None


def _ultima(con, productor_id: str, *estados: str):
    marcas = ",".join("?" * len(estados))
    return con.execute(
        f"SELECT * FROM cargas WHERE productor_id = ? AND estado IN ({marcas}) ORDER BY id DESC LIMIT 1",
        (productor_id, *estados)).fetchone()


def _estado_y_faltantes(carga: dict) -> tuple[str, list[str]]:
    faltan = campos_faltantes({**carga, "lugar_recojo": carga.get("lugar_recojo")})
    if not faltan and carga.get("peso_kg") is None:
        faltan = ["peso"]
    return ("incompleta" if faltan else "por_confirmar"), faltan


def _crear_carga(con, productor_id: str, ficha: dict, resultado: dict, texto: str) -> None:
    peso, estimado = calcular_peso(ficha["cantidad_valor"], ficha["cantidad_unidad"])
    carga = {**ficha, "lugar_recojo": catalogos.id_localidad(ficha["lugar_recojo"]), "peso_kg": peso}
    estado, faltan = _estado_y_faltantes(carga)
    con.execute(
        """INSERT INTO cargas (productor_id, producto, cantidad_valor, cantidad_unidad, peso_kg,
               peso_estimado, lugar_recojo, fecha_recojo, hora_recojo, estado, faltantes,
               extractor, idioma, texto_original)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (productor_id, carga["producto"], carga["cantidad_valor"], carga["cantidad_unidad"], peso,
         int(estimado), carga["lugar_recojo"], carga["fecha_recojo"], carga["hora_recojo"], estado,
         json.dumps(faltan), resultado["extractor"], resultado["idioma"], texto))


def _siguiente_paso(con, productor_id: str, idioma: str) -> str:
    """Pregunta un dato a la vez; con todo completo, pide confirmación."""
    plantilla = textos.t(idioma)
    incompleta = _ultima(con, productor_id, "incompleta")
    if incompleta:
        falta = json.loads(incompleta["faltantes"])[0]
        return plantilla["pregunta"][falta].format(lugares=", ".join(nombres_lugares()))
    pendientes = con.execute(
        "SELECT * FROM cargas WHERE productor_id = ? AND estado = 'por_confirmar' ORDER BY id",
        (productor_id,)).fetchall()
    resumen = "\n".join(textos.resumen_carga(dict(c)) for c in pendientes)
    return plantilla["confirmar"].format(resumen=resumen)


def _completar(con, carga, texto: str, hoy: date) -> tuple[str, str | None, str | None]:
    """El productor responde a una pregunta: se rellena solo lo que faltaba."""
    actual = dict(carga)
    faltan = json.loads(actual["faltantes"])
    extractor, aviso = "reglas", None

    if faltan == ["peso"]:
        kilos = _primer_numero(texto)
        if kilos:
            actual["peso_kg"], actual["peso_estimado"] = kilos, 1
    else:
        nuevos = limpiar_ficha(extraccion_reglas.leer_campos(texto, hoy)["fichas"][0])
        hubo_cambio = _rellenar(actual, nuevos)
        if "cantidad" in faltan and actual["cantidad_valor"] is None and actual["cantidad_unidad"]:
            numero = _primer_numero(texto)      # respuesta suelta como "40"
            if numero:
                actual["cantidad_valor"], hubo_cambio = numero, True
        if not hubo_cambio and extraccion.modo_activo() == "ia":
            # Las reglas no entendieron la respuesta: el modelo relee toda la conversación.
            resultado = extraccion.extraer(f"{actual['texto_original']}\n{texto}", hoy)
            extractor, aviso = resultado["extractor"], resultado.get("aviso")
            if resultado["fichas"]:
                _rellenar(actual, resultado["fichas"][0])
        if actual["peso_kg"] is None:
            actual["peso_kg"], estimado = calcular_peso(actual["cantidad_valor"], actual["cantidad_unidad"])
            actual["peso_estimado"] = int(estimado)

    estado, faltan = _estado_y_faltantes(actual)
    con.execute(
        """UPDATE cargas SET producto=?, cantidad_valor=?, cantidad_unidad=?, peso_kg=?, peso_estimado=?,
               lugar_recojo=?, fecha_recojo=?, hora_recojo=?, estado=?, faltantes=?, texto_original=?
           WHERE id=?""",
        (actual["producto"], actual["cantidad_valor"], actual["cantidad_unidad"], actual["peso_kg"],
         actual["peso_estimado"], actual["lugar_recojo"], actual["fecha_recojo"], actual["hora_recojo"],
         estado, json.dumps(faltan), f"{actual['texto_original']}\n{texto}", actual["id"]))
    return _siguiente_paso(con, actual["productor_id"], actual["idioma"]), extractor, aviso


def _rellenar(actual: dict, nuevos: dict) -> bool:
    """Copia a la carga los campos nuevos que antes estaban vacíos."""
    cambio = False
    for campo in ("producto", "cantidad_valor", "cantidad_unidad", "fecha_recojo", "hora_recojo"):
        if actual.get(campo) is None and nuevos.get(campo) is not None:
            actual[campo], cambio = nuevos[campo], True
    if actual.get("lugar_recojo") is None and nuevos.get("lugar_recojo"):
        actual["lugar_recojo"], cambio = catalogos.id_localidad(nuevos["lugar_recojo"]), True
    return cambio


def _consulta(con, productor_id: str, tipo: str, idioma: str) -> str:
    plantilla = textos.t(idioma)
    hallada = servicio_planes.parada_de(con, productor_id)
    if not hallada:
        return plantilla["sin_plan"]
    parada, _, plan = hallada
    nota = "" if plan["estado"] == "aprobado" else plantilla["por_aprobar"]
    fecha = textos.fecha_legible(plan["fecha"], idioma)
    if tipo == "consulta_costo":
        return plantilla["costo"].format(fecha=fecha, monto=textos.bolivianos(parada["monto_bs"]),
                                         solo=textos.bolivianos(parada["costo_solo_bs"]), nota=nota)
    return plantilla["horario"].format(lugar=parada["localidad_nombre"], fecha=fecha,
                                       hora=parada["hora_recojo"], nota=nota)


def _procesar(con, productor_id: str, texto: str, hoy: date) -> tuple[str, str | None, str | None]:
    respuesta = _si_o_no(texto)

    por_cancelar = _ultima(con, productor_id, "por_cancelar")
    if por_cancelar and respuesta is not None:
        con.execute("UPDATE cargas SET estado = ? WHERE id = ?",
                    ("cancelada" if respuesta else "confirmada", por_cancelar["id"]))
        clave = "cancelada" if respuesta else "no_cancelada"
        return textos.t(por_cancelar["idioma"])[clave], None, None

    por_confirmar = _ultima(con, productor_id, "por_confirmar")
    if por_confirmar and respuesta is not None:
        # Solo se registra después del "sí" del productor.
        con.execute("UPDATE cargas SET estado = ? WHERE productor_id = ? AND estado = 'por_confirmar'",
                    ("confirmada" if respuesta else "cancelada", productor_id))
        clave = "registrada" if respuesta else "descartada"
        return textos.t(por_confirmar["idioma"])[clave], None, None

    incompleta = _ultima(con, productor_id, "incompleta")
    if incompleta:
        return _completar(con, incompleta, texto, hoy)

    resultado = extraccion.extraer(texto, hoy)
    idioma, extractor, aviso = resultado["idioma"], resultado["extractor"], resultado.get("aviso")
    tipo = resultado["tipo_mensaje"]

    if tipo == "oferta_carga":
        for ficha in resultado["fichas"]:
            _crear_carga(con, productor_id, ficha, resultado, texto)
        return _siguiente_paso(con, productor_id, idioma), extractor, aviso

    if tipo in ("consulta_costo", "consulta_horario"):
        return _consulta(con, productor_id, tipo, idioma), extractor, aviso

    if tipo == "cancelacion":
        carga = _ultima(con, productor_id, "confirmada", "notificada")
        if not carga:
            return textos.t(idioma)["sin_carga"], extractor, aviso
        con.execute("UPDATE cargas SET estado = 'por_cancelar' WHERE id = ?", (carga["id"],))
        return textos.t(idioma)["cancelar"].format(
            producto=carga["producto"], fecha=textos.fecha_legible(carga["fecha_recojo"], idioma)
        ), extractor, aviso

    return textos.t(idioma)["otro"], extractor, aviso


def recibir(productor_id: str, texto: str, hoy: date | None = None) -> dict:
    """Punto de entrada de cualquier canal de mensajes."""
    hoy = hoy or date.today()
    with db.sesion() as con:
        if not con.execute("SELECT 1 FROM productores WHERE id = ?", (productor_id,)).fetchone():
            raise ValueError("Productor desconocido")
        respuesta, extractor, aviso = _procesar(con, productor_id, texto, hoy)
        con.execute("INSERT INTO mensajes (productor_id, direccion, texto, extractor, aviso) VALUES (?,?,?,?,?)",
                    (productor_id, "entrante", texto, extractor, aviso))
        con.execute("INSERT INTO mensajes (productor_id, direccion, texto) VALUES (?, 'saliente', ?)",
                    (productor_id, respuesta))
    return {"respuesta": respuesta, "extractor": extractor, "aviso": aviso}


def productor_de_contacto(numero: str) -> str:
    """Productor asociado a un número de WhatsApp. Si escribe por primera vez,
    se crea con un alias: en pantalla nunca aparece el número completo."""
    with db.sesion() as con:
        fila = con.execute("SELECT productor_id FROM contactos WHERE numero = ?", (numero,)).fetchone()
        if fila:
            return fila["productor_id"]
        productor_id = f"w{con.execute('SELECT COUNT(*) FROM contactos').fetchone()[0] + 1:02d}"
        con.execute("INSERT INTO productores (id, alias, localidad) VALUES (?, ?, '')",
                    (productor_id, canal_whatsapp.alias_de(numero)))
        con.execute("INSERT INTO contactos (numero, productor_id) VALUES (?, ?)", (numero, productor_id))
        return productor_id


def numero_de(con, productor_id: str) -> str | None:
    fila = con.execute("SELECT numero FROM contactos WHERE productor_id = ?", (productor_id,)).fetchone()
    return fila["numero"] if fila else None


def hilo(con, productor_id: str) -> list[dict]:
    filas = con.execute("SELECT * FROM mensajes WHERE productor_id = ? ORDER BY id", (productor_id,))
    return [dict(f) for f in filas]


def carga_a_dict(fila) -> dict:
    carga = dict(fila)
    carga["faltantes"] = json.loads(carga["faltantes"] or "[]")
    carga["lugar_nombre"] = catalogos.nombre_localidad(carga["lugar_recojo"])
    carga["peso_estimado"] = bool(carga["peso_estimado"])
    carga["simulada"] = bool(carga["simulada"])
    return carga


def listar_cargas(con, fecha: str | None = None) -> list[dict]:
    consulta = """SELECT c.*, p.alias AS productor_alias FROM cargas c
                  JOIN productores p ON p.id = c.productor_id"""
    filas = con.execute(consulta + (" WHERE c.fecha_recojo = ? OR c.fecha_recojo IS NULL" if fecha else "")
                        + " ORDER BY c.id", (fecha,) if fecha else ()).fetchall()
    return [carga_a_dict(f) for f in filas]


def actualizar_carga(con, carga_id: int, cambios: dict) -> dict | None:
    """Corrección manual del coordinador. Confirmar exige la ficha completa."""
    fila = con.execute("SELECT * FROM cargas WHERE id = ?", (carga_id,)).fetchone()
    if not fila:
        return None
    actual = dict(fila)
    for campo in ("producto", "cantidad_valor", "cantidad_unidad", "fecha_recojo", "peso_kg"):
        if campo in cambios and cambios[campo] not in (None, ""):
            actual[campo] = cambios[campo]
    if cambios.get("lugar_recojo"):
        actual["lugar_recojo"] = catalogos.id_localidad(cambios["lugar_recojo"]) or actual["lugar_recojo"]
    if "peso_kg" not in cambios and actual["peso_kg"] is None:
        actual["peso_kg"], estimado = calcular_peso(actual["cantidad_valor"], actual["cantidad_unidad"])
        actual["peso_estimado"] = int(estimado)
    estado, faltan = _estado_y_faltantes(actual)
    pedido = cambios.get("estado")
    if pedido == "cancelada":
        estado = "cancelada"
    elif pedido == "confirmada":
        if faltan:
            raise ValueError("Faltan datos para confirmar: " + ", ".join(faltan))
        estado = "confirmada"
    elif actual["estado"] in ("confirmada", "notificada", "cancelada") and not faltan:
        estado = actual["estado"]
    con.execute(
        """UPDATE cargas SET producto=?, cantidad_valor=?, cantidad_unidad=?, peso_kg=?, peso_estimado=?,
               lugar_recojo=?, fecha_recojo=?, estado=?, faltantes=? WHERE id=?""",
        (actual["producto"], actual["cantidad_valor"], actual["cantidad_unidad"], actual["peso_kg"],
         actual["peso_estimado"], actual["lugar_recojo"], actual["fecha_recojo"], estado,
         json.dumps(faltan), carga_id))
    return carga_a_dict(con.execute(
        """SELECT c.*, p.alias AS productor_alias FROM cargas c
           JOIN productores p ON p.id = c.productor_id WHERE c.id = ?""", (carga_id,)).fetchone())


def reiniciar_demo(hoy: date | None = None) -> None:
    """Vuelve a los datos simulados de partida."""
    hoy = hoy or date.today()
    semilla = catalogos.semilla()
    with db.sesion() as con:
        for tabla in ("mensajes", "cargas", "planes", "contactos", "productores"):
            con.execute(f"DELETE FROM {tabla}")
        for p in semilla["productores"]:
            con.execute("INSERT INTO productores (id, alias, localidad) VALUES (?,?,?)",
                        (p["id"], p["alias"], p["localidad"]))
        for c in semilla["cargas_iniciales"]:
            peso, estimado = calcular_peso(c["cantidad_valor"], c["cantidad_unidad"])
            con.execute(
                """INSERT INTO cargas (productor_id, producto, cantidad_valor, cantidad_unidad, peso_kg,
                       peso_estimado, lugar_recojo, fecha_recojo, estado, extractor, simulada)
                   VALUES (?,?,?,?,?,?,?,?, 'confirmada', 'manual', 1)""",
                (c["productor_id"], c["producto"], c["cantidad_valor"], c["cantidad_unidad"], peso,
                 int(estimado), c["lugar_recojo"],
                 (hoy + timedelta(days=c["dias_desde_hoy"])).isoformat()))


def asegurar_datos() -> None:
    with db.sesion() as con:
        vacia = con.execute("SELECT COUNT(*) FROM productores").fetchone()[0] == 0
    if vacia:
        reiniciar_demo()

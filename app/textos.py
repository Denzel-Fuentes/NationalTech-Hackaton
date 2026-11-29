"""Respuestas del asistente. Son plantillas: los números vienen del sistema,
no del modelo de lenguaje. Hay versión en español y en inglés."""
from datetime import date

from . import catalogos

DIAS = {"es": ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"],
        "en": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]}
PLURALES = {"kg": "kg", "tonelada": "toneladas", "libra": "libras", "arroba": "arrobas",
            "quintal": "quintales", "caja": "cajas", "bolsa": "bolsas", "saco": "sacos",
            "carga": "cargas", "jaba": "jabas", "cabeza": "cabezas", "unidad": "unidades"}

T = {
    "es": {
        "pregunta": {
            "producto": "¿Qué producto vas a mandar?",
            "cantidad": "¿Qué cantidad vas a mandar? Por ejemplo: 40 cajas o 800 kilos.",
            "lugar_recojo": "¿En qué lugar se recoge? Puede ser: {lugares}.",
            "fecha_recojo": "¿Para qué día es el recojo?",
            "peso": "No tengo el peso de esa unidad. ¿Cuántos kilos son aproximadamente?",
        },
        "confirmar": "Entendí esto:\n{resumen}\n¿Es correcto? Responde sí o no.",
        "registrada": "Listo, tu carga quedó registrada. Cuando el coordinador apruebe el viaje "
                      "te aviso la hora de recojo y cuánto te toca.",
        "descartada": "De acuerdo, no registré nada. Mándame de nuevo los datos de tu carga.",
        "sin_plan": "Todavía no hay un viaje armado para tu carga. Te aviso apenas el coordinador lo apruebe.",
        "costo": "Tu parte del viaje del {fecha} es Bs {monto}. Yendo por tu cuenta serían Bs {solo}.{nota}",
        "horario": "Pasan a recoger tu carga en {lugar} el {fecha} a las {hora}.{nota}",
        "por_aprobar": " El viaje todavía está por aprobar.",
        "cancelar": "¿Confirmas que cancelas tu carga de {producto} del {fecha}? Responde sí o no.",
        "cancelada": "Tu carga quedó cancelada. El coordinador ya lo ve en su panel.",
        "no_cancelada": "Perfecto, tu carga sigue en pie.",
        "sin_carga": "No encuentro una carga tuya para cancelar.",
        "otro": "Soy el asistente del grupo y registro tu carga para el viaje compartido. Dime producto, "
                "cantidad, lugar y día. Por ejemplo: \"mañana tengo 40 cajas de tomate en Mairana\".",
        "aviso": "Viaje aprobado. Pasamos a recoger tu carga de {producto} en {lugar} el {fecha} a las "
                 "{hora}. Tu parte: Bs {monto} (por tu cuenta serían Bs {solo}). Va en {camion}.",
        "linea": "- {cantidad} de {producto}{peso} en {lugar}, para el {fecha}{hora}",
        "peso": " (unos {kg} kg)", "hora": ", a las {hora}",
    },
    "en": {
        "pregunta": {
            "producto": "Which product are you sending?",
            "cantidad": "How much are you sending? For example: 40 boxes or 800 kilos.",
            "lugar_recojo": "Where should we pick it up? Options: {lugares}.",
            "fecha_recojo": "Which day is the pickup?",
            "peso": "I don't have the weight for that unit. About how many kilos is it?",
        },
        "confirmar": "This is what I understood:\n{resumen}\nIs that correct? Reply yes or no.",
        "registrada": "Done, your load is registered. Once the coordinator approves the trip "
                      "I'll send you the pickup time and your share of the cost.",
        "descartada": "OK, nothing was registered. Please send me your load details again.",
        "sin_plan": "There is no trip planned for your load yet. I'll let you know once the coordinator approves it.",
        "costo": "Your share of the {fecha} trip is Bs {monto}. On your own it would be Bs {solo}.{nota}",
        "horario": "Your load will be picked up in {lugar} on {fecha} at {hora}.{nota}",
        "por_aprobar": " The trip is still pending approval.",
        "cancelar": "Do you confirm cancelling your {producto} load for {fecha}? Reply yes or no.",
        "cancelada": "Your load was cancelled. The coordinator can see it on the panel.",
        "no_cancelada": "Great, your load stays as it was.",
        "sin_carga": "I can't find a load of yours to cancel.",
        "otro": "I'm the group's assistant: I register your load for the shared trip. Tell me product, "
                "quantity, place and day. For example: \"tomorrow I have 40 boxes of tomato in Mairana\".",
        "aviso": "Trip approved. We'll pick up your {producto} load in {lugar} on {fecha} at {hora}. "
                 "Your share: Bs {monto} (on your own it would be Bs {solo}). Truck: {camion}.",
        "linea": "- {cantidad} of {producto}{peso} in {lugar}, for {fecha}{hora}",
        "peso": " (about {kg} kg)", "hora": ", at {hora}",
    },
}


def t(idioma: str) -> dict:
    return T.get(idioma, T["es"])


def fecha_legible(fecha_iso: str, idioma: str = "es") -> str:
    dia = date.fromisoformat(fecha_iso)
    return f"{DIAS.get(idioma, DIAS['es'])[dia.weekday()]} {dia.day:02d}/{dia.month:02d}"


def cantidad_legible(valor, unidad) -> str:
    nombre = PLURALES.get(unidad, unidad) if valor != 1 else unidad
    return f"{valor:g} {nombre}"


def bolivianos(monto: float) -> str:
    return f"{monto:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def resumen_carga(carga: dict) -> str:
    idioma = carga.get("idioma") or "es"
    plantilla = t(idioma)
    peso = ""
    if carga["cantidad_unidad"] != "kg" and carga["peso_kg"]:
        peso = plantilla["peso"].format(kg=f"{carga['peso_kg']:g}")
    hora = plantilla["hora"].format(hora=carga["hora_recojo"]) if carga.get("hora_recojo") else ""
    return plantilla["linea"].format(
        cantidad=cantidad_legible(carga["cantidad_valor"], carga["cantidad_unidad"]),
        producto=carga["producto"], peso=peso,
        lugar=catalogos.nombre_localidad(carga["lugar_recojo"]),
        fecha=fecha_legible(carga["fecha_recojo"], idioma), hora=hora)


def aviso_plan(parada: dict, viaje: dict, fecha: str) -> str:
    idioma = parada.get("idioma") or "es"
    return t(idioma)["aviso"].format(
        producto=parada["producto"], lugar=parada["localidad_nombre"],
        fecha=fecha_legible(fecha, idioma), hora=parada["hora_recojo"],
        monto=bolivianos(parada["monto_bs"]), solo=bolivianos(parada["costo_solo_bs"]),
        camion=viaje["camion"]["alias"])

"""Extractor sin IA: diccionarios y expresiones regulares.

Es la alternativa tradicional contra la que se compara el modelo de lenguaje, y
el respaldo cuando no hay conexión. Solo entiende español.
"""
import difflib
import re
from datetime import date, timedelta

from . import catalogos
from .catalogos import sin_tildes
from .normalizar import normalizar_resultado

PRODUCTOS = {
    "tomate": ["tomate", "tomates"], "papa": ["papa", "papas"],
    "cebolla": ["cebolla", "cebollas"], "zapallo": ["zapallo", "zapallos"],
    "sandia": ["sandia", "sandias"], "durazno": ["durazno", "duraznos"],
    "frutilla": ["frutilla", "frutillas"], "pimenton": ["pimenton", "pimentones", "morron", "morrones"],
    "arveja": ["arveja", "arvejas"], "zanahoria": ["zanahoria", "zanahorias"],
    "choclo": ["choclo", "choclos"], "lechuga": ["lechuga", "lechugas"],
    "repollo": ["repollo", "repollos"], "locoto": ["locoto", "locotos"],
    "vainita": ["vainita", "vainitas"], "pepino": ["pepino", "pepinos"],
    "maiz": ["maiz"], "manzana": ["manzana", "manzanas"], "ciruelo": ["ciruelo", "ciruelos"],
}
UNIDADES = {
    "kg": ["kg", "kgs", "kilo", "kilos", "kilogramo", "kilogramos"],
    "tonelada": ["tonelada", "toneladas", "ton", "tn"],
    "libra": ["libra", "libras", "lb", "lbs"],
    "arroba": ["arroba", "arrobas", "@"],
    "quintal": ["quintal", "quintales", "qq"],
    "caja": ["caja", "cajas", "cajon", "cajones"],
    "bolsa": ["bolsa", "bolsas"], "saco": ["saco", "sacos"],
    "carga": ["carga", "cargas"], "jaba": ["jaba", "jabas"],
    "cabeza": ["cabeza", "cabezas"], "unidad": ["unidad", "unidades"],
}
NUMEROS = {
    "un": 1, "una": 1, "uno": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6,
    "siete": 7, "ocho": 8, "nueve": 9, "diez": 10, "once": 11, "doce": 12, "quince": 15,
    "veinte": 20, "treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60,
    "setenta": 70, "ochenta": 80, "noventa": 90, "cien": 100, "doscientos": 200,
    "quinientos": 500, "mil": 1000,
}
DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"]
MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre"]

_VARIANTE_A_UNIDAD = {v: u for u, variantes in UNIDADES.items() for v in variantes}
_VARIANTE_A_PRODUCTO = {v: p for p, variantes in PRODUCTOS.items() for v in variantes}
_PATRON_UNIDAD = "|".join(sorted((re.escape(v) for v in _VARIANTE_A_UNIDAD), key=len, reverse=True))
_PATRON_NUMERO = r"\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?|" + "|".join(NUMEROS)
_CANTIDAD = re.compile(rf"(?<![\w.,])({_PATRON_NUMERO})\s*({_PATRON_UNIDAD})(?![a-z])")
_RANGO = re.compile(rf"(\d+)\s*(?:o|a|-|u)\s*(\d+)\s*(?:{_PATRON_UNIDAD})(?![a-z])")

_CONSULTA_COSTO = re.compile(r"cuanto (me toca|me sale|sale|cuesta|costaria|voy a pagar|tengo que pagar|pago|seria)|cuanto es (el flete|mi parte)")
_CONSULTA_HORARIO = re.compile(r"a que hora|que hora (pasa|pasan|llega|llegan|recoge|recogen)|cuando pasa")
_CANCELACION = re.compile(r"\bcancel|\banul|ya no (voy|puedo|mando|envio|tengo)|no voy a (mandar|enviar)|suspend")
_INTENCION = re.compile(r"\b(tengo|mando|mandar|envio|enviar|llevar|llevo|sacar|saco|hay|cosech|listo|listas|recoger|recojan)")
_PREGUNTA_PRECIO = re.compile(r"a como|precio|cuanto esta|alguien sabe|que tal")


def _numero(texto: str) -> float | None:
    if texto in NUMEROS:
        return float(NUMEROS[texto])
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", texto):   # 1.200 = mil doscientos
        return float(texto.replace(".", ""))
    try:
        return float(texto.replace(",", "."))
    except ValueError:
        return None


def _parecida(palabra: str, opciones: list[str]) -> str | None:
    """Coincidencia aproximada para errores de tipeo en palabras largas."""
    if len(palabra) < 5:
        return None
    cercanas = difflib.get_close_matches(palabra, opciones, n=1, cutoff=0.84)
    return cercanas[0] if cercanas else None


def _producto(plano: str) -> tuple[str | None, str | None]:
    palabras = re.findall(r"[a-z]+", plano)
    for palabra in palabras:
        if palabra in _VARIANTE_A_PRODUCTO:
            return _VARIANTE_A_PRODUCTO[palabra], palabra
    for palabra in palabras:
        if palabra in _VARIANTE_A_UNIDAD or palabra in DIAS:
            continue
        parecida = _parecida(palabra, list(_VARIANTE_A_PRODUCTO))
        if parecida:
            return _VARIANTE_A_PRODUCTO[parecida], palabra
    return None, None


def _lugar(plano: str) -> str | None:
    compacto = plano.replace(" ", "")
    for loc in catalogos.localidades():
        if sin_tildes(loc["nombre"]).replace(" ", "") in compacto:
            return loc["nombre"]
    nombres = {sin_tildes(loc["nombre"]).replace(" ", ""): loc["nombre"] for loc in catalogos.localidades()}
    for palabra in re.findall(r"[a-z]+", plano):
        parecida = _parecida(palabra, list(nombres))
        if parecida:
            return nombres[parecida]
    return None


def _hora(plano: str) -> tuple[str | None, str]:
    """Devuelve la hora y el texto sin la expresión de hora, para que
    'de la mañana' no se confunda después con el día 'mañana'."""
    patron = re.compile(
        r"(?:a las?|tipo|como a las?)?\s*(\d{1,2})(?:[:.h](\d{2}))?\s*"
        r"(am|a\.m\.|pm|p\.m\.|hrs|horas|de la manana|de la madrugada|de la tarde|de la noche)"
        r"|a las? (\d{1,2})(?:[:.h](\d{2}))?")
    coincide = patron.search(plano)
    if not coincide:
        resto = re.sub(r"(de|en|por) la manana", " ", plano)
        return None, resto
    horas = int(coincide.group(1) or coincide.group(4))
    minutos = int(coincide.group(2) or coincide.group(5) or 0)
    sufijo = coincide.group(3) or ""
    if sufijo in ("pm", "p.m.", "de la tarde", "de la noche") and horas < 12:
        horas += 12
    resto = plano[:coincide.start()] + " " + plano[coincide.end():]
    resto = re.sub(r"(de|en|por) la manana", " ", resto)
    if horas > 23 or minutos > 59:
        return None, resto
    return f"{horas:02d}:{minutos:02d}", resto


def _fecha(plano: str, hoy: date) -> str | None:
    """Resuelve expresiones relativas. Si hay más de una fecha distinta, es
    ambiguo y se devuelve vacío para que el asistente pregunte."""
    halladas = set()
    resto = plano
    if "pasado manana" in resto:
        halladas.add(hoy + timedelta(days=2))
        resto = resto.replace("pasado manana", " ")
    if re.search(r"\bmanana\b", resto):
        halladas.add(hoy + timedelta(days=1))
    if re.search(r"\bhoy\b", resto):
        halladas.add(hoy)
    for palabra in re.findall(r"[a-z]+", resto):
        dia = palabra if palabra in DIAS else _parecida(palabra, DIAS)
        if dia:
            salto = (DIAS.index(dia) - hoy.weekday() - 1) % 7 + 1   # estrictamente posterior
            halladas.add(hoy + timedelta(days=salto))
    for dia, mes in re.findall(r"\bel (\d{1,2})(?: de (" + "|".join(MESES) + r"))?\b", resto):
        try:
            if mes:
                candidata = date(hoy.year, MESES.index(mes) + 1, int(dia))
                if candidata < hoy:
                    candidata = date(hoy.year + 1, candidata.month, candidata.day)
            else:
                candidata = date(hoy.year, hoy.month, int(dia))
                if candidata < hoy:
                    mes_sig = hoy.month % 12 + 1
                    candidata = date(hoy.year + (hoy.month == 12), mes_sig, int(dia))
            halladas.add(candidata)
        except ValueError:
            pass
    for dia, mes in re.findall(r"\b(\d{1,2})/(\d{1,2})\b", resto):
        try:
            halladas.add(date(hoy.year, int(mes), int(dia)))
        except ValueError:
            pass
    return halladas.pop().isoformat() if len(halladas) == 1 else None


def _tipo(plano: str, hay_cantidad: bool, hay_producto: bool) -> str:
    if _CONSULTA_COSTO.search(plano):
        return "consulta_costo"
    if _CONSULTA_HORARIO.search(plano):
        return "consulta_horario"
    if _CANCELACION.search(plano):
        return "cancelacion"
    if _PREGUNTA_PRECIO.search(plano) and not hay_cantidad:
        return "otro"
    if hay_cantidad or (hay_producto and _INTENCION.search(plano)):
        return "oferta_carga"
    return "otro"


def leer_campos(texto: str, hoy: date) -> dict:
    """Lee los campos que encuentre en el texto, sin decidir el tipo de mensaje.
    Sirve también para entender respuestas sueltas como "el jueves"."""
    plano = sin_tildes(texto)
    hora, sin_hora = _hora(plano)
    cantidades = [(m.group(1), m.group(2), m.end()) for m in _CANTIDAD.finditer(sin_hora)]
    rango = _RANGO.search(sin_hora)
    producto, _ = _producto(plano)
    lugar = _lugar(plano)
    fecha = _fecha(sin_hora, hoy)
    fichas = []
    for numero, variante, fin in cantidades:
        # El producto de cada cantidad es la primera palabra conocida que le sigue.
        siguiente, _ = _producto(sin_hora[fin:fin + 40])
        fichas.append({
            "producto": siguiente or producto,
            "cantidad_valor": None if rango else _numero(numero),
            "cantidad_unidad": _VARIANTE_A_UNIDAD[variante],
            "lugar_recojo": lugar, "fecha_recojo": fecha, "hora_recojo": hora,
        })
    # Varias cantidades del mismo producto se tratan como una sola carga.
    if len({f["producto"] for f in fichas}) < len(fichas):
        fichas = fichas[:1]
    if not fichas:
        fichas = [{"producto": producto, "cantidad_valor": None, "cantidad_unidad": None,
                   "lugar_recojo": lugar, "fecha_recojo": fecha, "hora_recojo": hora}]
    return {"plano": plano, "fichas": fichas, "hay_cantidad": bool(cantidades) or bool(rango),
            "hay_producto": bool(producto)}


def extraer(texto: str, hoy: date) -> dict:
    campos = leer_campos(texto, hoy)
    tipo = _tipo(campos["plano"], campos["hay_cantidad"], campos["hay_producto"])
    fichas = campos["fichas"] if tipo == "oferta_carga" else []
    return normalizar_resultado({"tipo_mensaje": tipo, "fichas": fichas}, texto, "reglas")

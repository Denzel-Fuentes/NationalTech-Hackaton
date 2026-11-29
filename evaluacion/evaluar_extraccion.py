"""Compara el extractor con IA contra el extractor por reglas con los mismos casos.

Uso:
    python evaluacion/evaluar_extraccion.py            # reglas e IA (la IA necesita la clave en .env)
    python evaluacion/evaluar_extraccion.py reglas     # solo reglas

Escribe evaluacion/resultados/extraccion.json (lo muestra el panel) y extraccion.md.
"""
import json
import sys
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from app import config, extraccion_ia, extraccion_reglas  # noqa: E402
from app.catalogos import sin_tildes  # noqa: E402

CAMPOS = ["producto", "cantidad_valor", "cantidad_unidad", "lugar_recojo", "fecha_recojo", "hora_recojo"]
SISTEMAS = {
    "reglas": ("Reglas (sin IA)", extraccion_reglas.extraer),
    "ia": (f"IA ({config.MODELO_IA})", extraccion_ia.extraer),
}
# Precio de lista en USD por millón de tokens (entrada, salida). Verificar antes de citar.
PRECIOS = {"claude-opus-5-5": (4.0, 20.0), "claude-sonnet-5-5": (2.0, 10.0), "claude-haiku-5-5": (0.10, 0.50)}
METRICAS = [
    ("ficha_exacta", "Mensaje entendido por completo"),
    ("tipo_mensaje", "Tipo de mensaje"),
    ("producto", "Producto"), ("cantidad_valor", "Cantidad"), ("cantidad_unidad", "Unidad"),
    ("lugar_recojo", "Lugar de recojo"), ("fecha_recojo", "Fecha de recojo"), ("hora_recojo", "Hora de recojo"),
    ("invencion", "Datos inventados (valor donde debía quedar vacío)"),
    ("falsos_registros", "Mensajes que no eran oferta y se registraron"),
    ("segundos", "Segundos por mensaje"),
    ("costo_usd", "Costo por mensaje (USD)"),
]


def _igual(campo: str, esperado, obtenido) -> bool:
    if esperado is None or obtenido is None:
        return esperado is None and obtenido is None
    if campo == "cantidad_valor":
        return abs(float(esperado) - float(obtenido)) < 1e-6
    return sin_tildes(str(esperado)) == sin_tildes(str(obtenido))


def comparar(caso: dict, obtenido: dict) -> dict:
    esperado = caso["esperado"]
    fichas_e, fichas_o = esperado["fichas"], obtenido["fichas"]
    vacia = dict.fromkeys(CAMPOS)
    aciertos = {"tipo_mensaje": esperado["tipo_mensaje"] == obtenido["tipo_mensaje"]}
    inventados = vacios = 0
    for campo in CAMPOS:
        bien = True
        for i in range(max(len(fichas_e), len(fichas_o))):
            valor_e = (fichas_e[i] if i < len(fichas_e) else vacia).get(campo)
            valor_o = (fichas_o[i] if i < len(fichas_o) else vacia).get(campo)
            bien = bien and _igual(campo, valor_e, valor_o)
            if valor_e is None:
                vacios += 1
                inventados += valor_o is not None
        aciertos[campo] = bien
    return {
        "aciertos": aciertos, "exacta": all(aciertos.values()),
        "inventados": inventados, "vacios": vacios,
        "falso_registro": not fichas_e and obtenido["tipo_mensaje"] == "oferta_carga",
        "no_oferta": not fichas_e,
    }


def resumir(filas: list[dict], modelo: str | None) -> dict:
    n = len(filas)
    resumen = {"ficha_exacta": f"{sum(f['exacta'] for f in filas)}/{n}"}
    for campo in ["tipo_mensaje"] + CAMPOS:
        resumen[campo] = f"{sum(f['aciertos'][campo] for f in filas)}/{n}"
    resumen["invencion"] = f"{sum(f['inventados'] for f in filas)}/{sum(f['vacios'] for f in filas)}"
    no_ofertas = [f for f in filas if f["no_oferta"]]
    resumen["falsos_registros"] = f"{sum(f['falso_registro'] for f in no_ofertas)}/{len(no_ofertas)}"
    usos = [f["uso"] for f in filas if f.get("uso")]
    if usos:
        entrada = sum(u["tokens_entrada"] for u in usos) / len(usos)
        salida = sum(u["tokens_salida"] for u in usos) / len(usos)
        resumen["segundos"] = f"{sum(u['segundos'] for u in usos) / len(usos):.1f}"
        resumen["tokens_entrada"], resumen["tokens_salida"] = round(entrada), round(salida)
        if modelo in PRECIOS:
            p_entrada, p_salida = PRECIOS[modelo]
            resumen["costo_usd"] = f"{(entrada * p_entrada + salida * p_salida) / 1e6:.4f}"
    else:
        resumen["segundos"], resumen["costo_usd"] = "0.0", "0"
    return resumen


def evaluar(clave: str, casos: list[dict]) -> dict:
    nombre, extraer = SISTEMAS[clave]
    filas = []
    for caso in casos:
        obtenido = extraer(caso["mensaje"], date.fromisoformat(caso["fecha_mensaje"]))
        fila = comparar(caso, obtenido)
        fila.update(id=caso["id"], categoria=caso["categoria"], particion=caso["particion"],
                    uso=obtenido.get("uso"), obtenido=obtenido["fichas"], tipo=obtenido["tipo_mensaje"])
        filas.append(fila)
        print(f"  {clave:6} {caso['id']} {'ok' if fila['exacta'] else 'FALLA'}", flush=True)
    modelo = config.MODELO_IA if clave == "ia" else None
    categorias = sorted({f["categoria"] for f in filas})
    return {
        "nombre": nombre,
        "test": resumir([f for f in filas if f["particion"] == "test"], modelo),
        "dev": resumir([f for f in filas if f["particion"] == "dev"], modelo),
        "todos": resumir(filas, modelo),
        "por_categoria": {c: f"{sum(f['exacta'] for f in filas if f['categoria'] == c)}/"
                             f"{sum(f['categoria'] == c for f in filas)}" for c in categorias},
        "fallos": [{"id": f["id"], "categoria": f["categoria"],
                    "campos": [c for c, bien in f["aciertos"].items() if not bien]}
                   for f in filas if not f["exacta"]],
    }


def main() -> None:
    claves = sys.argv[1:] or list(SISTEMAS)
    casos = json.loads((RAIZ / "evaluacion" / "casos_prueba.json").read_text(encoding="utf-8"))["casos"]
    sistemas = {}
    for clave in claves:
        try:
            sistemas[clave] = evaluar(clave, casos)
        except Exception as error:
            print(f"No se pudo evaluar '{clave}': {type(error).__name__}: {error}")
    if not sistemas:
        raise SystemExit("No se evaluó ningún sistema.")

    resultado = {
        "fecha": date.today().isoformat(),
        "nota": "Casos sintéticos escritos para esta evaluación: 10 de desarrollo y 20 de prueba. "
                "Con tan pocos casos, las diferencias pequeñas no son concluyentes.",
        "metricas": [{"clave": c, "nombre": n} for c, n in METRICAS],
        "sistemas": sistemas,
    }
    destino = RAIZ / "evaluacion" / "resultados"
    destino.mkdir(exist_ok=True)
    (destino / "extraccion.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")

    lineas = [f"# Evaluación de la extracción ({resultado['fecha']})", "", resultado["nota"], ""]
    for particion, titulo in (("test", "Prueba (20 casos)"), ("dev", "Desarrollo (10 casos)")):
        lineas += [f"## {titulo}", "", "| Métrica | " + " | ".join(s["nombre"] for s in sistemas.values()) + " |",
                   "|---|" + "---:|" * len(sistemas)]
        lineas += [f"| {nombre} | " + " | ".join(str(s[particion].get(clave, "—")) for s in sistemas.values()) + " |"
                   for clave, nombre in METRICAS]
        lineas.append("")
    lineas += ["## Mensajes entendidos por completo, por categoría (30 casos)", "",
               "| Categoría | " + " | ".join(s["nombre"] for s in sistemas.values()) + " |",
               "|---|" + "---:|" * len(sistemas)]
    for categoria in next(iter(sistemas.values()))["por_categoria"]:
        lineas.append(f"| {categoria} | " + " | ".join(s["por_categoria"][categoria] for s in sistemas.values()) + " |")
    lineas += ["", "## Casos fallados", ""]
    for sistema in sistemas.values():
        fallos = ", ".join(f"{f['id']} ({'/'.join(f['campos'])})" for f in sistema["fallos"]) or "ninguno"
        lineas.append(f"- **{sistema['nombre']}:** {fallos}")
    (destino / "extraccion.md").write_text("\n".join(lineas) + "\n", encoding="utf-8")
    print("\n".join(lineas))


if __name__ == "__main__":
    main()

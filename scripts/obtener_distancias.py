"""Descarga una sola vez las coordenadas y distancias reales del corredor.

Fuentes: Nominatim (geocodificación) y OSRM (rutas), ambos sobre OpenStreetMap.
El resultado se guarda en app-next/src/datos/ para que la aplicación funcione sin internet.

Uso:  python scripts/obtener_distancias.py
"""
import json
import time
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

DATOS = Path(__file__).resolve().parent.parent / "app-next" / "src" / "datos"
AGENTE = "rutas-valles-prototipo/0.1"

# Localidades del corredor valles cruceños -> Santa Cruz de la Sierra.
LOCALIDADES = [
    ("comarapa", "Comarapa", ["Comarapa"]),
    ("mataral", "Mataral", ["Mataral"]),
    ("los_negros", "Los Negros", ["Los Negros"]),
    ("pampagrande", "Pampagrande", ["Pampagrande", "Pampa Grande"]),
    ("mairana", "Mairana", ["Mairana"]),
    ("samaipata", "Samaipata", ["Samaipata"]),
]
# Caja que encierra los valles cruceños, para no confundir con homónimos.
CAJA_VALLES = "-65.3,-17.4,-63.3,-18.8"

# El Nuevo Mercado Mayorista Abasto Sur puede no figurar con ese nombre en
# OpenStreetMap: se prueban varias consultas y se registra cuál respondió.
CONSULTAS_MERCADO = [
    "Nuevo Mercado Mayorista Abasto Sur, Santa Cruz de la Sierra, Bolivia",
    "Mercado Mayorista Abasto Sur, Santa Cruz de la Sierra, Bolivia",
    "Nuevo Abasto, Santa Cruz de la Sierra, Bolivia",
    "Mercado Abasto, Santa Cruz de la Sierra, Bolivia",
]


def pedir_json(url: str):
    peticion = urllib.request.Request(url, headers={"User-Agent": AGENTE})
    with urllib.request.urlopen(peticion, timeout=30) as respuesta:
        return json.loads(respuesta.read().decode("utf-8"))


def geocodificar(consulta: str, caja: str | None = None):
    parametros = {"q": consulta, "format": "jsonv2", "limit": 1, "countrycodes": "bo"}
    if caja:
        parametros.update({"viewbox": caja, "bounded": 1})
    url = "https://nominatim.openstreetmap.org/search?" + urllib.parse.urlencode(parametros)
    resultados = pedir_json(url)
    time.sleep(1.1)  # límite de uso de Nominatim: una consulta por segundo
    return resultados[0] if resultados else None


def main():
    puntos = []
    for ident, nombre, variantes in LOCALIDADES:
        hallado = None
        for variante in variantes:
            hallado = geocodificar(f"{variante}, Santa Cruz, Bolivia", CAJA_VALLES)
            if hallado:
                break
        if not hallado:
            raise SystemExit(f"No se encontró la localidad {nombre}")
        puntos.append({
            "id": ident, "nombre": nombre,
            "lat": round(float(hallado["lat"]), 6), "lon": round(float(hallado["lon"]), 6),
            "nombre_osm": hallado["display_name"],
        })
        print("localidad:", nombre, hallado["lat"], hallado["lon"])

    mercado = None
    for consulta in CONSULTAS_MERCADO:
        hallado = geocodificar(consulta)
        if hallado:
            mercado = {
                "id": "mercado", "nombre": "Mercado mayorista (destino)",
                "lat": round(float(hallado["lat"]), 6), "lon": round(float(hallado["lon"]), 6),
                "nombre_osm": hallado["display_name"], "consulta_usada": consulta,
            }
            print("mercado:", consulta, "->", hallado["lat"], hallado["lon"])
            break
    if not mercado:
        raise SystemExit("No se encontró el mercado de destino")

    todos = puntos + [mercado]
    coordenadas = ";".join(f"{p['lon']},{p['lat']}" for p in todos)
    tabla = pedir_json(
        f"https://router.project-osrm.org/table/v1/driving/{coordenadas}?annotations=distance,duration"
    )
    if tabla.get("code") != "Ok":
        raise SystemExit(f"OSRM no respondió la matriz: {tabla.get('code')}")
    km = [[round(m / 1000, 1) for m in fila] for fila in tabla["distances"]]
    minutos = [[round(s / 60) for s in fila] for fila in tabla["durations"]]

    indice_mercado = len(todos) - 1
    for i, punto in enumerate(puntos):
        punto["km_mercado"] = km[i][indice_mercado]
        punto["min_mercado"] = minutos[i][indice_mercado]

    # El orden del corredor sale de la matriz: del más lejano al más cercano.
    orden = sorted(range(len(puntos)), key=lambda i: -puntos[i]["km_mercado"])
    print("\nOrden del corredor y comprobación de linealidad:")
    for a, b in zip(orden, orden[1:]):
        directo = km[a][indice_mercado]
        pasando = km[a][b] + km[b][indice_mercado]
        desvio = (pasando - directo) / directo * 100
        print(f"  {puntos[a]['nombre']:>12} -> {puntos[b]['nombre']:<12} "
              f"directo {directo:6.1f} km | pasando {pasando:6.1f} km | desvío {desvio:4.1f} %")

    ruta_coordenadas = ";".join(
        f"{p['lon']},{p['lat']}" for p in [puntos[i] for i in orden] + [mercado]
    )
    ruta = pedir_json(
        f"https://router.project-osrm.org/route/v1/driving/{ruta_coordenadas}"
        "?overview=simplified&geometries=geojson"
    )
    if ruta.get("code") != "Ok":
        raise SystemExit(f"OSRM no respondió la ruta: {ruta.get('code')}")

    fuente = {
        "geocodificacion": "Nominatim (OpenStreetMap)",
        "rutas": "OSRM, servidor público, perfil de automóvil",
        "fecha_consulta": date.today().isoformat(),
        "nota": "Tiempos con perfil de automóvil; el factor para camión es un supuesto en parametros.json.",
    }
    DATOS.mkdir(parents=True, exist_ok=True)
    (DATOS / "localidades.json").write_text(json.dumps({
        "fuente": fuente, "mercado": mercado,
        "localidades": [puntos[i] for i in orden],
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATOS / "matriz_distancias.json").write_text(json.dumps({
        "fuente": fuente, "ids": [p["id"] for p in todos], "km": km, "minutos": minutos,
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATOS / "corredor.json").write_text(json.dumps({
        "type": "Feature", "properties": {"fuente": fuente},
        "geometry": ruta["routes"][0]["geometry"],
    }, ensure_ascii=False), encoding="utf-8")
    print("\nArchivos escritos en", DATOS)


if __name__ == "__main__":
    main()

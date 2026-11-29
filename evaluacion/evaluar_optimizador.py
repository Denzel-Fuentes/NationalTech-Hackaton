"""Mide qué tan cerca queda el optimizador del mejor agrupamiento posible.

Genera escenarios al azar (con semilla fija, para que el resultado se repita) y
compara el costo de la heurística contra una búsqueda por fuerza bruta.

Uso:  python evaluacion/evaluar_optimizador.py
"""
import json
import random
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

from app import catalogos  # noqa: E402
from app.costos import costo_solo  # noqa: E402
from app.optimizador import armar_viajes, costo_optimo_por_fuerza_bruta  # noqa: E402

ESCENARIOS = 200
CARGAS_POR_ESCENARIO = 8


def main() -> None:
    azar = random.Random(2026)
    entorno = catalogos.entorno()
    localidades = [loc["id"] for loc in catalogos.localidades()]
    brechas, ahorros, iguales = [], [], 0
    for _ in range(ESCENARIOS):
        cargas = [{"id": i, "localidad": azar.choice(localidades), "peso_kg": azar.choice(
            [200, 300, 500, 800, 1000, 1500, 2000, 2500, 3000, 4000])} for i in range(CARGAS_POR_ESCENARIO)]
        heuristica = sum(v["costo_bs"] for v in armar_viajes(cargas, entorno)["viajes"])
        optimo = costo_optimo_por_fuerza_bruta(cargas, entorno)
        solos = sum(costo_solo(c["localidad"], c["peso_kg"], entorno)["costo_bs"] for c in cargas)
        brecha = 100 * (heuristica - optimo) / optimo
        brechas.append(brecha)
        ahorros.append(100 * (1 - heuristica / solos))
        iguales += brecha < 0.01
    brechas.sort()
    resultado = {
        "escenarios": ESCENARIOS, "cargas_por_escenario": CARGAS_POR_ESCENARIO,
        "coincide_con_el_optimo": f"{iguales}/{ESCENARIOS}",
        "brecha_media_pct": round(sum(brechas) / len(brechas), 2),
        "brecha_p90_pct": round(brechas[int(0.9 * len(brechas))], 2),
        "brecha_maxima_pct": round(brechas[-1], 2),
        "ahorro_medio_frente_a_ir_solos_pct": round(sum(ahorros) / len(ahorros), 1),
        "nota": "Escenarios sintéticos sobre las distancias reales del corredor. La brecha es cuánto "
                "más caro sale el plan de la heurística que el mejor agrupamiento posible.",
    }
    destino = RAIZ / "evaluacion" / "resultados"
    destino.mkdir(exist_ok=True)
    (destino / "optimizador.json").write_text(json.dumps(resultado, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(resultado, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

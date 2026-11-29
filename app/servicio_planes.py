"""Arma, guarda y aprueba los planes de viajes de un día."""
import json
from datetime import date, datetime, timedelta

from . import catalogos, textos
from .optimizador import armar_viajes

ESTADOS_PLANIFICABLES = ("confirmada", "notificada")


def _cargas_del_dia(con, fecha: str) -> list[dict]:
    filas = con.execute(
        f"""SELECT c.*, p.alias AS productor_alias FROM cargas c
            JOIN productores p ON p.id = c.productor_id
            WHERE c.fecha_recojo = ? AND c.estado IN ({','.join('?' * len(ESTADOS_PLANIFICABLES))})
              AND c.peso_kg IS NOT NULL AND c.lugar_recojo IS NOT NULL
            ORDER BY c.id""",
        (fecha, *ESTADOS_PLANIFICABLES)).fetchall()
    return [{
        "id": f["id"], "localidad": f["lugar_recojo"], "peso_kg": f["peso_kg"],
        "localidad_nombre": catalogos.nombre_localidad(f["lugar_recojo"]),
        "productor_id": f["productor_id"], "productor_alias": f["productor_alias"],
        "producto": f["producto"], "cantidad_valor": f["cantidad_valor"],
        "cantidad_unidad": f["cantidad_unidad"], "peso_estimado": bool(f["peso_estimado"]),
        "simulada": bool(f["simulada"]), "idioma": f["idioma"],
    } for f in filas]


def _poner_horarios(viaje: dict, fecha: str) -> None:
    """Horas de recojo hacia adelante desde la salida. Los tiempos de carretera
    son de automóvil y se ajustan a camión con un factor declarado como supuesto."""
    h = catalogos.parametros()["horarios"]
    reloj = datetime.fromisoformat(f"{fecha}T{h['hora_salida']}")
    viaje["hora_salida"] = reloj.strftime("%H:%M")
    horas = {}
    paradas = viaje["localidades"]
    for i, localidad in enumerate(paradas):
        horas[localidad] = reloj.strftime("%H:%M")
        siguiente = paradas[i + 1] if i + 1 < len(paradas) else "mercado"
        reloj += timedelta(minutes=h["minutos_carga_por_parada"]
                           + catalogos.minutos(localidad, siguiente) * h["factor_tiempo_camion"])
    viaje["hora_llegada"] = reloj.strftime("%H:%M")
    viaje["llega_dia_siguiente"] = reloj.date() > date.fromisoformat(fecha)
    for parada in viaje["paradas"]:
        parada["hora_recojo"] = horas[parada["localidad"]]


def _totales(viajes: list[dict]) -> dict:
    entorno = catalogos.entorno()
    compartido = sum(v["costo_bs"] for v in viajes)
    solo = sum(v["costo_solo_bs"] for v in viajes)
    paradas = [p for v in viajes for p in v["paradas"]]
    return {
        "cargas": len(paradas),
        "kg": round(sum(p["peso_kg"] for p in paradas), 1),
        "viajes_compartido": len(viajes),
        "viajes_solo": len(paradas),
        "km_compartido": round(sum(v["km_total"] for v in viajes), 1),
        "km_solo": round(sum(2 * entorno.km_destino(p["localidad"]) for p in paradas), 1),
        "litros_compartido": round(compartido / entorno.diesel_bs_l, 1),
        "litros_solo": round(solo / entorno.diesel_bs_l, 1),
        "costo_compartido_bs": round(compartido, 2),
        "costo_solo_bs": round(solo, 2),
        "ahorro_bs": round(solo - compartido, 2),
        "ahorro_pct": round(100 * (1 - compartido / solo), 1) if solo else 0.0,
    }


def _supuestos() -> dict:
    p = catalogos.parametros()
    return {
        "diesel": p["diesel_bs_por_litro"],
        "camiones": {"tipo": p["camiones"]["tipo"], "nota": p["camiones"]["nota"]},
        "horarios": p["horarios"],
        "distancias": catalogos.fuente_distancias(),
        "linea_base": "Cada productor envía su carga por su cuenta, ida y vuelta, en el vehículo "
                      "más chico donde cabe. Es un supuesto: falta confirmarlo con productores.",
        "costo": "Solo se cuenta el diésel de ida y vuelta. No incluye peajes, chofer ni desgaste.",
    }


def armar(con, fecha: str) -> dict:
    """Ejecuta el optimizador con las cargas confirmadas del día y guarda el plan propuesto."""
    resultado = armar_viajes(_cargas_del_dia(con, fecha), catalogos.entorno())
    for numero, viaje in enumerate(resultado["viajes"], 1):
        viaje["numero"] = numero
        _poner_horarios(viaje, fecha)
    plan = {
        "fecha": fecha, "estado": "propuesto",
        "viajes": resultado["viajes"], "sin_asignar": resultado["sin_asignar"],
        "totales": _totales(resultado["viajes"]), "supuestos": _supuestos(),
    }
    cursor = con.execute("INSERT INTO planes (fecha, estado, plan_json) VALUES (?, 'propuesto', ?)",
                         (fecha, json.dumps(plan, ensure_ascii=False)))
    plan["id"] = cursor.lastrowid
    return plan


def _leer(fila) -> dict:
    plan = json.loads(fila["plan_json"])
    plan.update(id=fila["id"], estado=fila["estado"], aprobado_en=fila["aprobado_en"])
    return plan


def obtener(con, plan_id: int) -> dict | None:
    fila = con.execute("SELECT * FROM planes WHERE id = ?", (plan_id,)).fetchone()
    return _leer(fila) if fila else None


def ultimo(con, fecha: str) -> dict | None:
    fila = con.execute("SELECT * FROM planes WHERE fecha = ? ORDER BY id DESC LIMIT 1", (fecha,)).fetchone()
    return _leer(fila) if fila else None


def aprobar(con, plan_id: int) -> tuple[dict, list[tuple[str, str]]] | None:
    """La decisión crítica la toma una persona: nada se avisa sin este paso.
    Devuelve el plan y los avisos (productor, texto) para entregarlos por su canal."""
    plan = obtener(con, plan_id)
    if plan is None:
        return None
    avisos = []
    con.execute("UPDATE planes SET estado = 'aprobado', aprobado_en = CURRENT_TIMESTAMP WHERE id = ?",
                (plan_id,))
    for viaje in plan["viajes"]:
        for parada in viaje["paradas"]:
            con.execute("UPDATE cargas SET estado = 'notificada' WHERE id = ?", (parada["id"],))
            texto = textos.aviso_plan(parada, viaje, plan["fecha"])
            con.execute("INSERT INTO mensajes (productor_id, direccion, texto) VALUES (?, 'saliente', ?)",
                        (parada["productor_id"], texto))
            avisos.append((parada["productor_id"], texto))
    return obtener(con, plan_id), avisos


def parada_de(con, productor_id: str) -> tuple[dict, dict, dict] | None:
    """La parada más reciente del productor: (parada, viaje, plan). Prefiere planes aprobados."""
    filas = con.execute("SELECT * FROM planes ORDER BY (estado = 'aprobado') DESC, id DESC").fetchall()
    for fila in filas:
        plan = _leer(fila)
        for viaje in plan["viajes"]:
            for parada in viaje["paradas"]:
                if parada["productor_id"] == productor_id:
                    return parada, viaje, plan
    return None

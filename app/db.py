"""Acceso a SQLite. La base guarda alias de productores, nunca nombres ni teléfonos."""
import sqlite3
from contextlib import contextmanager

from . import config

ESQUEMA = """
CREATE TABLE IF NOT EXISTS productores (
    id TEXT PRIMARY KEY,
    alias TEXT NOT NULL,
    localidad TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS contactos (
    numero TEXT PRIMARY KEY,          -- solo para responder por WhatsApp; no se envía al modelo
    productor_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mensajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productor_id TEXT NOT NULL,
    direccion TEXT NOT NULL,          -- entrante | saliente
    texto TEXT NOT NULL,
    extractor TEXT,                   -- ia | reglas (solo entrantes)
    aviso TEXT,
    creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS cargas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    productor_id TEXT NOT NULL,
    producto TEXT,
    cantidad_valor REAL,
    cantidad_unidad TEXT,
    peso_kg REAL,
    peso_estimado INTEGER DEFAULT 0,
    lugar_recojo TEXT,                -- id de la localidad
    fecha_recojo TEXT,
    hora_recojo TEXT,
    estado TEXT NOT NULL,             -- incompleta | por_confirmar | confirmada | notificada | por_cancelar | cancelada
    faltantes TEXT DEFAULT '[]',
    extractor TEXT,                   -- ia | reglas | manual
    idioma TEXT DEFAULT 'es',
    texto_original TEXT,
    simulada INTEGER DEFAULT 0,
    creado_en TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS planes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    fecha TEXT NOT NULL,
    estado TEXT NOT NULL,             -- propuesto | aprobado
    plan_json TEXT NOT NULL,
    creado_en TEXT DEFAULT CURRENT_TIMESTAMP,
    aprobado_en TEXT
);
"""


@contextmanager
def sesion():
    """Abre la base, confirma los cambios al salir y la cierra."""
    config.RUTA_BD.parent.mkdir(parents=True, exist_ok=True)
    conexion = sqlite3.connect(config.RUTA_BD)
    conexion.row_factory = sqlite3.Row
    conexion.executescript(ESQUEMA)
    try:
        yield conexion
        conexion.commit()
    finally:
        conexion.close()

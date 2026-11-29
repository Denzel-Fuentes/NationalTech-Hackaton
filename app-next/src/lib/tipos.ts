// Tipos compartidos por todos los módulos. Es el contrato entre dominio, extracción,
// conversación, almacén y pantallas: cambiar algo aquí afecta a todos.

export type Idioma = "es" | "en";
export type Extractor = "ia" | "reglas" | "manual";

/** Fecha en formato ISO AAAA-MM-DD. */
export type FechaIso = string;

// ---------- Catálogos (datos/) ----------

export interface Localidad {
  id: string;
  nombre: string;
  lat: number;
  lon: number;
  km_mercado: number;
  min_mercado: number;
}

export interface Camion {
  id: string;
  alias: string;
  capacidadKg: number;
  consumoL100km: number;
}

// ---------- Extracción de mensajes ----------

export type TipoMensaje = "oferta_carga" | "consulta_costo" | "consulta_horario" | "cancelacion" | "otro";

export type Unidad =
  | "kg" | "tonelada" | "libra" | "arroba" | "quintal" | "caja" | "bolsa" | "saco"
  | "carga" | "jaba" | "cabeza" | "unidad";

export type CampoObligatorio = "producto" | "cantidad" | "lugar_recojo" | "fecha_recojo";

/** Ficha de carga tal como sale del extractor, ya validada contra los catálogos. */
export interface Ficha {
  producto: string | null;
  cantidad_valor: number | null;
  cantidad_unidad: Unidad | null;
  lugar_recojo: string | null;   // nombre de la localidad del catálogo (ej. "Los Negros") o null
  fecha_recojo: FechaIso | null;
  hora_recojo: string | null;    // HH:MM
}

export interface ResultadoExtraccion {
  tipo_mensaje: TipoMensaje;
  fichas: Ficha[];
  idioma: Idioma;
  extractor: Extractor;
  /** Aviso visible cuando el modelo falla y se usa el respaldo por reglas. */
  aviso?: string | null;
  tokens?: { entrada: number; salida: number } | null;
}

// ---------- Datos guardados en el almacén ----------

/**
 * Estados de una carga:
 * incompleta → por_confirmar → publicada → reservada (un chofer la aceptó) → asignada (el productor dijo sí)
 * por_cancelar → cancelada
 */
export type EstadoCarga =
  | "incompleta" | "por_confirmar" | "publicada" | "reservada" | "asignada" | "por_cancelar" | "cancelada";

export interface Productor {
  id: string;
  alias: string;        // nunca el nombre real
  localidad: string;    // id de localidad o "" si no se conoce
}

export interface Chofer {
  id: string;
  alias: string;
  camionId: string;     // id de camión de datos/parametros.json
}

export interface Carga {
  id: string;
  productorId: string;
  producto: string | null;
  cantidadValor: number | null;
  cantidadUnidad: Unidad | null;
  pesoKg: number | null;
  pesoEstimado: boolean;
  lugarRecojo: string | null;   // id de localidad
  fechaRecojo: FechaIso | null;
  horaRecojo: string | null;
  estado: EstadoCarga;
  faltantes: string[];          // CampoObligatorio | "peso"
  extractor: Extractor;
  idioma: Idioma;
  textoOriginal: string;
  simulada: boolean;
  viajeId: string | null;       // viaje del chofer que la aceptó (reservada o asignada)
  fleteBs: number | null;       // flete de referencia fijado al aceptarla
  creadoEn: string;             // ISO con hora; sirve para ordenar
}

export interface Viaje {
  id: string;
  choferId: string;
  fecha: FechaIso;
  origen: string;               // id de la localidad de salida
  horaSalida: string;           // HH:MM
  cargaPropiaKg: number;        // lo que ya lleva antes de usar la bolsa de cargas
  simulado: boolean;
  creadoEn: string;
}

export interface Mensaje {
  id: string;
  productorId: string;
  direccion: "entrante" | "saliente";
  texto: string;
  extractor: Extractor | null;
  aviso: string | null;
  creadoEn: string;
}

// ---------- Respuestas de la API (lo que consumen las pantallas) ----------

export interface CargaResumen {
  id: string;
  productorId: string;
  productorAlias: string;
  producto: string | null;
  cantidadValor: number | null;
  cantidadUnidad: Unidad | null;
  pesoKg: number;
  pesoEstimado: boolean;
  localidad: string;
  localidadNombre: string;
  fecha: FechaIso;
  estado: EstadoCarga;
  fleteBs: number | null;
  idioma: Idioma;
  simulada: boolean;
}

export interface CargaEnViaje extends CargaResumen {
  horaPaso: string;
  costoSoloBs: number | null;
}

export interface OfertaEvaluada extends CargaResumen {
  compatible: boolean;
  motivo: string | null;        // por qué no cabe o no está en ruta
  fleteBs: number;              // flete de referencia si este chofer la lleva
  costoSoloBs: number | null;   // lo que le costaría al productor ir por su cuenta
}

export interface Parada {
  localidad: string;
  nombre: string;
  hora: string;
  orden: number;
}

export interface ViajeDetalle {
  id: string;
  choferId: string;
  choferAlias: string;
  camion: Camion;
  fecha: FechaIso;
  origen: string;
  origenNombre: string;
  horaSalida: string;
  horaLlegada: string;
  llegaDiaSiguiente: boolean;
  simulado: boolean;
  capacidad: {
    totalKg: number;
    propiaKg: number;
    reservadaKg: number;
    asignadaKg: number;
    libreKg: number;
    ocupacionPct: number;
  };
  cargas: CargaEnViaje[];       // reservadas y asignadas a este viaje
  paradas: Parada[];
  costo: { kmTotal: number; litros: number; dieselBs: number; fletesBs: number };
  ofertas: OfertaEvaluada[];    // ofertas publicadas del mismo día
  sugeridas: string[];          // ids de ofertas que llenan el máximo de kilos
  supuestos: Record<string, string>;
}

export interface ChoferConCamion extends Chofer {
  camion: Camion;
}

export interface RespuestaMensaje {
  respuesta: string;
  extractor: Extractor | null;
  aviso: string | null;
}

export interface Salud {
  extractor: "ia" | "reglas";
  modelo: string;
  hoy: FechaIso;
  almacen: "memoria" | "firestore";
  whatsapp: { puedeEnviar: boolean };
}

export interface Catalogos {
  localidades: Localidad[];
  mercado: { id: string; nombre: string; lat: number; lon: number };
  camiones: Camion[];
  diesel: { valor: number; tipo: string; fuente: string };
  productores: Productor[];
  hoy: FechaIso;
  manana: FechaIso;
}

/** Mensaje que hay que entregar a un productor por su canal (WhatsApp o chat web). */
export interface AvisoProductor {
  productorId: string;
  texto: string;
}

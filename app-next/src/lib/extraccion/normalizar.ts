// Normalización determinista de una ficha: sin IA, auditable y compartida por
// los dos extractores (reglas y modelo de lenguaje).
import { factorKg, idLocalidad, nombreLocalidad, sinTildes } from "@/lib/dominio/catalogos";
import type {
  CampoObligatorio,
  Extractor,
  Ficha,
  Idioma,
  ResultadoExtraccion,
  TipoMensaje,
  Unidad,
} from "@/lib/tipos";

export const UNIDADES: Unidad[] = [
  "kg", "tonelada", "libra", "arroba", "quintal", "caja", "bolsa", "saco",
  "carga", "jaba", "cabeza", "unidad",
];
export const TIPOS_MENSAJE: TipoMensaje[] = [
  "oferta_carga", "consulta_costo", "consulta_horario", "cancelacion", "otro",
];
export const CAMPOS_OBLIGATORIOS: CampoObligatorio[] = ["producto", "cantidad", "lugar_recojo", "fecha_recojo"];

/** Fragmentos literales del mensaje de los que el extractor sacó cada valor. */
export interface Evidencia {
  producto?: string | null;
  cantidad?: string | null;
  lugar_recojo?: string | null;
  fecha_recojo?: string | null;
}

/** Ficha tal como la entrega un extractor, antes de validarla. */
export interface FichaCruda {
  producto?: unknown;
  cantidad_valor?: unknown;
  cantidad_unidad?: unknown;
  lugar_recojo?: unknown;
  fecha_recojo?: unknown;
  hora_recojo?: unknown;
  evidencia?: Evidencia | null;
}

export interface ExtraccionCruda {
  tipo_mensaje?: unknown;
  idioma?: unknown;
  fichas?: FichaCruda[] | null;
}

/** Kilos de la carga y si son estimados. Lo calcula el código, nunca el modelo. */
export function calcularPeso(valor: number | null | undefined, unidad: string | null | undefined): [number | null, boolean] {
  if (valor === null || valor === undefined || !unidad) return [null, true];
  const [factor, estimado] = factorKg(unidad);
  if (factor === null || factor === undefined) return [null, true];
  return [Math.round(valor * factor * 10) / 10, estimado];
}

function esFechaReal(anio: number, mes: number, dia: number): boolean {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return fecha.getUTCFullYear() === anio && fecha.getUTCMonth() === mes - 1 && fecha.getUTCDate() === dia;
}

function fechaValida(texto: unknown): string | null {
  if (texto === null || texto === undefined) return null;
  const coincide = /^(\d{4})-?(\d{2})-?(\d{2})$/.exec(String(texto).trim());
  if (!coincide) return null;
  const [anio, mes, dia] = [Number(coincide[1]), Number(coincide[2]), Number(coincide[3])];
  return esFechaReal(anio, mes, dia) ? `${coincide[1]}-${coincide[2]}-${coincide[3]}` : null;
}

function horaValida(texto: unknown): string | null {
  const coincide = /^(\d{1,2}):(\d{2})$/.exec(String(texto ?? "").trim());
  if (!coincide) return null;
  const horas = Number(coincide[1]);
  const minutos = Number(coincide[2]);
  if (horas >= 24 || minutos >= 60) return null;
  return `${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`;
}

function cantidadValida(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "" || typeof valor === "boolean") return null;
  const numero = typeof valor === "number" ? valor : Number(String(valor).trim());
  if (!Number.isFinite(numero) || numero <= 0) return null;
  return numero;
}

/** Valida cada campo contra los catálogos. Lo que no pasa queda vacío:
 *  es la barrera contra datos inventados. */
export function limpiarFicha(ficha: FichaCruda, textoOriginal = ""): Ficha {
  const producto = sinTildes(String(ficha.producto ?? "")) || null;
  const cantidad = cantidadValida(ficha.cantidad_valor);
  const unidad = UNIDADES.includes(ficha.cantidad_unidad as Unidad) ? (ficha.cantidad_unidad as Unidad) : null;
  const lugar = nombreLocalidad(idLocalidad(typeof ficha.lugar_recojo === "string" ? ficha.lugar_recojo : null));

  const limpia: Ficha = {
    producto,
    cantidad_valor: cantidad,
    cantidad_unidad: unidad,
    lugar_recojo: lugar,
    fecha_recojo: fechaValida(ficha.fecha_recojo),
    hora_recojo: horaValida(ficha.hora_recojo),
  };

  // Si el extractor entregó evidencia, debe aparecer literalmente en el mensaje.
  const evidencia = ficha.evidencia;
  if (textoOriginal && evidencia && Object.keys(evidencia).length > 0) {
    const plano = sinTildes(textoOriginal);
    const revisiones: [keyof Evidencia, (keyof Ficha)[]][] = [
      ["producto", ["producto"]],
      ["lugar_recojo", ["lugar_recojo"]],
      ["fecha_recojo", ["fecha_recojo"]],
      ["cantidad", ["cantidad_valor", "cantidad_unidad"]],
    ];
    for (const [campo, claves] of revisiones) {
      const cita = evidencia[campo];
      if (cita && !plano.includes(sinTildes(String(cita)))) {
        for (const clave of claves) limpia[clave] = null;
      }
    }
  }
  return limpia;
}

export function camposFaltantes(ficha: Partial<Ficha>): CampoObligatorio[] {
  const faltan: CampoObligatorio[] = [];
  if (!ficha.producto) faltan.push("producto");
  if (ficha.cantidad_valor === null || ficha.cantidad_valor === undefined || !ficha.cantidad_unidad) faltan.push("cantidad");
  if (!ficha.lugar_recojo) faltan.push("lugar_recojo");
  if (!ficha.fecha_recojo) faltan.push("fecha_recojo");
  return faltan;
}

/** Campos que faltan en alguna de las fichas, en el orden de CAMPOS_OBLIGATORIOS. */
export function faltantesDeResultado(resultado: Pick<ResultadoExtraccion, "fichas">): CampoObligatorio[] {
  const faltan = new Set(resultado.fichas.flatMap(camposFaltantes));
  return CAMPOS_OBLIGATORIOS.filter((campo) => faltan.has(campo));
}

/** Deja el resultado de cualquier extractor en el mismo formato. */
export function normalizarResultado(crudo: ExtraccionCruda, textoOriginal: string, extractor: Extractor): ResultadoExtraccion {
  const tipo: TipoMensaje = TIPOS_MENSAJE.includes(crudo.tipo_mensaje as TipoMensaje)
    ? (crudo.tipo_mensaje as TipoMensaje)
    : "otro";
  let fichas: Ficha[] = [];
  if (tipo === "oferta_carga") {
    fichas = (crudo.fichas ?? []).map((f) => limpiarFicha(f, textoOriginal));
    if (fichas.length === 0) fichas = [limpiarFicha({}, textoOriginal)];
  }
  const idioma: Idioma = crudo.idioma === "en" ? "en" : "es";
  return { tipo_mensaje: tipo, idioma, fichas, extractor };
}

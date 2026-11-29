// Elige el extractor: modelo de lenguaje con respaldo en reglas.
//
// Si el modelo falla (sin conexión, sin clave, límite de uso), el sistema sigue
// funcionando con las reglas y lo avisa en pantalla.
import Anthropic from "@anthropic-ai/sdk";
import type { ResultadoExtraccion } from "@/lib/tipos";
import { extraerConIa } from "./ia";
import { extraerConReglas } from "./reglas";

export { leerCampos, extraerConReglas, preguntaPorSuCarga } from "./reglas";
export { calcularPeso, camposFaltantes, faltantesDeResultado } from "./normalizar";
export { modeloIa } from "./ia";

export function hayClaveIa(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/** EXTRACTOR: auto | ia | reglas. En auto se usa la IA solo si hay clave. */
export function modoActivo(): "ia" | "reglas" {
  const extractor = process.env.EXTRACTOR ?? "auto";
  if (extractor === "reglas") return "reglas";
  if (extractor === "ia" || hayClaveIa()) return "ia";
  return "reglas";
}

function motivoDeFallo(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "la clave del modelo no es válida";
  if (error instanceof Anthropic.RateLimitError) return "el modelo alcanzó su límite de uso";
  if (error instanceof Anthropic.APIConnectionError) return "no hay conexión con el modelo";
  if (error instanceof Anthropic.APIError) return `el modelo respondió con error ${error.status}`;
  const nombre = error instanceof Error ? error.name : typeof error;
  return `el modelo no está disponible (${nombre})`;
}

/** `hoy` va en AAAA-MM-DD. */
export async function extraer(texto: string, hoy: string, modo: "ia" | "reglas" = modoActivo()): Promise<ResultadoExtraccion> {
  if (modo === "reglas") return extraerConReglas(texto, hoy);
  try {
    return await extraerConIa(texto, hoy);
  } catch (error) {
    const resultado = extraerConReglas(texto, hoy);
    resultado.aviso = `Se usaron las reglas porque ${motivoDeFallo(error)}.`;
    return resultado;
  }
}

// Modelo de costo. Funciones puras: sin almacén ni red.
// Solo se cuenta el diésel de ida y vuelta. Es un supuesto conservador: deja fuera
// peajes, chofer y desgaste, que harían mayor el ahorro de compartir.
import type { Camion } from "@/lib/tipos";
import { camiones, kmAlMercado, precioDiesel } from "./catalogos";

export interface CostoSolo {
  camion: Camion;
  kmTotal: number;
  litros: number;
  costoBs: number;
}

/** El vehículo más chico donde cabe el peso, o null si no cabe en ninguno. */
export function camionPara(pesoKg: number): Camion | null {
  return camiones().find((c) => pesoKg <= c.capacidadKg) ?? null;
}

/** Litros y bolivianos de recorrer kmTotal con ese camión. */
export function costoRecorrido(kmTotal: number, camion: Camion): { litros: number; bs: number } {
  const litros = (kmTotal * camion.consumoL100km) / 100;
  return { litros, bs: litros * precioDiesel() };
}

/** Línea base "por su cuenta": el productor manda su carga solo, ida y vuelta,
 * en el vehículo más chico donde cabe. */
export function costoSolo(localidad: string, pesoKg: number): CostoSolo | null {
  const camion = camionPara(pesoKg);
  if (!camion) return null;
  const kmTotal = 2 * kmAlMercado(localidad);
  const { litros, bs } = costoRecorrido(kmTotal, camion);
  return { camion, kmTotal, litros, costoBs: bs };
}

/** Orden de recojo en un corredor lineal: de la más lejana a la más cercana al mercado. */
export function ordenarRecojo(lista: string[]): string[] {
  return [...new Set(lista)].sort(
    (a, b) => kmAlMercado(b) - kmAlMercado(a) || (a < b ? -1 : a > b ? 1 : 0),
  );
}

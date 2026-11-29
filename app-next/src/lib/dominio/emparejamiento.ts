// Empareja ofertas de carga con el espacio libre del camión de un chofer.
//
// No usa IA: son funciones puras, deterministas y auditables, sin almacén ni red.
// El corredor es prácticamente una sola carretera hacia el mercado, así que un camión
// que sale de una localidad pasa por todas las que están más cerca del mercado. Una
// oferta está "en ruta" si su punto de recojo queda entre el origen del viaje y el mercado.
import type { Camion, CargaResumen, OfertaEvaluada } from "@/lib/tipos";
import { kmAlMercado } from "./catalogos";
import { costoRecorrido, costoSolo } from "./costos";

export const TOLERANCIA_KM = 0.5;

const redondear = (valor: number, decimales = 2) => {
  const f = 10 ** decimales;
  return Math.round(valor * f) / f;
};

export function enRuta(lugar: string, origen: string): boolean {
  return kmAlMercado(lugar) <= kmAlMercado(origen) + TOLERANCIA_KM;
}

/** Diésel de ida y vuelta del camión desde su origen hasta el mercado. */
export function costoViaje(origen: string, camion: Camion): number {
  return costoRecorrido(2 * kmAlMercado(origen), camion).bs;
}

/**
 * Flete de referencia de una carga: su parte del diésel del camión lleno.
 *
 *   flete = diésel del viaje / (capacidad × km del viaje) × kilos × km de la carga
 *
 * Con el camión lleno desde el origen, los fletes suman el diésel del viaje. Con espacio
 * vacío el chofer no lo recupera todo: llenar el camión le conviene. Es una referencia;
 * el chofer y el productor pueden acordar otro monto.
 */
export function fleteReferencia(lugar: string, pesoKg: number, camion: Camion): number {
  // Los km del viaje se cancelan: queda el diésel de ida y vuelta de 1 km por kilo de capacidad.
  const porKgKm = costoRecorrido(2, camion).bs / camion.capacidadKg;
  return redondear(porKgKm * pesoKg * kmAlMercado(lugar));
}

/** Agrega a la oferta si cabe en el viaje, el motivo si no, y su flete de referencia. */
export function evaluarOferta(
  oferta: CargaResumen,
  origen: string,
  libreKg: number,
  camion: Camion,
): OfertaEvaluada {
  let motivo: string | null = null;
  if (!enRuta(oferta.localidad, origen)) motivo = "Queda antes del origen del viaje";
  else if (oferta.pesoKg > libreKg + 1e-9) motivo = "No cabe en el espacio libre";
  const solo = costoSolo(oferta.localidad, oferta.pesoKg);
  return {
    ...oferta,
    compatible: motivo === null,
    motivo,
    fleteBs: fleteReferencia(oferta.localidad, oferta.pesoKg, camion),
    costoSoloBs: solo ? redondear(solo.costoBs) : null,
  };
}

/**
 * Elige las ofertas compatibles que llenan la mayor cantidad de kilos posible.
 *
 * Es una mochila exacta por programación dinámica sobre kilos enteros. Recibe solo
 * ofertas compatibles y devuelve sus ids. A igual cantidad de kilos gana la combinación
 * que encuentra primero en el orden recibido: el resultado es siempre el mismo.
 */
export function sugerir(ofertas: { id: string; pesoKg: number }[], libreKg: number): string[] {
  const capacidad = Math.floor(libreKg);
  if (capacidad <= 0 || ofertas.length === 0) return [];
  // mejor[k]: ids que suman exactamente k kilos, o null si no hay combinación.
  const mejor: (string[] | null)[] = new Array(capacidad + 1).fill(null);
  mejor[0] = [];
  for (const oferta of ofertas) {
    const peso = Math.max(1, Math.round(oferta.pesoKg));
    for (let k = capacidad; k >= peso; k--) {
      const previo = mejor[k - peso];
      if (mejor[k] === null && previo !== null) mejor[k] = [...previo, oferta.id];
    }
  }
  for (let k = capacidad; k >= 0; k--) {
    const combinacion = mejor[k];
    if (combinacion !== null) return combinacion;
  }
  return [];
}

/** De la más lejana a la más cercana al mercado; a igual distancia, la más pesada. */
export function ordenarOfertas<T extends { id: string; localidad: string; pesoKg: number }>(ofertas: T[]): T[] {
  return [...ofertas].sort(
    (a, b) =>
      kmAlMercado(b.localidad) - kmAlMercado(a.localidad) ||
      b.pesoKg - a.pesoKg ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}

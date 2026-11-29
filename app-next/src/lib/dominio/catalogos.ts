// Catálogos guardados en src/datos: localidades, distancias reales, parámetros y semilla.
import localidadesJson from "@/datos/localidades.json";
import matrizJson from "@/datos/matriz_distancias.json";
import parametrosJson from "@/datos/parametros.json";
import semillaJson from "@/datos/semilla.json";
import corredorJson from "@/datos/corredor.json";
import type { Camion, Localidad } from "@/lib/tipos";

export const DESTINO = "mercado";

export function sinTildes(texto: string): string {
  return texto.toLowerCase().trim().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

/** Localidades del corredor, de la más lejana a la más cercana al mercado. */
export function localidades(): Localidad[] {
  return localidadesJson.localidades as Localidad[];
}

export function mercado() {
  return localidadesJson.mercado;
}

export function fuenteDistancias() {
  return localidadesJson.fuente;
}

export function corredor() {
  return corredorJson;
}

const indice: Record<string, number> = Object.fromEntries(matrizJson.ids.map((id, i) => [id, i]));

/** Kilómetros por carretera entre dos puntos (ids de localidad o "mercado"). */
export function km(origen: string, destino: string): number {
  return matrizJson.km[indice[origen]][indice[destino]];
}

/** Minutos por carretera, con perfil de automóvil. */
export function minutos(origen: string, destino: string): number {
  return matrizJson.minutos[indice[origen]][indice[destino]];
}

export function kmAlMercado(localidad: string): number {
  return km(localidad, DESTINO);
}

export function parametros() {
  return parametrosJson;
}

export function semilla() {
  return semillaJson;
}

export function precioDiesel(): number {
  return parametrosJson.diesel_bs_por_litro.valor;
}

/** Camiones de referencia, de menor a mayor capacidad. */
export function camiones(): Camion[] {
  return parametrosJson.camiones.lista
    .map((c) => ({ id: c.id, alias: c.alias, capacidadKg: c.capacidad_kg, consumoL100km: c.consumo_l_100km }))
    .sort((a, b) => a.capacidadKg - b.capacidadKg);
}

export function camion(id: string): Camion {
  const hallado = camiones().find((c) => c.id === id);
  if (!hallado) throw new Error(`Camión desconocido: ${id}`);
  return hallado;
}

/** Convierte 'Los Negros', 'los negros' o 'los_negros' en el id del catálogo. */
export function idLocalidad(nombre: string | null | undefined): string | null {
  if (!nombre) return null;
  const buscado = sinTildes(nombre).replace(/_/g, " ").replace(/ /g, "");
  for (const loc of localidades()) {
    if (buscado === sinTildes(loc.nombre).replace(/ /g, "") || buscado === loc.id.replace(/_/g, "")) return loc.id;
  }
  return null;
}

export function nombreLocalidad(id: string | null | undefined): string | null {
  return localidades().find((l) => l.id === id)?.nombre ?? null;
}

export function nombresLugares(): string[] {
  return localidades().map((l) => l.nombre);
}

/** Devuelve [kilos por unidad, es estimado]. Sin factor conocido: [null, true]. */
export function factorKg(unidad: string | null | undefined): [number | null, boolean] {
  const f = parametrosJson.factores_kg as {
    unidades: Record<string, number>;
    envases: Record<string, number>;
  };
  if (!unidad) return [null, true];
  if (unidad === "kg" || unidad === "tonelada") return [f.unidades[unidad], false];
  if (unidad in f.unidades) return [f.unidades[unidad], true];
  if (unidad in f.envases) return [f.envases[unidad], true];
  return [null, true];
}

/** Fecha ISO local (AAAA-MM-DD) desplazada n días. */
export function sumarDias(fechaIso: string, dias: number): string {
  const [a, m, d] = fechaIso.split("-").map(Number);
  const fecha = new Date(Date.UTC(a, m - 1, d + dias));
  return fecha.toISOString().slice(0, 10);
}

/** Hoy en la zona horaria de Bolivia, como AAAA-MM-DD. */
export function hoyBolivia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/La_Paz" }).format(new Date());
}

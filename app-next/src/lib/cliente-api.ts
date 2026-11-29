// Funciones tipadas para llamar a la API desde las pantallas.
// Cada una lanza un Error con el mensaje que devuelve la API en `{ error }`.

import type {
  Catalogos,
  ChoferConCamion,
  FechaIso,
  Mensaje,
  RespuestaMensaje,
  Salud,
  ViajeDetalle,
} from "@/lib/tipos";

export interface Corredor {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: [number, number][] };
  properties?: Record<string, unknown>;
}

export interface Evaluacion {
  sistemas: Record<string, { nombre: string; test: Record<string, string | number> }>;
  metricas: { clave: string; nombre: string }[];
  nota: string;
}

export interface NuevoViaje {
  choferId: string;
  fecha: FechaIso;
  origen: string;
  cargaPropiaKg: number;
  horaSalida?: string;
}

async function pedir<T>(ruta: string, opciones?: { metodo?: "GET" | "POST"; cuerpo?: unknown }): Promise<T> {
  const metodo = opciones?.metodo ?? "GET";
  let respuesta: Response;
  try {
    respuesta = await fetch(ruta, {
      method: metodo,
      cache: "no-store",
      headers: opciones?.cuerpo !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: opciones?.cuerpo !== undefined ? JSON.stringify(opciones.cuerpo) : undefined,
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor.");
  }
  const datos: unknown = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const mensaje =
      datos && typeof datos === "object" && "error" in datos && typeof datos.error === "string"
        ? datos.error
        : `Error ${respuesta.status} en ${ruta}`;
    throw new Error(mensaje);
  }
  return datos as T;
}

export const obtenerSalud = () => pedir<Salud>("/api/salud");
export const obtenerCatalogos = () => pedir<Catalogos>("/api/catalogos");
export const obtenerCorredor = () => pedir<Corredor>("/api/corredor");
export const obtenerChoferes = () => pedir<ChoferConCamion[]>("/api/choferes");
export const obtenerEvaluacion = () => pedir<Evaluacion | null>("/api/evaluacion");

export const obtenerViajeDeChofer = (choferId: string, fecha: FechaIso) =>
  pedir<ViajeDetalle | null>(
    `/api/choferes/${encodeURIComponent(choferId)}/viaje?fecha=${encodeURIComponent(fecha)}`,
  );

export const obtenerViaje = (viajeId: string) =>
  pedir<ViajeDetalle>(`/api/viajes/${encodeURIComponent(viajeId)}`);

export const publicarViaje = (datos: NuevoViaje) =>
  pedir<ViajeDetalle>("/api/viajes", { metodo: "POST", cuerpo: datos });

export const aceptarOfertas = (viajeId: string, cargaIds: string[]) =>
  pedir<ViajeDetalle>(`/api/viajes/${encodeURIComponent(viajeId)}/aceptar`, {
    metodo: "POST",
    cuerpo: { cargaIds },
  });

export const obtenerMensajes = (productorId: string) =>
  pedir<Mensaje[]>(`/api/mensajes?productorId=${encodeURIComponent(productorId)}`);

export const enviarMensaje = (productorId: string, texto: string) =>
  pedir<RespuestaMensaje>("/api/mensajes", { metodo: "POST", cuerpo: { productorId, texto } });

export const reiniciarDemo = () => pedir<{ ok: true }>("/api/demo/reiniciar", { metodo: "POST" });

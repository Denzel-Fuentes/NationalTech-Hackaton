// Elige el almacén según la variable de entorno ALMACEN: "firestore" o "memoria" (por defecto).
import type { Almacen } from "./tipos";
import { AlmacenMemoria } from "./memoria";

const global_ = globalThis as unknown as { __almacen?: Almacen };

export async function almacen(): Promise<Almacen> {
  if (!global_.__almacen) {
    if (process.env.ALMACEN === "firestore") {
      const { AlmacenFirestore } = await import("./firestore");
      global_.__almacen = new AlmacenFirestore();
    } else {
      global_.__almacen = new AlmacenMemoria();
    }
  }
  return global_.__almacen!;
}

/** Solo para pruebas: usa un almacén nuevo en memoria. */
export function usarAlmacen(nuevo: Almacen): void {
  global_.__almacen = nuevo;
}

export type { Almacen } from "./tipos";

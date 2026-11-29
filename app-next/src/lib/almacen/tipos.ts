// Interfaz del almacén de datos. Hay dos implementaciones con el mismo contrato:
// memoria (demo local y pruebas, funciona sin internet) y Firestore (despliegue en Firebase).
import type { Carga, Chofer, EstadoCarga, Mensaje, Productor, Viaje } from "@/lib/tipos";

export interface FiltroCargas {
  productorId?: string;
  estados?: EstadoCarga[];
  fecha?: string;
  viajeId?: string;
}

export interface FiltroViajes {
  choferId?: string;
  fecha?: string;
  /** Solo viajes con fecha mayor o igual a esta. */
  desde?: string;
}

export interface Almacen {
  readonly tipo: "memoria" | "firestore";

  /** Borra todos los datos (para reiniciar la demo). */
  vaciar(): Promise<void>;

  listarProductores(): Promise<Productor[]>;
  obtenerProductor(id: string): Promise<Productor | null>;
  guardarProductor(productor: Productor): Promise<void>;

  /** Número de WhatsApp → productor. El número se guarda solo para responder. */
  productorDeNumero(numero: string): Promise<string | null>;
  numeroDe(productorId: string): Promise<string | null>;
  guardarContacto(numero: string, productorId: string): Promise<void>;
  contarContactos(): Promise<number>;

  listarChoferes(): Promise<Chofer[]>;
  obtenerChofer(id: string): Promise<Chofer | null>;
  guardarChofer(chofer: Chofer): Promise<void>;

  /** Cargas ordenadas por creadoEn ascendente. */
  listarCargas(filtro?: FiltroCargas): Promise<Carga[]>;
  obtenerCarga(id: string): Promise<Carga | null>;
  /** Crea la carga con un id nuevo y creadoEn = ahora; devuelve la carga creada. */
  crearCarga(datos: Omit<Carga, "id" | "creadoEn">): Promise<Carga>;
  actualizarCarga(id: string, cambios: Partial<Omit<Carga, "id">>): Promise<Carga | null>;

  /** Viajes ordenados por fecha y luego por creadoEn ascendente. */
  listarViajes(filtro?: FiltroViajes): Promise<Viaje[]>;
  obtenerViaje(id: string): Promise<Viaje | null>;
  crearViaje(datos: Omit<Viaje, "id" | "creadoEn">): Promise<Viaje>;

  /** Mensajes de un productor, ordenados por creadoEn ascendente. */
  listarMensajes(productorId: string): Promise<Mensaje[]>;
  crearMensaje(datos: Omit<Mensaje, "id" | "creadoEn">): Promise<Mensaje>;
}

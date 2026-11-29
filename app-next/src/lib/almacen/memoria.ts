// Almacén en memoria del proceso. Lo usan la demo local y las pruebas: no necesita
// red ni credenciales. Los datos se pierden al reiniciar el servidor.
import type { Carga, Chofer, Mensaje, Productor, Viaje } from "@/lib/tipos";
import type { Almacen, FiltroCargas, FiltroViajes } from "./tipos";

let secuencia = 0;
function nuevoId(prefijo: string): string {
  secuencia += 1;
  return `${prefijo}${String(secuencia).padStart(4, "0")}`;
}

/** Marca de tiempo estrictamente creciente, para que el orden sea estable. */
let ultimaMarca = 0;
function ahora(): string {
  ultimaMarca = Math.max(Date.now(), ultimaMarca + 1);
  return new Date(ultimaMarca).toISOString();
}

export class AlmacenMemoria implements Almacen {
  readonly tipo = "memoria" as const;
  private productores = new Map<string, Productor>();
  private contactos = new Map<string, string>();
  private choferes = new Map<string, Chofer>();
  private cargas = new Map<string, Carga>();
  private viajes = new Map<string, Viaje>();
  private mensajes: Mensaje[] = [];

  async vaciar() {
    this.productores.clear();
    this.contactos.clear();
    this.choferes.clear();
    this.cargas.clear();
    this.viajes.clear();
    this.mensajes = [];
  }

  async listarProductores() {
    return [...this.productores.values()].sort((a, b) => a.id.localeCompare(b.id));
  }
  async obtenerProductor(id: string) {
    return this.productores.get(id) ?? null;
  }
  async guardarProductor(productor: Productor) {
    this.productores.set(productor.id, { ...productor });
  }

  async productorDeNumero(numero: string) {
    return this.contactos.get(numero) ?? null;
  }
  async numeroDe(productorId: string) {
    for (const [numero, id] of this.contactos) if (id === productorId) return numero;
    return null;
  }
  async guardarContacto(numero: string, productorId: string) {
    this.contactos.set(numero, productorId);
  }
  async contarContactos() {
    return this.contactos.size;
  }

  async listarChoferes() {
    return [...this.choferes.values()].sort((a, b) => a.id.localeCompare(b.id));
  }
  async obtenerChofer(id: string) {
    return this.choferes.get(id) ?? null;
  }
  async guardarChofer(chofer: Chofer) {
    this.choferes.set(chofer.id, { ...chofer });
  }

  async listarCargas(filtro: FiltroCargas = {}) {
    return [...this.cargas.values()]
      .filter((c) => !filtro.productorId || c.productorId === filtro.productorId)
      .filter((c) => !filtro.estados || filtro.estados.includes(c.estado))
      .filter((c) => !filtro.fecha || c.fechaRecojo === filtro.fecha)
      .filter((c) => !filtro.viajeId || c.viajeId === filtro.viajeId)
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
      .map((c) => ({ ...c }));
  }
  async obtenerCarga(id: string) {
    const carga = this.cargas.get(id);
    return carga ? { ...carga } : null;
  }
  async crearCarga(datos: Omit<Carga, "id" | "creadoEn">) {
    const carga: Carga = { ...datos, id: nuevoId("k"), creadoEn: ahora() };
    this.cargas.set(carga.id, carga);
    return { ...carga };
  }
  async actualizarCarga(id: string, cambios: Partial<Omit<Carga, "id">>) {
    const actual = this.cargas.get(id);
    if (!actual) return null;
    const nueva = { ...actual, ...cambios, id };
    this.cargas.set(id, nueva);
    return { ...nueva };
  }

  async listarViajes(filtro: FiltroViajes = {}) {
    return [...this.viajes.values()]
      .filter((v) => !filtro.choferId || v.choferId === filtro.choferId)
      .filter((v) => !filtro.fecha || v.fecha === filtro.fecha)
      .filter((v) => !filtro.desde || v.fecha >= filtro.desde)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn))
      .map((v) => ({ ...v }));
  }
  async obtenerViaje(id: string) {
    const viaje = this.viajes.get(id);
    return viaje ? { ...viaje } : null;
  }
  async crearViaje(datos: Omit<Viaje, "id" | "creadoEn">) {
    const viaje: Viaje = { ...datos, id: nuevoId("v"), creadoEn: ahora() };
    this.viajes.set(viaje.id, viaje);
    return { ...viaje };
  }

  async listarMensajes(productorId: string) {
    return this.mensajes.filter((m) => m.productorId === productorId).map((m) => ({ ...m }));
  }
  async crearMensaje(datos: Omit<Mensaje, "id" | "creadoEn">) {
    const mensaje: Mensaje = { ...datos, id: nuevoId("m"), creadoEn: ahora() };
    this.mensajes.push(mensaje);
    return { ...mensaje };
  }
}

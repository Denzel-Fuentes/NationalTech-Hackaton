// Almacén en Cloud Firestore, para el despliegue en Firebase App Hosting.
// Solo el servidor lee y escribe (firebase-admin); las reglas niegan todo acceso desde clientes.
// Cada consulta usa a lo sumo un filtro de igualdad y el resto se filtra y ordena en memoria,
// así no hacen falta índices compuestos. Con el volumen de la demo (cientos de documentos) basta.
import { getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import {
  getFirestore,
  type CollectionReference,
  type DocumentData,
  type Firestore,
  type Query,
} from "firebase-admin/firestore";
import type { Carga, Chofer, Mensaje, Productor, Viaje } from "@/lib/tipos";
import type { Almacen, FiltroCargas, FiltroViajes } from "./tipos";

const COLECCIONES = ["productores", "contactos", "choferes", "cargas", "viajes", "mensajes"] as const;
type Coleccion = (typeof COLECCIONES)[number];

/** Tamaño de lote para borrar (el límite de Firestore es 500 operaciones por lote). */
const TAMANO_LOTE = 400;

/**
 * Reutiliza la app de Firebase si ya existe. Sin argumentos, initializeApp toma las
 * credenciales y el proyecto del entorno (App Hosting, o GCLOUD_PROJECT con el emulador).
 * Si FIRESTORE_EMULATOR_HOST está definida, firebase-admin se conecta al emulador solo.
 */
function appFirebase(): App {
  if (getApps().length > 0) return getApp();
  const proyecto = process.env.GCLOUD_PROJECT ?? process.env.GOOGLE_CLOUD_PROJECT;
  if (process.env.FIRESTORE_EMULATOR_HOST && !proyecto && !process.env.FIREBASE_CONFIG) {
    // El emulador acepta cualquier id; los que empiezan con "demo-" nunca tocan la nube.
    return initializeApp({ projectId: "demo-bolsa" });
  }
  return initializeApp();
}

/** Id corto y único: prefijo + marca de tiempo en base 36 + 4 caracteres al azar. */
function nuevoId(prefijo: string): string {
  const azar = Math.floor(Math.random() * 36 ** 4).toString(36).padStart(4, "0");
  return `${prefijo}${Date.now().toString(36)}${azar}`;
}

/** Marca de tiempo estrictamente creciente dentro del proceso, para que el orden sea estable. */
let ultimaMarca = 0;
function ahora(): string {
  ultimaMarca = Math.max(Date.now(), ultimaMarca + 1);
  return new Date(ultimaMarca).toISOString();
}

/**
 * Id de documento seguro para un número de WhatsApp ("whatsapp:+591..."): Firestore no
 * acepta "/" ni ids "." o "..", así que se codifica como componente de URL y se escapan los puntos.
 */
export function idContacto(numero: string): string {
  return encodeURIComponent(numero).replace(/\./g, "%2E");
}

/** Firestore no guarda undefined: se convierte a null (también dentro de listas y objetos). */
function sinUndefined<T>(valor: T): T {
  if (valor === undefined) return null as T;
  if (Array.isArray(valor)) return valor.map((v) => sinUndefined(v)) as T;
  if (valor !== null && typeof valor === "object") {
    const limpio: Record<string, unknown> = {};
    for (const [clave, v] of Object.entries(valor as Record<string, unknown>)) {
      limpio[clave] = sinUndefined(v);
    }
    return limpio as T;
  }
  return valor;
}

export class AlmacenFirestore implements Almacen {
  readonly tipo = "firestore" as const;
  private readonly db: Firestore;

  constructor(db?: Firestore) {
    this.db = db ?? getFirestore(appFirebase());
  }

  private col(nombre: Coleccion): CollectionReference<DocumentData> {
    return this.db.collection(nombre);
  }

  /** Lee los documentos de una consulta; el id del documento manda sobre el campo id. */
  private async leer<T extends { id: string }>(consulta: Query<DocumentData>): Promise<T[]> {
    const instantanea = await consulta.get();
    return instantanea.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
  }

  private async leerUno<T extends { id: string }>(nombre: Coleccion, id: string): Promise<T | null> {
    if (!id) return null;
    const doc = await this.col(nombre).doc(id).get();
    return doc.exists ? ({ ...(doc.data() as T), id: doc.id }) : null;
  }

  async vaciar() {
    for (const nombre of COLECCIONES) {
      // Borra en lotes hasta que la colección quede vacía.
      for (;;) {
        const lote = await this.col(nombre).limit(TAMANO_LOTE).get();
        if (lote.empty) break;
        const escritura = this.db.batch();
        for (const doc of lote.docs) escritura.delete(doc.ref);
        await escritura.commit();
      }
    }
  }

  // ---------- Productores ----------

  async listarProductores() {
    const productores = await this.leer<Productor>(this.col("productores"));
    return productores.sort((a, b) => a.id.localeCompare(b.id));
  }
  async obtenerProductor(id: string) {
    return this.leerUno<Productor>("productores", id);
  }
  async guardarProductor(productor: Productor) {
    await this.col("productores").doc(productor.id).set(sinUndefined({ ...productor }));
  }

  // ---------- Contactos (número de WhatsApp → productor) ----------

  async productorDeNumero(numero: string) {
    const doc = await this.col("contactos").doc(idContacto(numero)).get();
    return doc.exists ? ((doc.get("productorId") as string | undefined) ?? null) : null;
  }
  async numeroDe(productorId: string) {
    const instantanea = await this.col("contactos").where("productorId", "==", productorId).limit(1).get();
    if (instantanea.empty) return null;
    return (instantanea.docs[0].get("numero") as string | undefined) ?? null;
  }
  async guardarContacto(numero: string, productorId: string) {
    await this.col("contactos").doc(idContacto(numero)).set({ numero, productorId });
  }
  async contarContactos() {
    const conteo = await this.col("contactos").count().get();
    return conteo.data().count;
  }

  // ---------- Choferes ----------

  async listarChoferes() {
    const choferes = await this.leer<Chofer>(this.col("choferes"));
    return choferes.sort((a, b) => a.id.localeCompare(b.id));
  }
  async obtenerChofer(id: string) {
    return this.leerUno<Chofer>("choferes", id);
  }
  async guardarChofer(chofer: Chofer) {
    await this.col("choferes").doc(chofer.id).set(sinUndefined({ ...chofer }));
  }

  // ---------- Cargas ----------

  async listarCargas(filtro: FiltroCargas = {}) {
    // Un solo filtro de igualdad en Firestore: el más selectivo que haya.
    let consulta: Query<DocumentData> = this.col("cargas");
    if (filtro.viajeId) consulta = consulta.where("viajeId", "==", filtro.viajeId);
    else if (filtro.productorId) consulta = consulta.where("productorId", "==", filtro.productorId);
    else if (filtro.fecha) consulta = consulta.where("fechaRecojo", "==", filtro.fecha);
    else if (filtro.estados?.length === 1) consulta = consulta.where("estado", "==", filtro.estados[0]);

    const cargas = await this.leer<Carga>(consulta);
    return cargas
      .filter((c) => !filtro.productorId || c.productorId === filtro.productorId)
      .filter((c) => !filtro.estados || filtro.estados.includes(c.estado))
      .filter((c) => !filtro.fecha || c.fechaRecojo === filtro.fecha)
      .filter((c) => !filtro.viajeId || c.viajeId === filtro.viajeId)
      .sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  }
  async obtenerCarga(id: string) {
    return this.leerUno<Carga>("cargas", id);
  }
  async crearCarga(datos: Omit<Carga, "id" | "creadoEn">) {
    const carga: Carga = sinUndefined({ ...datos, id: nuevoId("k"), creadoEn: ahora() });
    await this.col("cargas").doc(carga.id).create(carga);
    return { ...carga };
  }
  async actualizarCarga(id: string, cambios: Partial<Omit<Carga, "id">>) {
    if (!id) return null;
    const ref = this.col("cargas").doc(id);
    // Transacción: dos choferes que aceptan la misma carga a la vez no se pisan.
    return this.db.runTransaction(async (tx) => {
      const doc = await tx.get(ref);
      if (!doc.exists) return null;
      const nueva: Carga = sinUndefined({ ...(doc.data() as Carga), ...cambios, id });
      tx.set(ref, nueva);
      return { ...nueva };
    });
  }

  // ---------- Viajes ----------

  async listarViajes(filtro: FiltroViajes = {}) {
    let consulta: Query<DocumentData> = this.col("viajes");
    if (filtro.choferId) consulta = consulta.where("choferId", "==", filtro.choferId);
    else if (filtro.fecha) consulta = consulta.where("fecha", "==", filtro.fecha);

    const viajes = await this.leer<Viaje>(consulta);
    return viajes
      .filter((v) => !filtro.choferId || v.choferId === filtro.choferId)
      .filter((v) => !filtro.fecha || v.fecha === filtro.fecha)
      .filter((v) => !filtro.desde || v.fecha >= filtro.desde)
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creadoEn.localeCompare(b.creadoEn));
  }
  async obtenerViaje(id: string) {
    return this.leerUno<Viaje>("viajes", id);
  }
  async crearViaje(datos: Omit<Viaje, "id" | "creadoEn">) {
    const viaje: Viaje = sinUndefined({ ...datos, id: nuevoId("v"), creadoEn: ahora() });
    await this.col("viajes").doc(viaje.id).create(viaje);
    return { ...viaje };
  }

  // ---------- Mensajes ----------

  async listarMensajes(productorId: string) {
    const mensajes = await this.leer<Mensaje>(this.col("mensajes").where("productorId", "==", productorId));
    return mensajes.sort((a, b) => a.creadoEn.localeCompare(b.creadoEn));
  }
  async crearMensaje(datos: Omit<Mensaje, "id" | "creadoEn">) {
    const mensaje: Mensaje = sinUndefined({ ...datos, id: nuevoId("m"), creadoEn: ahora() });
    await this.col("mensajes").doc(mensaje.id).create(mensaje);
    return { ...mensaje };
  }
}

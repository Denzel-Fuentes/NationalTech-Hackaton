// Viajes de los choferes y su relación con las ofertas de carga de los productores.
//
// El chofer publica su viaje (fecha, origen y carga que ya lleva), ve las ofertas en su
// ruta y acepta las que quiere llevar. Cada carga aceptada queda "reservada" hasta que el
// productor confirma por WhatsApp; entonces pasa a "asignada". Este módulo no envía
// mensajes: eso lo hace la capa de conversación.
import { almacen } from "@/lib/almacen";
import {
  camion as camionDe,
  fuenteDistancias,
  idLocalidad,
  kmAlMercado,
  minutos,
  nombreLocalidad,
  parametros,
} from "@/lib/dominio/catalogos";
import { costoRecorrido, costoSolo, ordenarRecojo } from "@/lib/dominio/costos";
import { costoViaje, enRuta, evaluarOferta, ordenarOfertas, sugerir } from "@/lib/dominio/emparejamiento";
import type {
  Carga,
  CargaEnViaje,
  CargaResumen,
  ChoferConCamion,
  EstadoCarga,
  Parada,
  Productor,
  Viaje,
  ViajeDetalle,
} from "@/lib/tipos";

/** Datos de entrada inválidos: la API responde 400. */
export class ErrorValidacion extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorValidacion";
  }
}

/** El recurso pedido no existe: la API responde 404. */
export class ErrorNoEncontrado extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = "ErrorNoEncontrado";
  }
}

const ESTADOS_EN_VIAJE: EstadoCarga[] = ["reservada", "asignada"];
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const FORMATO_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

const redondear = (valor: number, decimales: number) => {
  const f = 10 ** decimales;
  return Math.round(valor * f) / f;
};

export async function listarChoferes(): Promise<ChoferConCamion[]> {
  const db = await almacen();
  const choferes = await db.listarChoferes();
  return choferes.map((c) => ({ ...c, camion: camionDe(c.camionId) }));
}

function resumen(carga: Carga, alias: Map<string, string>): CargaResumen {
  const localidad = carga.lugarRecojo ?? "";
  return {
    id: carga.id,
    productorId: carga.productorId,
    productorAlias: alias.get(carga.productorId) ?? carga.productorId,
    producto: carga.producto,
    cantidadValor: carga.cantidadValor,
    cantidadUnidad: carga.cantidadUnidad,
    pesoKg: carga.pesoKg ?? 0,
    pesoEstimado: carga.pesoEstimado,
    localidad,
    localidadNombre: nombreLocalidad(localidad) ?? localidad,
    fecha: carga.fechaRecojo ?? "",
    estado: carga.estado,
    fleteBs: carga.fleteBs,
    idioma: carga.idioma,
    simulada: carga.simulada,
  };
}

function aliasDe(productores: Productor[]): Map<string, string> {
  return new Map(productores.map((p) => [p.id, p.alias]));
}

/** Ofertas publicadas de un día con peso y lugar conocidos. */
async function ofertasPublicadas(fecha: string, alias: Map<string, string>): Promise<CargaResumen[]> {
  const db = await almacen();
  const cargas = await db.listarCargas({ estados: ["publicada"], fecha });
  return cargas.filter((c) => c.pesoKg !== null && c.lugarRecojo !== null).map((c) => resumen(c, alias));
}

function formatoHora(minutosDelDia: number): string {
  const total = Math.floor(minutosDelDia) % (24 * 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Hora aproximada de paso por cada parada, de la más lejana a la más cercana.
 * Los tiempos de carretera son de automóvil, ajustados a camión con un factor (supuesto).
 */
function horarios(origen: string, lugares: string[], horaSalida: string) {
  const h = parametros().horarios;
  const [hh, mm] = horaSalida.split(":").map(Number);
  let reloj = hh * 60 + mm;
  const orden = ordenarRecojo([origen, ...lugares]);
  const paradas: Parada[] = [];
  orden.forEach((localidad, i) => {
    paradas.push({ localidad, nombre: nombreLocalidad(localidad) ?? localidad, hora: formatoHora(reloj), orden: i + 1 });
    const siguiente = i + 1 < orden.length ? orden[i + 1] : "mercado";
    const carga = lugares.includes(localidad) ? h.minutos_carga_por_parada : 0;
    reloj += carga + minutos(localidad, siguiente) * h.factor_tiempo_camion;
  });
  return { paradas, llegada: formatoHora(reloj), diaSiguiente: reloj >= 24 * 60 };
}

function supuestos(): Record<string, string> {
  const p = parametros();
  const d = fuenteDistancias();
  const h = p.horarios;
  return {
    diesel: `Diésel a Bs ${p.diesel_bs_por_litro.valor} por litro (${p.diesel_bs_por_litro.tipo}). ${p.diesel_bs_por_litro.fuente}`,
    distancias: `Distancias y tiempos por carretera: ${d.rutas}; ubicaciones de ${d.geocodificacion}, consultadas el ${d.fecha_consulta}. ${d.nota}`,
    camiones: `Camiones (${p.camiones.tipo}): ${p.camiones.nota}`,
    horarios:
      `Horarios (${h.tipo}): salida por defecto a las ${h.hora_salida}, ${h.minutos_carga_por_parada} min de carga por parada ` +
      `y tiempos de automóvil multiplicados por ${h.factor_tiempo_camion} para camión. Son horas aproximadas.`,
    flete:
      "Flete de referencia: el diésel de ida y vuelta del camión lleno, repartido por kilo y por kilómetro hasta el " +
      "mercado. Solo cuenta diésel; chofer y productor pueden acordar otro monto.",
    linea_base:
      "Por su cuenta: el productor manda su carga solo, ida y vuelta, en el vehículo más chico donde cabe. " +
      "Es un supuesto no validado con productores.",
  };
}

async function armarDetalle(viaje: Viaje): Promise<ViajeDetalle> {
  const db = await almacen();
  const [chofer, productores, cargasViaje] = await Promise.all([
    db.obtenerChofer(viaje.choferId),
    db.listarProductores(),
    db.listarCargas({ viajeId: viaje.id, estados: ESTADOS_EN_VIAJE }),
  ]);
  if (!chofer) throw new ErrorNoEncontrado("Chofer del viaje no encontrado");
  const camion = camionDe(chofer.camionId);
  const alias = aliasDe(productores);
  const enViaje = cargasViaje.filter((c) => c.lugarRecojo !== null).map((c) => resumen(c, alias));

  const { paradas, llegada, diaSiguiente } = horarios(viaje.origen, enViaje.map((c) => c.localidad), viaje.horaSalida);
  const horaDe = new Map(paradas.map((p) => [p.localidad, p.hora]));
  const cargas: CargaEnViaje[] = enViaje.map((c) => {
    const solo = costoSolo(c.localidad, c.pesoKg);
    return { ...c, horaPaso: horaDe.get(c.localidad) ?? viaje.horaSalida, costoSoloBs: solo ? redondear(solo.costoBs, 2) : null };
  });

  const sumar = (estado: EstadoCarga) => cargas.filter((c) => c.estado === estado).reduce((s, c) => s + c.pesoKg, 0);
  const reservada = sumar("reservada");
  const asignada = sumar("asignada");
  const libre = camion.capacidadKg - viaje.cargaPropiaKg - reservada - asignada;

  const ofertas = ordenarOfertas(await ofertasPublicadas(viaje.fecha, alias)).map((o) =>
    evaluarOferta(o, viaje.origen, libre, camion),
  );
  const kmTotal = 2 * kmAlMercado(viaje.origen);
  const { litros } = costoRecorrido(kmTotal, camion);

  return {
    id: viaje.id,
    choferId: chofer.id,
    choferAlias: chofer.alias,
    camion,
    fecha: viaje.fecha,
    origen: viaje.origen,
    origenNombre: nombreLocalidad(viaje.origen) ?? viaje.origen,
    horaSalida: viaje.horaSalida,
    horaLlegada: llegada,
    llegaDiaSiguiente: diaSiguiente,
    simulado: viaje.simulado,
    capacidad: {
      totalKg: camion.capacidadKg,
      propiaKg: viaje.cargaPropiaKg,
      reservadaKg: redondear(reservada, 1),
      asignadaKg: redondear(asignada, 1),
      libreKg: redondear(libre, 1),
      ocupacionPct: redondear((100 * (camion.capacidadKg - libre)) / camion.capacidadKg, 1),
    },
    cargas,
    paradas,
    costo: {
      kmTotal: redondear(kmTotal, 1),
      litros: redondear(litros, 1),
      dieselBs: redondear(costoViaje(viaje.origen, camion), 2),
      fletesBs: redondear(cargas.reduce((s, c) => s + (c.fleteBs ?? 0), 0), 2),
    },
    ofertas,
    sugeridas: sugerir(ofertas.filter((o) => o.compatible), libre),
    supuestos: supuestos(),
  };
}

/** Todo lo que el chofer ve de su viaje: capacidad, cargas, paradas, costo y ofertas. */
export async function detalle(viajeId: string): Promise<ViajeDetalle | null> {
  const db = await almacen();
  const viaje = await db.obtenerViaje(viajeId);
  return viaje ? armarDetalle(viaje) : null;
}

/** El viaje más reciente de ese chofer para esa fecha. */
export async function viajeDe(choferId: string, fecha: string): Promise<ViajeDetalle | null> {
  const db = await almacen();
  const viajes = await db.listarViajes({ choferId, fecha });
  const ultimo = viajes.at(-1);
  return ultimo ? armarDetalle(ultimo) : null;
}

export interface DatosViaje {
  choferId: string;
  fecha: string;
  origen: string;
  cargaPropiaKg: number;
  horaSalida?: string | null;
}

export async function crearViaje(datos: DatosViaje): Promise<ViajeDetalle> {
  const db = await almacen();
  const chofer = await db.obtenerChofer(String(datos.choferId ?? ""));
  if (!chofer) throw new ErrorValidacion("Chofer desconocido");
  if (typeof datos.fecha !== "string" || !FORMATO_FECHA.test(datos.fecha)) {
    throw new ErrorValidacion("La fecha debe tener el formato AAAA-MM-DD");
  }
  const origen = idLocalidad(datos.origen);
  if (!origen) throw new ErrorValidacion("El origen no está en el corredor");
  const capacidad = camionDe(chofer.camionId).capacidadKg;
  const propia = Number(datos.cargaPropiaKg);
  if (!Number.isFinite(propia) || propia < 0 || propia > capacidad) {
    throw new ErrorValidacion(`La carga propia debe estar entre 0 y ${capacidad} kg`);
  }
  const hora = datos.horaSalida || parametros().horarios.hora_salida;
  if (!FORMATO_HORA.test(hora)) throw new ErrorValidacion("La hora de salida debe tener el formato HH:MM");
  if ((await db.listarViajes({ choferId: chofer.id, fecha: datos.fecha })).length > 0) {
    throw new ErrorValidacion("Ya tienes un viaje publicado para ese día");
  }
  const viaje = await db.crearViaje({
    choferId: chofer.id,
    fecha: datos.fecha,
    origen,
    horaSalida: hora,
    cargaPropiaKg: propia,
    simulado: false,
  });
  return armarDetalle(viaje);
}

/**
 * El chofer acepta ofertas. Quedan reservadas hasta que cada productor confirma.
 * Devuelve el viaje actualizado y las cargas aceptadas, para que otra capa avise a los productores.
 */
export async function aceptar(
  viajeId: string,
  cargaIds: string[],
): Promise<{ viaje: ViajeDetalle; aceptadas: CargaEnViaje[] }> {
  const db = await almacen();
  const viaje = await detalle(viajeId);
  if (!viaje) throw new ErrorNoEncontrado("Viaje no encontrado");
  if (!Array.isArray(cargaIds) || cargaIds.length === 0) throw new ErrorValidacion("Elige al menos una oferta");

  const ofertas = new Map(viaje.ofertas.map((o) => [o.id, o]));
  const elegidas = [...new Set(cargaIds.map(String))].map((id) => {
    const oferta = ofertas.get(id);
    if (!oferta) throw new ErrorValidacion(`La oferta ${id} ya no está publicada para este día`);
    if (!enRuta(oferta.localidad, viaje.origen)) {
      throw new ErrorValidacion(`La oferta ${id} queda antes del origen del viaje`);
    }
    return oferta;
  });
  const total = elegidas.reduce((s, o) => s + o.pesoKg, 0);
  if (total > viaje.capacidad.libreKg + 1e-9) {
    throw new ErrorValidacion(
      `Las ofertas elegidas suman ${total} kg y solo quedan ${viaje.capacidad.libreKg} kg libres`,
    );
  }
  for (const oferta of elegidas) {
    await db.actualizarCarga(oferta.id, { estado: "reservada", viajeId, fleteBs: oferta.fleteBs });
  }
  const actualizado = (await detalle(viajeId))!;
  const ids = new Set(elegidas.map((o) => o.id));
  return { viaje: actualizado, aceptadas: actualizado.cargas.filter((c) => ids.has(c.id)) };
}

/** La carga y su viaje, si está reservada o asignada. */
export async function cargaEnViaje(cargaId: string): Promise<{ carga: CargaEnViaje; viaje: ViajeDetalle } | null> {
  const db = await almacen();
  const carga = await db.obtenerCarga(cargaId);
  if (!carga?.viajeId) return null;
  const viaje = await detalle(carga.viajeId);
  const enViaje = viaje?.cargas.find((c) => c.id === cargaId);
  return viaje && enViaje ? { carga: enViaje, viaje } : null;
}

/** Viajes con espacio libre, para responder al productor que pregunta por camiones. */
export async function conEspacio(desde: string, fecha?: string | null, lugar?: string | null): Promise<ViajeDetalle[]> {
  const db = await almacen();
  const viajes = await db.listarViajes({ desde, fecha: fecha ?? undefined });
  const resultado: ViajeDetalle[] = [];
  for (const viaje of viajes) {
    if (lugar && !enRuta(lugar, viaje.origen)) continue;
    const d = await armarDetalle(viaje);
    if (d.capacidad.libreKg > 0) resultado.push(d);
  }
  return resultado;
}

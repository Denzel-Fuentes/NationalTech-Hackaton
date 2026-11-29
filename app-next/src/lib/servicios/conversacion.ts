// Conversación con el productor por WhatsApp (o por el chat web de respaldo).
//
// El modelo de lenguaje solo entiende el texto. Lo que pasa después lo decide este
// código, con reglas fijas: preguntar el dato que falta, pedir confirmación antes
// de publicar y responder consultas con números que salen del almacén.
import { almacen } from "@/lib/almacen";
import { aliasDe } from "@/lib/canal/whatsapp";
import { hoyBolivia, idLocalidad, nombreLocalidad, nombresLugares, sinTildes, sumarDias } from "@/lib/dominio/catalogos";
import { calcularPeso, camposFaltantes, extraer, leerCampos, modoActivo, preguntaPorSuCarga } from "@/lib/extraccion";
import { cargaEnViaje, conEspacio } from "@/lib/servicios/viajes";
import type {
  Carga,
  EstadoCarga,
  Extractor,
  FechaIso,
  Ficha,
  Idioma,
  Mensaje,
  RespuestaMensaje,
  ResultadoExtraccion,
} from "@/lib/tipos";
import * as textos from "./textos";

const AFIRMACIONES = new Set([
  "si", "sip", "ok", "okay", "correcto", "dale", "ya", "claro", "confirmo", "exacto",
  "yes", "yep", "yeah", "correct", "right",
]);
const NEGACIONES = new Set(["no", "nop", "nope", "incorrecto", "mal"]);

const CONSULTA_ESPACIO = new RegExp(
  [
    String.raw`\b(espacio|cupo|campito|lugar libre|lugar disponible|capacidad libre|space|room)\b`,
    String.raw`\b(hay|tiene|tienen|con)\s+(un\s+)?campo\b`,
    String.raw`\bcampo (libre|disponible)\b`,
    String.raw`\b(hay|habra|sale|salen|pasa|pasan)\b[^.?]*\bcamion(es)?\b[^.]*\?`,
    String.raw`\b(any|are there|is there)\b[^.?]*\btrucks?\b`,
  ].join("|"),
);
const SENALES_INGLES = /\b(trucks?|space|room|are there|is there|tomorrow)\b/;

/** El productor no existe en el almacén. */
export class ErrorProductorDesconocido extends Error {
  constructor() {
    super("Productor desconocido");
    this.name = "ErrorProductorDesconocido";
  }
}

type Resultado = [respuesta: string, extractor: Extractor | null, aviso: string | null];

function siONo(texto: string): boolean | null {
  const palabras: string[] = sinTildes(texto).match(/[a-z]+/g) ?? [];
  if (palabras.length === 0 || palabras.length > 4) return null;
  const primera = palabras[0] ?? "";
  if (AFIRMACIONES.has(primera)) return true;
  if (NEGACIONES.has(primera)) return false;
  return null;
}

/** "1.200" → 1200, "2,5" → 2.5, "40" → 40. */
function primerNumero(texto: string): number | null {
  const coincide = texto.match(/\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?/);
  if (!coincide) return null;
  const crudo = coincide[0];
  const valor = /^\d{1,3}(?:\.\d{3})+$/.test(crudo) ? Number(crudo.replace(/\./g, "")) : Number(crudo.replace(",", "."));
  return Number.isFinite(valor) ? valor : null;
}

async function ultima(productorId: string, ...estados: EstadoCarga[]): Promise<Carga | null> {
  const db = await almacen();
  const cargas = await db.listarCargas({ productorId, estados });
  return cargas.at(-1) ?? null;
}

function fichaDe(carga: Carga): Ficha {
  return {
    producto: carga.producto,
    cantidad_valor: carga.cantidadValor,
    cantidad_unidad: carga.cantidadUnidad,
    lugar_recojo: nombreLocalidad(carga.lugarRecojo) ?? carga.lugarRecojo,
    fecha_recojo: carga.fechaRecojo,
    hora_recojo: carga.horaRecojo,
  };
}

function estadoYFaltantes(carga: Carga): [EstadoCarga, string[]] {
  let faltan: string[] = camposFaltantes(fichaDe(carga));
  if (faltan.length === 0 && carga.pesoKg === null) faltan = ["peso"];
  return [faltan.length ? "incompleta" : "por_confirmar", faltan];
}

async function crearCarga(productorId: string, ficha: Ficha, resultado: ResultadoExtraccion, texto: string) {
  const db = await almacen();
  const [peso, estimado] = calcularPeso(ficha.cantidad_valor, ficha.cantidad_unidad);
  const carga: Omit<Carga, "id" | "creadoEn"> = {
    productorId,
    producto: ficha.producto,
    cantidadValor: ficha.cantidad_valor,
    cantidadUnidad: ficha.cantidad_unidad,
    pesoKg: peso,
    pesoEstimado: estimado,
    lugarRecojo: idLocalidad(ficha.lugar_recojo),
    fechaRecojo: ficha.fecha_recojo,
    horaRecojo: ficha.hora_recojo,
    estado: "incompleta",
    faltantes: [],
    extractor: resultado.extractor,
    idioma: resultado.idioma,
    textoOriginal: texto,
    simulada: false,
    viajeId: null,
    fleteBs: null,
  };
  const [estado, faltantes] = estadoYFaltantes(carga as Carga);
  await db.crearCarga({ ...carga, estado, faltantes });
}

/** Pregunta un dato a la vez; con todo completo, pide confirmación. */
async function siguientePaso(productorId: string, idioma: Idioma): Promise<string> {
  const plantilla = textos.t(idioma);
  const incompleta = await ultima(productorId, "incompleta");
  if (incompleta) {
    const falta = incompleta.faltantes[0] ?? "producto";
    return textos.rellenar(plantilla.pregunta[falta] ?? plantilla.pregunta.producto, {
      lugares: nombresLugares().join(", "),
    });
  }
  const db = await almacen();
  const pendientes = await db.listarCargas({ productorId, estados: ["por_confirmar"] });
  return textos.rellenar(plantilla.confirmar, { resumen: pendientes.map(textos.resumenCarga).join("\n") });
}

/** Copia a la carga los campos nuevos que antes estaban vacíos. */
function rellenarCarga(actual: Carga, nuevos: Partial<Ficha>): boolean {
  let cambio = false;
  if (actual.producto === null && nuevos.producto) [actual.producto, cambio] = [nuevos.producto, true];
  if (actual.cantidadValor === null && nuevos.cantidad_valor != null)
    [actual.cantidadValor, cambio] = [nuevos.cantidad_valor, true];
  if (actual.cantidadUnidad === null && nuevos.cantidad_unidad)
    [actual.cantidadUnidad, cambio] = [nuevos.cantidad_unidad, true];
  if (actual.fechaRecojo === null && nuevos.fecha_recojo) [actual.fechaRecojo, cambio] = [nuevos.fecha_recojo, true];
  if (actual.horaRecojo === null && nuevos.hora_recojo) [actual.horaRecojo, cambio] = [nuevos.hora_recojo, true];
  if (actual.lugarRecojo === null && nuevos.lugar_recojo) {
    const lugar = idLocalidad(nuevos.lugar_recojo);
    if (lugar) [actual.lugarRecojo, cambio] = [lugar, true];
  }
  return cambio;
}

/** El productor responde a una pregunta: se rellena solo lo que faltaba. */
async function completar(carga: Carga, texto: string, hoy: FechaIso): Promise<Resultado> {
  const actual: Carga = { ...carga };
  let extractor: Extractor = "reglas";
  let aviso: string | null = null;

  if (carga.faltantes.length === 1 && carga.faltantes[0] === "peso") {
    const kilosDichos = primerNumero(texto);
    if (kilosDichos) [actual.pesoKg, actual.pesoEstimado] = [kilosDichos, true];
  } else {
    const nuevos = leerCampos(texto, hoy).fichas[0] ?? {};
    let huboCambio = rellenarCarga(actual, nuevos);
    if (carga.faltantes.includes("cantidad") && actual.cantidadValor === null && actual.cantidadUnidad) {
      const numero = primerNumero(texto); // respuesta suelta como "40"
      if (numero) [actual.cantidadValor, huboCambio] = [numero, true];
    }
    if (!huboCambio && modoActivo() === "ia") {
      // Las reglas no entendieron la respuesta: el modelo relee toda la conversación.
      const resultado = await extraer(`${actual.textoOriginal}\n${texto}`, hoy);
      extractor = resultado.extractor;
      aviso = resultado.aviso ?? null;
      if (resultado.fichas[0]) rellenarCarga(actual, resultado.fichas[0]);
    }
    if (actual.pesoKg === null) {
      [actual.pesoKg, actual.pesoEstimado] = calcularPeso(actual.cantidadValor, actual.cantidadUnidad);
    }
  }

  const [estado, faltantes] = estadoYFaltantes(actual);
  const db = await almacen();
  await db.actualizarCarga(actual.id, {
    producto: actual.producto,
    cantidadValor: actual.cantidadValor,
    cantidadUnidad: actual.cantidadUnidad,
    pesoKg: actual.pesoKg,
    pesoEstimado: actual.pesoEstimado,
    lugarRecojo: actual.lugarRecojo,
    fechaRecojo: actual.fechaRecojo,
    horaRecojo: actual.horaRecojo,
    estado,
    faltantes,
    textoOriginal: `${actual.textoOriginal}\n${texto}`,
  });
  return [await siguientePaso(actual.productorId, actual.idioma), extractor, aviso];
}

/** "¿Hay camiones con espacio mañana desde Mairana?": se responde con reglas, sin el modelo. */
async function consultaEspacio(productorId: string, texto: string, hoy: FechaIso): Promise<string> {
  const limpio = sinTildes(texto);
  const idioma: Idioma = SENALES_INGLES.test(limpio) ? "en" : "es";
  const ficha = leerCampos(texto, hoy).fichas[0];
  // Las reglas leen fechas en español; en inglés basta con hoy y mañana.
  const fecha =
    ficha?.fecha_recojo ??
    (/\btomorrow\b/.test(limpio) ? sumarDias(hoy, 1) : /\btoday\b/.test(limpio) ? hoy : undefined);
  let lugar = idLocalidad(ficha?.lugar_recojo) ?? undefined;
  if (!lugar) {
    const db = await almacen();
    lugar = (await db.obtenerProductor(productorId))?.localidad || undefined;
  }
  return textos.espacioDisponible(await conEspacio(hoy, fecha, lugar), idioma, fecha, lugar);
}

async function consultaCarga(productorId: string, tipo: "consulta_costo" | "consulta_horario", idioma: Idioma) {
  const plantilla = textos.t(idioma);
  const carga = await ultima(productorId, "reservada", "asignada", "publicada");
  if (!carga) return plantilla.sin_oferta;
  const hallada = carga.viajeId ? await cargaEnViaje(carga.id) : null;
  if (!hallada) {
    return textos.rellenar(plantilla.sin_chofer, {
      producto: carga.producto ?? "",
      fecha: textos.fechaLegible(carga.fechaRecojo, idioma),
    });
  }
  const { carga: enViaje, viaje } = hallada;
  const nota = enViaje.estado === "reservada" ? plantilla.falta_si : "";
  const fecha = textos.fechaLegible(viaje.fecha, idioma);
  if (tipo === "consulta_costo") {
    const comparacion =
      enViaje.costoSoloBs !== null
        ? textos.rellenar(plantilla.comparacion_costo, { solo: textos.bolivianos(enViaje.costoSoloBs) })
        : "";
    return textos.rellenar(plantilla.costo, {
      chofer: viaje.choferAlias,
      fecha,
      monto: textos.bolivianos(enViaje.fleteBs ?? 0),
      comparacion,
      nota,
    });
  }
  return textos.rellenar(plantilla.horario, {
    chofer: viaje.choferAlias,
    lugar: enViaje.localidadNombre,
    fecha,
    hora: enViaje.horaPaso,
    nota,
  });
}

async function procesar(productorId: string, texto: string, hoy: FechaIso): Promise<Resultado> {
  const db = await almacen();
  const respuesta = siONo(texto);

  if (respuesta !== null) {
    const porCancelar = await ultima(productorId, "por_cancelar");
    if (porCancelar) {
      const estado: EstadoCarga = respuesta ? "cancelada" : porCancelar.viajeId ? "asignada" : "publicada";
      await db.actualizarCarga(porCancelar.id, { estado });
      return [textos.t(porCancelar.idioma)[respuesta ? "cancelada" : "no_cancelada"], null, null];
    }

    const pendientes = await db.listarCargas({ productorId, estados: ["por_confirmar"] });
    if (pendientes.length) {
      // Solo se publica después del "sí" del productor.
      for (const carga of pendientes) {
        await db.actualizarCarga(carga.id, { estado: respuesta ? "publicada" : "cancelada" });
      }
      return [textos.t(pendientes.at(-1)!.idioma)[respuesta ? "registrada" : "descartada"], null, null];
    }

    const reservada = await ultima(productorId, "reservada");
    if (reservada) {
      const plantilla = textos.t(reservada.idioma);
      if (!respuesta) {
        await db.actualizarCarga(reservada.id, { estado: "publicada", viajeId: null, fleteBs: null });
        return [plantilla.rechazada, null, null];
      }
      await db.actualizarCarga(reservada.id, { estado: "asignada" });
      const hallada = await cargaEnViaje(reservada.id);
      return [hallada ? textos.asignada(hallada.carga, hallada.viaje) : plantilla.registrada, null, null];
    }
  }

  const incompleta = await ultima(productorId, "incompleta");
  if (incompleta) return completar(incompleta, texto, hoy);

  // "¿A qué hora pasa el camión?" habla de su propia carga, no de buscar espacio.
  const plano = sinTildes(texto);
  if (CONSULTA_ESPACIO.test(plano) && !preguntaPorSuCarga(plano)) {
    return [await consultaEspacio(productorId, texto, hoy), "reglas", null];
  }

  const resultado = await extraer(texto, hoy);
  const { idioma, extractor } = resultado;
  const aviso = resultado.aviso ?? null;
  const plantilla = textos.t(idioma);

  switch (resultado.tipo_mensaje) {
    case "oferta_carga": {
      if (resultado.fichas.length === 0) return [plantilla.otro, extractor, aviso];
      for (const ficha of resultado.fichas) await crearCarga(productorId, ficha, resultado, texto);
      return [await siguientePaso(productorId, idioma), extractor, aviso];
    }
    case "consulta_costo":
    case "consulta_horario":
      return [await consultaCarga(productorId, resultado.tipo_mensaje, idioma), extractor, aviso];
    case "cancelacion": {
      const carga = await ultima(productorId, "publicada", "asignada");
      if (!carga) return [plantilla.sin_carga, extractor, aviso];
      await db.actualizarCarga(carga.id, { estado: "por_cancelar" });
      const pregunta = textos.rellenar(plantilla.cancelar, {
        producto: carga.producto ?? "",
        fecha: textos.fechaLegible(carga.fechaRecojo, idioma),
      });
      return [pregunta, extractor, aviso];
    }
    default:
      return [plantilla.otro, extractor, aviso];
  }
}

/** Punto de entrada de cualquier canal de mensajes. */
export async function recibir(productorId: string, texto: string, hoy?: FechaIso): Promise<RespuestaMensaje> {
  const db = await almacen();
  if (!(await db.obtenerProductor(productorId))) throw new ErrorProductorDesconocido();
  const [respuesta, extractor, aviso] = await procesar(productorId, texto, hoy ?? hoyBolivia());
  await db.crearMensaje({ productorId, direccion: "entrante", texto, extractor, aviso });
  await db.crearMensaje({ productorId, direccion: "saliente", texto: respuesta, extractor: null, aviso: null });
  return { respuesta, extractor, aviso };
}

/**
 * Productor asociado a un número de WhatsApp. Si escribe por primera vez, se crea
 * con un alias: en pantalla nunca aparece el número completo.
 */
export async function productorDeContacto(numero: string): Promise<string> {
  const db = await almacen();
  const existente = await db.productorDeNumero(numero);
  if (existente) return existente;
  let orden = (await db.contarContactos()) + 1;
  let productorId = `w${String(orden).padStart(2, "0")}`;
  while (await db.obtenerProductor(productorId)) {
    orden += 1;
    productorId = `w${String(orden).padStart(2, "0")}`;
  }
  await db.guardarProductor({ id: productorId, alias: aliasDe(numero), localidad: "" });
  await db.guardarContacto(numero, productorId);
  return productorId;
}

export async function hilo(productorId: string): Promise<Mensaje[]> {
  const db = await almacen();
  return db.listarMensajes(productorId);
}

// Respuestas del asistente. Son plantillas: los números vienen del sistema,
// no del modelo de lenguaje. Hay versión en español y en inglés.
import { nombreLocalidad } from "@/lib/dominio/catalogos";
import type { Carga, CargaEnViaje, FechaIso, Idioma, ViajeDetalle } from "@/lib/tipos";

const DIAS: Record<Idioma, string[]> = {
  es: ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"],
  en: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
};

const PLURALES: Record<Idioma, Record<string, [string, string]>> = {
  es: {
    kg: ["kg", "kg"], tonelada: ["tonelada", "toneladas"], libra: ["libra", "libras"],
    arroba: ["arroba", "arrobas"], quintal: ["quintal", "quintales"], caja: ["caja", "cajas"],
    bolsa: ["bolsa", "bolsas"], saco: ["saco", "sacos"], carga: ["carga", "cargas"],
    jaba: ["jaba", "jabas"], cabeza: ["cabeza", "cabezas"], unidad: ["unidad", "unidades"],
  },
  en: {
    kg: ["kg", "kg"], tonelada: ["tonne", "tonnes"], libra: ["pound", "pounds"],
    arroba: ["arroba", "arrobas"], quintal: ["quintal", "quintals"], caja: ["box", "boxes"],
    bolsa: ["bag", "bags"], saco: ["sack", "sacks"], carga: ["load", "loads"],
    jaba: ["crate", "crates"], cabeza: ["head", "heads"], unidad: ["unit", "units"],
  },
};

const T = {
  es: {
    pregunta: {
      producto: "¿Qué producto vas a mandar?",
      cantidad: "¿Qué cantidad vas a mandar? Por ejemplo: 40 cajas o 800 kilos.",
      lugar_recojo: "¿En qué lugar se recoge? Puede ser: {lugares}.",
      fecha_recojo: "¿Para qué día es el recojo?",
      peso: "No tengo el peso de esa unidad. ¿Cuántos kilos son aproximadamente?",
    } as Record<string, string>,
    confirmar: "Entendí esto:\n{resumen}\n¿Es correcto? Responde sí o no.",
    registrada:
      "Listo, tu oferta quedó publicada para los choferes del corredor. Cuando uno la acepte te aviso " +
      "el flete y la hora de paso para que confirmes.",
    descartada: "De acuerdo, no publiqué nada. Mándame de nuevo los datos de tu carga.",
    sin_oferta: "No tienes cargas publicadas. Mándame producto, cantidad, lugar y día.",
    sin_chofer:
      "Tu carga de {producto} del {fecha} está publicada, pero todavía ningún chofer la aceptó. " +
      "Te aviso apenas uno lo haga.",
    costo: "Tu flete con {chofer} para el {fecha} es Bs {monto}.{comparacion}{nota}",
    comparacion_costo: " Por tu cuenta serían Bs {solo}.",
    horario: "{chofer} pasa por {lugar} el {fecha} a eso de las {hora}.{nota}",
    falta_si: " Falta que confirmes con un sí.",
    propuesta:
      "{chofer} ({camion}) puede llevar tu carga de {producto} el {fecha}. Pasa por {lugar} a eso de las " +
      "{hora}. Flete de referencia: Bs {monto}{comparacion}. ¿Confirmas? Responde sí o no.",
    comparacion_propuesta: " (por tu cuenta serían Bs {solo})",
    asignada: "Confirmado. {chofer} pasa por {lugar} el {fecha} a eso de las {hora}. Flete: Bs {monto}.",
    rechazada: "Entendido. Tu carga sigue publicada para otros choferes.",
    espacio:
      "Camiones con espacio{filtro}:\n{lista}\nPara reservar, publica tu carga: producto, cantidad, lugar y día.",
    linea_espacio: "- {chofer}, {camion}: {fecha}, sale de {origen} a las {hora}. Libre: {libre} kg",
    sin_espacio:
      "Por ahora no hay camiones con espacio{filtro}. Publica tu carga y los choferes la verán en su aplicación.",
    filtro_fecha: " el {fecha}",
    filtro_lugar: " que pasen por {lugar}",
    cancelar: "¿Confirmas que cancelas tu carga de {producto} del {fecha}? Responde sí o no.",
    cancelada: "Tu carga quedó cancelada. Si tenía chofer, ya lo ve en su aplicación.",
    no_cancelada: "Perfecto, tu carga sigue en pie.",
    sin_carga: "No encuentro una carga tuya para cancelar.",
    otro:
      "Soy el asistente de la bolsa de cargas del corredor. Publica tu carga con producto, cantidad, lugar y " +
      "día, por ejemplo: \"mañana tengo 40 cajas de tomate en Mairana\". También puedes preguntar: " +
      "\"¿hay camiones con espacio mañana desde Mairana?\"",
    linea: "- {cantidad} de {producto}{peso} en {lugar}, para el {fecha}{hora}",
    peso: " (unos {kg} kg)",
    hora: ", a las {hora}",
  },
  en: {
    pregunta: {
      producto: "Which product are you sending?",
      cantidad: "How much are you sending? For example: 40 boxes or 800 kilos.",
      lugar_recojo: "Where should it be picked up? Options: {lugares}.",
      fecha_recojo: "Which day is the pickup?",
      peso: "I don't have the weight for that unit. About how many kilos is it?",
    } as Record<string, string>,
    confirmar: "This is what I understood:\n{resumen}\nIs that correct? Reply yes or no.",
    registrada:
      "Done, your offer is now visible to the drivers on the corridor. When one accepts it I'll send you " +
      "the freight and pickup time so you can confirm.",
    descartada: "OK, nothing was published. Please send me your load details again.",
    sin_oferta: "You have no published loads. Send me product, quantity, place and day.",
    sin_chofer:
      "Your {producto} load for {fecha} is published, but no driver has accepted it yet. " +
      "I'll let you know as soon as one does.",
    costo: "Your freight with {chofer} for {fecha} is Bs {monto}.{comparacion}{nota}",
    comparacion_costo: " On your own it would be Bs {solo}.",
    horario: "{chofer} passes through {lugar} on {fecha} at about {hora}.{nota}",
    falta_si: " You still need to confirm with a yes.",
    propuesta:
      "{chofer} ({camion}) can take your {producto} load on {fecha}. Passes through {lugar} at about " +
      "{hora}. Reference freight: Bs {monto}{comparacion}. Do you confirm? Reply yes or no.",
    comparacion_propuesta: " (on your own it would be Bs {solo})",
    asignada: "Confirmed. {chofer} passes through {lugar} on {fecha} at about {hora}. Freight: Bs {monto}.",
    rechazada: "Understood. Your load is still published for other drivers.",
    espacio:
      "Trucks with space{filtro}:\n{lista}\nTo book a spot, publish your load: product, quantity, place and day.",
    linea_espacio: "- {chofer}, {camion}: {fecha}, leaves {origen} at {hora}. Free: {libre} kg",
    sin_espacio:
      "There are no trucks with space{filtro} right now. Publish your load and drivers will see it in their app.",
    filtro_fecha: " on {fecha}",
    filtro_lugar: " passing through {lugar}",
    cancelar: "Do you confirm cancelling your {producto} load for {fecha}? Reply yes or no.",
    cancelada: "Your load was cancelled. If it had a driver, they can see it in their app.",
    no_cancelada: "Great, your load stays as it was.",
    sin_carga: "I can't find a load of yours to cancel.",
    otro:
      "I'm the assistant of the corridor's load board. Publish your load with product, quantity, place and " +
      "day, for example: \"tomorrow I have 40 boxes of tomato in Mairana\". You can also ask: " +
      "\"are there trucks with space tomorrow from Mairana?\"",
    linea: "- {cantidad} of {producto}{peso} in {lugar}, for {fecha}{hora}",
    peso: " (about {kg} kg)",
    hora: ", at {hora}",
  },
};

export type Plantillas = (typeof T)["es"];

export function t(idioma: Idioma | string | null | undefined): Plantillas {
  return idioma === "en" ? T.en : T.es;
}

/** Reemplaza cada {clave} de la plantilla por su valor. */
export function rellenar(plantilla: string, valores: Record<string, string | number>): string {
  return plantilla.replace(/\{(\w+)\}/g, (marca, clave: string) =>
    clave in valores ? String(valores[clave]) : marca,
  );
}

/** "2026-11-30" → "lunes 30/11". */
export function fechaLegible(iso: FechaIso | null | undefined, idioma: Idioma = "es"): string {
  if (!iso) return "";
  const [a, m, d] = iso.split("-").map(Number);
  const dia = new Date(Date.UTC(a, m - 1, d));
  if (Number.isNaN(dia.getTime())) return iso;
  const nombre = (DIAS[idioma] ?? DIAS.es)[(dia.getUTCDay() + 6) % 7];
  return `${nombre} ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}`;
}

function numeroCorto(valor: number): string {
  return String(Number(valor.toFixed(3)));
}

export function cantidadLegible(valor: number | null, unidad: string | null, idioma: Idioma = "es"): string {
  if (valor === null) return unidad ?? "";
  const formas = unidad ? PLURALES[idioma]?.[unidad] ?? PLURALES.es[unidad] : undefined;
  const nombre = formas ? formas[valor === 1 ? 0 : 1] : unidad ?? "";
  return `${numeroCorto(valor)} ${nombre}`.trim();
}

function conMiles(entero: string): string {
  return entero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 1234.5 → "1.234,50". */
export function bolivianos(monto: number): string {
  const [entero, decimales] = Math.abs(monto).toFixed(2).split(".");
  return `${monto < 0 ? "-" : ""}${conMiles(entero)},${decimales}`;
}

/** 3000 → "3.000". */
function kilos(peso: number): string {
  return conMiles(String(Math.max(0, Math.round(peso))));
}

export function resumenCarga(carga: Carga): string {
  const idioma = carga.idioma ?? "es";
  const plantilla = t(idioma);
  const peso =
    carga.cantidadUnidad !== "kg" && carga.pesoKg ? rellenar(plantilla.peso, { kg: numeroCorto(carga.pesoKg) }) : "";
  const hora = carga.horaRecojo ? rellenar(plantilla.hora, { hora: carga.horaRecojo }) : "";
  return rellenar(plantilla.linea, {
    cantidad: cantidadLegible(carga.cantidadValor, carga.cantidadUnidad, idioma),
    producto: carga.producto ?? "",
    peso,
    lugar: nombreLocalidad(carga.lugarRecojo) ?? carga.lugarRecojo ?? "",
    fecha: fechaLegible(carga.fechaRecojo, idioma),
    hora,
  });
}

/** Mensaje al productor cuando un chofer acepta su carga: espera su sí o no. */
export function propuesta(carga: CargaEnViaje, viaje: ViajeDetalle): string {
  const plantilla = t(carga.idioma);
  const comparacion =
    carga.costoSoloBs !== null ? rellenar(plantilla.comparacion_propuesta, { solo: bolivianos(carga.costoSoloBs) }) : "";
  return rellenar(plantilla.propuesta, {
    chofer: viaje.choferAlias,
    camion: viaje.camion.alias,
    producto: carga.producto ?? "",
    fecha: fechaLegible(viaje.fecha, carga.idioma),
    lugar: carga.localidadNombre,
    hora: carga.horaPaso,
    monto: bolivianos(carga.fleteBs ?? 0),
    comparacion,
  });
}

/** Confirmación al productor después de su sí. */
export function asignada(carga: CargaEnViaje, viaje: ViajeDetalle): string {
  return rellenar(t(carga.idioma).asignada, {
    chofer: viaje.choferAlias,
    lugar: carga.localidadNombre,
    fecha: fechaLegible(viaje.fecha, carga.idioma),
    hora: carga.horaPaso,
    monto: bolivianos(carga.fleteBs ?? 0),
  });
}

/** Respuesta a "¿hay camiones con espacio?". `lugar` es el id de la localidad. */
export function espacioDisponible(
  viajes: ViajeDetalle[],
  idioma: Idioma,
  fecha?: FechaIso | null,
  lugar?: string | null,
): string {
  const plantilla = t(idioma);
  const filtro =
    (fecha ? rellenar(plantilla.filtro_fecha, { fecha: fechaLegible(fecha, idioma) }) : "") +
    (lugar ? rellenar(plantilla.filtro_lugar, { lugar: nombreLocalidad(lugar) ?? lugar }) : "");
  const conLugar = viajes.filter((v) => v.capacidad.libreKg > 0);
  if (conLugar.length === 0) return rellenar(plantilla.sin_espacio, { filtro });
  const lista = conLugar
    .map((v) =>
      rellenar(plantilla.linea_espacio, {
        chofer: v.choferAlias,
        camion: v.camion.alias,
        fecha: fechaLegible(v.fecha, idioma),
        origen: v.origenNombre,
        hora: v.horaSalida,
        libre: kilos(v.capacidad.libreKg),
      }),
    )
    .join("\n");
  return rellenar(plantilla.espacio, { filtro, lista });
}

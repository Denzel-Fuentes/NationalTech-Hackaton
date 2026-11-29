// Extractor sin IA: diccionarios y expresiones regulares.
//
// Es la alternativa tradicional contra la que se compara el modelo de lenguaje, y
// el respaldo cuando no hay conexión. Solo entiende español.
import { localidades, sinTildes } from "@/lib/dominio/catalogos";
import type { Ficha, ResultadoExtraccion, TipoMensaje, Unidad } from "@/lib/tipos";
import { normalizarResultado } from "./normalizar";

const PRODUCTOS: Record<string, string[]> = {
  tomate: ["tomate", "tomates"], papa: ["papa", "papas"],
  cebolla: ["cebolla", "cebollas"], zapallo: ["zapallo", "zapallos"],
  sandia: ["sandia", "sandias"], durazno: ["durazno", "duraznos"],
  frutilla: ["frutilla", "frutillas"], pimenton: ["pimenton", "pimentones", "morron", "morrones"],
  arveja: ["arveja", "arvejas"], zanahoria: ["zanahoria", "zanahorias"],
  choclo: ["choclo", "choclos"], lechuga: ["lechuga", "lechugas"],
  repollo: ["repollo", "repollos"], locoto: ["locoto", "locotos"],
  vainita: ["vainita", "vainitas"], pepino: ["pepino", "pepinos"],
  maiz: ["maiz"], manzana: ["manzana", "manzanas"], ciruelo: ["ciruelo", "ciruelos"],
};
const UNIDADES: Record<Unidad, string[]> = {
  kg: ["kg", "kgs", "kilo", "kilos", "kilogramo", "kilogramos"],
  tonelada: ["tonelada", "toneladas", "ton", "tn"],
  libra: ["libra", "libras", "lb", "lbs"],
  arroba: ["arroba", "arrobas", "@"],
  quintal: ["quintal", "quintales", "qq"],
  caja: ["caja", "cajas", "cajon", "cajones"],
  bolsa: ["bolsa", "bolsas"], saco: ["saco", "sacos"],
  carga: ["carga", "cargas"], jaba: ["jaba", "jabas"],
  cabeza: ["cabeza", "cabezas"], unidad: ["unidad", "unidades"],
};
const NUMEROS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6,
  siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, quince: 15,
  veinte: 20, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60,
  setenta: 70, ochenta: 80, noventa: 90, cien: 100, doscientos: 200,
  quinientos: 500, mil: 1000,
};
const DIAS = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "octubre", "noviembre", "diciembre"];

const VARIANTE_A_UNIDAD: Record<string, Unidad> = Object.fromEntries(
  (Object.entries(UNIDADES) as [Unidad, string[]][]).flatMap(([u, variantes]) => variantes.map((v) => [v, u])),
);
const VARIANTE_A_PRODUCTO: Record<string, string> = Object.fromEntries(
  Object.entries(PRODUCTOS).flatMap(([p, variantes]) => variantes.map((v) => [v, p])),
);
const VARIANTES_PRODUCTO = Object.keys(VARIANTE_A_PRODUCTO);

function escapar(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Se arman con RegExp para no depender de la versión de JavaScript que revisa el compilador.
const PATRON_UNIDAD = Object.keys(VARIANTE_A_UNIDAD)
  .map(escapar)
  .sort((a, b) => b.length - a.length)
  .join("|");
const PATRON_NUMERO = "\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?|" + Object.keys(NUMEROS).join("|");
const CANTIDAD = new RegExp(`(?<![\\w.,])(${PATRON_NUMERO})\\s*(${PATRON_UNIDAD})(?![a-z])`, "g");
const RANGO = new RegExp(`(\\d+)\\s*(?:o|a|-|u)\\s*(\\d+)\\s*(?:${PATRON_UNIDAD})(?![a-z])`);

const CONSULTA_COSTO = /cuanto (me toca|me sale|sale|cuesta|costaria|voy a pagar|tengo que pagar|pago|seria)|cuanto es (el flete|mi parte)/;
const CONSULTA_HORARIO = /a que hora|que hora (pasa|pasan|llega|llegan|recoge|recogen)|cuando pasa/;
const CANCELACION = /\bcancel|\banul|ya no (voy|puedo|mando|envio|tengo)|no voy a (mandar|enviar)|suspend/;
const INTENCION = /\b(tengo|mando|mandar|envio|enviar|llevar|llevo|sacar|saco|hay|cosech|listo|listas|recoger|recojan)/;
const PREGUNTA_PRECIO = /a como|precio|cuanto esta|alguien sabe|que tal/;
const PATRON_HORA = new RegExp(
  "(?:a las?|tipo|como a las?)?\\s*(\\d{1,2})(?:[:.h](\\d{2}))?\\s*" +
    "(am|a\\.m\\.|pm|p\\.m\\.|hrs|horas|de la manana|de la madrugada|de la tarde|de la noche)" +
    "|a las? (\\d{1,2})(?:[:.h](\\d{2}))?",
);
const FECHA_DIA_MES = new RegExp(`\\bel (\\d{1,2})(?: de (${MESES.join("|")}))?\\b`, "g");
const FECHA_BARRA = /\b(\d{1,2})\/(\d{1,2})\b/g;

// ---------- Fechas ISO, siempre en UTC para no depender de la zona de la máquina ----------

function aFecha(iso: string): Date {
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

function aIso(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

function sumar(iso: string, dias: number): string {
  const fecha = aFecha(iso);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return aIso(fecha);
}

/** Lunes = 0 ... domingo = 6, como en Python. */
function diaSemana(iso: string): number {
  return (aFecha(iso).getUTCDay() + 6) % 7;
}

/** Fecha ISO si el día existe en ese mes; si no, null (como el ValueError de Python). */
function fechaSiExiste(anio: number, mes: number, dia: number): string | null {
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return aIso(fecha);
}

// ---------- Coincidencia aproximada (mismo algoritmo que difflib de Python) ----------

/** Cociente de similitud de Ratcliff/Obershelp, igual que SequenceMatcher(None, a, b).ratio(). */
function similitud(a: string, b: string): number {
  const posiciones = new Map<string, number[]>();
  for (let j = 0; j < b.length; j++) {
    const lista = posiciones.get(b[j]) ?? [];
    lista.push(j);
    posiciones.set(b[j], lista);
  }
  const masLarga = (alo: number, ahi: number, blo: number, bhi: number): [number, number, number] => {
    let [mejorI, mejorJ, mejorLargo] = [alo, blo, 0];
    let largos = new Map<number, number>();
    for (let i = alo; i < ahi; i++) {
      const nuevos = new Map<number, number>();
      for (const j of posiciones.get(a[i]) ?? []) {
        if (j < blo) continue;
        if (j >= bhi) break;
        const k = (largos.get(j - 1) ?? 0) + 1;
        nuevos.set(j, k);
        if (k > mejorLargo) [mejorI, mejorJ, mejorLargo] = [i - k + 1, j - k + 1, k];
      }
      largos = nuevos;
    }
    return [mejorI, mejorJ, mejorLargo];
  };
  let coincidencias = 0;
  const pendientes: [number, number, number, number][] = [[0, a.length, 0, b.length]];
  while (pendientes.length) {
    const [alo, ahi, blo, bhi] = pendientes.pop()!;
    const [i, j, k] = masLarga(alo, ahi, blo, bhi);
    if (k === 0) continue;
    coincidencias += k;
    if (alo < i && blo < j) pendientes.push([alo, i, blo, j]);
    if (i + k < ahi && j + k < bhi) pendientes.push([i + k, ahi, j + k, bhi]);
  }
  const total = a.length + b.length;
  return total ? (2 * coincidencias) / total : 1;
}

/** Como difflib.get_close_matches(palabra, opciones, n=1, cutoff=0.84)[0]. */
function masParecida(palabra: string, opciones: string[], corte = 0.84): string | null {
  let mejor: string | null = null;
  let mejorPuntaje = -1;
  for (const opcion of opciones) {
    const puntaje = similitud(opcion, palabra);
    if (puntaje < corte) continue;
    // Empates: Python se queda con la opción mayor en orden alfabético.
    if (puntaje > mejorPuntaje || (puntaje === mejorPuntaje && mejor !== null && opcion > mejor)) {
      mejor = opcion;
      mejorPuntaje = puntaje;
    }
  }
  return mejor;
}

/** Coincidencia aproximada para errores de tipeo en palabras largas. */
function parecida(palabra: string, opciones: string[]): string | null {
  if (palabra.length < 5) return null;
  return masParecida(palabra, opciones);
}

function tiene(objeto: object, clave: string): boolean {
  return Object.prototype.hasOwnProperty.call(objeto, clave);
}

function palabras(texto: string): string[] {
  return texto.match(/[a-z]+/g) ?? [];
}

// ---------- Lectura de cada campo ----------

function numero(texto: string): number | null {
  if (tiene(NUMEROS, texto)) return NUMEROS[texto];
  if (/^\d{1,3}(?:\.\d{3})+$/.test(texto)) return Number(texto.replace(/\./g, "")); // 1.200 = mil doscientos
  const valor = Number(texto.replace(",", "."));
  return Number.isFinite(valor) ? valor : null;
}

function producto(plano: string): string | null {
  const lista = palabras(plano);
  for (const palabra of lista) {
    if (tiene(VARIANTE_A_PRODUCTO, palabra)) return VARIANTE_A_PRODUCTO[palabra];
  }
  for (const palabra of lista) {
    if (tiene(VARIANTE_A_UNIDAD, palabra) || DIAS.includes(palabra)) continue;
    const hallada = parecida(palabra, VARIANTES_PRODUCTO);
    if (hallada) return VARIANTE_A_PRODUCTO[hallada];
  }
  return null;
}

function lugar(plano: string): string | null {
  const compacto = plano.replace(/ /g, "");
  for (const loc of localidades()) {
    if (compacto.includes(sinTildes(loc.nombre).replace(/ /g, ""))) return loc.nombre;
  }
  const nombres: Record<string, string> = Object.fromEntries(
    localidades().map((loc) => [sinTildes(loc.nombre).replace(/ /g, ""), loc.nombre]),
  );
  for (const palabra of palabras(plano)) {
    const hallada = parecida(palabra, Object.keys(nombres));
    if (hallada) return nombres[hallada];
  }
  return null;
}

/** Devuelve la hora y el texto sin la expresión de hora, para que
 *  'de la mañana' no se confunda después con el día 'mañana'. */
function hora(plano: string): [string | null, string] {
  const quitarManana = (texto: string) => texto.replace(/(de|en|por) la manana/g, " ");
  const coincide = PATRON_HORA.exec(plano);
  if (!coincide) return [null, quitarManana(plano)];
  let horas = Number(coincide[1] ?? coincide[4]);
  const minutos = Number(coincide[2] ?? coincide[5] ?? 0);
  const sufijo = coincide[3] ?? "";
  if (["pm", "p.m.", "de la tarde", "de la noche"].includes(sufijo) && horas < 12) horas += 12;
  const fin = coincide.index + coincide[0].length;
  const resto = quitarManana(plano.slice(0, coincide.index) + " " + plano.slice(fin));
  if (horas > 23 || minutos > 59) return [null, resto];
  return [`${String(horas).padStart(2, "0")}:${String(minutos).padStart(2, "0")}`, resto];
}

/** Resuelve expresiones relativas. Si hay más de una fecha distinta, es
 *  ambiguo y se devuelve vacío para que el asistente pregunte. */
function fecha(plano: string, hoy: string): string | null {
  const halladas = new Set<string>();
  let resto = plano;
  if (resto.includes("pasado manana")) {
    halladas.add(sumar(hoy, 2));
    resto = resto.split("pasado manana").join(" ");
  }
  if (/\bmanana\b/.test(resto)) halladas.add(sumar(hoy, 1));
  if (/\bhoy\b/.test(resto)) halladas.add(hoy);
  const diaHoy = diaSemana(hoy);
  for (const palabra of palabras(resto)) {
    const dia = DIAS.includes(palabra) ? palabra : parecida(palabra, DIAS);
    if (dia) {
      const salto = ((((DIAS.indexOf(dia) - diaHoy - 1) % 7) + 7) % 7) + 1; // estrictamente posterior
      halladas.add(sumar(hoy, salto));
    }
  }
  const [anio, mes] = hoy.split("-").map(Number);
  for (const m of resto.matchAll(FECHA_DIA_MES)) {
    const dia = Number(m[1]);
    const nombreMes = m[2];
    let candidata: string | null;
    if (nombreMes) {
      candidata = fechaSiExiste(anio, MESES.indexOf(nombreMes) + 1, dia);
      if (candidata && candidata < hoy) candidata = fechaSiExiste(anio + 1, MESES.indexOf(nombreMes) + 1, dia);
    } else {
      candidata = fechaSiExiste(anio, mes, dia);
      if (candidata && candidata < hoy) candidata = fechaSiExiste(anio + (mes === 12 ? 1 : 0), (mes % 12) + 1, dia);
    }
    if (candidata) halladas.add(candidata);
  }
  for (const m of resto.matchAll(FECHA_BARRA)) {
    const candidata = fechaSiExiste(anio, Number(m[2]), Number(m[1]));
    if (candidata) halladas.add(candidata);
  }
  return halladas.size === 1 ? [...halladas][0] : null;
}

/** Pregunta por el flete o la hora de paso de una carga propia (texto ya sin tildes). */
export function preguntaPorSuCarga(plano: string): boolean {
  return CONSULTA_COSTO.test(plano) || CONSULTA_HORARIO.test(plano);
}

function tipo(plano: string, hayCantidad: boolean, hayProducto: boolean): TipoMensaje {
  if (CONSULTA_COSTO.test(plano)) return "consulta_costo";
  if (CONSULTA_HORARIO.test(plano)) return "consulta_horario";
  if (CANCELACION.test(plano)) return "cancelacion";
  if (PREGUNTA_PRECIO.test(plano) && !hayCantidad) return "otro";
  if (hayCantidad || (hayProducto && INTENCION.test(plano))) return "oferta_carga";
  return "otro";
}

function leer(texto: string, hoy: string) {
  const plano = sinTildes(texto);
  const [horaRecojo, sinHora] = hora(plano);
  const cantidades = [...sinHora.matchAll(CANTIDAD)].map((m) => ({
    numero: m[1],
    variante: m[2],
    fin: m.index + m[0].length,
  }));
  const rango = RANGO.test(sinHora);
  const productoGeneral = producto(plano);
  const lugarRecojo = lugar(plano);
  const fechaRecojo = fecha(sinHora, hoy);
  let fichas: Ficha[] = cantidades.map(({ numero: n, variante, fin }) => ({
    // El producto de cada cantidad es la primera palabra conocida que le sigue.
    producto: producto(sinHora.slice(fin, fin + 40)) ?? productoGeneral,
    cantidad_valor: rango ? null : numero(n),
    cantidad_unidad: VARIANTE_A_UNIDAD[variante],
    lugar_recojo: lugarRecojo,
    fecha_recojo: fechaRecojo,
    hora_recojo: horaRecojo,
  }));
  // Varias cantidades del mismo producto se tratan como una sola carga.
  if (new Set(fichas.map((f) => f.producto)).size < fichas.length) fichas = fichas.slice(0, 1);
  if (fichas.length === 0) {
    fichas = [{
      producto: productoGeneral, cantidad_valor: null, cantidad_unidad: null,
      lugar_recojo: lugarRecojo, fecha_recojo: fechaRecojo, hora_recojo: horaRecojo,
    }];
  }
  return { plano, fichas, hayCantidad: cantidades.length > 0 || rango, hayProducto: Boolean(productoGeneral) };
}

/** Lee los campos que encuentre en el texto, sin decidir el tipo de mensaje.
 *  Sirve también para entender respuestas sueltas como "el jueves". `hoy` va en AAAA-MM-DD. */
export function leerCampos(texto: string, hoy: string): { fichas: Ficha[]; hayCantidad: boolean; hayProducto: boolean } {
  const { fichas, hayCantidad, hayProducto } = leer(texto, hoy);
  return { fichas, hayCantidad, hayProducto };
}

export function extraerConReglas(texto: string, hoy: string): ResultadoExtraccion {
  const campos = leer(texto, hoy);
  const tipoMensaje = tipo(campos.plano, campos.hayCantidad, campos.hayProducto);
  const fichas = tipoMensaje === "oferta_carga" ? campos.fichas : [];
  return normalizarResultado({ tipo_mensaje: tipoMensaje, fichas }, texto, "reglas");
}

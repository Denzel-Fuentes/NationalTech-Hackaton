// Extractor con modelo de lenguaje.
//
// La IA se usa solo aquí: para entender texto libre. Su salida pasa después por la
// misma validación determinista que las reglas (normalizar.ts), y los kilos, los
// costos y los montos nunca los calcula el modelo.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { nombresLugares } from "@/lib/dominio/catalogos";
import type { ResultadoExtraccion } from "@/lib/tipos";
import { normalizarResultado, TIPOS_MENSAJE, UNIDADES } from "./normalizar";

/** Modelo configurado; se lee en cada llamada para respetar el .env cargado después. */
export function modeloIa(): string {
  return process.env.MODELO_IA ?? "claude-opus-5-5";
}

const DIAS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

const EsquemaEvidencia = z.object({
  producto: z.string().nullable(),
  cantidad: z.string().nullable(),
  lugar_recojo: z.string().nullable(),
  fecha_recojo: z.string().nullable(),
});

const EsquemaFicha = z.object({
  producto: z.string().nullable(),
  cantidad_valor: z.number().nullable(),
  cantidad_unidad: z.enum(UNIDADES as [string, ...string[]]).nullable(),
  lugar_recojo: z.string().nullable(),
  fecha_recojo: z.string().nullable(),
  hora_recojo: z.string().nullable(),
  evidencia: EsquemaEvidencia,
});

export const EsquemaExtraccion = z.object({
  tipo_mensaje: z.enum(TIPOS_MENSAJE as [string, ...string[]]),
  idioma: z.enum(["es", "en"]),
  fichas: z.array(EsquemaFicha),
});

function instrucciones(): string {
  const lugares = nombresLugares().join(", ");
  return `Lees mensajes que productores agrícolas de los valles cruceños (Bolivia) envían por WhatsApp \
a una bolsa de cargas: publican su carga para que un chofer que viaja al mercado mayorista de Santa Cruz \
la lleve. No hay un coordinador de por medio. Los mensajes son informales, con errores de tipeo, \
abreviaturas y unidades locales. Algunos llegan en inglés.

Tu única tarea es convertir cada mensaje en datos estructurados. Otro programa valida tu salida y \
hace todos los cálculos, así que un campo vacío es mejor que un valor supuesto: el sistema le \
preguntará al productor lo que falte.

Tipo de mensaje:
- oferta_carga: el productor avisa que tiene carga para enviar.
- consulta_costo: pregunta cuánto le toca pagar por su envío.
- consulta_horario: pregunta a qué hora pasa el chofer a recoger.
- cancelacion: avisa que ya no enviará una carga.
- otro: cualquier otra cosa (saludos, precios del mercado, estado del camino). Mencionar un \
producto o un lugar no convierte un mensaje en oferta.

Para una oferta_carga, devuelve una ficha por cada producto distinto. Para los demás tipos, la \
lista de fichas va vacía.

Campos de la ficha:
- producto: en español, minúsculas, singular y sin tildes (tomate, papa, cebolla, zapallo, sandia, \
durazno, frutilla, pimenton, arveja). Corrige errores de tipeo evidentes y traduce si viene en inglés.
- cantidad_valor y cantidad_unidad: tal como lo dijo el productor, sin convertir a kilos. Unidades \
válidas: kg, tonelada, libra, arroba (@), quintal (qq), caja, bolsa, saco, carga, jaba, cabeza, \
unidad. "1.200 kg" son mil doscientos. Si da un rango o una cantidad aproximada entre dos valores \
("30 o 40 cajas"), deja cantidad_valor vacío.
- lugar_recojo: una de estas localidades, escrita exactamente así: ${lugares}. Si nombra otro lugar \
o ninguno, deja el campo vacío.
- fecha_recojo: en formato AAAA-MM-DD, resuelta contra la fecha del mensaje. "mañana" es el día \
siguiente; "pasado mañana", dos días después; un día de la semana es su próxima ocurrencia \
estrictamente posterior a la fecha del mensaje; "el 5" es el día 5 del mes en curso, o del \
siguiente si ya pasó. Si la expresión admite más de una fecha o no hay fecha, deja el campo vacío.
- hora_recojo: HH:MM en 24 horas, solo si el productor la dijo.
- evidencia: para producto, cantidad, lugar_recojo y fecha_recojo, copia el fragmento literal del \
mensaje del que sale el valor. Si el campo queda vacío, su evidencia también.

idioma: "es" o "en", según el idioma en que escribió el productor.`;
}

/** Nombre del día de la semana de una fecha AAAA-MM-DD, calculado en UTC. */
function nombreDia(hoy: string): string {
  const [a, m, d] = hoy.split("-").map(Number);
  return DIAS[(new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7];
}

/** Llama al modelo y devuelve el resultado en el formato común.
 *  Lanza el error del SDK si la llamada falla; quien llama decide el respaldo. */
export async function extraerConIa(texto: string, hoy: string): Promise<ResultadoExtraccion> {
  const cliente = new Anthropic();
  const respuesta = await cliente.messages.parse({
    model: modeloIa(),
    max_tokens: 8000,
    system: instrucciones(),
    messages: [{
      role: "user",
      content: `Fecha del mensaje: ${hoy} (${nombreDia(hoy)}).\n\nMensaje:\n${texto}`,
    }],
    output_config: { format: zodOutputFormat(EsquemaExtraccion), effort: "medium" },
  });
  if (respuesta.stop_reason === "refusal" || !respuesta.parsed_output) {
    throw new Error("El modelo no devolvió una extracción");
  }
  // Segunda validación explícita: no se confía en la forma de la salida del modelo.
  const crudo = EsquemaExtraccion.parse(respuesta.parsed_output);
  const resultado = normalizarResultado(crudo, texto, "ia");
  resultado.tokens = { entrada: respuesta.usage.input_tokens, salida: respuesta.usage.output_tokens };
  return resultado;
}

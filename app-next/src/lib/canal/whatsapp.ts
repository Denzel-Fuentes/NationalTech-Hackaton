// Canal de WhatsApp por el entorno de pruebas de Twilio.
//
// Recibe los mensajes por un webhook y responde por la API de Twilio. El teléfono
// del productor se guarda solo para poder contestarle: nunca se envía al modelo de
// lenguaje ni se muestra completo en pantalla.
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json";

function cuenta(): [string, string] {
  return [process.env.TWILIO_ACCOUNT_SID ?? "", process.env.TWILIO_AUTH_TOKEN ?? ""];
}

/** Número desde el que responde el asistente (el del entorno de pruebas). */
export function remitente(): string {
  return process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+14155238886";
}

export function urlPublica(): string {
  return (process.env.URL_PUBLICA ?? "").replace(/\/+$/, "");
}

export function puedeEnviar(): boolean {
  const [sid, token] = cuenta();
  return Boolean(sid && token);
}

/**
 * Comprueba que el mensaje viene de Twilio: HMAC-SHA1 de la URL seguida de
 * los campos ordenados por nombre, con el token de la cuenta como clave.
 */
export function firmaValida(url: string, campos: Record<string, string>, firma: string): boolean {
  const [, token] = cuenta();
  const datos = url + Object.keys(campos).sort().map((clave) => clave + campos[clave]).join("");
  const esperada = Buffer.from(createHmac("sha1", token).update(datos, "utf8").digest("base64"));
  const recibida = Buffer.from(firma ?? "");
  return esperada.length === recibida.length && timingSafeEqual(esperada, recibida);
}

function escaparXml(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Respuesta al webhook. Con texto, Twilio lo envía como mensaje; vacía, no envía nada. */
export function twiml(texto?: string | null): string {
  const cuerpo = texto ? `<Message>${escaparXml(texto)}</Message>` : "";
  return `<?xml version="1.0" encoding="UTF-8"?><Response>${cuerpo}</Response>`;
}

/** Envía un mensaje al productor. Devuelve false si no hay cuenta o si falla. */
export async function enviar(numero: string, texto: string): Promise<boolean> {
  const [sid, token] = cuenta();
  if (!(sid && token)) return false;
  try {
    const respuesta = await fetch(API.replace("{sid}", encodeURIComponent(sid)), {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({ From: remitente(), To: numero, Body: texto }),
      signal: AbortSignal.timeout(15_000),
    });
    return respuesta.ok;
  } catch {
    return false;
  }
}

/** Alias que se muestra en pantalla: solo los últimos cuatro dígitos. */
export function aliasDe(numero: string): string {
  return `Productor WhatsApp ···${numero.slice(-4)}`;
}

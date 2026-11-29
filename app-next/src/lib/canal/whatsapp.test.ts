import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { almacen, usarAlmacen } from "@/lib/almacen";
import { AlmacenMemoria } from "@/lib/almacen/memoria";
import { productorDeContacto, recibir } from "@/lib/servicios/conversacion";
import { reiniciarDemo } from "@/lib/servicios/demo";
import { aliasDe, enviar, firmaValida, puedeEnviar, twiml } from "./whatsapp";

const NUMERO = "whatsapp:+59170000123";
const HOY = "2026-11-30";
const entornoOriginal = { ...process.env };

beforeEach(async () => {
  process.env.EXTRACTOR = "reglas";
  usarAlmacen(new AlmacenMemoria());
  await reiniciarDemo(HOY);
});

afterEach(() => {
  process.env = { ...entornoOriginal };
});

describe("canal de WhatsApp", () => {
  it("twiml escapa el texto", () => {
    expect(twiml("2 < 3 & listo")).toContain("<Message>2 &lt; 3 &amp; listo</Message>");
    expect(twiml()).not.toContain("<Message>");
  });

  it("acepta la firma válida y rechaza la alterada", () => {
    process.env.TWILIO_AUTH_TOKEN = "secreto";
    const url = "https://ejemplo.test/api/webhooks/whatsapp";
    const campos = { From: NUMERO, Body: "hola" };
    // Firma calculada aparte, como la arma el proveedor: URL + campos ordenados.
    const firma = createHmac("sha1", "secreto").update(url + "Body" + "hola" + "From" + NUMERO).digest("base64");
    expect(firmaValida(url, campos, firma)).toBe(true);
    expect(firmaValida(url, { ...campos, Body: "otro" }, firma)).toBe(false);
    expect(firmaValida(url, campos, "")).toBe(false);
  });

  it("sin cuenta no envía", async () => {
    delete process.env.TWILIO_ACCOUNT_SID;
    delete process.env.TWILIO_AUTH_TOKEN;
    expect(puedeEnviar()).toBe(false);
    expect(await enviar(NUMERO, "hola")).toBe(false);
  });

  it("un número nuevo crea un productor con alias", async () => {
    const primero = await productorDeContacto(NUMERO);
    expect(await productorDeContacto(NUMERO)).toBe(primero); // se reutiliza
    const db = await almacen();
    const alias = (await db.obtenerProductor(primero))!.alias;
    expect(await db.numeroDe(primero)).toBe(NUMERO);
    expect(alias).toBe(aliasDe(NUMERO));
    expect(alias.endsWith("0123")).toBe(true);
    expect(alias).not.toContain("5917"); // no muestra el número completo
  });

  it("el productor de WhatsApp sigue el mismo flujo", async () => {
    const productor = await productorDeContacto(NUMERO);
    const respuesta = await recibir(productor, "mañana tengo 500 kilos de papa en Comarapa", HOY);
    expect(respuesta.respuesta).toContain("¿Es correcto?");
    expect((await recibir(productor, "si", HOY)).respuesta).toContain("quedó publicada");
  });
});

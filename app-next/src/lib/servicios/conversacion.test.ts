import { beforeEach, describe, expect, it } from "vitest";
import { almacen, usarAlmacen } from "@/lib/almacen";
import { AlmacenMemoria } from "@/lib/almacen/memoria";
import { hilo, recibir } from "./conversacion";
import { reiniciarDemo } from "./demo";
import { propuesta } from "./textos";
import { aceptar, ErrorValidacion } from "./viajes";

const HOY = "2026-11-30"; // lunes
const MANANA = "2026-12-01";

async function decir(productor: string, texto: string): Promise<string> {
  return (await recibir(productor, texto, HOY)).respuesta;
}

async function cargas(productor: string) {
  return (await almacen()).listarCargas({ productorId: productor });
}

/** El primer viaje de mañana que acepta la carga; la deja reservada. */
async function reservar(cargaId: string) {
  const db = await almacen();
  for (const viaje of await db.listarViajes({ fecha: MANANA })) {
    try {
      return await aceptar(viaje.id, [cargaId]);
    } catch (error) {
      if (!(error instanceof ErrorValidacion)) throw error;
    }
  }
  throw new Error("Ningún viaje aceptó la carga");
}

beforeEach(async () => {
  process.env.EXTRACTOR = "reglas";
  usarAlmacen(new AlmacenMemoria());
  await reiniciarDemo(HOY);
});

describe("conversación con el productor", () => {
  it("un mensaje completo pide confirmación y el sí lo publica", async () => {
    const respuesta = await decir("p07", "Para mañana tengo 40 cajas de tomate en Mairana");
    expect(respuesta).toContain("¿Es correcto?");
    expect(respuesta).toContain("40 cajas de tomate");
    expect((await cargas("p07"))[0].estado).toBe("por_confirmar");

    expect(await decir("p07", "sí")).toContain("quedó publicada");
    const [carga] = await cargas("p07");
    expect(carga.estado).toBe("publicada");
    expect(carga.pesoKg).toBe(800);
    expect(carga.fechaRecojo).toBe(MANANA);
    expect(carga.lugarRecojo).toBe("mairana");
  });

  it("un mensaje incompleto pregunta un dato a la vez", async () => {
    expect(await decir("p07", "tengo 20 qq de papa")).toContain("lugar");
    expect(await decir("p07", "en Samaipata")).toContain("día");
    expect(await decir("p07", "mañana")).toContain("¿Es correcto?");
    const [carga] = await cargas("p07");
    expect([carga.lugarRecojo, carga.fechaRecojo, carga.pesoKg]).toEqual(["samaipata", MANANA, 920]);
  });

  it("el no descarta la carga", async () => {
    await decir("p07", "Para mañana tengo 40 cajas de tomate en Mairana");
    expect(await decir("p07", "no")).toContain("no publiqué nada");
    expect((await cargas("p07"))[0].estado).toBe("cancelada");
  });

  it("un mensaje que no es oferta no crea carga", async () => {
    await decir("p07", "alguien sabe a cómo está la caja de tomate en el Abasto?");
    expect(await cargas("p07")).toEqual([]);
  });

  it("guarda el mensaje entrante y la respuesta", async () => {
    const respuesta = await decir("p07", "hola");
    const mensajes = await hilo("p07");
    expect(mensajes.map((m) => m.direccion)).toEqual(["entrante", "saliente"]);
    expect(mensajes[1].texto).toBe(respuesta);
  });

  it("falla si el productor no existe", async () => {
    await expect(recibir("nadie", "hola", HOY)).rejects.toThrow("Productor desconocido");
  });

  it("la consulta de espacio lista los camiones sin crear cargas", async () => {
    const respuesta = await decir("p07", "¿hay camiones con espacio mañana desde Mairana?");
    expect(respuesta).toContain("Camiones con espacio el martes 01/12 que pasen por Mairana");
    expect(respuesta).toContain("Chofer 03");
    expect(respuesta).toContain("Chofer 02");
    expect(await cargas("p07")).toEqual([]);
    expect((await hilo("p07"))[0].extractor).toBe("reglas");
  });

  it("sin lugar, la consulta de espacio usa la localidad del productor", async () => {
    const respuesta = await decir("p01", "hay campo mañana?");
    expect(respuesta).toContain("que pasen por Comarapa");
    expect(respuesta).toContain("Chofer 02");
    expect(respuesta).not.toContain("Chofer 03");
  });

  it("la consulta en inglés responde en inglés", async () => {
    const respuesta = await decir("p07", "are there trucks with space tomorrow from Mairana?");
    expect(respuesta).toContain("Trucks with space on Tuesday 01/12");
  });

  it("propuesta reservada y el sí la asigna", async () => {
    await decir("p07", "Para mañana tengo 10 cajas de tomate en Mairana");
    await decir("p07", "sí");
    const [publicada] = await cargas("p07");
    const { viaje, aceptadas } = await reservar(publicada.id);
    expect((await cargas("p07"))[0].estado).toBe("reservada");
    expect(propuesta(aceptadas[0], viaje)).toContain("¿Confirmas? Responde sí o no.");

    expect(await decir("p07", "cuánto me toca pagar?")).toContain("Falta que confirmes");
    const respuesta = await decir("p07", "sí");
    expect(respuesta).toContain(`Confirmado. ${viaje.choferAlias} pasa por Mairana`);
    // Menciona "camión" y termina en "?", pero pregunta por su carga, no por espacio.
    expect(await decir("p07", "¿a qué hora pasa el camión?")).toContain(`${viaje.choferAlias} pasa por Mairana`);
    const [carga] = await cargas("p07");
    expect(carga.estado).toBe("asignada");
    expect(carga.viajeId).toBe(viaje.id);
  });

  it("propuesta reservada y el no la devuelve a publicada sin viaje", async () => {
    await decir("p07", "Para mañana tengo 10 cajas de tomate en Mairana");
    await decir("p07", "sí");
    await reservar((await cargas("p07"))[0].id);

    expect(await decir("p07", "no")).toContain("sigue publicada");
    const [carga] = await cargas("p07");
    expect([carga.estado, carga.viajeId, carga.fleteBs]).toEqual(["publicada", null, null]);
    expect(await decir("p07", "a qué hora pasan?")).toContain("ningún chofer la aceptó");
  });

  it("la cancelación pide confirmación", async () => {
    expect(await decir("p01", "ya no voy a mandar la papa")).toContain("¿Confirmas");
    expect(await decir("p01", "sí")).toContain("cancelada");
    expect((await cargas("p01"))[0].estado).toBe("cancelada");
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { almacen, usarAlmacen } from "@/lib/almacen";
import { AlmacenMemoria } from "@/lib/almacen/memoria";
import { reiniciarDemo } from "./demo";
import { aceptar, cargaEnViaje, conEspacio, crearViaje, ErrorNoEncontrado, ErrorValidacion, viajeDe } from "./viajes";

const HOY = "2026-11-30";
const MANANA = "2026-12-01";

beforeEach(async () => {
  usarAlmacen(new AlmacenMemoria());
  await reiniciarDemo(HOY);
});

async function viajeChofer02() {
  const viaje = await viajeDe("c02", MANANA);
  expect(viaje).not.toBeNull();
  return viaje!;
}

describe("servicio de viajes", () => {
  it("el Chofer 02 tiene 3000 kg libres y la sugerencia los llena exactamente", async () => {
    const viaje = await viajeChofer02();
    expect(viaje.camion.capacidadKg).toBe(5000);
    expect(viaje.capacidad.libreKg).toBe(3000);
    const peso = new Map(viaje.ofertas.map((o) => [o.id, o.pesoKg]));
    const suma = viaje.sugeridas.reduce((s, id) => s + peso.get(id)!, 0);
    expect(suma).toBe(3000);
    expect(viaje.sugeridas.every((id) => viaje.ofertas.find((o) => o.id === id)!.compatible)).toBe(true);
    expect((await viajeChofer02()).sugeridas).toEqual(viaje.sugeridas);
  });

  it("las ofertas antes del origen no son compatibles", async () => {
    const viaje = (await viajeDe("c03", MANANA))!;
    const comarapa = viaje.ofertas.filter((o) => o.localidad === "comarapa");
    expect(comarapa.length).toBeGreaterThan(0);
    expect(comarapa.every((o) => !o.compatible && o.motivo === "Queda antes del origen del viaje")).toBe(true);
    await expect(aceptar(viaje.id, [comarapa[0].id])).rejects.toBeInstanceOf(ErrorValidacion);
  });

  it("aceptar más kilos que el espacio libre falla", async () => {
    const viaje = await viajeChofer02();
    const todas = viaje.ofertas.map((o) => o.id);
    await expect(aceptar(viaje.id, todas)).rejects.toThrow(/solo quedan 3000 kg libres/);
  });

  it("aceptar deja las cargas reservadas con su flete", async () => {
    const viaje = await viajeChofer02();
    const { viaje: actualizado, aceptadas } = await aceptar(viaje.id, viaje.sugeridas);
    expect(aceptadas.map((c) => c.id).sort()).toEqual([...viaje.sugeridas].sort());
    expect(aceptadas.every((c) => c.estado === "reservada" && (c.fleteBs ?? 0) > 0)).toBe(true);
    expect(actualizado.capacidad.libreKg).toBe(0);
    expect(actualizado.capacidad.reservadaKg).toBe(3000);
    expect(actualizado.ofertas.some((o) => viaje.sugeridas.includes(o.id))).toBe(false);
    expect(actualizado.paradas[0].localidad).toBe("comarapa");
    expect(actualizado.paradas.map((p) => p.orden)).toEqual(actualizado.paradas.map((_, i) => i + 1));
    const db = await almacen();
    const guardada = await db.obtenerCarga(viaje.sugeridas[0]);
    expect(guardada?.estado).toBe("reservada");
    expect(guardada?.viajeId).toBe(viaje.id);
    const enViaje = await cargaEnViaje(viaje.sugeridas[0]);
    expect(enViaje?.viaje.id).toBe(viaje.id);
    expect(enViaje?.carga.horaPaso).toMatch(/^\d{2}:\d{2}$/);
  });

  it("con el camión lleno desde su origen los fletes suman el diésel del viaje", async () => {
    const db = await almacen();
    // Camión grande desde Comarapa, sin carga propia, con 10 000 kg de ofertas de Comarapa.
    for (const kg of [6000, 4000]) {
      await db.crearCarga({
        productorId: "p01", producto: "papa", cantidadValor: kg, cantidadUnidad: "kg", pesoKg: kg,
        pesoEstimado: false, lugarRecojo: "comarapa", fechaRecojo: "2026-12-05", horaRecojo: null,
        estado: "publicada", faltantes: [], extractor: "manual", idioma: "es", textoOriginal: "",
        simulada: true, viajeId: null, fleteBs: null,
      });
    }
    const viaje = await crearViaje({ choferId: "c01", fecha: "2026-12-05", origen: "Comarapa", cargaPropiaKg: 0 });
    const { viaje: lleno } = await aceptar(viaje.id, viaje.sugeridas);
    expect(lleno.capacidad.libreKg).toBe(0);
    expect(lleno.costo.fletesBs).toBeCloseTo(lleno.costo.dieselBs, 1);
  });

  it("valida al crear un viaje", async () => {
    await expect(crearViaje({ choferId: "zz", fecha: MANANA, origen: "comarapa", cargaPropiaKg: 0 })).rejects.toBeInstanceOf(ErrorValidacion);
    await expect(crearViaje({ choferId: "c01", fecha: MANANA, origen: "Cochabamba", cargaPropiaKg: 0 })).rejects.toThrow(/corredor/);
    await expect(crearViaje({ choferId: "c01", fecha: MANANA, origen: "comarapa", cargaPropiaKg: 20000 })).rejects.toThrow(/entre 0 y 10000/);
    await expect(crearViaje({ choferId: "c02", fecha: MANANA, origen: "comarapa", cargaPropiaKg: 0 })).rejects.toThrow(/Ya tienes/);
    const nuevo = await crearViaje({ choferId: "c01", fecha: MANANA, origen: "Los Negros", cargaPropiaKg: 1000 });
    expect(nuevo.origen).toBe("los_negros");
    expect(nuevo.horaSalida).toBe("15:00");
    expect(nuevo.capacidad.libreKg).toBe(9000);
    await expect(aceptar("no-existe", ["x"])).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("lista viajes con espacio, filtrando por lugar", async () => {
    expect((await conEspacio(HOY)).length).toBe(2);
    const desdeComarapa = await conEspacio(HOY, MANANA, "comarapa");
    expect(desdeComarapa.map((v) => v.choferId)).toEqual(["c02"]);
    expect(await conEspacio(HOY, "2026-12-09")).toEqual([]);
  });
});

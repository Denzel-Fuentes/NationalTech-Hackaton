// Prueba del almacén Firestore contra el emulador local. Se salta si no hay emulador.
// Para correrla, desde la raíz del repositorio:
//   firebase emulators:exec --only firestore --project demo-bolsa "cd app-next && npx vitest run src/lib/almacen/firestore.test.ts"
import { beforeAll, describe, expect, it } from "vitest";
import type { Carga } from "@/lib/tipos";
import { AlmacenFirestore, idContacto } from "./firestore";

function datosCarga(productorId: string, extra: Partial<Carga> = {}): Omit<Carga, "id" | "creadoEn"> {
  return {
    productorId,
    producto: "tomate",
    cantidadValor: 20,
    cantidadUnidad: "caja",
    pesoKg: 500,
    pesoEstimado: true,
    lugarRecojo: "los_negros",
    fechaRecojo: "2026-11-30",
    horaRecojo: null,
    estado: "publicada",
    faltantes: [],
    extractor: "reglas",
    idioma: "es",
    textoOriginal: "tengo 20 cajas de tomate",
    simulada: true,
    viajeId: null,
    fleteBs: null,
    ...extra,
  };
}

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)("AlmacenFirestore (emulador)", () => {
  const almacen = new AlmacenFirestore();

  beforeAll(async () => {
    await almacen.vaciar();
  });

  it("guarda y lista productores y contactos", async () => {
    await almacen.guardarProductor({ id: "p2", alias: "Productor B", localidad: "mairana" });
    await almacen.guardarProductor({ id: "p1", alias: "Productor A", localidad: "los_negros" });
    expect((await almacen.listarProductores()).map((p) => p.id)).toEqual(["p1", "p2"]);
    expect(await almacen.obtenerProductor("no-existe")).toBeNull();

    const numero = "whatsapp:+591 700/12.345";
    expect(idContacto(numero)).not.toMatch(/[/.]/);
    await almacen.guardarContacto(numero, "p1");
    expect(await almacen.productorDeNumero(numero)).toBe("p1");
    expect(await almacen.numeroDe("p1")).toBe(numero);
    expect(await almacen.numeroDe("p2")).toBeNull();
    expect(await almacen.contarContactos()).toBe(1);
  });

  it("crea, filtra y actualiza cargas en orden de creación", async () => {
    const a = await almacen.crearCarga(datosCarga("p1"));
    const b = await almacen.crearCarga(datosCarga("p2", { estado: "incompleta", fechaRecojo: null }));
    const c = await almacen.crearCarga(datosCarga("p1", { estado: "por_confirmar" }));
    expect(new Set([a.id, b.id, c.id]).size).toBe(3);
    expect(a.creadoEn < b.creadoEn && b.creadoEn < c.creadoEn).toBe(true);

    expect((await almacen.listarCargas()).map((k) => k.id)).toEqual([a.id, b.id, c.id]);
    expect((await almacen.listarCargas({ productorId: "p1" })).map((k) => k.id)).toEqual([a.id, c.id]);
    expect(
      (await almacen.listarCargas({ productorId: "p1", estados: ["publicada"] })).map((k) => k.id),
    ).toEqual([a.id]);
    expect((await almacen.listarCargas({ fecha: "2026-11-30" })).length).toBe(2);

    const actualizada = await almacen.actualizarCarga(a.id, { estado: "reservada", viajeId: "v1", fleteBs: 120 });
    expect(actualizada).toMatchObject({ id: a.id, estado: "reservada", viajeId: "v1", producto: "tomate" });
    expect((await almacen.listarCargas({ viajeId: "v1" })).map((k) => k.id)).toEqual([a.id]);
    expect(await almacen.actualizarCarga("no-existe", { estado: "cancelada" })).toBeNull();

    // Los undefined se guardan como null.
    const sinHora = await almacen.actualizarCarga(c.id, { horaRecojo: undefined });
    expect(sinHora?.horaRecojo).toBeNull();
  });

  it("lista viajes por fecha y mensajes por productor", async () => {
    const base = { choferId: "c1", origen: "comarapa", horaSalida: "05:00", cargaPropiaKg: 0, simulado: true };
    const tarde = await almacen.crearViaje({ ...base, fecha: "2026-12-01" });
    const temprano = await almacen.crearViaje({ ...base, fecha: "2026-11-30" });
    await almacen.crearViaje({ ...base, choferId: "c2", fecha: "2026-11-29" });

    expect((await almacen.listarViajes({ choferId: "c1" })).map((v) => v.id)).toEqual([temprano.id, tarde.id]);
    expect((await almacen.listarViajes({ desde: "2026-11-30" })).length).toBe(2);
    expect(await almacen.obtenerViaje(tarde.id)).toMatchObject({ fecha: "2026-12-01" });

    await almacen.crearMensaje({ productorId: "p1", direccion: "entrante", texto: "hola", extractor: null, aviso: null });
    await almacen.crearMensaje({ productorId: "p1", direccion: "saliente", texto: "buenas", extractor: null, aviso: null });
    await almacen.crearMensaje({ productorId: "p2", direccion: "entrante", texto: "otro", extractor: null, aviso: null });
    expect((await almacen.listarMensajes("p1")).map((m) => m.texto)).toEqual(["hola", "buenas"]);
  });

  it("vaciar borra todas las colecciones", async () => {
    await almacen.vaciar();
    expect(await almacen.listarProductores()).toEqual([]);
    expect(await almacen.listarCargas()).toEqual([]);
    expect(await almacen.contarContactos()).toBe(0);
  });
});

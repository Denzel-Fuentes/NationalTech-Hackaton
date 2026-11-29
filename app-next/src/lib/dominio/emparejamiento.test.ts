import { describe, expect, it } from "vitest";
import type { CargaResumen } from "@/lib/tipos";
import { camion, kmAlMercado } from "./catalogos";
import { costoViaje, enRuta, evaluarOferta, fleteReferencia, ordenarOfertas, sugerir } from "./emparejamiento";

function oferta(id: string, localidad: string, pesoKg: number): CargaResumen {
  return {
    id, productorId: "p01", productorAlias: "Productor 01", producto: "papa", cantidadValor: pesoKg,
    cantidadUnidad: "kg", pesoKg, pesoEstimado: false, localidad, localidadNombre: localidad,
    fecha: "2026-12-01", estado: "publicada", fleteBs: null, idioma: "es", simulada: true,
  };
}

describe("emparejamiento", () => {
  it("una oferta antes del origen no está en ruta", () => {
    expect(enRuta("mairana", "comarapa")).toBe(true);
    expect(enRuta("comarapa", "comarapa")).toBe(true);
    expect(enRuta("comarapa", "mairana")).toBe(false);
  });

  it("evalúa compatibilidad y motivo", () => {
    const mediano = camion("camion_mediano");
    const fuera = evaluarOferta(oferta("a", "comarapa", 500), "mairana", 3000, mediano);
    expect(fuera.compatible).toBe(false);
    expect(fuera.motivo).toBe("Queda antes del origen del viaje");
    const grande = evaluarOferta(oferta("b", "mairana", 3500), "comarapa", 3000, mediano);
    expect(grande.compatible).toBe(false);
    expect(grande.motivo).toBe("No cabe en el espacio libre");
    const bien = evaluarOferta(oferta("c", "mairana", 600), "comarapa", 3000, mediano);
    expect(bien.compatible).toBe(true);
    expect(bien.motivo).toBeNull();
    expect(bien.fleteBs).toBeGreaterThan(0);
    expect(bien.costoSoloBs).toBeGreaterThan(0);
  });

  it("los fletes de un camión lleno desde su origen suman el diésel del viaje", () => {
    const mediano = camion("camion_mediano");
    const total = fleteReferencia("comarapa", 2000, mediano) + fleteReferencia("comarapa", 3000, mediano);
    expect(total).toBeCloseTo(costoViaje("comarapa", mediano), 1);
  });

  it("la mochila llena el máximo de kilos posible", () => {
    const ofertas = [oferta("a", "comarapa", 2500), oferta("b", "comarapa", 1600), oferta("c", "mataral", 800), oferta("d", "mairana", 600)];
    expect(sugerir(ofertas, 3000)).toEqual(["b", "c", "d"]);
    expect(sugerir(ofertas, 2700)).toEqual(["a"]);
    expect(sugerir(ofertas, 0)).toEqual([]);
    expect(sugerir([], 3000)).toEqual([]);
  });

  it("la sugerencia es determinista", () => {
    const ofertas = [oferta("a", "comarapa", 500), oferta("b", "comarapa", 500), oferta("c", "mairana", 500)];
    const primera = sugerir(ofertas, 1000);
    expect(primera).toEqual(["a", "b"]);
    for (let i = 0; i < 5; i++) expect(sugerir(ofertas, 1000)).toEqual(primera);
  });

  it("ordena de la más lejana a la más cercana y luego por peso", () => {
    const ordenadas = ordenarOfertas([oferta("x", "mairana", 600), oferta("y", "comarapa", 100), oferta("z", "comarapa", 900)]);
    expect(ordenadas.map((o) => o.id)).toEqual(["z", "y", "x"]);
    expect(kmAlMercado("comarapa")).toBeGreaterThan(kmAlMercado("mairana"));
  });
});

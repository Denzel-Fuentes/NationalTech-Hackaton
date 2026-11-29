import { describe, expect, it } from "vitest";
import { camion, kmAlMercado, precioDiesel } from "./catalogos";
import { camionPara, costoRecorrido, costoSolo, ordenarRecojo } from "./costos";

describe("costos", () => {
  it("elige el camión más chico donde cabe el peso", () => {
    expect(camionPara(800)?.id).toBe("camioneta");
    expect(camionPara(1000)?.id).toBe("camioneta");
    expect(camionPara(1001)?.id).toBe("camion_mediano");
    expect(camionPara(10000)?.id).toBe("camion_grande");
    expect(camionPara(10001)).toBeNull();
  });

  it("calcula litros y bolivianos del recorrido", () => {
    const { litros, bs } = costoRecorrido(100, camion("camion_mediano"));
    expect(litros).toBeCloseTo(20);
    expect(bs).toBeCloseTo(20 * precioDiesel());
  });

  it("la línea base va y vuelve en el vehículo más chico", () => {
    const solo = costoSolo("comarapa", 600)!;
    expect(solo.camion.id).toBe("camioneta");
    expect(solo.kmTotal).toBeCloseTo(2 * kmAlMercado("comarapa"));
    expect(solo.costoBs).toBeCloseTo((solo.kmTotal * 12) / 100 * precioDiesel());
    expect(costoSolo("comarapa", 20000)).toBeNull();
  });

  it("ordena el recojo de la más lejana a la más cercana, sin repetir", () => {
    expect(ordenarRecojo(["samaipata", "comarapa", "mairana", "comarapa"])).toEqual(["comarapa", "mairana", "samaipata"]);
  });
});

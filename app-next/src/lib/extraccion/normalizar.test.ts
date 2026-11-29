import { describe, expect, it } from "vitest";
import { calcularPeso, camposFaltantes, limpiarFicha, normalizarResultado } from "./normalizar";

describe("calcularPeso", () => {
  it("estima 46 kg por quintal", () => {
    expect(calcularPeso(10, "quintal")).toEqual([460, true]);
  });

  it("es exacto en kilos y toneladas", () => {
    expect(calcularPeso(1200, "kg")).toEqual([1200, false]);
    expect(calcularPeso(2, "tonelada")).toEqual([2000, false]);
  });

  it("sin cantidad o sin factor no hay peso", () => {
    expect(calcularPeso(null, "caja")).toEqual([null, true]);
    expect(calcularPeso(5, "jaba")).toEqual([null, true]);
  });
});

describe("limpiarFicha", () => {
  it("valida cada campo contra los catálogos", () => {
    const ficha = limpiarFicha({
      producto: "Pimentón", cantidad_valor: "15", cantidad_unidad: "bolsa",
      lugar_recojo: "los negros", fecha_recojo: "2026-12-02", hora_recojo: "7:30",
    });
    expect(ficha).toEqual({
      producto: "pimenton", cantidad_valor: 15, cantidad_unidad: "bolsa",
      lugar_recojo: "Los Negros", fecha_recojo: "2026-12-02", hora_recojo: "07:30",
    });
  });

  it("vacía lo que no pasa la validación", () => {
    const ficha = limpiarFicha({
      cantidad_valor: -3, cantidad_unidad: "camion", lugar_recojo: "LOCALIDAD_A",
      fecha_recojo: "2026-02-30", hora_recojo: "25:00",
    });
    expect(ficha).toEqual({
      producto: null, cantidad_valor: null, cantidad_unidad: null,
      lugar_recojo: null, fecha_recojo: null, hora_recojo: null,
    });
  });

  it("descarta valores cuya evidencia no aparece en el mensaje", () => {
    const ficha = limpiarFicha({
      producto: "papa", cantidad_valor: 10, cantidad_unidad: "saco", lugar_recojo: "Mairana",
      fecha_recojo: "2026-12-01",
      evidencia: { producto: "papa", cantidad: "10 sacos", lugar_recojo: "Mairana", fecha_recojo: "pasado mañana" },
    }, "10 sacos de papa en Mairana para mañana");
    expect(ficha.fecha_recojo).toBeNull();
    expect(ficha.producto).toBe("papa");
    expect(ficha.cantidad_valor).toBe(10);
  });
});

describe("camposFaltantes y normalizarResultado", () => {
  it("lista lo que falta para registrar la carga", () => {
    expect(camposFaltantes({ producto: "tomate", cantidad_valor: 10, cantidad_unidad: null })).toEqual([
      "cantidad", "lugar_recojo", "fecha_recojo",
    ]);
  });

  it("una oferta sin fichas recibe una ficha vacía y un tipo desconocido pasa a 'otro'", () => {
    expect(normalizarResultado({ tipo_mensaje: "oferta_carga", fichas: [] }, "hola", "ia").fichas).toHaveLength(1);
    const otro = normalizarResultado({ tipo_mensaje: "saludo", idioma: "fr" }, "hola", "ia");
    expect(otro).toMatchObject({ tipo_mensaje: "otro", idioma: "es", fichas: [] });
  });
});

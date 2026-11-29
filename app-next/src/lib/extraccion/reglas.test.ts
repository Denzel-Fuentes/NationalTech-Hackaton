import { describe, expect, it } from "vitest";
import { extraerConReglas, leerCampos } from "./reglas";

const HOY = "2026-11-30"; // lunes

describe("extraerConReglas", () => {
  it("entiende una oferta completa con fecha relativa", () => {
    const r = extraerConReglas("Para mañana tengo 40 cajas de tomate en Mairana", HOY);
    expect(r.tipo_mensaje).toBe("oferta_carga");
    expect(r.extractor).toBe("reglas");
    expect(r.fichas).toEqual([{
      producto: "tomate", cantidad_valor: 40, cantidad_unidad: "caja",
      lugar_recojo: "Mairana", fecha_recojo: "2026-12-01", hora_recojo: null,
    }]);
  });

  it("no confunde 'de la mañana' con el día siguiente", () => {
    const [ficha] = extraerConReglas("Tengo 10 qq de papa en Comarapa, pasen a las 7 de la mañana", HOY).fichas;
    expect(ficha.hora_recojo).toBe("07:00");
    expect(ficha.fecha_recojo).toBeNull();
  });

  it("lee 1.200 kg como mil doscientos", () => {
    const [ficha] = extraerConReglas("mando 1.200 kg de cebolla desde Los Negros el jueves", HOY).fichas;
    expect(ficha.cantidad_valor).toBe(1200);
    expect(ficha.cantidad_unidad).toBe("kg");
    expect(ficha.lugar_recojo).toBe("Los Negros");
    expect(ficha.fecha_recojo).toBe("2026-12-03");
  });

  it("no registra fichas si el mensaje no es una oferta", () => {
    const r = extraerConReglas("A como está el tomate en el Abasto?", HOY);
    expect(r.tipo_mensaje).toBe("otro");
    expect(r.fichas).toEqual([]);
  });

  it("reconoce una consulta de horario", () => {
    expect(extraerConReglas("a que hora pasan por Samaipata?", HOY).tipo_mensaje).toBe("consulta_horario");
  });

  it("deja la cantidad vacía si es un rango", () => {
    const [ficha] = extraerConReglas("tengo 30 o 40 cajas de durazno en Samaipata", HOY).fichas;
    expect(ficha.cantidad_valor).toBeNull();
    expect(ficha.cantidad_unidad).toBe("caja");
  });

  it("corrige errores de tipeo en palabras largas", () => {
    const [ficha] = extraerConReglas("tengo 20 cajas de tomtes en Mairanna", HOY).fichas;
    expect(ficha.producto).toBe("tomate");
    expect(ficha.lugar_recojo).toBe("Mairana");
  });
});

describe("leerCampos", () => {
  it("entiende una respuesta suelta con un día de la semana", () => {
    const { fichas, hayCantidad, hayProducto } = leerCampos("el viernes", HOY);
    expect(fichas[0].fecha_recojo).toBe("2026-12-04");
    expect(hayCantidad).toBe(false);
    expect(hayProducto).toBe(false);
  });

  it("deja la fecha vacía si hay dos fechas distintas", () => {
    expect(leerCampos("mañana o el miércoles", HOY).fichas[0].fecha_recojo).toBeNull();
  });
});

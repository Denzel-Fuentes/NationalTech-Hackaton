import type { Unidad } from "@/lib/tipos";

const PLURALES: Record<Unidad, string> = {
  kg: "kg",
  tonelada: "toneladas",
  libra: "libras",
  arroba: "arrobas",
  quintal: "quintales",
  caja: "cajas",
  bolsa: "bolsas",
  saco: "sacos",
  carga: "cargas",
  jaba: "jabas",
  cabeza: "cabezas",
  unidad: "unidades",
};

export function numero(valor: number, decimales = 0): string {
  return valor.toLocaleString("es-BO", {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  });
}

export function bolivianos(valor: number | null | undefined): string {
  return valor == null ? "—" : `Bs ${numero(valor, 0)}`;
}

export function cantidad(valor: number | null, unidad: Unidad | null): string {
  if (valor == null) return "—";
  if (!unidad) return numero(valor, valor % 1 ? 1 : 0);
  const nombre = valor === 1 || unidad === "kg" ? unidad : PLURALES[unidad];
  return `${numero(valor, valor % 1 ? 1 : 0)} ${nombre}`;
}

/** Convierte una clave tipo "linea_base" en "Linea base". */
export function etiquetaDeClave(clave: string): string {
  const texto = clave.replace(/[_-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase();
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function fechaLarga(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  if (!a || !m || !d) return fecha;
  return new Date(a, m - 1, d).toLocaleDateString("es-BO", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

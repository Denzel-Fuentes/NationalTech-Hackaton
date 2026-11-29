import type { NextRequest } from "next/server";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { ErrorProductorDesconocido, hilo, recibir } from "@/lib/servicios/conversacion";
import { asegurarDatos } from "@/lib/servicios/demo";

/** Hilo de mensajes de un productor (?productorId=p01). */
export async function GET(request: NextRequest) {
  const productorId = request.nextUrl.searchParams.get("productorId");
  if (!productorId) return Response.json({ error: "Falta el parámetro productorId" }, { status: 400 });
  await asegurarDatos(hoyBolivia());
  return Response.json(await hilo(productorId));
}

/** Entrada del chat web. WhatsApp usa el mismo servicio por su webhook. */
export async function POST(request: Request) {
  const cuerpo: unknown = await request.json().catch(() => null);
  const { productorId, texto } = (cuerpo ?? {}) as { productorId?: unknown; texto?: unknown };
  const limpio = typeof texto === "string" ? texto.trim() : "";
  if (typeof productorId !== "string" || !productorId) {
    return Response.json({ error: "Falta el productor" }, { status: 400 });
  }
  if (!limpio) return Response.json({ error: "El mensaje está vacío" }, { status: 400 });
  const hoy = hoyBolivia();
  await asegurarDatos(hoy);
  try {
    return Response.json(await recibir(productorId, limpio, hoy));
  } catch (error) {
    if (error instanceof ErrorProductorDesconocido) return Response.json({ error: error.message }, { status: 404 });
    throw error;
  }
}

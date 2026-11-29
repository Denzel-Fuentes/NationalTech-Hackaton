import type { NextRequest } from "next/server";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import { viajeDe } from "@/lib/servicios/viajes";

/** Viaje del chofer para la fecha pedida (?fecha=AAAA-MM-DD, por defecto hoy), o null. */
export async function GET(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const hoy = hoyBolivia();
  await asegurarDatos(hoy);
  const fecha = request.nextUrl.searchParams.get("fecha") || hoy;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    return Response.json({ error: "La fecha debe tener el formato AAAA-MM-DD" }, { status: 400 });
  }
  return Response.json(await viajeDe(id, fecha));
}

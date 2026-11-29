import { hoyBolivia } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import { detalle } from "@/lib/servicios/viajes";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await asegurarDatos(hoyBolivia());
  const viaje = await detalle(id);
  if (!viaje) return Response.json({ error: "Viaje no encontrado" }, { status: 404 });
  return Response.json(viaje);
}

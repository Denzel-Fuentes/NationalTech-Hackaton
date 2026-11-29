import { hoyBolivia } from "@/lib/dominio/catalogos";
import { reiniciarDemo } from "@/lib/servicios/demo";

/** Vuelve a cargar los datos simulados de la demostración. */
export async function POST() {
  await reiniciarDemo(hoyBolivia());
  return Response.json({ ok: true });
}

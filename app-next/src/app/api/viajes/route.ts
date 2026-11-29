import { hoyBolivia } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import { crearViaje, ErrorNoEncontrado, ErrorValidacion } from "@/lib/servicios/viajes";

/** El chofer publica su viaje: { choferId, fecha, origen, cargaPropiaKg, horaSalida? }. */
export async function POST(request: Request) {
  await asegurarDatos(hoyBolivia());
  let datos: unknown;
  try {
    datos = await request.json();
  } catch {
    return Response.json({ error: "El cuerpo debe ser JSON" }, { status: 400 });
  }
  if (!datos || typeof datos !== "object") {
    return Response.json({ error: "Faltan los datos del viaje" }, { status: 400 });
  }
  try {
    return Response.json(await crearViaje(datos as Parameters<typeof crearViaje>[0]));
  } catch (error) {
    if (error instanceof ErrorValidacion) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof ErrorNoEncontrado) return Response.json({ error: error.message }, { status: 404 });
    throw error;
  }
}

import { corredor } from "@/lib/dominio/catalogos";

/** Trazado del corredor en GeoJSON. Es un catálogo fijo: puede prerenderizarse. */
export async function GET() {
  return Response.json(corredor());
}

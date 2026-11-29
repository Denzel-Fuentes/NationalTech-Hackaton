import { connection } from "next/server";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import { listarChoferes } from "@/lib/servicios/viajes";

export async function GET() {
  await connection();
  await asegurarDatos(hoyBolivia());
  return Response.json(await listarChoferes());
}

import { connection } from "next/server";
import { almacen } from "@/lib/almacen";
import { puedeEnviar } from "@/lib/canal/whatsapp";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { modoActivo } from "@/lib/extraccion";
import type { Salud } from "@/lib/tipos";

export async function GET() {
  await connection();
  const cuerpo: Salud = {
    extractor: modoActivo(),
    modelo: process.env.MODELO_IA ?? "claude-opus-5-5",
    hoy: hoyBolivia(),
    almacen: (await almacen()).tipo,
    whatsapp: { puedeEnviar: puedeEnviar() },
  };
  return Response.json(cuerpo);
}

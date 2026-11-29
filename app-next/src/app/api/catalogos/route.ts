import { connection } from "next/server";
import { almacen } from "@/lib/almacen";
import { camiones, hoyBolivia, localidades, mercado, parametros, sumarDias } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import type { Catalogos } from "@/lib/tipos";

export async function GET() {
  await connection();
  const hoy = hoyBolivia();
  await asegurarDatos(hoy);
  const db = await almacen();
  const m = mercado();
  const cuerpo: Catalogos = {
    localidades: localidades(),
    mercado: { id: m.id, nombre: m.nombre, lat: m.lat, lon: m.lon },
    camiones: camiones(),
    diesel: parametros().diesel_bs_por_litro,
    productores: await db.listarProductores(),
    hoy,
    manana: sumarDias(hoy, 1),
  };
  return Response.json(cuerpo);
}

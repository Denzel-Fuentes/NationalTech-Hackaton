import { after } from "next/server";
import { almacen } from "@/lib/almacen";
import { enviar, puedeEnviar } from "@/lib/canal/whatsapp";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { asegurarDatos } from "@/lib/servicios/demo";
import { propuesta } from "@/lib/servicios/textos";
import { aceptar, ErrorNoEncontrado, ErrorValidacion } from "@/lib/servicios/viajes";

/**
 * El chofer acepta ofertas para su viaje. Cada carga queda reservada y su productor
 * recibe la propuesta (flete y hora de paso) para que responda sí o no.
 */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const cuerpo: unknown = await request.json().catch(() => null);
  const cargaIds = (cuerpo as { cargaIds?: unknown } | null)?.cargaIds;
  if (!Array.isArray(cargaIds) || cargaIds.length === 0 || !cargaIds.every((c) => typeof c === "string")) {
    return Response.json({ error: "Indica las cargas a aceptar (cargaIds)" }, { status: 400 });
  }
  await asegurarDatos(hoyBolivia());

  try {
    const { viaje, aceptadas } = await aceptar(id, cargaIds as string[]);
    const db = await almacen();
    const envios: [string, string][] = [];
    for (const carga of aceptadas) {
      const texto = propuesta(carga, viaje);
      await db.crearMensaje({ productorId: carga.productorId, direccion: "saliente", texto, extractor: null, aviso: null });
      const numero = await db.numeroDe(carga.productorId);
      if (numero) envios.push([numero, texto]);
    }
    if (envios.length && puedeEnviar()) {
      after(async () => {
        const enviados = await Promise.all(envios.map(([numero, texto]) => enviar(numero, texto)));
        const fallidos = enviados.filter((ok) => !ok).length;
        if (fallidos) console.error(`No se pudieron enviar ${fallidos} propuestas por WhatsApp`);
      });
    }
    return Response.json(viaje);
  } catch (error) {
    if (error instanceof ErrorValidacion) return Response.json({ error: error.message }, { status: 400 });
    if (error instanceof ErrorNoEncontrado) return Response.json({ error: error.message }, { status: 404 });
    throw error;
  }
}

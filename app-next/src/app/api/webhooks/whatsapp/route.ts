import { after } from "next/server";
import { enviar, firmaValida, puedeEnviar, twiml, urlPublica } from "@/lib/canal/whatsapp";
import { hoyBolivia } from "@/lib/dominio/catalogos";
import { productorDeContacto, recibir } from "@/lib/servicios/conversacion";
import { asegurarDatos } from "@/lib/servicios/demo";

function xml(contenido: string): Response {
  return new Response(contenido, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}

/** Entrada de WhatsApp (Twilio). Usa el mismo servicio que el chat web. */
export async function POST(request: Request) {
  const campos: Record<string, string> = {};
  for (const [clave, valor] of new URLSearchParams(await request.text())) {
    if (!(clave in campos)) campos[clave] = valor;
  }

  if (urlPublica() && puedeEnviar()) {
    const firma = request.headers.get("X-Twilio-Signature") ?? "";
    if (!firmaValida(urlPublica() + new URL(request.url).pathname, campos, firma)) {
      return Response.json({ error: "Firma no válida" }, { status: 403 });
    }
  }

  const numero = campos.From ?? "";
  const texto = (campos.Body ?? "").trim();
  if (!numero.startsWith("whatsapp:")) {
    return Response.json({ error: "Mensaje sin remitente de WhatsApp" }, { status: 400 });
  }
  if (!texto) return xml(twiml("Por ahora solo puedo leer mensajes de texto."));

  const hoy = hoyBolivia();
  await asegurarDatos(hoy);
  const productorId = await productorDeContacto(numero);

  if (puedeEnviar()) {
    // Contesta el webhook de inmediato y responde aparte: entender el mensaje
    // con el modelo puede tardar más que el tiempo que espera el proveedor.
    after(async () => {
      try {
        const { respuesta } = await recibir(productorId, texto, hoy);
        if (!(await enviar(numero, respuesta))) console.error("No se pudo enviar la respuesta por WhatsApp");
      } catch (error) {
        console.error("Error al atender un mensaje de WhatsApp", error);
      }
    });
    return xml(twiml());
  }
  const { respuesta } = await recibir(productorId, texto, hoy);
  return xml(twiml(respuesta));
}

import { readFile } from "node:fs/promises";
import path from "node:path";
import { connection } from "next/server";

/** Resultados de la última evaluación del extractor, o null si todavía no se corrió. */
export async function GET() {
  await connection();
  try {
    const ruta = path.join(process.cwd(), "evaluacion", "resultados", "extraccion.json");
    return Response.json(JSON.parse(await readFile(ruta, "utf8")));
  } catch {
    return Response.json(null);
  }
}

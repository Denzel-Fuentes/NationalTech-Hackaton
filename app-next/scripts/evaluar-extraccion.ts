// Compara el extractor con IA contra el extractor por reglas con los mismos casos.
//
// Uso (desde app-next/):
//   npm run evaluar            # reglas e IA (la IA necesita ANTHROPIC_API_KEY)
//   npm run evaluar -- reglas  # solo reglas
//
// Escribe evaluacion/resultados/extraccion.json (lo muestra la pantalla) y extraccion.md.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { hoyBolivia, sinTildes } from "@/lib/dominio/catalogos";
import { extraerConIa, modeloIa } from "@/lib/extraccion/ia";
import { extraerConReglas } from "@/lib/extraccion/reglas";
import type { Ficha, ResultadoExtraccion } from "@/lib/tipos";

const RAIZ = process.cwd();
const CAMPOS = ["producto", "cantidad_valor", "cantidad_unidad", "lugar_recojo", "fecha_recojo", "hora_recojo"] as const;
type Campo = (typeof CAMPOS)[number];
type Clave = "reglas" | "ia";

const SISTEMAS: Record<Clave, [() => string, (texto: string, hoy: string) => Promise<ResultadoExtraccion>]> = {
  reglas: [() => "Reglas (sin IA)", async (texto, hoy) => extraerConReglas(texto, hoy)],
  ia: [() => `IA (${modeloIa()})`, extraerConIa],
};
// Precio de lista en USD por millón de tokens (entrada, salida). Verificar antes de citar.
const PRECIOS: Record<string, [number, number]> = {
  "claude-opus-5-5": [4.0, 20.0], "claude-sonnet-5-5": [2.0, 10.0], "claude-haiku-5-5": [0.1, 0.5],
};
const METRICAS: [string, string][] = [
  ["ficha_exacta", "Mensaje entendido por completo"],
  ["tipo_mensaje", "Tipo de mensaje"],
  ["producto", "Producto"], ["cantidad_valor", "Cantidad"], ["cantidad_unidad", "Unidad"],
  ["lugar_recojo", "Lugar de recojo"], ["fecha_recojo", "Fecha de recojo"], ["hora_recojo", "Hora de recojo"],
  ["invencion", "Datos inventados (valor donde debía quedar vacío)"],
  ["falsos_registros", "Mensajes que no eran oferta y se registraron"],
  ["segundos", "Segundos por mensaje"],
  ["costo_usd", "Costo por mensaje (USD)"],
];

interface Caso {
  id: string;
  categoria: string;
  particion: "dev" | "test";
  mensaje: string;
  fecha_mensaje: string;
  esperado: { tipo_mensaje: string; fichas: Partial<Record<Campo, string | number | null>>[] };
}

interface Uso { tokens_entrada: number; tokens_salida: number; segundos: number }

interface Fila {
  id: string;
  categoria: string;
  particion: string;
  aciertos: Record<string, boolean>;
  exacta: boolean;
  inventados: number;
  vacios: number;
  falso_registro: boolean;
  no_oferta: boolean;
  uso: Uso | null;
}

type Valor = string | number | null | undefined;

function igual(campo: Campo, esperado: Valor, obtenido: Valor): boolean {
  if (esperado === null || esperado === undefined || obtenido === null || obtenido === undefined) {
    return (esperado === null || esperado === undefined) && (obtenido === null || obtenido === undefined);
  }
  if (campo === "cantidad_valor") return Math.abs(Number(esperado) - Number(obtenido)) < 1e-6;
  return sinTildes(String(esperado)) === sinTildes(String(obtenido));
}

function comparar(caso: Caso, obtenido: ResultadoExtraccion) {
  const fichasE = caso.esperado.fichas;
  const fichasO: Partial<Ficha>[] = obtenido.fichas;
  const aciertos: Record<string, boolean> = { tipo_mensaje: caso.esperado.tipo_mensaje === obtenido.tipo_mensaje };
  let inventados = 0;
  let vacios = 0;
  for (const campo of CAMPOS) {
    let bien = true;
    for (let i = 0; i < Math.max(fichasE.length, fichasO.length); i++) {
      const valorE = fichasE[i]?.[campo] ?? null;
      const valorO = fichasO[i]?.[campo] ?? null;
      bien = bien && igual(campo, valorE, valorO);
      if (valorE === null) {
        vacios += 1;
        inventados += valorO !== null ? 1 : 0;
      }
    }
    aciertos[campo] = bien;
  }
  return {
    aciertos,
    exacta: Object.values(aciertos).every(Boolean),
    inventados,
    vacios,
    falso_registro: fichasE.length === 0 && obtenido.tipo_mensaje === "oferta_carga",
    no_oferta: fichasE.length === 0,
  };
}

const contar = (filas: Fila[], prueba: (f: Fila) => boolean) => filas.filter(prueba).length;

function resumir(filas: Fila[], modelo: string | null): Record<string, string | number> {
  const n = filas.length;
  const resumen: Record<string, string | number> = { ficha_exacta: `${contar(filas, (f) => f.exacta)}/${n}` };
  for (const campo of ["tipo_mensaje", ...CAMPOS]) {
    resumen[campo] = `${contar(filas, (f) => f.aciertos[campo])}/${n}`;
  }
  const suma = (valores: number[]) => valores.reduce((a, b) => a + b, 0);
  resumen.invencion = `${suma(filas.map((f) => f.inventados))}/${suma(filas.map((f) => f.vacios))}`;
  const noOfertas = filas.filter((f) => f.no_oferta);
  resumen.falsos_registros = `${contar(noOfertas, (f) => f.falso_registro)}/${noOfertas.length}`;
  const usos = filas.map((f) => f.uso).filter((u): u is Uso => u !== null);
  if (usos.length) {
    const entrada = suma(usos.map((u) => u.tokens_entrada)) / usos.length;
    const salida = suma(usos.map((u) => u.tokens_salida)) / usos.length;
    resumen.segundos = (suma(usos.map((u) => u.segundos)) / usos.length).toFixed(1);
    resumen.tokens_entrada = Math.round(entrada);
    resumen.tokens_salida = Math.round(salida);
    if (modelo && modelo in PRECIOS) {
      const [pEntrada, pSalida] = PRECIOS[modelo];
      resumen.costo_usd = ((entrada * pEntrada + salida * pSalida) / 1e6).toFixed(4);
    }
  } else {
    resumen.segundos = "0.0";
    resumen.costo_usd = "0";
  }
  return resumen;
}

async function evaluar(clave: Clave, casos: Caso[]) {
  const [nombrar, extraer] = SISTEMAS[clave];
  const nombre = nombrar();
  const filas: Fila[] = [];
  for (const caso of casos) {
    const inicio = performance.now();
    const obtenido = await extraer(caso.mensaje, caso.fecha_mensaje);
    const segundos = Math.round((performance.now() - inicio) / 10) / 100;
    const fila: Fila = {
      ...comparar(caso, obtenido),
      id: caso.id,
      categoria: caso.categoria,
      particion: caso.particion,
      uso: obtenido.tokens
        ? { tokens_entrada: obtenido.tokens.entrada, tokens_salida: obtenido.tokens.salida, segundos }
        : null,
    };
    filas.push(fila);
    console.log(`  ${clave.padEnd(6)} ${caso.id} ${fila.exacta ? "ok" : "FALLA"}`);
  }
  const modelo = clave === "ia" ? modeloIa() : null;
  const categorias = [...new Set(filas.map((f) => f.categoria))].sort();
  return {
    nombre,
    test: resumir(filas.filter((f) => f.particion === "test"), modelo),
    dev: resumir(filas.filter((f) => f.particion === "dev"), modelo),
    todos: resumir(filas, modelo),
    por_categoria: Object.fromEntries(categorias.map((c) => [
      c, `${contar(filas, (f) => f.exacta && f.categoria === c)}/${contar(filas, (f) => f.categoria === c)}`,
    ])),
    fallos: filas.filter((f) => !f.exacta).map((f) => ({
      id: f.id,
      categoria: f.categoria,
      campos: Object.entries(f.aciertos).filter(([, bien]) => !bien).map(([campo]) => campo),
    })),
  };
}

type ResultadoSistema = Awaited<ReturnType<typeof evaluar>>;

/** Carga las variables de entorno locales, como hace Next.js en el servidor. */
function cargarEntorno() {
  for (const archivo of [".env.local", ".env", path.join("..", ".env")]) {
    const ruta = path.join(RAIZ, archivo);
    if (existsSync(ruta)) process.loadEnvFile(ruta);
  }
}

async function main() {
  cargarEntorno();
  const pedidas = process.argv.slice(2).filter((a): a is Clave => a === "reglas" || a === "ia");
  let claves: Clave[] = pedidas.length ? pedidas : ["reglas", "ia"];
  let nota = "Casos sintéticos escritos para esta evaluación: 10 de desarrollo y 20 de prueba. "
    + "Con tan pocos casos, las diferencias pequeñas no son concluyentes.";
  if (claves.includes("ia") && !process.env.ANTHROPIC_API_KEY) {
    claves = claves.filter((c) => c !== "ia");
    nota += " No se evaluó el sistema con IA porque no hay ANTHROPIC_API_KEY configurada.";
  }
  const casos: Caso[] = JSON.parse(readFileSync(path.join(RAIZ, "evaluacion", "casos_prueba.json"), "utf-8")).casos;
  const sistemas: Partial<Record<Clave, ResultadoSistema>> = {};
  for (const clave of claves) {
    try {
      sistemas[clave] = await evaluar(clave, casos);
    } catch (error) {
      const detalle = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      console.log(`No se pudo evaluar '${clave}': ${detalle}`);
      nota += ` La evaluación de '${clave}' falló (${detalle}).`;
    }
  }
  const lista = Object.values(sistemas) as ResultadoSistema[];
  if (!lista.length) throw new Error("No se evaluó ningún sistema.");

  const resultado = {
    fecha: hoyBolivia(),
    nota,
    metricas: METRICAS.map(([clave, nombre]) => ({ clave, nombre })),
    sistemas,
  };
  const destino = path.join(RAIZ, "evaluacion", "resultados");
  mkdirSync(destino, { recursive: true });
  writeFileSync(path.join(destino, "extraccion.json"), JSON.stringify(resultado, null, 2), "utf-8");

  const lineas = [`# Evaluación de la extracción (${resultado.fecha})`, "", nota, ""];
  for (const [particion, titulo] of [["test", "Prueba (20 casos)"], ["dev", "Desarrollo (10 casos)"]] as const) {
    lineas.push(`## ${titulo}`, "", "| Métrica | " + lista.map((s) => s.nombre).join(" | ") + " |",
      "|---|" + "---:|".repeat(lista.length));
    for (const [clave, nombre] of METRICAS) {
      lineas.push(`| ${nombre} | ` + lista.map((s) => String(s[particion][clave] ?? "—")).join(" | ") + " |");
    }
    lineas.push("");
  }
  lineas.push("## Mensajes entendidos por completo, por categoría (30 casos)", "",
    "| Categoría | " + lista.map((s) => s.nombre).join(" | ") + " |", "|---|" + "---:|".repeat(lista.length));
  for (const categoria of Object.keys(lista[0].por_categoria)) {
    lineas.push(`| ${categoria} | ` + lista.map((s) => s.por_categoria[categoria]).join(" | ") + " |");
  }
  lineas.push("", "## Casos fallados", "");
  for (const sistema of lista) {
    const fallos = sistema.fallos.map((f) => `${f.id} (${f.campos.join("/")})`).join(", ") || "ninguno";
    lineas.push(`- **${sistema.nombre}:** ${fallos}`);
  }
  writeFileSync(path.join(destino, "extraccion.md"), lineas.join("\n") + "\n", "utf-8");
  console.log(lineas.join("\n"));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});

// Datos de la demostración. Todo lo que se carga aquí es SIMULADO y se marca como tal.
import { almacen } from "@/lib/almacen";
import { factorKg, parametros, semilla, sumarDias } from "@/lib/dominio/catalogos";
import type { Unidad } from "@/lib/tipos";

/** Vacía el almacén y carga la semilla con fechas relativas a hoy. */
export async function reiniciarDemo(hoy: string): Promise<void> {
  const db = await almacen();
  const s = semilla();
  await db.vaciar();
  for (const p of s.productores) await db.guardarProductor({ id: p.id, alias: p.alias, localidad: p.localidad });
  for (const c of s.choferes) await db.guardarChofer({ id: c.id, alias: c.alias, camionId: c.camion_id });
  for (const v of s.viajes_iniciales) {
    await db.crearViaje({
      choferId: v.chofer_id,
      fecha: sumarDias(hoy, v.dias_desde_hoy),
      origen: v.origen,
      horaSalida: parametros().horarios.hora_salida,
      cargaPropiaKg: v.carga_propia_kg,
      simulado: true,
    });
  }
  for (const c of s.cargas_iniciales) {
    const [factor, estimado] = factorKg(c.cantidad_unidad);
    await db.crearCarga({
      productorId: c.productor_id,
      producto: c.producto,
      cantidadValor: c.cantidad_valor,
      cantidadUnidad: c.cantidad_unidad as Unidad,
      pesoKg: factor === null ? null : Math.round(c.cantidad_valor * factor * 10) / 10,
      pesoEstimado: estimado,
      lugarRecojo: c.lugar_recojo,
      fechaRecojo: sumarDias(hoy, c.dias_desde_hoy),
      horaRecojo: null,
      estado: "publicada",
      faltantes: [],
      extractor: "manual",
      idioma: "es",
      textoOriginal: `${c.producto}, ${c.cantidad_valor} ${c.cantidad_unidad}, ${c.lugar_recojo} (dato simulado)`,
      simulada: true,
      viajeId: null,
      fleteBs: null,
    });
  }
}

let sembrando: Promise<void> | null = null;

/** Siembra la demo solo si el almacén no tiene choferes. Evita sembrar dos veces a la vez. */
export async function asegurarDatos(hoy: string): Promise<void> {
  const db = await almacen();
  if ((await db.listarChoferes()).length > 0) return;
  sembrando ??= reiniciarDemo(hoy).finally(() => {
    sembrando = null;
  });
  await sembrando;
}

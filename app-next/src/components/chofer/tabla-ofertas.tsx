"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { aceptarOfertas } from "@/lib/cliente-api";
import type { ViajeDetalle } from "@/lib/tipos";
import { bolivianos, cantidad, numero } from "./formato";

interface Props {
  viaje: ViajeDetalle;
  onAceptado: (viaje: ViajeDetalle) => void;
}

export function TablaOfertas({ viaje, onAceptado }: Props) {
  // null = el chofer aún no tocó nada: se usa la sugerencia vigente, que cambia con cada refresco.
  const [eleccion, setEleccion] = useState<Set<string> | null>(null);
  const [enviando, setEnviando] = useState(false);

  const compatibles = new Set(viaje.ofertas.filter((o) => o.compatible).map((o) => o.id));
  const base = eleccion ?? new Set(viaje.sugeridas);
  const seleccionadas = viaje.ofertas.filter((o) => base.has(o.id) && compatibles.has(o.id));
  const kilosElegidos = seleccionadas.reduce((suma, o) => suma + o.pesoKg, 0);
  const fletesElegidos = seleccionadas.reduce((suma, o) => suma + o.fleteBs, 0);
  const libre = viaje.capacidad.libreKg;
  const seExcede = kilosElegidos > libre;

  function alternar(id: string, marcado: boolean) {
    const siguiente = new Set(seleccionadas.map((o) => o.id));
    if (marcado) siguiente.add(id);
    else siguiente.delete(id);
    setEleccion(siguiente);
  }

  async function aceptar() {
    if (!seleccionadas.length || seExcede) return;
    setEnviando(true);
    try {
      const actualizado = await aceptarOfertas(
        viaje.id,
        seleccionadas.map((o) => o.id),
      );
      const productores = new Set(seleccionadas.map((o) => o.productorId)).size;
      toast.success(
        `Se envió la propuesta a ${productores} ${productores === 1 ? "productor" : "productores"} por WhatsApp`,
      );
      setEleccion(null);
      onAceptado(actualizado);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudieron aceptar las ofertas.");
    } finally {
      setEnviando(false);
    }
  }

  const hayEstimados = viaje.ofertas.some((o) => o.pesoEstimado);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ofertas en tu ruta</CardTitle>
        <CardDescription>
          Cargas publicadas por productores para este día. Las marcadas son la sugerencia para llenar tu espacio libre.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {viaje.ofertas.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No hay ofertas publicadas para este día. Cuando un productor publique su carga por WhatsApp, aparecerá aquí.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <span className="sr-only">Elegir</span>
                </TableHead>
                <TableHead>Productor</TableHead>
                <TableHead>Producto</TableHead>
                <TableHead className="text-right">Kilos</TableHead>
                <TableHead>Lugar</TableHead>
                <TableHead className="text-right">Flete</TableHead>
                <TableHead className="text-right">Por su cuenta</TableHead>
                <TableHead>Observación</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {viaje.ofertas.map((o) => {
                const marcada = base.has(o.id) && o.compatible;
                return (
                  <TableRow key={o.id} data-state={marcada ? "selected" : undefined} className={o.compatible ? "" : "text-muted-foreground"}>
                    <TableCell>
                      <Checkbox
                        checked={marcada}
                        disabled={!o.compatible || enviando}
                        onCheckedChange={(valor) => alternar(o.id, valor)}
                        aria-label={`Elegir la carga de ${o.productorAlias}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{o.productorAlias}</TableCell>
                    <TableCell>
                      {o.producto ?? "—"}
                      <div className="text-xs text-muted-foreground">{cantidad(o.cantidadValor, o.cantidadUnidad)}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {numero(o.pesoKg)}
                      {o.pesoEstimado ? "*" : ""}
                    </TableCell>
                    <TableCell>{o.localidadNombre}</TableCell>
                    <TableCell className="text-right tabular-nums font-medium">{bolivianos(o.fleteBs)}</TableCell>
                    <TableCell className="text-right tabular-nums">{bolivianos(o.costoSoloBs)}</TableCell>
                    <TableCell className="max-w-56 text-xs whitespace-normal">
                      {o.compatible ? (viaje.sugeridas.includes(o.id) ? "Sugerida" : "Cabe") : o.motivo ?? "No compatible"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}

        {hayEstimados && (
          <p className="text-xs text-muted-foreground">* Kilos estimados a partir de la unidad que indicó el productor.</p>
        )}

        <div className="flex flex-col gap-3 rounded-lg bg-muted/60 p-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-sm">
            <span className={seExcede ? "font-semibold text-destructive" : "font-semibold"}>
              {numero(kilosElegidos)} kg elegidos
            </span>{" "}
            de {numero(libre)} kg libres · fletes {bolivianos(fletesElegidos)}
            {seExcede && <div className="text-xs text-destructive">Te pasas del espacio libre: quita alguna carga.</div>}
          </div>
          <Button size="lg" onClick={aceptar} disabled={enviando || seExcede || seleccionadas.length === 0}>
            {enviando ? "Enviando…" : "Aceptar seleccionadas"}
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">
          Sugerencia calculada con un algoritmo determinista, sin IA: llena el máximo de kilos que caben.
        </p>
      </CardContent>
    </Card>
  );
}

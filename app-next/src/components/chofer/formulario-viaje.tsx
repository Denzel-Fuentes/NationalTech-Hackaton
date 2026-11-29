"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { publicarViaje } from "@/lib/cliente-api";
import type { ChoferConCamion, Localidad, ViajeDetalle } from "@/lib/tipos";
import { fechaLarga, numero } from "./formato";

interface Props {
  chofer: ChoferConCamion;
  fecha: string;
  localidades: Localidad[];
  onPublicado: (viaje: ViajeDetalle) => void;
}

export function FormularioViaje({ chofer, fecha, localidades, onPublicado }: Props) {
  // Por defecto, el pueblo más lejano: el camión recorre todo el corredor de bajada.
  const masLejana = [...localidades].sort((a, b) => b.km_mercado - a.km_mercado)[0];
  const [origen, setOrigen] = useState<string>(masLejana?.id ?? "");
  const [horaSalida, setHoraSalida] = useState("05:00");
  const [cargaPropia, setCargaPropia] = useState("0");
  const [enviando, setEnviando] = useState(false);

  const capacidad = chofer.camion.capacidadKg;
  const cargaKg = Number(cargaPropia);
  const cargaValida = cargaPropia.trim() !== "" && Number.isFinite(cargaKg) && cargaKg >= 0 && cargaKg <= capacidad;

  async function publicar(evento: React.FormEvent) {
    evento.preventDefault();
    if (!origen || !cargaValida) return;
    setEnviando(true);
    try {
      const viaje = await publicarViaje({
        choferId: chofer.id,
        fecha,
        origen,
        cargaPropiaKg: cargaKg,
        horaSalida: horaSalida || undefined,
      });
      toast.success("Viaje publicado. Ya puedes ver las ofertas en tu ruta.");
      onPublicado(viaje);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo publicar el viaje.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Publica tu viaje del {fechaLarga(fecha)}</CardTitle>
        <CardDescription>
          {chofer.camion.alias}: {numero(capacidad)} kg de capacidad. Indica desde dónde sales y cuánta carga ya
          llevas; el espacio que sobre se ofrece a los productores del camino.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={publicar} className="grid gap-4 sm:grid-cols-3">
          <div className="grid gap-1.5">
            <Label htmlFor="origen">Sales desde</Label>
            <Select
              value={origen}
              onValueChange={(valor) => setOrigen(String(valor ?? ""))}
              items={localidades.map((l) => ({ value: l.id, label: l.nombre }))}
            >
              <SelectTrigger id="origen" className="w-full">
                <SelectValue placeholder="Elige el pueblo" />
              </SelectTrigger>
              <SelectContent>
                {localidades.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.nombre} · {numero(l.km_mercado)} km
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="hora-salida">Hora de salida</Label>
            <Input id="hora-salida" type="time" value={horaSalida} onChange={(e) => setHoraSalida(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="carga-propia">Carga que ya llevas (kg)</Label>
            <Input
              id="carga-propia"
              type="number"
              inputMode="numeric"
              min={0}
              max={capacidad}
              step={50}
              value={cargaPropia}
              onChange={(e) => setCargaPropia(e.target.value)}
              aria-invalid={!cargaValida}
            />
            <p className="text-xs text-muted-foreground">0 si vas vacío. Máximo {numero(capacidad)} kg.</p>
          </div>
          <div className="sm:col-span-3">
            <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={enviando || !origen || !cargaValida}>
              {enviando ? "Publicando…" : "Publicar viaje"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

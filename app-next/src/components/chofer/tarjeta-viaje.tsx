import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Corredor } from "@/lib/cliente-api";
import type { Catalogos, ViajeDetalle } from "@/lib/tipos";
import { bolivianos, cantidad, fechaLarga, numero } from "./formato";
import { MapaCorredor } from "./mapa-corredor";

const SEGMENTOS = [
  { clave: "propiaKg", nombre: "Propia", color: "bg-foreground/70" },
  { clave: "asignadaKg", nombre: "Confirmada", color: "bg-primary" },
  { clave: "reservadaKg", nombre: "Esperando el sí", color: "bg-amber-500" },
  { clave: "libreKg", nombre: "Libre", color: "bg-muted-foreground/15" },
] as const;

function BarraCapacidad({ capacidad }: { capacidad: ViajeDetalle["capacidad"] }) {
  const total = capacidad.totalKg || 1;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">Capacidad del camión</span>
        <span className="text-muted-foreground tabular-nums">
          {numero(capacidad.ocupacionPct, 0)} % ocupado de {numero(capacidad.totalKg)} kg
        </span>
      </div>
      <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted" aria-hidden>
        {SEGMENTOS.map((s) => (
          <div
            key={s.clave}
            className={`${s.color} h-full transition-all`}
            style={{ width: `${(capacidad[s.clave] / total) * 100}%` }}
          />
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        {SEGMENTOS.map((s) => (
          <div key={s.clave} className="flex items-start gap-1.5">
            <span className={`${s.color} mt-0.5 size-3 shrink-0 rounded-sm ring-1 ring-foreground/10`} />
            <div>
              <dt className="text-muted-foreground">{s.nombre}</dt>
              <dd className="font-medium tabular-nums">
                {numero(capacidad[s.clave])} kg · {numero((capacidad[s.clave] / total) * 100, 0)} %
              </dd>
            </div>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Dato({ nombre, valor, nota }: { nombre: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-lg bg-muted/60 p-3">
      <div className="text-xs text-muted-foreground">{nombre}</div>
      <div className="text-lg font-semibold tabular-nums">{valor}</div>
      {nota && <div className="text-xs text-muted-foreground">{nota}</div>}
    </div>
  );
}

interface Props {
  viaje: ViajeDetalle;
  catalogos: Catalogos;
  corredor: Corredor | null;
}

export function TarjetaViaje({ viaje, catalogos, corredor }: Props) {
  const { costo } = viaje;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          Tu viaje del {fechaLarga(viaje.fecha)}
          {viaje.simulado && <Badge variant="outline">Simulado</Badge>}
        </CardTitle>
        <CardDescription>
          {viaje.camion.alias} · sale de {viaje.origenNombre} a las {viaje.horaSalida} · llega al mercado a las{" "}
          {viaje.horaLlegada}
          {viaje.llegaDiaSiguiente ? " del día siguiente" : ""}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <BarraCapacidad capacidad={viaje.capacidad} />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Dato nombre="Diésel del viaje" valor={bolivianos(costo.dieselBs)} nota={`${numero(costo.litros, 1)} L`} />
          <Dato nombre="Fletes de productores" valor={bolivianos(costo.fletesBs)} nota="Reservados y confirmados" />
          <Dato nombre="Recorrido" valor={`${numero(costo.kmTotal)} km`} nota="Ida y vuelta" />
          <Dato
            nombre="Saldo del viaje"
            valor={bolivianos(costo.fletesBs - costo.dieselBs)}
            nota="Fletes menos diésel"
          />
        </div>

        <MapaCorredor catalogos={catalogos} corredor={corredor} paradas={viaje.paradas} />

        <div>
          <h3 className="mb-2 font-heading text-base font-semibold">Paradas</h3>
          <ol className="flex flex-wrap gap-2">
            {viaje.paradas.map((p) => (
              <li key={`${p.orden}-${p.localidad}`} className="flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-sm">
                <span className="flex size-5 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {p.orden}
                </span>
                {p.nombre}
                <span className="text-muted-foreground tabular-nums">~{p.hora}</span>
              </li>
            ))}
          </ol>
        </div>

        <Separator />

        <div>
          <h3 className="mb-2 font-heading text-base font-semibold">Cargas en tu viaje</h3>
          {viaje.cargas.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Todavía no llevas cargas de productores. Elige ofertas en la sección de abajo.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Productor</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead className="text-right">Kilos</TableHead>
                  <TableHead>Recojo</TableHead>
                  <TableHead className="text-right">Flete</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {viaje.cargas.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.productorAlias}</TableCell>
                    <TableCell>
                      {c.producto ?? "—"}
                      <div className="text-xs text-muted-foreground">{cantidad(c.cantidadValor, c.cantidadUnidad)}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {numero(c.pesoKg)}
                      {c.pesoEstimado ? "*" : ""}
                    </TableCell>
                    <TableCell>
                      {c.localidadNombre}
                      <div className="text-xs text-muted-foreground">~{c.horaPaso}</div>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{bolivianos(c.fleteBs)}</TableCell>
                    <TableCell>
                      {c.estado === "asignada" ? (
                        <Badge>Confirmada</Badge>
                      ) : (
                        <Badge variant="outline" className="border-amber-500 text-amber-700 dark:text-amber-400">
                          Esperando el sí del productor
                        </Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

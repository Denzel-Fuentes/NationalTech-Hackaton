"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  obtenerCatalogos,
  obtenerChoferes,
  obtenerCorredor,
  obtenerEvaluacion,
  obtenerSalud,
  obtenerViajeDeChofer,
  reiniciarDemo,
  type Corredor,
  type Evaluacion,
} from "@/lib/cliente-api";
import type { Catalogos, ChoferConCamion, Salud, ViajeDetalle } from "@/lib/tipos";
import { Supuestos, TablaEvaluacion } from "./bloques-plegables";
import { numero } from "./formato";
import { FormularioViaje } from "./formulario-viaje";
import { TablaOfertas } from "./tabla-ofertas";
import { TarjetaViaje } from "./tarjeta-viaje";

const INTERVALO_MS = 3000;

interface Base {
  catalogos: Catalogos;
  choferes: ChoferConCamion[];
  salud: Salud;
  corredor: Corredor | null;
  evaluacion: Evaluacion | null;
}

/** Viaje cargado junto con la clave chofer|fecha que lo pidió, para no mostrar el de otra selección. */
interface ViajeCargado {
  clave: string;
  viaje: ViajeDetalle | null;
}

export function AppChofer() {
  const [base, setBase] = useState<Base | null>(null);
  const [errorBase, setErrorBase] = useState<string | null>(null);
  const [choferId, setChoferId] = useState<string | null>(null);
  const [fecha, setFecha] = useState<string | null>(null);
  const [cargado, setCargado] = useState<ViajeCargado | null>(null);
  const [errorViaje, setErrorViaje] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [reiniciando, setReiniciando] = useState(false);

  useEffect(() => {
    let activo = true;
    Promise.all([
      obtenerCatalogos(),
      obtenerChoferes(),
      obtenerSalud(),
      obtenerCorredor().catch(() => null),
      obtenerEvaluacion().catch(() => null),
    ])
      .then(([catalogos, choferes, salud, corredor, evaluacion]) => {
        if (activo) setBase({ catalogos, choferes, salud, corredor, evaluacion });
      })
      .catch((error: Error) => {
        if (activo) setErrorBase(error.message);
      });
    return () => {
      activo = false;
    };
  }, [version]);

  const choferActual = choferId ?? base?.choferes[0]?.id ?? null;
  const fechaActual = fecha ?? base?.catalogos.manana ?? null;
  const clave = choferActual && fechaActual ? `${choferActual}|${fechaActual}` : null;

  useEffect(() => {
    if (!choferActual || !fechaActual) return;
    const claveConsulta = `${choferActual}|${fechaActual}`;
    let activo = true;
    const consultar = () =>
      obtenerViajeDeChofer(choferActual, fechaActual)
        .then((viaje) => {
          if (!activo) return;
          setCargado({ clave: claveConsulta, viaje });
          setErrorViaje(null);
        })
        .catch((error: Error) => {
          if (activo) setErrorViaje(error.message);
        });
    consultar();
    const temporizador = setInterval(consultar, INTERVALO_MS);
    return () => {
      activo = false;
      clearInterval(temporizador);
    };
  }, [choferActual, fechaActual, version]);

  async function reiniciar() {
    if (!window.confirm("¿Reiniciar la demostración? Se borran los viajes, cargas y mensajes creados y se vuelve a los datos simulados iniciales.")) {
      return;
    }
    setReiniciando(true);
    try {
      await reiniciarDemo();
      setCargado(null);
      setVersion((v) => v + 1);
      toast.success("Demostración reiniciada.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo reiniciar la demostración.");
    } finally {
      setReiniciando(false);
    }
  }

  function actualizarViaje(viaje: ViajeDetalle) {
    if (clave) setCargado({ clave, viaje });
  }

  if (errorBase) {
    return (
      <Contenedor>
        <Alert variant="destructive">
          <AlertTitle>No se pudo cargar la aplicación</AlertTitle>
          <AlertDescription>{errorBase}</AlertDescription>
        </Alert>
      </Contenedor>
    );
  }

  if (!base) {
    return (
      <Contenedor>
        <p className="py-10 text-center text-sm text-muted-foreground">Cargando…</p>
      </Contenedor>
    );
  }

  const chofer = base.choferes.find((c) => c.id === choferActual) ?? null;
  const viajeListo = cargado && cargado.clave === clave ? cargado : null;
  const viaje = viajeListo?.viaje ?? null;

  return (
    <Contenedor>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl"><span className="text-[#2E7D32]">carguita</span> · Bolsa de cargas de los valles</h1>
          <p className="text-sm text-muted-foreground">
            App del chofer: llena el espacio libre de tu camión con cargas de productores del camino al mercado
            mayorista.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="outline" className="border-amber-500 bg-amber-50 text-amber-800">
              Datos simulados
            </Badge>
            <Badge variant="secondary">
              Mensajes: {base.salud.extractor === "ia" ? "modelo de lenguaje" : "reglas"}
            </Badge>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/chat" className={buttonVariants({ variant: "outline" })}>
            Chat del productor
          </Link>
          <Button variant="ghost" onClick={reiniciar} disabled={reiniciando}>
            {reiniciando ? "Reiniciando…" : "Reiniciar demo"}
          </Button>
        </div>
      </header>

      <section className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="chofer">Soy</Label>
          <Select
            value={choferActual}
            onValueChange={(valor) => valor && setChoferId(String(valor))}
            items={base.choferes.map((c) => ({ value: c.id, label: `${c.alias} · ${c.camion.alias}` }))}
          >
            <SelectTrigger id="chofer" className="w-full">
              <SelectValue placeholder="Elige tu alias" />
            </SelectTrigger>
            <SelectContent>
              {base.choferes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.alias} · {c.camion.alias} ({numero(c.camion.capacidadKg)} kg)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="fecha">Día del viaje</Label>
          <Input
            id="fecha"
            type="date"
            value={fechaActual ?? ""}
            min={base.catalogos.hoy}
            onChange={(e) => e.target.value && setFecha(e.target.value)}
          />
        </div>
      </section>

      {errorViaje && (
        <Alert variant="destructive">
          <AlertTitle>No se pudo actualizar el viaje</AlertTitle>
          <AlertDescription>{errorViaje}</AlertDescription>
        </Alert>
      )}

      {!viajeListo ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Buscando tu viaje…</p>
      ) : !viaje ? (
        chofer &&
        fechaActual && (
          <FormularioViaje
            key={clave}
            chofer={chofer}
            fecha={fechaActual}
            localidades={base.catalogos.localidades}
            onPublicado={actualizarViaje}
          />
        )
      ) : (
        <>
          <TarjetaViaje viaje={viaje} catalogos={base.catalogos} corredor={base.corredor} />
          <TablaOfertas key={viaje.id} viaje={viaje} onAceptado={actualizarViaje} />
          <Supuestos supuestos={viaje.supuestos} />
        </>
      )}

      {base.evaluacion && <TablaEvaluacion evaluacion={base.evaluacion} />}

      <footer className="pb-6 text-center text-xs text-muted-foreground">
        Diésel: Bs {numero(base.catalogos.diesel.valor, 2)} por litro ({base.catalogos.diesel.tipo}).{" "}
        {base.catalogos.diesel.fuente}
      </footer>
    </Contenedor>
  );
}

function Contenedor({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-5 sm:py-8">{children}</main>;
}

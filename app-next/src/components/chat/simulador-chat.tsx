"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { enviarMensaje, obtenerCatalogos, obtenerMensajes } from "@/lib/cliente-api";
import type { Catalogos, Mensaje } from "@/lib/tipos";
import { Burbuja } from "./burbuja";

const INTERVALO_MS = 3000;
const PRODUCTOR_POR_DEFECTO = "p07";

const EJEMPLOS = [
  "Para mañana tengo 40 cajas de tomate en Mairana",
  "¿hay camiones con espacio mañana desde Mairana?",
  "sí",
  "¿cuánto me toca pagar?",
  "tomorrow I have 30 boxes of peaches in Samaipata",
];

interface HiloCargado {
  productorId: string;
  mensajes: Mensaje[];
}

export function SimuladorChat() {
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [errorBase, setErrorBase] = useState<string | null>(null);
  const [productorId, setProductorId] = useState(PRODUCTOR_POR_DEFECTO);
  const [hilo, setHilo] = useState<HiloCargado | null>(null);
  const [errorHilo, setErrorHilo] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [pendiente, setPendiente] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const finRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let activo = true;
    obtenerCatalogos()
      .then((datos) => {
        if (activo) setCatalogos(datos);
      })
      .catch((error: Error) => {
        if (activo) setErrorBase(error.message);
      });
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    let activo = true;
    const consultar = () =>
      obtenerMensajes(productorId)
        .then((mensajes) => {
          if (!activo) return;
          setHilo({ productorId, mensajes });
          setErrorHilo(null);
        })
        .catch((error: Error) => {
          if (activo) setErrorHilo(error.message);
        });
    consultar();
    const temporizador = setInterval(consultar, INTERVALO_MS);
    return () => {
      activo = false;
      clearInterval(temporizador);
    };
  }, [productorId, version]);

  const mensajes = hilo && hilo.productorId === productorId ? hilo.mensajes : null;
  const cantidadMensajes = mensajes?.length ?? 0;

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [cantidadMensajes, pendiente]);

  async function enviar(contenido: string) {
    const limpio = contenido.trim();
    if (!limpio || pendiente) return;
    setPendiente(limpio);
    setTexto("");
    try {
      await enviarMensaje(productorId, limpio);
      setVersion((v) => v + 1);
    } catch (error) {
      setTexto(limpio);
      toast.error(error instanceof Error ? error.message : "No se pudo enviar el mensaje.");
    } finally {
      setPendiente(null);
    }
  }

  const productores = catalogos?.productores ?? [];
  const localidadNombre = (id: string) =>
    catalogos?.localidades.find((l) => l.id === id)?.nombre ?? (id || "sin localidad");
  const productor = productores.find((p) => p.id === productorId);

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-3 px-4 py-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-heading text-2xl font-bold tracking-tight">Chat del productor</h1>
          <p className="text-xs text-muted-foreground">Canal simulado: reemplaza a WhatsApp en la demostración.</p>
          <Badge variant="outline" className="border-amber-500 bg-amber-50 text-amber-800">
            Datos simulados
          </Badge>
        </div>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          App del chofer
        </Link>
      </header>

      {errorBase && (
        <Alert variant="destructive">
          <AlertTitle>No se pudieron cargar los productores</AlertTitle>
          <AlertDescription>{errorBase}</AlertDescription>
        </Alert>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="productor">Escribe como</Label>
        <Select
          value={productorId}
          onValueChange={(valor) => valor && setProductorId(String(valor))}
          items={productores.map((p) => ({ value: p.id, label: `${p.alias} · ${localidadNombre(p.localidad)}` }))}
        >
          <SelectTrigger id="productor" className="w-full">
            <SelectValue placeholder="Elige un productor" />
          </SelectTrigger>
          <SelectContent>
            {productores.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.alias} · {localidadNombre(p.localidad)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <section className="flex min-h-[50vh] flex-1 flex-col overflow-hidden rounded-xl ring-1 ring-foreground/10">
        <div className="flex items-center gap-2 bg-secondary px-4 py-2.5 text-secondary-foreground">
          <div className="flex size-8 items-center justify-center rounded-full bg-secondary-foreground/20 text-sm font-semibold">
            BC
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Bolsa de cargas</div>
            <div className="text-xs opacity-80">
              {productor ? `Conversación con ${productor.alias}` : "Conversación"}
            </div>
          </div>
        </div>
        <div className="flex max-h-[60vh] flex-1 flex-col gap-2 overflow-y-auto bg-[#efeae2] p-3 dark:bg-zinc-900">
          {errorHilo && <p className="text-center text-xs text-destructive">{errorHilo}</p>}
          {mensajes === null ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Cargando conversación…</p>
          ) : mensajes.length === 0 && !pendiente ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Todavía no hay mensajes. Escribe o usa un ejemplo de abajo.
            </p>
          ) : (
            mensajes.map((m) => <Burbuja key={m.id} mensaje={m} />)
          )}
          {pendiente && (
            <Burbuja
              mensaje={{
                id: "pendiente",
                productorId,
                direccion: "entrante",
                texto: pendiente,
                extractor: null,
                aviso: null,
                creadoEn: new Date().toISOString(),
              }}
              enviando
            />
          )}
          <div ref={finRef} />
        </div>
        <form
          className="flex items-end gap-2 border-t bg-card p-2"
          onSubmit={(e) => {
            e.preventDefault();
            enviar(texto);
          }}
        >
          <Textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                enviar(texto);
              }
            }}
            placeholder="Escribe un mensaje"
            rows={1}
            className="min-h-10 resize-none"
            aria-label="Mensaje"
          />
          <Button type="submit" size="lg" disabled={!texto.trim() || pendiente !== null}>
            Enviar
          </Button>
        </form>
      </section>

      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground">Mensajes de ejemplo (se envían al tocarlos):</p>
        <div className="flex flex-wrap gap-2">
          {EJEMPLOS.map((ejemplo) => (
            <Button
              key={ejemplo}
              variant="secondary"
              size="sm"
              className="h-auto py-1.5 whitespace-normal text-left"
              disabled={pendiente !== null}
              onClick={() => enviar(ejemplo)}
            >
              {ejemplo}
            </Button>
          ))}
        </div>
      </div>
    </main>
  );
}

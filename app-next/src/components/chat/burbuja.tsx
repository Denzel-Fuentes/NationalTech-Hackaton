import type { Extractor, Mensaje } from "@/lib/tipos";

const NOMBRE_EXTRACTOR: Record<Extractor, string> = {
  ia: "Entendido con modelo de lenguaje",
  reglas: "Entendido con reglas",
  manual: "Registrado a mano",
};

function hora(iso: string): string {
  const fecha = new Date(iso);
  return Number.isNaN(fecha.getTime())
    ? ""
    : fecha.toLocaleTimeString("es-BO", { hour: "2-digit", minute: "2-digit" });
}

interface Props {
  mensaje: Mensaje;
  enviando?: boolean;
}

/** Burbuja estilo WhatsApp: lo que escribe el productor va a la derecha, en verde. */
export function Burbuja({ mensaje, enviando = false }: Props) {
  const delProductor = mensaje.direccion === "entrante";
  return (
    <div className={`flex flex-col ${delProductor ? "items-end" : "items-start"}`}>
      <div
        className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm shadow-sm ${
          delProductor
            ? "rounded-tr-none bg-[#d9fdd3] text-zinc-900 dark:bg-emerald-900 dark:text-emerald-50"
            : "rounded-tl-none bg-white text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
        } ${enviando ? "opacity-70" : ""}`}
      >
        <p className="break-words whitespace-pre-wrap">{mensaje.texto}</p>
        <div className="mt-0.5 text-right text-[10px] text-zinc-500 dark:text-zinc-400">
          {enviando ? "enviando…" : hora(mensaje.creadoEn)}
        </div>
      </div>
      {delProductor && mensaje.extractor && (
        <span className="mt-0.5 text-[11px] text-muted-foreground">{NOMBRE_EXTRACTOR[mensaje.extractor]}</span>
      )}
      {delProductor && mensaje.aviso && (
        <span className="mt-0.5 max-w-[85%] text-right text-[11px] text-amber-700 dark:text-amber-400">
          {mensaje.aviso}
        </span>
      )}
    </div>
  );
}

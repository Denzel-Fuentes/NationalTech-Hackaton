import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Evaluacion } from "@/lib/cliente-api";
import { etiquetaDeClave } from "./formato";

function Plegable({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-foreground/10">
      <summary className="cursor-pointer list-none font-medium [&::-webkit-details-marker]:hidden">
        <span className="mr-2 inline-block transition-transform group-open:rotate-90">›</span>
        {titulo}
      </summary>
      <div className="mt-3">{children}</div>
    </details>
  );
}

export function Supuestos({ supuestos }: { supuestos: Record<string, string> }) {
  const entradas = Object.entries(supuestos);
  if (!entradas.length) return null;
  return (
    <Plegable titulo="Supuestos y fuentes de las cifras">
      <ul className="space-y-1.5">
        {entradas.map(([clave, texto]) => (
          <li key={clave}>
            <strong>{etiquetaDeClave(clave)}:</strong> {texto}
          </li>
        ))}
      </ul>
    </Plegable>
  );
}

export function TablaEvaluacion({ evaluacion }: { evaluacion: Evaluacion }) {
  const columnas = Object.keys(evaluacion.sistemas);
  return (
    <Plegable titulo="Cómo se entienden los mensajes: modelo de lenguaje frente a reglas">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Métrica (casos de prueba)</TableHead>
            {columnas.map((c) => (
              <TableHead key={c} className="text-right">
                {evaluacion.sistemas[c].nombre}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {evaluacion.metricas.map((m) => (
            <TableRow key={m.clave}>
              <TableCell>{m.nombre}</TableCell>
              {columnas.map((c) => (
                <TableCell key={c} className="text-right tabular-nums">
                  {evaluacion.sistemas[c].test[m.clave] ?? "—"}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {evaluacion.nota && <p className="mt-2 text-xs text-muted-foreground">{evaluacion.nota}</p>}
    </Plegable>
  );
}

import type { Catalogos, Parada } from "@/lib/tipos";
import type { Corredor } from "@/lib/cliente-api";
import { numero } from "./formato";

const ANCHO = 1000;
const ALTO = 380;

/** Proyección lineal simple de [lon, lat] al lienzo, conservando la proporción. */
function crearProyeccion(puntos: [number, number][]) {
  const lons = puntos.map((p) => p[0]);
  const lats = puntos.map((p) => p[1]);
  const [minLon, maxLon, minLat, maxLat] = [
    Math.min(...lons),
    Math.max(...lons),
    Math.min(...lats),
    Math.max(...lats),
  ];
  const escala = Math.min((ANCHO - 140) / (maxLon - minLon || 1), (ALTO - 150) / (maxLat - minLat || 1));
  const margenX = (ANCHO - (maxLon - minLon) * escala) / 2;
  const margenY = (ALTO - (maxLat - minLat) * escala) / 2;
  return (lon: number, lat: number): [number, number] => [
    margenX + (lon - minLon) * escala,
    margenY + (maxLat - lat) * escala,
  ];
}

interface Props {
  catalogos: Catalogos;
  corredor: Corredor | null;
  paradas: Parada[];
}

// Pueblos muy cercanos en el mapa: su nombre va a un costado para no encimarse.
const AL_COSTADO: Record<string, "izquierda" | "derecha"> = { mataral: "izquierda", pampagrande: "derecha" };

// Halo del color del fondo para que el texto se lea sobre el trazo de la ruta.
const HALO = { stroke: "var(--background)", strokeWidth: 6, paintOrder: "stroke" as const, strokeLinejoin: "round" as const };

export function MapaCorredor({ catalogos, corredor, paradas }: Props) {
  const { localidades, mercado } = catalogos;
  const ruta = corredor?.geometry.coordinates ?? [];
  const proyectar = crearProyeccion([
    ...ruta,
    ...localidades.map((l): [number, number] => [l.lon, l.lat]),
    [mercado.lon, mercado.lat],
  ]);
  const ordenPorLocalidad = new Map<string, number[]>();
  for (const parada of paradas) {
    ordenPorLocalidad.set(parada.localidad, [...(ordenPorLocalidad.get(parada.localidad) ?? []), parada.orden]);
  }
  const linea = ruta.map(([lon, lat]) => proyectar(lon, lat).join(",")).join(" ");
  const [mx, my] = proyectar(mercado.lon, mercado.lat);

  return (
    <figure className="space-y-2">
      <svg
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        className="w-full rounded-lg bg-muted/50"
        role="img"
        aria-label="Mapa del corredor con las paradas del viaje"
      >
        {linea && (
          <polyline
            points={linea}
            fill="none"
            stroke="currentColor"
            className="text-muted-foreground/40"
            strokeWidth={7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
        {localidades.map((loc, indice) => {
          const [x, y] = proyectar(loc.lon, loc.lat);
          const arriba = indice % 2 === 0;
          const costado = AL_COSTADO[loc.id];
          const tx = costado === "izquierda" ? x - 18 : costado === "derecha" ? x + 18 : x;
          const ancla = costado === "izquierda" ? "end" : costado === "derecha" ? "start" : "middle";
          const ordenes = ordenPorLocalidad.get(loc.id) ?? [];
          return (
            <g key={loc.id}>
              {ordenes.length === 0 && (
                <circle cx={x} cy={y} r={9} className="fill-background stroke-muted-foreground/60" strokeWidth={4} />
              )}
              {ordenes.map((orden, k) => {
                const cx = x + k * 36 - (ordenes.length - 1) * 18;
                return (
                  <g key={orden}>
                    <circle cx={cx} cy={y} r={18} className="fill-primary stroke-background" strokeWidth={3} />
                    <text x={cx} y={y + 7} textAnchor="middle" fontSize={20} fontWeight={700} className="fill-primary-foreground">
                      {orden}
                    </text>
                  </g>
                );
              })}
              <text
                x={tx}
                y={arriba ? y - 30 : y + 46}
                textAnchor={ancla}
                style={HALO}
                fontSize={22}
                fontWeight={ordenes.length ? 700 : 400}
                className="fill-foreground"
              >
                {loc.nombre}
              </text>
              <text x={tx} y={arriba ? y - 54 : y + 70} textAnchor={ancla} fontSize={16} style={HALO} className="fill-muted-foreground">
                {numero(loc.km_mercado)} km
              </text>
            </g>
          );
        })}
        <rect x={mx - 14} y={my - 14} width={28} height={28} rx={5} className="fill-foreground" />
        <text x={mx - 4} y={my - 28} textAnchor="end" fontSize={20} fontWeight={700} style={HALO} className="fill-foreground">
          Mercado mayorista
        </text>
      </svg>
      <figcaption className="text-xs text-muted-foreground">
        Trazo y kilómetros por carretera (OpenStreetMap). El número es el orden de las paradas de tu viaje.
      </figcaption>
    </figure>
  );
}

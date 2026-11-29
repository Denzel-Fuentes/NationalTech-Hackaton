# Business Model Canvas: viajes compartidos de los valles al mercado mayorista

> **Estado: aprobado por el equipo** (29/11/2026).
> Lo marcado *(supuesto)* no se validó con productores durante el evento.

**En una línea:** ayudamos al coordinador de un grupo de productores de los valles
cruceños a decidir qué cargas van juntas en qué camión y cuánto paga cada uno.

## Resumen

| Bloque | Lo esencial |
|---|---|
| Segmentos | Coordinador de grupo (usuario); productores pequeños y medianos del corredor (beneficiarios); transportistas locales |
| Propuesta de valor | Pagar menos por llevar la carga, saber monto y hora antes de salir, sin dejar WhatsApp |
| Canales | WhatsApp para productores; panel web para el coordinador; llegada por asociaciones |
| Relación | Asistente que pregunta y confirma; el coordinador aprueba cada plan |
| Ingresos | Comisión sobre el ahorro *(supuesto)*; piloto financiado por programas de desarrollo productivo *(supuesto)* |
| Recursos clave | Extractor IA y reglas, optimizador, módulo de costos, datos de distancias reales |
| Actividades clave | Entender mensajes, armar viajes, repartir costo, avisar, mantener catálogos |
| Socios clave | Asociaciones de productores, transportistas, mercado mayorista, proveedores de mensajería y de modelo |
| Costos | Tokens y voz por mensaje, mensajería, servidor, mantenimiento |

## 1. Segmentos de clientes

- **Usuario principal: el coordinador del grupo.** Dirigente de una asociación o productor
  con contactos de transporte que hoy arma los viajes con WhatsApp, cuaderno y llamadas.
- **Beneficiarios: productores pequeños y medianos** de hortalizas y frutas del corredor
  Comarapa–Samaipata que mandan carga al mercado mayorista y no llenan un camión solos.
- **Secundario: transportistas locales** cuyos camiones viajan a media carga.
- **Fuera de alcance:** agroindustria grande y exportación.

## 2. Propuesta de valor

- **Para el productor:** paga solo su parte de un viaje compartido y nunca más que yendo
  solo. Sabe su monto y su hora de recojo antes de salir. Sigue mandando texto o audio por
  WhatsApp, sin instalar nada.
- **Para el coordinador:** pasa de mensajes sueltos a un plan de viajes con costo y reparto
  calculados, que él revisa y aprueba.
- **Para el transportista:** más carga por viaje.
- **Por qué ahora:** el diésel pasó de Bs 9,80 a Bs 20,57 en 66 días (+110 %, dato de los
  organizadores). El combustible de un viaje a media carga cuesta hoy más del doble que
  antes del 19/09/2026.
- **Diferencial:** reparto por fórmula fija y auditable (proporcional a lo que cada uno
  pagaría yendo solo) y lectura de mensajes desordenados, con unidades locales y audio.

## 3. Canales

- **WhatsApp**, en el grupo que ya existe. En la demo, un chat web cumple ese papel.
- **Panel web del coordinador**, usable desde el celular.
- **Llegada:** asociaciones de productores y dirigentes; recomendación dentro del grupo.

## 4. Relación con los clientes

- **Asistida y automática:** el asistente pregunta el dato que falta y confirma antes de
  registrar.
- **Persona en el bucle:** ningún plan se envía sin la aprobación del coordinador.
- **Transparencia:** cada productor ve cuánto paga y cuánto ahorra frente a ir solo.
- **Piloto acompañado** con un primer grupo.

## 5. Fuentes de ingresos *(todas por validar)*

- **Modelo propuesto: comisión sobre el ahorro.** Un porcentaje del ahorro de cada viaje
  compartido (por ejemplo 10 %, *supuesto*). Si no hay ahorro, no se cobra: el ingreso
  depende del valor que se entrega.
- **Alternativa:** suscripción mensual por asociación o grupo.
- **Arranque:** financiamiento del piloto por programas de desarrollo productivo
  (gobernación, municipios o cooperación) *(supuesto)*.

## 6. Recursos clave

- **Software:** extractor de fichas (IA con línea base por reglas), optimizador
  determinista, módulo de costos y reparto, panel del coordinador.
- **Datos:** catálogo de localidades del corredor, distancias reales sobre OpenStreetMap,
  precio del diésel, consumo y capacidad de camiones, tabla de unidades locales.
- **Evaluación:** casos de prueba y métricas en `evaluacion/`.
- **Personas:** equipo de desarrollo y mantenimiento; red de coordinadores y transportistas.

## 7. Actividades clave

- Recibir y entender mensajes; armar viajes; calcular y repartir el costo; avisar hora y monto.
- Mantener catálogos (localidades, productos, unidades) y parámetros (precio del diésel).
- Medir la IA contra las reglas y revisar sus errores.
- Incorporar grupos nuevos y capacitar a sus coordinadores.

## 8. Socios clave

- **Asociaciones de productores de los valles** *(por identificar)*: usuarios y piloto.
- **Transportistas locales:** la flota.
- **Mercado mayorista de destino** *(por definir)*.
- **Proveedor de WhatsApp Business** y **proveedor de modelo de lenguaje y de voz**
  *(por decidir)*.
- **OpenStreetMap** y un motor de rutas: distancias.
- **Gobernación, municipios o cooperación:** financiamiento del piloto *(supuesto)*.

## 9. Estructura de costos

- **Variables por mensaje:** tokens del modelo, transcripción de audio, conversaciones de
  WhatsApp Business. Se miden al correr los 30 casos de prueba.
- **Fijos:** servidor pequeño, dominio, mantenimiento del software y de los catálogos.
- **Incorporación:** tiempo de acompañamiento por grupo nuevo.
- **Fórmula:** `costo mensual = productores × llamadas al modelo por productor ×
  (tokens de entrada × precio de entrada + tokens de salida × precio de salida) + voz +
  mensajería + infraestructura`.
- **Diseño de bajo costo:** el optimizador, los costos y los avisos no usan IA (costo cero
  por uso), y el extractor por reglas sirve de respaldo gratuito.

## Supuestos por validar

| Supuesto | Cómo se valida |
|---|---|
| Los productores aceptan compartir camión con otros del grupo | Piloto con una asociación |
| El coordinador está dispuesto a aprobar planes en un panel | Piloto |
| Porcentaje de comisión aceptable | Entrevistas en el piloto |
| Ocupación de los camiones antes de compartir ("media carga") | Registro de viajes del piloto |
| Existen programas que financien el piloto | Consulta a gobernación o municipios |

## Fuentes

- Precio del diésel y dolores del sector: documento de retos de los organizadores.
- Costo de operación y fórmulas de reparto: `docs/plan.md`.

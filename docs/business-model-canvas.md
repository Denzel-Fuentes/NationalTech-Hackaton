# Business Model Canvas: bolsa de cargas y espacio en camión de los valles al mercado mayorista

> **Estado: aprobado por el equipo** (29/11/2026). Reemplaza la versión centrada en un
> coordinador de grupo.
> Lo marcado *(supuesto)* no se validó con productores ni choferes durante el evento.

**En una línea:** ayudamos a los choferes del corredor de los valles cruceños a decidir qué
cargas de productores recoger para llenar su camión antes de salir, y a los productores a
encontrar un camión con espacio sin salir de WhatsApp.

## Cómo funciona

1. **El productor, solo por WhatsApp,** publica su oferta de carga ("tengo 40 cajas de
   tomate en Mairana para mañana") o pregunta si hay camiones con espacio disponible.
2. **El asistente** convierte el mensaje en una ficha de carga, pregunta lo que falta y le
   pide confirmación antes de publicarla.
3. **El chofer, en la aplicación web,** ve las ofertas publicadas en su ruta y su fecha. Puede:
   - **planificar un viaje desde cero:** juntar varias ofertas hasta llenar su capacidad,
     con el orden de recojo sugerido;
   - **completar su capacidad:** si ya tiene una carga parcial, indica cuánto espacio le
     queda y ve qué ofertas caben.
4. **El chofer acepta** las cargas que llevará. **El productor confirma** por WhatsApp y
   recibe la hora de recojo y el flete.

## Resumen

| Bloque | Lo esencial |
|---|---|
| Segmentos | Productores pequeños y medianos del corredor (oferta de carga); choferes y transportistas locales (oferta de espacio) |
| Propuesta de valor | Productor: encontrar camión con espacio y saber flete y hora sin salir de WhatsApp. Chofer: salir lleno, planificado antes de recoger |
| Canales | WhatsApp para productores; aplicación web para choferes |
| Relación | Asistente que pregunta y confirma; el chofer acepta y el productor confirma cada carga |
| Ingresos | Comisión por carga emparejada o suscripción del chofer *(supuesto)*; piloto financiado *(supuesto)* |
| Recursos clave | Extractor IA y reglas, emparejamiento de cargas con capacidad, cálculo de flete de referencia, distancias reales |
| Actividades clave | Entender mensajes, publicar ofertas, sugerir combinaciones al chofer, avisar hora y flete |
| Socios clave | Asociaciones de productores, sindicatos o grupos de transportistas, mercado mayorista, proveedores de mensajería y de modelo |
| Costos | Tokens por mensaje, mensajería, servidor, mantenimiento |

## 1. Segmentos de clientes

Es un mercado de dos lados: la solución sirve solo si hay ofertas de carga y camiones con
espacio en la misma ruta y fecha.

- **Productores pequeños y medianos** de hortalizas y frutas del corredor
  Comarapa–Samaipata que mandan carga al mercado mayorista y no llenan un camión solos.
  Usan WhatsApp y no instalan aplicaciones.
- **Choferes y transportistas locales** que viajan del corredor al mercado mayorista a
  media carga, o que llevan una carga propia o contratada y tienen espacio libre.
- **Fuera de alcance:** agroindustria grande y exportación.

## 2. Propuesta de valor

- **Para el productor:** publica su carga o pregunta por espacio disponible con un mensaje
  de WhatsApp, en su propio lenguaje (unidades locales, errores de tipeo). Sabe qué camión
  pasa, a qué hora y cuánto paga antes de sacar su producto. Paga solo por el espacio que
  ocupa en un camión compartido.
- **Para el chofer:** ve en un solo lugar las cargas ofrecidas en su ruta y fecha, en kilos
  y con su punto de recojo. Llena su camión antes de salir, o completa el espacio que le
  queda si ya tiene carga parcial, con un orden de recojo sugerido.
- **Por qué ahora:** el diésel pasó de Bs 9,80 a Bs 20,57 en 66 días (+110 %, dato de los
  organizadores). El combustible de un viaje a media carga cuesta hoy más del doble que
  antes del 19/09/2026, y los organizadores señalan viajes a media carga o que vuelven
  vacíos como un dolor del sector.
- **Diferencial:** el productor no deja WhatsApp; las ofertas llegan normalizadas (producto,
  peso en kilos, lugar y fecha) aunque el mensaje venga desordenado; y el flete de
  referencia sale de una fórmula fija y auditable, no del modelo.

## 3. Canales

- **WhatsApp (productores):** cada productor le escribe al número del asistente en un chat
  individual. El prototipo incluye además un chat web con el mismo flujo, que sirve de
  respaldo.
- **Aplicación web (choferes):** usable desde el celular. Muestra las ofertas, la capacidad
  libre y el viaje planificado.
- **Llegada:** asociaciones de productores, grupos o sindicatos de transportistas del
  corredor, y recomendación entre productores y entre choferes.

## 4. Relación con los clientes

- **Asistida y automática con el productor:** el asistente pregunta el dato que falta y
  confirma antes de publicar la oferta. Responde consultas como "¿hay camión con espacio
  el jueves desde Mairana?" con datos del sistema.
- **Autoservicio con el chofer:** él decide qué cargas acepta; el sistema solo sugiere.
- **Persona en el bucle:** ninguna carga se asigna sin que el chofer la acepte y el
  productor la confirme.
- **Transparencia:** el productor ve el flete y la hora antes de confirmar; el chofer ve el
  peso y el punto de recojo de cada carga.
- **Piloto acompañado** con un primer grupo de productores y choferes del corredor.

## 5. Fuentes de ingresos *(todas por validar)*

- **Modelo propuesto: comisión por carga emparejada**, cobrada al chofer sobre el flete de
  las cargas que consiguió por la plataforma (por ejemplo 5 %, *supuesto*). Se cobra solo
  cuando hay carga transportada: el ingreso depende del valor que se entrega. Se cobra al
  chofer porque es quien gana el espacio que antes viajaba vacío.
- **Alternativa:** suscripción mensual del chofer o del grupo de transportistas.
- **El productor no paga por usar el canal:** así se baja la barrera del lado más difícil
  de atraer.
- **Cobro:** el prototipo no maneja pagos. El flete se paga entre productor y chofer como
  hoy, y la comisión se cobraría fuera del sistema.
- **Arranque:** financiamiento del piloto por programas de desarrollo productivo
  (gobernación, municipios o cooperación) *(supuesto)*.

## 6. Recursos clave

- **Software:** extractor de ofertas (IA con línea base por reglas), emparejamiento de
  ofertas con la capacidad del camión y orden de recojo (determinista), cálculo del flete
  de referencia, aplicación web del chofer, canal de WhatsApp.
- **Datos:** catálogo de localidades del corredor, distancias reales sobre OpenStreetMap,
  precio del diésel, consumo y capacidad de camiones, tabla de unidades locales.
- **Evaluación:** casos de prueba y métricas en `app-next/evaluacion/`.
- **Red:** suficientes productores y choferes en la misma ruta para que haya
  coincidencias.
- **Personas:** equipo de desarrollo y mantenimiento.

## 7. Actividades clave

- Recibir y entender mensajes de productores; publicar ofertas confirmadas.
- Sugerir al chofer qué ofertas caben en su capacidad libre y en qué orden recogerlas.
- Calcular el flete de referencia; avisar hora y flete al productor.
- Mantener catálogos (localidades, productos, unidades) y parámetros (precio del diésel).
- Medir la IA contra las reglas y revisar sus errores.
- Sumar productores y choferes en la misma ruta para que el mercado funcione.

## 8. Socios clave

- **Asociaciones de productores de los valles** *(por identificar)*: oferta de carga y
  piloto.
- **Sindicatos o grupos de transportistas del corredor** *(por identificar)*: oferta de
  espacio.
- **Mercado mayorista de destino:** Nuevo Mercado Mayorista Abasto Sur, en el 8vo anillo de
  Santa Cruz de la Sierra.
- **Proveedor de modelo de lenguaje:** decidido; se documenta en el README.
- **Proveedor de WhatsApp Business** *(por decidir)*.
- **OpenStreetMap** y un motor de rutas: distancias.
- **Gobernación, municipios o cooperación:** financiamiento del piloto *(supuesto)*.

## 9. Estructura de costos

- **Variables por mensaje:** tokens del modelo y conversaciones de WhatsApp Business. Los
  tokens se miden al correr los 30 casos de prueba.
- **Fijos:** servidor pequeño, dominio, mantenimiento del software y de los catálogos.
- **Adquisición:** sumar productores y choferes en una misma ruta.
- **Fórmula:** `costo mensual = productores × llamadas al modelo por productor ×
  (tokens de entrada × precio de entrada + tokens de salida × precio de salida) +
  mensajería + infraestructura`.
- **Diseño de bajo costo:** el emparejamiento, el flete y los avisos no usan IA (costo cero
  por uso), y el extractor por reglas sirve de respaldo gratuito. El chofer usa una
  aplicación web, sin costo de mensajería.

## Supuestos por validar

| Supuesto | Cómo se valida |
|---|---|
| Los productores aceptan mandar su carga en el camión de un chofer que no conocen | Piloto con una asociación |
| Los choferes revisan una aplicación web antes de salir | Piloto con transportistas del corredor |
| Hay suficientes ofertas y camiones en la misma ruta y fecha para que haya coincidencias | Registro de ofertas y viajes en el piloto |
| Ocupación de los camiones hoy ("media carga") | Registro de viajes del piloto |
| Flete de referencia aceptable para ambos lados | Comparación con los fletes que se pagan hoy |
| Porcentaje de comisión aceptable para el chofer | Conversación con transportistas |
| El asistente puede operar en WhatsApp con la API oficial | Prueba con la API de WhatsApp Business |
| Existen programas que financien el piloto | Consulta a gobernación o municipios |

## Fuentes

- Precio del diésel y dolores del sector: documento de retos de los organizadores.
- Costo de operación y fórmulas de costo: `docs/plan.md`.

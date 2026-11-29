# Bolsa de cargas de los valles al mercado mayorista

Prototipo para la Hackathon Regional 2026 – Santa Cruz, Reto 1: *Del campo al cliente*.

**En una línea:** ayudamos a los choferes del corredor de los valles cruceños a decidir qué cargas de productores recoger para llenar su camión antes de salir, y a los productores a encontrar un camión con espacio sin salir de WhatsApp. Lo comprobamos con 30 mensajes de prueba (IA contra reglas) y con el flete de cada carga comparado contra mandarla por su cuenta.

## El problema

El litro de diésel pasó de Bs 9,80 a Bs 20,57 entre el 19 de septiembre y el 24 de noviembre de 2026: +110 % en 66 días (dato del documento de retos). Con ese precio, cada camión que sale a media carga desde los valles hacia el mercado mayorista de Santa Cruz quema más del doble de diésel por kilo que antes del 19 de septiembre. El reto nombra este dolor de forma literal: "viajes que salen a media carga o que vuelven vacíos". Del otro lado, el productor pequeño no llena un camión solo y no sabe qué camión pasa ni cuánto le costará.

## Qué hace

1. **El productor, solo por WhatsApp,** publica su carga ("para mañana tengo 40 cajas de tomate en Mairana") o pregunta "¿hay camiones con espacio mañana desde Mairana?".
2. El sistema convierte el mensaje en una ficha de carga. Si falta un dato, lo pregunta; si está completa, pide un "sí" antes de publicarla.
3. **El chofer, en la app web,** publica su viaje (origen, hora de salida y la carga que ya lleva) y ve las ofertas del día que están en su ruta, con el flete de referencia de cada una, lo que le costaría al productor mandarla por su cuenta y una sugerencia de cuáles llenan su espacio libre. Sirve para armar un viaje desde cero o para completar un camión que ya va con carga parcial.
4. El chofer acepta las cargas que lleva. Cada productor recibe por WhatsApp la propuesta: chofer, hora de paso y flete. Confirma con un "sí" o la rechaza con un "no" y su carga vuelve a quedar publicada.

No hay coordinador: el modelo de negocio está en [`docs/business-model-canvas.md`](docs/business-model-canvas.md).

## Cómo ejecutarlo

Requiere Node.js 20 o superior.

```powershell
cd app-next
npm install
copy .env.example .env.local
npm run dev
```

- App del chofer: http://localhost:3000
- Chat simulado del productor: http://localhost:3000/chat

En `.env.local` va la clave del modelo de lenguaje (`ANTHROPIC_API_KEY`). Sin clave, el sistema funciona igual con el extractor por reglas y lo indica en pantalla. Con `ALMACEN=memoria` (por defecto) los datos viven en memoria y la demo funciona sin internet; con `ALMACEN=firestore` se guardan en Firestore.

```powershell
npm test            # pruebas
npm run evaluar     # IA contra reglas sobre los 30 casos
```

### WhatsApp

El productor escribe por el entorno de pruebas de WhatsApp de Twilio. Las credenciales (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`) y la dirección pública (`URL_PUBLICA`) van en `.env.local`. La dirección de mensajes entrantes en Twilio es `https://<dirección pública>/api/webhooks/whatsapp`, con método POST. Con `URL_PUBLICA` definida se verifica la firma de cada mensaje. El chat web usa el mismo servicio y sirve de respaldo y de monitor.

### Despliegue en Firebase

Se despliega en Firebase App Hosting (proyecto `viajes-valles-scz`), que ejecuta Next.js completo, incluidas las rutas de API. Pasos en [`docs/despliegue-firebase.md`](docs/despliegue-firebase.md).

## Qué usa IA y qué no

| Módulo | ¿IA? | Razón |
|---|---|---|
| Entender el mensaje (`src/lib/extraccion/ia.ts`) | Sí | Texto libre, errores de tipeo, unidades locales, mensajes en inglés. |
| Línea base y respaldo (`src/lib/extraccion/reglas.ts`) | No | Diccionarios y expresiones regulares. Es la alternativa tradicional y lo que se usa si el modelo no responde. |
| Validar la ficha y convertir a kilos (`src/lib/extraccion/normalizar.ts`) | No | Debe ser determinista y auditable. Descarta lo que no esté en los catálogos. |
| Conversación (`src/lib/servicios/conversacion.ts`) | No | Qué preguntar y cuándo confirmar lo decide el código, con reglas fijas. |
| Consulta de camiones con espacio | No | Se reconoce con reglas y la respuesta sale de la base de datos. |
| Sugerencia de cargas (`src/lib/dominio/emparejamiento.ts`) | No | Mochila exacta que maximiza los kilos que caben: siempre da el mismo resultado y se puede auditar. |
| Flete y costos (`src/lib/dominio/costos.ts`) | No | Aritmética exacta sobre el diésel. |
| Aceptar y confirmar cargas | No, lo hacen personas | El chofer decide qué lleva y el productor confirma: son las decisiones críticas. |
| Mensajes de propuesta y confirmación (`src/lib/servicios/textos.ts`) | No | Son plantillas: los números no pasan por el modelo. |

## Arquitectura

```
app-next/
  src/datos/          localidades, matriz de distancias y trazo del corredor (reales, OpenStreetMap),
                      parámetros (diésel, camiones, factores de kilos) y semilla de la demostración
  src/lib/tipos.ts    contrato común entre módulos y pantallas
  src/lib/almacen/    interfaz de datos con dos implementaciones: memoria y Firestore
  src/lib/dominio/    catálogos, costos y emparejamiento (funciones puras)
  src/lib/extraccion/ reglas, modelo de lenguaje y normalización
  src/lib/servicios/  viajes, conversación, plantillas y semilla de la demo
  src/lib/canal/      WhatsApp (Twilio): firma, TwiML y envío
  src/app/api/        rutas de API (Next.js)
  src/app/            app del chofer (/) y chat simulado del productor (/chat)
  evaluacion/         casos de prueba y resultados de IA contra reglas
  scripts/            evaluar-extraccion.ts
docs/                 plan, modelo de negocio y despliegue
```

TypeScript con Next.js 16, componentes shadcn/ui y Tailwind. Las rutas de API reciben el webhook de WhatsApp y llaman al modelo en el servidor, así la clave nunca llega al navegador. El dominio y la extracción por reglas son funciones puras, sin base de datos ni red.

### Emparejamiento

El corredor es prácticamente una sola carretera: un camión que sale de una localidad pasa por todas las que están más cerca del mercado. Una oferta está en ruta si su punto de recojo queda entre el origen del viaje y el mercado. La sugerencia es una mochila exacta por programación dinámica sobre kilos: entre las ofertas en ruta que caben, elige la combinación que llena el máximo de kilos. El chofer decide; la sugerencia no se aplica sola.

### Flete de referencia

- **Flete de una carga:** `diésel de ida y vuelta del camión lleno / (capacidad × km del viaje) × kilos × km de la carga al mercado`. Con el camión lleno desde su origen, los fletes suman el diésel del viaje; con espacio vacío, el chofer no lo recupera todo, así que llenar el camión le conviene.
- **Por su cuenta (línea base):** `2 × km propios × consumo del vehículo más chico donde cabe la carga × Bs 20,57`.
- Solo se cuenta diésel. Es una referencia: chofer y productor pueden acordar otro monto.

## Evidencia de la IA

Los dos extractores se evalúan con los mismos 30 mensajes (`app-next/evaluacion/casos_prueba.json`): 10 para ajustar y 20 de prueba. Hay mensajes completos, incompletos, ambiguos, con unidades locales, con errores de tipeo, en inglés y mensajes que no son una oferta de carga.

Resultados y casos fallados: [`app-next/evaluacion/resultados/extraccion.md`](app-next/evaluacion/resultados/extraccion.md).

Los casos son sintéticos y son pocos: sirven para comparar los dos enfoques, no para afirmar una exactitud en producción.

## Impacto, con supuestos explícitos

**Escenario de la demo** (datos simulados, cifras calculadas por la aplicación y comprobadas en
vivo el 29/11/2026). El Chofer 02 sale de Comarapa mañana con un camión mediano de 5.000 kg y
2.000 kg de carga propia. Le quedan 3.000 kg libres. La aplicación le sugiere tres ofertas del
camino que suman exactamente 3.000 kg.

| Carga sugerida | Peso | Flete de referencia | Por su cuenta | Ahorro del productor |
|---|---:|---:|---:|---:|
| Tomate, Mataral | 1.600 kg | Bs 472,88 | Bs 1.477,75 | Bs 1.004,87 |
| Pimentón, Pampagrande | 800 kg | Bs 199,45 | Bs 747,93 | Bs 548,48 |
| Durazno, Mairana | 600 kg | Bs 126,68 | Bs 633,39 | Bs 506,71 |
| **Total** | **3.000 kg** | **Bs 799,01** | **Bs 2.859,07** | **Bs 2.060,06 (72 %)** |

- **Chofer:** la ocupación del camión pasa de 40 % a 100 %. El viaje ya cuesta Bs 1.917,95 de
  diésel (466,2 km ida y vuelta, 93,2 L). Los fletes le devuelven Bs 799,01, el 42 % de ese
  costo, por espacio que iba a viajar vacío.
- **Productores:** pagan Bs 799,01 entre los tres, en lugar de Bs 2.859,07 si cada uno mandara
  su carga por su cuenta.
- **Combustible:** se evitan tres viajes de ida y vuelta, unos 139 L de diésel (Bs 2.859,07 a
  Bs 20,57 por litro).

**Límites de la cifra:** el ahorro depende sobre todo de la línea base "por su cuenta", que no se
validó con productores. Si hoy ya comparten camión con un conocido, el ahorro real es menor. El
modelo tampoco suma el consumo extra por el peso añadido ni los minutos de cada parada.

**Cómo reproducirlo:** en la app del chofer, pulsa "Reiniciar demo", elige Chofer 02 y la fecha
de mañana. Las pruebas en `app-next/src/lib/servicios/viajes.test.ts` verifican la
sugerencia de 3.000 kg.

| Supuesto | Valor | Origen | Cómo comprobarlo |
|---|---|---|---|
| Precio del diésel | Bs 20,57 por litro | Dato: documento de retos | Precio oficial vigente |
| Distancias | 113 a 233 km al mercado | Dato: OpenStreetMap, por carretera | `app-next/src/datos/matriz_distancias.json` |
| Consumo y capacidad de los camiones | 12, 20 y 28 L cada 100 km; 1, 5 y 10 toneladas | Supuesto | Fichas técnicas y transportistas |
| Línea base | El productor manda su carga por su cuenta | Supuesto, el más débil | Preguntar a productores del corredor |
| Kilos por caja, bolsa o saco | 20, 46 y 46 kg | Supuesto | Pesar con productores |
| Volumen del día | 7 cargas y 2 viajes simulados | Supuesto del escenario | Registro real de una semana |
| Costos fuera del diésel | No se cuentan | Supuesto conservador | Incluir peajes, chofer y desgaste |

Todos los parámetros se cambian en `app-next/src/datos/parametros.json` sin tocar el código.

## Costo de operación

`costo mensual = productores × mensajes al mes × (tokens de entrada × precio de entrada + tokens de salida × precio de salida) + mensajería + hosting`

La mensajería es el costo de las conversaciones de WhatsApp Business cuando ese sea el canal; con el chat web de la demo es cero. Los tokens por mensaje se miden al correr la evaluación con el modelo. El emparejamiento, los fletes y las pantallas no usan el modelo, así que no tienen costo por uso. En Firebase App Hosting con una instancia y Firestore, el volumen de un corredor entra en la cuota gratuita del plan Blaze (supuesto por verificar con la calculadora de precios).

## Uso responsable de datos e IA

| Punto | Qué se hizo |
|---|---|
| **Datos** | Distancias de OpenStreetMap, con fuente y fecha en cada archivo, obtenidas con `scripts/obtener_distancias.py`. El precio del diésel cita su origen. Los casos de prueba, los productores y los choferes están marcados como sintéticos o simulados. |
| **Privacidad** | Productores y choferes se guardan con un alias. El número de WhatsApp se guarda solo para poder responder y en pantalla se ven únicamente sus últimos cuatro dígitos. Al modelo solo se envía el texto del mensaje: ni teléfono ni nombre. |
| **Sesgos y alucinaciones** | El modelo puede dejar campos vacíos y debe citar el fragmento del mensaje del que sale cada dato; el código descarta lo que no aparece en el texto o no está en los catálogos. Los kilos y los fletes los calcula el código. Se mide la tasa de datos inventados. |
| **Supervisión humana** | El productor confirma su ficha antes de que se publique y confirma cada propuesta de un chofer. El chofer decide qué cargas acepta; la sugerencia no se aplica sola. |

## Qué es real y qué es simulado

- **Real:** localidades, distancias y trazo por carretera; precio del diésel; los mensajes que se escriben en vivo; todo el procesamiento.
- **Simulado:** los productores, los choferes, los dos viajes y las siete cargas iniciales, y el catálogo de camiones. WhatsApp funciona por un entorno de pruebas, no por un número propio.

## Limitaciones

- No fue validado con productores ni choferes durante el evento.
- Es un mercado de dos lados: funciona solo si hay ofertas y camiones en la misma ruta y fecha.
- Solo mensajes de texto y un corredor. No divide una carga entre camiones, no considera productos que no deben viajar juntos ni viajes de retorno.
- Las horas de paso son aproximadas: tiempos de automóvil ajustados con un factor.
- El destino se ubicó en un punto dentro del Mercado Nuevo Abasto (8vo anillo) según OpenStreetMap.

## Declaración de uso de herramientas de IA

Las reglas del evento piden declarar las herramientas de IA generativa usadas para programar.

- **Herramienta:** Claude Code (Anthropic), como asistente de programación durante el evento. Para pasar el prototipo de Python a Next.js se usaron varios agentes de la herramienta en paralelo, cada uno sobre un módulo, con contratos comunes definidos antes.
- **Hecho con la herramienta:** el código, las pruebas, los 30 casos sintéticos de evaluación, la investigación del mercado de destino y el borrador de esta documentación.
- **Decisiones del equipo:** la elección del reto; el modelo de bolsa de cargas entre productores por WhatsApp y choferes por app web; el alcance (un corredor, sin audio); el stack (Next.js, shadcn/ui, Firebase); el modelo de lenguaje del producto; y la revisión y aprobación de cada paso.
- **Diseño propuesto por la herramienta y aceptado por el equipo:** la arquitectura, la sugerencia de cargas por mochila exacta y la fórmula del flete de referencia.
- **IA dentro del producto:** Claude, por la API de Anthropic, solo para entender los mensajes.

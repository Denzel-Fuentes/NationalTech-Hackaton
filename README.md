# Viajes compartidos de los valles al mercado mayorista

Prototipo para la Hackathon Regional 2026 – Santa Cruz, Reto 1: *Del campo al cliente*.

**En una línea:** ayudamos al coordinador de un grupo de productores de los valles cruceños a decidir qué cargas van juntas en qué camión y cuánto paga cada uno, y lo comprobamos con 30 mensajes de prueba y la comparación de costo "cada uno por su cuenta" contra "compartido".

## El problema

El litro de diésel pasó de Bs 9,80 a Bs 20,57 entre el 19 de septiembre y el 24 de noviembre de 2026: +110 % en 66 días (dato del documento de retos). Con ese precio, cada camión que sale a media carga desde los valles hacia el mercado mayorista de Santa Cruz cuesta el doble que hace tres meses. El reto nombra este dolor de forma literal: "viajes que salen a media carga o que vuelven vacíos".

## Qué hace

1. El productor escribe un mensaje libre: *"para mañana tengo 40 cajas de tomate en Mairana"*.
2. El sistema lo convierte en una ficha de carga. Si falta un dato, lo pregunta; si está completa, pide un "sí" antes de registrar.
3. Un optimizador arma los viajes compartidos del día: qué cargas van en qué camión y en qué orden se recogen.
4. El coordinador ve el mapa, el costo en bolivianos, cuánto paga cada productor y la comparación contra ir cada uno por su cuenta. Corrige si hace falta y aprueba.
5. Cada productor recibe su hora de recojo y su monto.

Los mensajes entran por WhatsApp (entorno de pruebas de Twilio) o por el chat web incluido. Los dos canales usan el mismo servicio, así que el chat web sirve de respaldo y de monitor de lo que llega por WhatsApp.

## Cómo ejecutarlo

Requiere Python 3.12.

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
copy .env.example .env
.venv\Scripts\python -m uvicorn app.main:app --port 8000
```

- Panel del coordinador: http://localhost:8000
- Chat del productor: http://localhost:8000/chat

En `.env` va la clave del modelo de lenguaje (`ANTHROPIC_API_KEY`). Sin clave, el sistema funciona igual usando el extractor por reglas y lo indica en pantalla.

### Conectar WhatsApp

1. Crear una cuenta en Twilio y activar el entorno de pruebas de WhatsApp. Cada celular que vaya a escribir se une enviando el código que muestra la consola.
2. Completar en `.env`: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` y `URL_PUBLICA`.
3. Exponer el servidor con un túnel, por ejemplo `cloudflared tunnel --url http://localhost:8000`, y copiar la dirección en `URL_PUBLICA`.
4. En la configuración del entorno de pruebas de Twilio, poner como dirección de mensajes entrantes `https://<túnel>/api/webhooks/whatsapp`, con método POST.

Con `URL_PUBLICA` definida se verifica la firma de cada mensaje entrante. El túnel expone también el panel, que no tiene control de acceso: es aceptable para una demostración, no para producción.

Si la carpeta del proyecto está sincronizada en la nube, conviene crear el entorno virtual fuera de ella. La base de datos ya se guarda fuera, en la carpeta del usuario.

```powershell
.venv\Scripts\python -m pytest                              # 22 pruebas
.venv\Scripts\python evaluacion\evaluar_extraccion.py       # IA contra reglas, 30 casos
.venv\Scripts\python evaluacion\evaluar_optimizador.py      # heurística contra fuerza bruta
.venv\Scripts\python scripts\obtener_distancias.py          # vuelve a descargar las distancias
```

## Qué usa IA y qué no

| Módulo | ¿IA? | Razón |
|---|---|---|
| Entender el mensaje (`app/extraccion_ia.py`) | Sí | Texto libre, errores de tipeo, unidades locales, mensajes en inglés. |
| Línea base y respaldo (`app/extraccion_reglas.py`) | No | Diccionarios y expresiones regulares. Es la alternativa tradicional y lo que se usa si el modelo no responde. |
| Validar la ficha y convertir a kilos (`app/normalizar.py`) | No | Debe ser determinista y auditable. Descarta lo que no esté en los catálogos. |
| Conversación (`app/servicio_mensajes.py`) | No | Qué preguntar y cuándo confirmar lo decide el código, con reglas fijas. |
| Armar los viajes (`app/optimizador.py`) | No | Son números y restricciones: un algoritmo da siempre el mismo resultado y se puede auditar. |
| Costo y reparto (`app/costos.py`) | No | Aritmética exacta. |
| Aprobar el plan | No, lo hace una persona | Es la decisión crítica. |
| Avisos de hora y monto (`app/textos.py`) | No | Son plantillas: los números no pasan por el modelo. |

## Arquitectura

```
datos/        localidades, matriz de distancias y trazo del corredor (reales, OpenStreetMap),
              parámetros (diésel, camiones, factores de kilos) y semilla de la demostración
scripts/      obtener_distancias.py: descarga las distancias una sola vez
app/
  extraccion.py           elige el extractor: modelo de lenguaje con respaldo en reglas
  extraccion_ia.py        modelo de lenguaje con salida estructurada
  extraccion_reglas.py    alternativa sin IA
  normalizar.py           validación común a los dos extractores
  canal_whatsapp.py       entrada y salida por WhatsApp (webhook y API de Twilio)
  servicio_mensajes.py    conversación: pregunta lo que falta y confirma antes de registrar
  optimizador.py          arma los viajes
  costos.py               modelo de costo y regla de reparto
  servicio_planes.py      guarda, aprueba y avisa
  main.py                 API (FastAPI) y servidor de las pantallas
web/          chat del productor y panel del coordinador (HTML y JavaScript, sin compilación)
evaluacion/   casos de prueba, scripts de evaluación y resultados
tests/        pruebas del optimizador, del reparto y del flujo completo
```

Todo corre en un solo proceso. El optimizador y los costos son funciones puras, sin base de datos ni red.

### Optimizador

El corredor es prácticamente una sola carretera, así que el orden de recojo está dado: del punto más lejano al más cercano. El problema se reduce a decidir qué cargas comparten camión.

1. Ordena las cargas del día de la más lejana a la más cercana.
2. Abre un viaje con la más lejana y lo llena con las que quepan.
3. Elige el camión más chico donde quepa el grupo.
4. Acepta el viaje solo si cuesta menos que la suma de ir cada uno por su cuenta. Si no, saca la carga más cercana y vuelve a evaluar.
5. Mejora el resultado con una búsqueda local: mueve una carga a otro viaje, o la intercambia con otra, mientras eso baje el costo total.

Es una heurística. Comparada contra fuerza bruta en 200 escenarios aleatorios de 8 cargas, coincide con el óptimo en 151 y queda en promedio 0,75 % por encima (percentil 90: 1,7 %; peor caso: 15,2 %). Solo con el paso voraz, sin la búsqueda local, coincidía en 98 y el promedio era 1,8 %. Detalle en `evaluacion/resultados/optimizador.json`.

### Costo y reparto

- **Viaje compartido:** `2 × km desde el recojo más lejano × consumo del camión × Bs 20,57`.
- **Cada uno por su cuenta:** `2 × km propios × consumo del vehículo más chico donde cabe su carga × Bs 20,57`.
- **Reparto:** cada productor paga en proporción a lo que le costaría ir solo.

Con esa regla los montos suman el costo del viaje, nadie paga más que yendo por su cuenta y todos los del camión ahorran el mismo porcentaje. Las tres propiedades están cubiertas por pruebas.

## Evidencia de la IA

Los dos extractores se evalúan con los mismos 30 mensajes (`evaluacion/casos_prueba.json`): 10 para ajustar y 20 de prueba. Hay mensajes completos, incompletos, ambiguos, con unidades locales, con errores de tipeo, en inglés y mensajes que no son una oferta de carga.

Resultados y casos fallados: [`evaluacion/resultados/extraccion.md`](evaluacion/resultados/extraccion.md).

Resultado de la línea base sin IA sobre los 20 casos de prueba: entiende por completo 12, y falla en los mensajes en inglés, en errores de tipeo fuertes y en fechas ambiguas.

Los casos son sintéticos y son pocos: sirven para comparar los dos enfoques, no para afirmar una exactitud en producción.

## Impacto, con supuestos explícitos

Escenario de la demostración: 7 cargas simuladas en un día, 9.760 kg, repartidas en las seis localidades del corredor.

| | Cada uno por su cuenta | Compartido |
|---|---:|---:|
| Viajes | 7 | 1 |
| Kilómetros | 2.404 | 457 |
| Litros de diésel | 418 | 128 |
| Costo en diésel | Bs 8.596,94 | Bs 2.632,14 |

Ahorro: Bs 5.964,80 en un día (69,4 %) y 290 litros de diésel.

| Supuesto | Valor | Origen | Cómo comprobarlo |
|---|---|---|---|
| Precio del diésel | Bs 20,57 por litro | Dato: documento de retos | Precio oficial vigente |
| Distancias | 113 a 233 km al mercado | Dato: OpenStreetMap, por carretera | `datos/matriz_distancias.json` |
| Consumo y capacidad de los camiones | 12, 20 y 28 L cada 100 km; 1, 5 y 10 toneladas | Supuesto | Fichas técnicas y transportistas |
| Línea base | Cada productor manda su carga por su cuenta | Supuesto, el más débil | Preguntar a productores del corredor |
| Kilos por caja, bolsa o saco | 20, 46 y 46 kg | Supuesto | Pesar con el grupo |
| Volumen del día | 7 cargas, 9.760 kg | Supuesto del escenario | Registro real de una semana |
| Costos fuera del diésel | No se cuentan | Supuesto conservador | Incluir peajes, chofer y desgaste |

**Sensibilidad de la línea base.** Si en la práctica los productores ya comparten camión pero a media carga, la misma carga necesitaría dos camiones grandes en vez de uno, y el ahorro sería de alrededor de 50 % en lugar de 69 %. El valor real depende de cómo se envía hoy, que no fue validado en campo durante el evento.

Todos los parámetros se cambian en `datos/parametros.json` sin tocar el código.

## Costo de operación

`costo mensual = productores × mensajes al mes × (tokens de entrada × precio de entrada + tokens de salida × precio de salida) + mensajería + servidor`

La mensajería es el costo de las conversaciones de WhatsApp Business cuando ese sea el canal. Con el chat web de la demo es cero.

Los tokens por mensaje se miden al correr la evaluación y quedan en `evaluacion/resultados/extraccion.md`, junto con el costo por mensaje. El optimizador, los costos y las pantallas no usan el modelo, así que no tienen costo por uso. La aplicación corre en un solo proceso con SQLite: alcanza un servidor pequeño.

Modelo de negocio: [`docs/business-model-canvas.md`](docs/business-model-canvas.md).

## Uso responsable de datos e IA

| Punto | Qué se hizo |
|---|---|
| **Datos** | Distancias de OpenStreetMap, con fuente y fecha en cada archivo. El precio del diésel cita su origen. Los casos de prueba y los productores están marcados como sintéticos. |
| **Privacidad** | Los productores se guardan con un alias. El número de WhatsApp se guarda solo para poder responder y en pantalla se ven únicamente sus últimos cuatro dígitos. Al modelo solo se envía el texto del mensaje: ni teléfono ni nombre. |
| **Sesgos y alucinaciones** | El modelo puede dejar campos vacíos y debe citar el fragmento del mensaje del que sale cada dato; el código descarta lo que no aparece en el texto o no está en los catálogos. Los kilos, los costos y los montos los calcula el código. Se mide la tasa de datos inventados. |
| **Supervisión humana** | El productor confirma su ficha con un "sí" antes de que se registre. El coordinador puede corregir cada carga y nada se avisa sin su aprobación. |

## Qué es real y qué es simulado

- **Real:** localidades, distancias y trazo por carretera; precio del diésel; los mensajes que se escriben en vivo; todo el procesamiento.
- **Simulado:** los productores iniciales, las siete cargas iniciales y el catálogo de camiones. WhatsApp funciona por un entorno de pruebas, no por un número propio del grupo.

## Limitaciones

- No fue validado con productores ni transportistas durante el evento.
- Solo mensajes de texto, un corredor y un grupo.
- En el entorno de pruebas de WhatsApp cada celular debe unirse con un código antes de escribir.
- No divide una carga entre camiones ni considera productos que no deben viajar juntos.
- El destino se ubicó en un punto dentro del Mercado Nuevo Abasto (8vo anillo) según OpenStreetMap.
- Los tiempos de carretera son de automóvil ajustados con un factor.

## Declaración de uso de herramientas de IA

Las reglas del evento piden declarar las herramientas de IA generativa usadas para programar.

- **Herramienta:** Claude Code (Anthropic), como asistente de programación durante el evento.
- **Hecho con la herramienta:** el código, las pruebas, los 30 casos sintéticos de evaluación, la investigación del mercado de destino y el borrador de esta documentación.
- **Decisiones del equipo:** la elección del reto; la idea de viajes compartidos entre productores coordinados por mensajes; el alcance (un corredor, un grupo, sin audio); el modelo de lenguaje del producto; el horario de trabajo y la revisión y aprobación de cada paso.
- **Diseño propuesto por la herramienta y aceptado por el equipo:** la arquitectura, el algoritmo del optimizador y la regla de reparto.
- **IA dentro del producto:** Claude, por la API de Anthropic, solo para entender los mensajes.

# Plan de trabajo: bolsa de cargas de los valles al mercado mayorista

## 1. Proyecto

**En una línea:** ayudamos a los choferes del corredor de los valles cruceños a decidir qué cargas de productores recoger para llenar su camión antes de salir, y a los productores a encontrar un camión con espacio sin salir de WhatsApp. Lo comprobamos con 30 mensajes de prueba (IA contra reglas) y con el flete de cada carga comparado contra mandarla por su cuenta.

El modelo de negocio está en `docs/business-model-canvas.md`. Reemplaza al modelo anterior, en el que un coordinador armaba y aprobaba los viajes del grupo.

**Flujo de la demo**

1. Un productor escribe por WhatsApp: "mañana tengo 40 cajas de tomate en Mairana", o pregunta "¿hay camiones con espacio mañana?".
2. El sistema convierte el mensaje en una ficha de carga, pregunta lo que falta y pide un "sí" antes de publicarla.
3. En la app web, el chofer publica su viaje (origen, hora y carga que ya lleva) y ve las ofertas del día en su ruta, con el flete de referencia y una sugerencia de cuáles llenan su espacio libre.
4. El chofer acepta las cargas que lleva. Cada productor recibe la propuesta (chofer, hora de paso y flete) y confirma con un sí.
5. La app del chofer muestra cada carga como confirmada y la capacidad ocupada.

**Fuera de alcance, declarado:** mensajes de audio, pagos, varias rutas, cierres de camino, división de una carga entre camiones y viajes de retorno.

## 2. Qué usa IA y qué no

| Módulo | ¿IA? | Razón |
|---|---|---|
| Tipo de mensaje y extracción de la ficha | Sí, con línea base por reglas | Texto desordenado, errores de tipeo, unidades locales, inglés. |
| Conversación (qué preguntar, cuándo confirmar) | No | Reglas fijas: un dato a la vez y confirmación antes de publicar. |
| Consulta de camiones con espacio | No | Se reconoce con reglas y la respuesta sale de la base de datos. |
| Validación y conversión a kilos | No | Determinista y auditable. |
| Sugerencia de cargas para el chofer | No | Mochila exacta: maximiza los kilos que caben; siempre da el mismo resultado. |
| Flete de referencia | No | Aritmética exacta sobre el diésel. |
| Aceptar y confirmar cargas | No, lo hacen personas | El chofer acepta y el productor confirma: son las decisiones críticas. |
| Mensajes de propuesta y confirmación | No, son plantillas | Los números no pasan por el modelo. |

## 3. Alcance

| Nivel | Ítem | Criterio que protege |
|---|---|---|
| Imprescindible | Flujo en vivo: mensaje → ficha publicada → app del chofer → aceptar → propuesta → sí del productor | A demo (15), D pitch (5) |
| Imprescindible | Extracción con IA y por reglas sobre los mismos 30 mensajes, con tabla de resultados | B comparación (8) y evidencia (5); primer desempate |
| Imprescindible | Sugerencia determinista de cargas, distancias reales, diésel a Bs 20,57, flete de referencia | A demo (15), C impacto (10) |
| Imprescindible | Campos no entendidos visibles; el chofer acepta y el productor confirma | E (10) |
| Imprescindible | Commits continuos, repositorio ordenado, README y documentos | A repositorio (10), C (10), F (10) |
| Debería | Asistente que pregunta lo que falta, confirma y responde "¿cuánto me toca?" | B implementación (12) |
| Debería | Ruta por carretera dibujada en el mapa | A demo, D pitch |
| Debería | Soporte en inglés | Bonus (+5) |
| Debería | WhatsApp por un entorno de pruebas, con el chat web como respaldo | A datos reales, F adopción |
| Si sobra tiempo | Modelo local para baja conectividad | Bonus (mismo tope de +5) |

## 4. Arquitectura

**Stack (decidido el 29/11/2026):** TypeScript con Next.js 16 (App Router), componentes shadcn/ui y Tailwind. Las rutas de API de Next.js reciben el webhook de WhatsApp y llaman al modelo de lenguaje en el servidor. Los datos van en Firestore cuando se despliega en Firebase App Hosting, y en memoria para la demo local y las pruebas, con la misma interfaz. Reemplaza al prototipo anterior en Python con FastAPI y SQLite.

**Estructura (`app-next/`)**

```
src/datos/          localidades, matriz de distancias y trazo del corredor (OpenStreetMap),
                    parámetros (diésel, camiones, factores de kilos) y semilla simulada
src/lib/tipos.ts    contrato común entre módulos y pantallas
src/lib/almacen/    interfaz de datos: memoria (local) y Firestore (despliegue)
src/lib/dominio/    catálogos, costos y emparejamiento: funciones puras
src/lib/extraccion/ reglas (sin IA), modelo de lenguaje, normalización
src/lib/servicios/  viajes, conversación, plantillas de mensajes, semilla de la demo
src/lib/canal/      WhatsApp (Twilio): firma, TwiML y envío
src/app/api/        rutas de API
src/app/            app del chofer (/) y chat simulado del productor (/chat)
evaluacion/         casos de prueba y resultados de IA contra reglas
scripts/            evaluar-extraccion.ts
```

**Estados de una carga:** incompleta → por confirmar → publicada → reservada (un chofer la aceptó) → asignada (el productor dijo sí). Con un "no" vuelve a publicada. Cancelación: por cancelar → cancelada.

### Emparejamiento

El corredor es prácticamente una sola carretera: un camión que sale de una localidad pasa por todas las que están más cerca del mercado. Una oferta está en ruta si su punto de recojo queda entre el origen del viaje y el mercado.

1. Se toman las ofertas publicadas del día del viaje y se marca cuáles están en ruta y caben en el espacio libre.
2. La sugerencia es una mochila exacta por programación dinámica sobre kilos: la combinación que llena el máximo de kilos.
3. El chofer elige; la sugerencia no se aplica sola.

### Flete de referencia y línea base

- **Flete de una carga:** `diésel de ida y vuelta del camión lleno / (capacidad × km del viaje) × kilos × km de la carga al mercado`. Con el camión lleno desde su origen, los fletes suman el diésel del viaje; con espacio vacío, el chofer no lo recupera todo.
- **Por su cuenta (línea base):** `2 × km propios × consumo del vehículo más chico donde cabe su carga × Bs 20,57`.
- Solo se cuenta diésel. Es una referencia: chofer y productor pueden acordar otro monto.

### Distancias reales

`scripts/obtener_distancias.py` se corre una vez con internet: geocodifica las localidades, pide la matriz y la geometría a un motor de rutas sobre OpenStreetMap y guarda todo en `app-next/src/datos/` (solo usa la biblioteca estándar de Python). El orden de las localidades sale de la matriz, no se escribe a mano. La demo funciona después sin conexión.

### Canal de mensajes

El productor usa solo WhatsApp, por el entorno de pruebas de Twilio. El chat web simula el mismo canal y usa el mismo servicio: es el respaldo de la demo. El chofer usa la app web.

### Sin internet

Con el almacén en memoria, la demo local funciona sin conexión: datos, distancias y el extractor por reglas son locales. Sin clave del modelo o sin red, la extracción cae a reglas y la pantalla lo indica.

## 5. Orden de construcción

**Paso 0 (todos, 30 minutos):** esqueleto que corre y sirve la página, `.gitignore`, y contratos congelados (modelos y ejemplos de ficha y de plan en JSON).

| Bloque | Frente 1: viajes | Frente 2: mensajes y lenguaje | Frente 3: pantallas y entregables | Hito al cierre |
|---|---|---|---|---|
| 1 | Script de distancias y `datos/`; costo de un viaje solo con su prueba | Base, semilla y catálogos; recepción de mensajes con reglas mínimas | Chat web; panel vacío | Formato de ficha acordado; un commit por frente |
| 2 | Optimizador, reparto y pruebas de sus propiedades | Extractor por reglas completo; API de cargas | Bandeja de fichas editable; mapa con el corredor | Flujo de punta a punta con texto y reglas |
| 3 | API de planes y aprobación; horarios; comparación solo contra compartido | Extractor con IA; evaluación en un comando | Vista del plan; aprobar y aviso en el chat | Tabla IA contra reglas en el repositorio |
| 4 | Casos límite; heurística contra fuerza bruta | Asistente que conversa | Borradores de supuestos, costos y uso responsable | Demo completa que se puede ensayar |
| 5 | Ruta por carretera en el mapa | Inglés | README; primer ensayo cronometrado | Ensayo hecho; WhatsApp solo si todo lo anterior está |
| 6 | Solo arreglos | Solo arreglos | Segundo ensayo; video de respaldo | Nada nuevo; último push |

Cada bloque dura una hora y media. Con dos personas, las pantallas pasan al frente 1 y los documentos al frente 2. Con una, solo lo imprescindible.

**Reglas de corte**

- Fin del bloque 2 sin flujo de punta a punta: los tres frentes se detienen hasta lograrlo.
- Fin del bloque 3 sin tabla IA contra reglas: no se empieza el asistente hasta tenerla.
- Fin del bloque 4 sin asistente: queda la extracción con marcado de faltantes; se recortan WhatsApp y el modelo local.
- Fin del bloque 5 sin WhatsApp completo: fuera; se presenta el chat web.
- Ruta por carretera que no dibuja en 45 minutos: paradas numeradas unidas por rectas, con los km reales en tabla.

**Commits:** uno cada 30 a 40 minutos por frente, push al cierre de cada bloque, y la rama principal siempre debe arrancar.

## 6. Evidencia de la IA

- **Casos:** `app-next/evaluacion/casos_prueba.json`, 30 mensajes sintéticos con su ficha esperada. Categorías: completo 5, unidad local 5, incompleto 5, ambiguo 4, errores de tipeo 4, inglés 2, no es oferta 5. Partición: 10 para desarrollo y 20 para prueba.
- **Línea base sin IA:** normalización, diccionarios de productos, unidades, lugares y días, y una expresión regular. Hecha en serio, no débil a propósito.
- **Métricas:** aciertos por campo, ficha exacta por mensaje, tasa de invención (valor donde se esperaba vacío), falsos registros (mensajes que no eran oferta), latencia y costo por mensaje.
- **Tabla:** filas con las métricas; columnas Reglas, IA y, si se llega, IA local. Se reportan conteos (por ejemplo 17 de 20) y se aclara que 30 casos sintéticos no dan significancia estadística.
- **Asistente:** 10 a 12 diálogos guionados. Se mide si pregunta el dato correcto, que no registre nada sin confirmación y que los números coincidan con los del sistema.

**Unidades:** kilo y tonelada son exactos. Arroba (11,5 kg) y quintal (46 kg) son valores nominales por confirmar. Caja, bolsa, saco y similares dependen del producto: tabla configurable, y sin factor el asistente pide el peso aproximado.

## 7. Uso responsable

| Punto | Qué se implementa | Dónde se ve |
|---|---|---|
| Datos | Casos sintéticos marcados; cada parámetro con su fuente | Archivos de `datos/`, README, etiqueta "datos simulados" en pantalla |
| Privacidad | Alias por productor; sin teléfono ni nombre en lo que se envía al modelo | Adaptador de mensajes, mensaje de bienvenida |
| Sesgos y alucinaciones | Campos vacíos permitidos, evidencia literal, catálogos cerrados, tasa de invención publicada, reparto por fórmula fija | Tabla de métricas |
| Supervisión humana | El productor confirma su ficha y cada propuesta de chofer; el chofer decide qué cargas acepta | Chat del productor y app del chofer |

## 8. Supuestos de impacto

| Parámetro | Origen |
|---|---|
| Diésel a Bs 20,57 por litro | Dato de los organizadores (24/11/2026) |
| Distancia de cada punto al mercado | Motor de rutas sobre OpenStreetMap |
| Consumo y capacidad del camión | Ficha técnica; el tipo de camión es un supuesto |
| Ocupación antes de compartir | Supuesto: el reto solo dice "media carga". Se presenta con rango y sensibilidad |
| Ocupación después y km extra | Calculado por el optimizador |
| Productores, envíos por semana y kilos por envío | Supuesto del escenario |
| Regreso vacío y costos distintos del combustible | Excluidos, y se declara |

El ahorro se calcula como la suma de los viajes individuales menos la suma de los compartidos, en tres escenarios.

## 9. Costo de operación

`costo mensual = productores × llamadas al modelo por productor × (tokens de entrada × precio de entrada + tokens de salida × precio de salida) + mensajería + infraestructura`

La mensajería es el costo de las conversaciones de WhatsApp Business cuando ese sea el canal. Con el chat web de la demo es cero.

Los tokens reales se miden al correr los 30 casos. El modelo se elige con esa tabla: el más barato que mantenga los aciertos.

## 10. Demo y pitch

| Minuto | Qué se muestra |
|---|---|
| 0:00 a 0:40 | Problema: diésel +110 % en 66 días y viajes a media carga |
| 0:40 a 1:40 | En vivo: el productor publica su carga por WhatsApp; un mensaje incompleto y el asistente pregunta; "¿hay camiones con espacio?" |
| 1:40 a 2:40 | App del chofer: ofertas en su ruta, sugerencia que llena el camión, flete contra "por su cuenta"; acepta; el productor confirma con un sí |
| 2:40 a 3:30 | Tabla IA contra reglas; qué es IA, qué no y por qué |
| 3:30 a 4:30 | Supuestos de impacto, costo de operación, qué es real y qué simulado |
| 4:30 a 5:00 | Quién lo usa y quién lo mantiene |

La duración del pitch es un supuesto; confirmar con la organización.

## 11. Preguntas probables del jurado

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué la sugerencia de cargas no es IA? | Son números y restricciones: una mochila exacta da siempre el mismo resultado, se audita y no cuesta nada por uso. |
| ¿Cómo saben que la IA aporta? | Los mismos 30 mensajes contra reglas, con aciertos por campo en el repositorio. Decimos dónde las reglas empatan. |
| ¿Y si el modelo inventa? | Lo dudoso se marca y se vuelve a preguntar; el productor confirma; el flete sale del sistema, no del modelo. |
| ¿Qué es real y qué simulado? | Real: mensajes en vivo, localidades, distancias y diésel. Simulado: productores, choferes, camiones y cargas iniciales. |
| ¿Cómo se calcula el flete? | Es la parte del diésel del camión lleno, por kilo y por kilómetro. Se compara con lo que costaría mandar la carga por su cuenta. |
| ¿Lo validaron con productores o choferes? | No durante el evento. Por eso el impacto va con supuestos comprobables y el siguiente paso es un piloto en el corredor. |
| ¿Por qué lo adoptarían? | El productor sigue en WhatsApp; el chofer llena su camión antes de salir con un diésel que subió 110 %. |
| ¿Qué pasa si no hay suficientes ofertas o camiones? | Es un mercado de dos lados: la consulta de espacio y las ofertas publicadas lo hacen visible; el piloto mide si hay coincidencias. |

## 12. Riesgos

1. **La demo en vivo falla.** Chat web local como camino principal, extractor por reglas como respaldo, botón para reiniciar datos y video de respaldo.
2. **Hueco en el historial de commits.** Cadencia desde ya.
3. **Comparación tardía o con reglas débiles.** Mensajes en el bloque 1, reglas en el 2, evaluación en el 3.
4. **Impacto sin respaldo.** Toda cifra lleva fuente o la etiqueta "supuesto".
5. **Solo una persona entiende el código.** En el bloque 5, cada integrante explica el módulo de otro.
6. **Carpeta sincronizada en la nube.** La base de datos y el entorno virtual pueden bloquearse; ponerlos fuera de la carpeta o pausar la sincronización.

## 13. Decisiones tomadas

- **Equipo:** una sola persona. Los tres frentes se hacen en serie.
- **Cierre:** 15:30 del 29/11/2026.
- **Destino:** Nuevo Mercado Mayorista Abasto Sur, en el 8vo anillo entre la Doble Vía a La Guardia y la Av. Moscú. Es el mayorista de hortalizas y frutas de la ciudad y queda sobre la entrada natural desde los valles.
- **Localidades del corredor:** Comarapa, Mataral, Los Negros, Pampagrande, Mairana y Samaipata. El orden y los km salen del motor de rutas.
- **Modelo de lenguaje:** decidido; se documenta en el README.
- **Declaración que piden las reglas del evento:** va en el README.
- **Canal:** WhatsApp, por el entorno de pruebas de un proveedor de mensajería. El chat web usa el mismo servicio y queda como respaldo.
- **Modelo de negocio (29/11/2026):** bolsa de cargas sin coordinador. El productor usa WhatsApp; el chofer, la app web.
- **Stack (29/11/2026):** Next.js con TypeScript, shadcn/ui, Firestore y despliegue en Firebase App Hosting (proyecto `viajes-valles-scz`). Sin Cloud Functions.

## 14. Recorte para una persona hasta el cierre

Orden estricto; cada paso termina en algo que funciona y en un commit.

1. Esqueleto en Next.js, contratos compartidos, datos y almacén.
2. Dominio (costos, emparejamiento, viajes), extracción (reglas e IA), conversación y WhatsApp, Firestore y pantallas, en paralelo.
3. Integración: flujo completo de punta a punta y evaluación de los 30 casos.
4. Configuración de despliegue en Firebase App Hosting y README.

**Fuera por tiempo:** modelo local y el asistente conversacional completo. Del asistente queda lo mínimo: preguntar el dato que falta y confirmar antes de registrar.

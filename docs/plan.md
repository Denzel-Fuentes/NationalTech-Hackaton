# Plan de trabajo: viajes compartidos de los valles al mercado mayorista

## 1. Proyecto

**En una línea:** ayudamos al coordinador de un grupo de productores de los valles cruceños a decidir qué cargas van juntas en qué camión y cuánto paga cada uno, y lo comprobamos con 30 mensajes de prueba y la comparación de costo "cada uno por su cuenta" contra "compartido".

**Flujo de la demo**

1. Un productor manda un mensaje de texto o audio: producto, cantidad, lugar y día.
2. El sistema lo convierte en una ficha de carga y marca lo que no entendió.
3. El optimizador arma los viajes compartidos: qué cargas van en qué camión y en qué orden se recogen.
4. El coordinador ve el mapa, el costo en Bs, cuánto paga cada productor y la comparación contra ir solo. Aprueba.
5. Cada productor recibe su hora de recojo y su monto.

**Fuera de alcance, declarado:** marketplace abierto, varias rutas, pagos, cierres de camino y división de una carga entre camiones.

## 2. Qué usa IA y qué no

| Módulo | ¿IA? | Razón |
|---|---|---|
| Voz a texto | Sí | No hay alternativa por reglas. |
| Tipo de mensaje y extracción de la ficha | Sí, con línea base por reglas | Texto desordenado, errores de tipeo, unidades locales. |
| Asistente que conversa | Sí, con línea base de formulario fijo | Decide qué dato falta y entiende respuestas libres. |
| Validación y conversión a kilos | No | Determinista y auditable. |
| Optimizador de viajes | No | Combinatoria con restricciones: un algoritmo da siempre el mismo resultado y se puede auditar. |
| Costo, reparto y comparación | No | Aritmética exacta. |
| Aprobación | No, la hace una persona | Es la decisión crítica. |
| Avisos de hora y monto | No, son plantillas | Los números no pasan por el modelo. |

## 3. Alcance

| Nivel | Ítem | Criterio que protege |
|---|---|---|
| Imprescindible | Flujo en vivo por chat web: texto → ficha → viajes → mapa → aprobar → aviso | A demo (15), D pitch (5) |
| Imprescindible | Extracción con IA y por reglas sobre los mismos 30 mensajes, con tabla de resultados | B comparación (8) y evidencia (5); primer desempate |
| Imprescindible | Optimizador determinista, distancias reales, diésel a Bs 20,57, cuota por productor | A demo (15), C impacto (10) |
| Imprescindible | Campos no entendidos visibles y aprobación del coordinador | E (10) |
| Imprescindible | Commits continuos, repositorio ordenado, README y documentos | A repositorio (10), C (10), F (10) |
| Debería | Asistente que pregunta lo que falta, confirma y responde "¿cuánto me toca?" | B implementación (12) |
| Debería | Audio a texto | B implementación (12) |
| Debería | Ruta por carretera dibujada en el mapa | A demo, D pitch |
| Debería | Soporte en inglés | Bonus (+5) |
| Si sobra tiempo | WhatsApp real | A datos reales, F adopción |
| Si sobra tiempo | Modelo local para baja conectividad | Bonus (mismo tope de +5) |

## 4. Arquitectura

**Stack:** Python 3.12 con FastAPI, SQLite, y frontend en HTML y JavaScript sin paso de compilación, servido por el mismo backend, con Leaflet copiado al repositorio. Un solo proceso, sin dependencias de red para la demo.

**Estructura**

```
datos/        localidades, matriz de distancias, geometría del corredor, productos,
              parámetros (diésel, consumo), semilla. Cada archivo lleva fuente y fecha.
scripts/      obtener_distancias.py, reiniciar_demo.py
app/
  mensajes/     interfaz de canal, chat web, WhatsApp
  extraccion/   interfaz, reglas (sin IA), modelo de lenguaje, transcripción, normalización
  optimizador/  agrupar, compatibilidad, horarios
  costos/       modelo de costo, reparto
  rutas/        lectura de la matriz guardada
  api/          mensajes, cargas, planes, catálogos
web/          chat del productor, panel del coordinador, Leaflet
evaluacion/   casos_prueba.json, evaluar_extraccion.py, evaluar_optimizador.py, resultados/
tests/        optimizador, reparto, normalización, API
```

`optimizador/` y `costos/` son funciones puras, sin base de datos ni red, para probarlas solas.

**Ficha de carga:** `producto`, `cantidad_valor`, `cantidad_unidad`, `peso_kg` (lo calcula el código), `lugar_recojo` (catálogo del corredor), `fecha_recojo`, `hora_recojo` (opcional), `campos_faltantes`, `evidencia` (texto literal del mensaje por campo), `extractor`, `estado`. El productor se identifica por el remitente, nunca por el texto.

**Tablas:** `productores` (con alias, no nombres), `mensajes`, `cargas`, `camiones`, `planes` (guarda los parámetros usados, para auditar), `viajes`, `paradas`.

**Estados de una carga:** por confirmar → confirmada → asignada → notificada, o sin asignar con motivo.

### Optimizador

El corredor es prácticamente una sola carretera, así que el orden de recojo está forzado: del punto más lejano al más cercano. El problema se reduce a empaquetar cargas en camiones por día.

1. Ordenar las cargas del día por distancia al mercado, de mayor a menor.
2. Abrir un viaje con la carga más lejana sin asignar.
3. Llenarlo con las cargas compatibles que quepan.
4. Cambiar al camión más chico donde quepa el grupo.
5. Aceptar el viaje solo si cuesta menos que la suma de ir cada uno por su cuenta.
6. Repetir hasta agotar cargas o camiones.

Es una heurística. `evaluar_optimizador.py` la compara contra fuerza bruta en casos de hasta 10 cargas y reporta la diferencia.

**Casos límite:** carga mayor al camión más grande (queda sin asignar con motivo), días distintos (se resuelven por separado), productos incompatibles (tabla de pares prohibidos, por validar), flota insuficiente, y grupos donde compartir no conviene (quedan como viajes individuales).

### Costo, línea base y reparto

- **Viaje compartido:** `2 × km del recojo más lejano × consumo del camión × 20,57`.
- **Cada uno por su cuenta:** `2 × km propios × consumo del vehículo más chico donde cabe su carga × 20,57`.
- **Reparto:** cada productor paga en proporción a lo que le costaría ir solo: `monto = costo del viaje × solo_propio / suma de solos`.

Propiedades del reparto: los montos suman el costo del viaje, nadie paga más que yendo solo y todos los del camión ahorran el mismo porcentaje. Solo se cuenta diésel, lo que subestima el ahorro.

### Distancias reales

`scripts/obtener_distancias.py` se corre una vez con internet: geocodifica las localidades, pide la matriz y la geometría a un motor de rutas sobre OpenStreetMap y guarda todo en `datos/`. El orden de las localidades sale de la matriz, no se escribe a mano. La demo funciona después sin conexión.

### Canal de mensajes

Va detrás de una interfaz con dos adaptadores. El chat web se construye primero y es el camino principal de la demo. WhatsApp real va al final, con tope de 90 minutos; la opción más rápida es un entorno de pruebas de un proveedor de mensajería, que exige una URL pública.

### Sin internet

Base de datos, estáticos, mapa y distancias son locales. La extracción cae en cascada: modelo remoto → modelo local, si se llega → reglas. La pantalla muestra qué extractor está activo.

## 5. Orden de construcción

**Paso 0 (todos, 30 minutos):** esqueleto que corre y sirve la página, `.gitignore`, y contratos congelados (modelos y ejemplos de ficha y de plan en JSON).

| Bloque | Frente 1: viajes | Frente 2: mensajes y lenguaje | Frente 3: pantallas y entregables | Hito al cierre |
|---|---|---|---|---|
| 1 | Script de distancias y `datos/`; costo de un viaje solo con su prueba | Base, semilla y catálogos; recepción de mensajes con reglas mínimas | Chat web; panel vacío | Formato de ficha acordado; un commit por frente |
| 2 | Optimizador, reparto y pruebas de sus propiedades | Extractor por reglas completo; API de cargas | Bandeja de fichas editable; mapa con el corredor | Flujo de punta a punta con texto y reglas |
| 3 | API de planes y aprobación; horarios; comparación solo contra compartido | Extractor con IA; evaluación en un comando | Vista del plan; aprobar y aviso en el chat | Tabla IA contra reglas en el repositorio |
| 4 | Casos límite; heurística contra fuerza bruta | Asistente que conversa | Borradores de supuestos, costos y uso responsable | Demo completa que se puede ensayar |
| 5 | Ruta por carretera en el mapa | Audio; inglés | README; primer ensayo cronometrado | Ensayo hecho; WhatsApp solo si todo lo anterior está |
| 6 | Solo arreglos | Solo arreglos | Segundo ensayo; video de respaldo | Nada nuevo; último push |

Cada bloque dura una hora y media. Con dos personas, las pantallas pasan al frente 1 y los documentos al frente 2. Con una, solo lo imprescindible.

**Reglas de corte**

- Fin del bloque 2 sin flujo de punta a punta: los tres frentes se detienen hasta lograrlo y se recorta el audio.
- Fin del bloque 3 sin tabla IA contra reglas: no se empieza el asistente hasta tenerla.
- Fin del bloque 4 sin asistente: queda la extracción con marcado de faltantes; se recortan WhatsApp y el modelo local.
- Fin del bloque 5 sin WhatsApp completo: fuera; se presenta el chat web.
- Ruta por carretera que no dibuja en 45 minutos: paradas numeradas unidas por rectas, con los km reales en tabla.

**Commits:** uno cada 30 a 40 minutos por frente, push al cierre de cada bloque, y la rama principal siempre debe arrancar.

## 6. Evidencia de la IA

- **Casos:** `evaluacion/casos_prueba.json`, 30 mensajes sintéticos con su ficha esperada. Categorías: completo 5, unidad local 5, incompleto 5, ambiguo 4, tipeo o audio 4, inglés 2, no es oferta 5. Partición: 10 para desarrollo y 20 para prueba.
- **Línea base sin IA:** normalización, diccionarios de productos, unidades, lugares y días, y una expresión regular. Hecha en serio, no débil a propósito.
- **Métricas:** aciertos por campo, ficha exacta por mensaje, tasa de invención (valor donde se esperaba vacío), falsos registros (mensajes que no eran oferta), latencia y costo por mensaje.
- **Tabla:** filas con las métricas; columnas Reglas, IA y, si se llega, IA local. Se reportan conteos (por ejemplo 17 de 20) y se aclara que 30 casos sintéticos no dan significancia estadística.
- **Asistente:** 10 a 12 diálogos guionados. Se mide si pregunta el dato correcto, que no registre nada sin confirmación y que los números coincidan con los del sistema.

**Unidades:** kilo y tonelada son exactos. Arroba (11,5 kg) y quintal (46 kg) son valores nominales por confirmar. Caja, bolsa, saco y similares dependen del producto: tabla configurable, y sin factor el asistente pide el peso aproximado.

## 7. Uso responsable

| Punto | Qué se implementa | Dónde se ve |
|---|---|---|
| Datos | Casos sintéticos marcados; cada parámetro con su fuente | Archivos de `datos/`, README, etiqueta "datos simulados" en pantalla |
| Privacidad | Alias por productor; sin teléfono ni nombre en lo que se envía al modelo; el audio se borra tras transcribir | Adaptador de mensajes, mensaje de bienvenida |
| Sesgos y alucinaciones | Campos vacíos permitidos, evidencia literal, catálogos cerrados, tasa de invención publicada, reparto por fórmula fija | Tabla de métricas |
| Supervisión humana | El productor confirma su ficha; el coordinador aprueba y puede editar | Panel del coordinador |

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

`costo mensual = productores × llamadas al modelo por productor × (tokens de entrada × precio de entrada + tokens de salida × precio de salida) + voz + infraestructura`

Los tokens reales se miden al correr los 30 casos. El modelo se elige con esa tabla: el más barato que mantenga los aciertos.

## 10. Demo y pitch

| Minuto | Qué se muestra |
|---|---|
| 0:00 a 0:40 | Problema: diésel +110 % en 66 días y viajes a media carga |
| 0:40 a 1:40 | En vivo: un texto y un audio; aparece la ficha; un mensaje incompleto y el asistente pregunta |
| 1:40 a 2:40 | "Armar viajes": mapa, orden, Bs, solo contra compartido; aprobar; llega el aviso |
| 2:40 a 3:30 | Tabla IA contra reglas; qué es IA, qué no y por qué |
| 3:30 a 4:30 | Supuestos de impacto, costo de operación, qué es real y qué simulado |
| 4:30 a 5:00 | Quién lo usa y quién lo mantiene |

La duración del pitch es un supuesto; confirmar con la organización.

## 11. Preguntas probables del jurado

| Pregunta | Respuesta corta |
|---|---|
| ¿Por qué el optimizador no es IA? | Son números y restricciones: un algoritmo determinista da siempre el mismo resultado, se audita y no cuesta nada por uso. |
| ¿Cómo saben que la IA aporta? | Los mismos 30 mensajes contra reglas, con aciertos por campo en el repositorio. Decimos dónde las reglas empatan. |
| ¿Y si el modelo inventa? | Lo dudoso se marca y se vuelve a preguntar; el coordinador confirma; los montos salen del sistema, no del modelo. |
| ¿Qué es real y qué simulado? | Real: mensajes en vivo, localidades, distancias y diésel. Simulado: productores, camiones y, si aplica, el canal. |
| ¿Cómo reparten el costo? | En proporción a lo que cada uno pagaría yendo solo. Nadie paga más que por su cuenta. |
| ¿Lo validaron con productores? | No durante el evento. Por eso el impacto va con supuestos comprobables y el siguiente paso es un piloto con una asociación. |
| ¿Por qué lo adoptarían? | El grupo y el coordinador ya existen; reemplaza cuaderno y llamadas, y el productor sigue mandando mensajes. |
| ¿Y los derrumbes o los productos que no se mezclan? | Fuera de esta versión, declarado. El coordinador puede rearmar el plan. |

## 12. Riesgos

1. **La demo en vivo falla.** Chat web local como camino principal, extractor por reglas como respaldo, botón para reiniciar datos y video de respaldo.
2. **Hueco en el historial de commits.** Cadencia desde ya.
3. **Comparación tardía o con reglas débiles.** Mensajes en el bloque 1, reglas en el 2, evaluación en el 3.
4. **Impacto sin respaldo.** Toda cifra lleva fuente o la etiqueta "supuesto".
5. **Solo una persona entiende el código.** En el bloque 5, cada integrante explica el módulo de otro.
6. **Carpeta sincronizada en la nube.** La base de datos y el entorno virtual pueden bloquearse; ponerlos fuera de la carpeta o pausar la sincronización.
7. **Micrófono en el navegador.** Solo funciona en `localhost` o con HTTPS; agregar un botón para subir un archivo de audio.

## 13. Decisiones tomadas

- **Equipo:** una sola persona. Los tres frentes se hacen en serie.
- **Cierre:** 15:30 del 29/11/2026.
- **Destino:** Nuevo Mercado Mayorista Abasto Sur, en el 8vo anillo entre la Doble Vía a La Guardia y la Av. Moscú. Es el mayorista de hortalizas y frutas de la ciudad y queda sobre la entrada natural desde los valles.
- **Localidades del corredor:** Comarapa, Mataral, Los Negros, Pampagrande, Mairana y Samaipata. El orden y los km salen del motor de rutas.
- **Modelo de lenguaje:** decidido; se documenta en el README.
- **Declaración que piden las reglas del evento:** va en el README.

## 14. Recorte para una persona hasta el cierre

Orden estricto; cada paso termina en algo que funciona y en un commit.

1. Esqueleto, datos y distancias reales.
2. Optimizador, costos y reparto, con sus pruebas.
3. API, base de datos y extractor por reglas.
4. Chat web y panel del coordinador: flujo completo de punta a punta.
5. Extracción con el modelo de lenguaje y evaluación de los 30 casos.
6. README: declaración, supuestos de impacto, costos, uso responsable y qué es simulado.

**Fuera por tiempo:** WhatsApp real, audio, modelo local y el asistente conversacional completo. Del asistente queda lo mínimo: preguntar el dato que falta y confirmar antes de registrar.

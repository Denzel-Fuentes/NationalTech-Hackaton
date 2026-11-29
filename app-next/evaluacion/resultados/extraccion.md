# Evaluación de la extracción (2026-11-29)

Casos sintéticos escritos para esta evaluación: 10 de desarrollo y 20 de prueba. Con tan pocos casos, las diferencias pequeñas no son concluyentes. No se evaluó el sistema con IA porque no hay ANTHROPIC_API_KEY configurada.

## Prueba (20 casos)

| Métrica | Reglas (sin IA) |
|---|---:|
| Mensaje entendido por completo | 12/20 |
| Tipo de mensaje | 16/20 |
| Producto | 15/20 |
| Cantidad | 17/20 |
| Unidad | 18/20 |
| Lugar de recojo | 17/20 |
| Fecha de recojo | 14/20 |
| Hora de recojo | 20/20 |
| Datos inventados (valor donde debía quedar vacío) | 2/28 |
| Mensajes que no eran oferta y se registraron | 0/3 |
| Segundos por mensaje | 0.0 |
| Costo por mensaje (USD) | 0 |

## Desarrollo (10 casos)

| Métrica | Reglas (sin IA) |
|---|---:|
| Mensaje entendido por completo | 8/10 |
| Tipo de mensaje | 8/10 |
| Producto | 8/10 |
| Cantidad | 8/10 |
| Unidad | 8/10 |
| Lugar de recojo | 8/10 |
| Fecha de recojo | 8/10 |
| Hora de recojo | 9/10 |
| Datos inventados (valor donde debía quedar vacío) | 0/10 |
| Mensajes que no eran oferta y se registraron | 0/2 |
| Segundos por mensaje | 0.0 |
| Costo por mensaje (USD) | 0 |

## Mensajes entendidos por completo, por categoría (30 casos)

| Categoría | Reglas (sin IA) |
|---|---:|
| ambiguo | 1/4 |
| completo | 5/5 |
| incompleto | 3/5 |
| ingles | 0/2 |
| no_oferta | 5/5 |
| tipeo_o_audio | 1/4 |
| unidad_local | 5/5 |

## Casos fallados

- **Reglas (sin IA):** C14 (tipo_mensaje/fecha_recojo), C15 (producto), C17 (tipo_mensaje/producto/fecha_recojo), C18 (cantidad_valor), C19 (fecha_recojo), C20 (tipo_mensaje/producto/cantidad_valor/cantidad_unidad/lugar_recojo/fecha_recojo), C21 (tipo_mensaje/producto/cantidad_valor/cantidad_unidad/lugar_recojo/fecha_recojo), C22 (producto/cantidad_valor/cantidad_unidad/lugar_recojo/fecha_recojo), C24 (tipo_mensaje/producto/cantidad_valor/cantidad_unidad/lugar_recojo/fecha_recojo/hora_recojo), C25 (tipo_mensaje/producto/lugar_recojo/fecha_recojo)

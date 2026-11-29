// Panel del coordinador: revisa cargas, arma el plan y lo aprueba.

const COLORES = ["#1f7a4d", "#1d5fa8", "#b7791f", "#8e3b8e", "#b3261e", "#0e7c86"];
const ESTADOS = {
  incompleta: ["Faltan datos", "espera"], por_confirmar: ["Espera el sí del productor", "espera"],
  confirmada: ["Confirmada", "ok"], notificada: ["Avisada", "ok"],
  por_cancelar: ["Cancelación pendiente", "espera"], cancelada: ["Cancelada", "gris"],
};

const campoFecha = document.getElementById("fecha");
let catalogos = null;
let corredor = null;
let planActual = null;
let firmaCargas = "";

async function cargarCargas() {
  const cargas = await api(`/api/cargas?fecha=${campoFecha.value}`);
  const firma = JSON.stringify(cargas);
  if (firma === firmaCargas) return;       // no redibuja si nada cambió (no pisa lo que se está editando)
  firmaCargas = firma;
  const filas = cargas.map((c) => {
    const [texto, clase] = ESTADOS[c.estado] || [c.estado, "gris"];
    const cantidad = c.cantidad_valor != null ? `${numero(c.cantidad_valor)} ${c.cantidad_unidad || ""}` : "—";
    const origen = c.simulada ? '<span class="etiqueta gris">simulada</span>'
      : `<span class="etiqueta">${NOMBRE_EXTRACTOR[c.extractor] || c.extractor}</span>`;
    const editable = !["cancelada", "notificada"].includes(c.estado);
    const acciones = [];
    if (["incompleta", "por_confirmar"].includes(c.estado)) acciones.push(`<button class="chico" data-accion="confirmada" data-id="${c.id}">Confirmar</button>`);
    if (editable) acciones.push(`<button class="chico peligro" data-accion="cancelada" data-id="${c.id}">Cancelar</button>`);
    return `<tr>
      <td>${escapar(c.productor_alias)}</td>
      <td>${escapar(c.producto || "—")}</td>
      <td class="num">${cantidad}</td>
      <td class="num">${editable ? `<input class="kg" type="number" min="1" data-id="${c.id}" value="${c.peso_kg ?? ""}">` : numero(c.peso_kg)}${c.peso_estimado ? " *" : ""}</td>
      <td>${escapar(c.lugar_nombre || "—")}</td>
      <td><span class="etiqueta ${clase}">${texto}</span>${c.faltantes.length ? `<div class="nota">Falta: ${c.faltantes.join(", ")}</div>` : ""}</td>
      <td>${origen}</td>
      <td>${acciones.join(" ")}</td>
    </tr>`;
  }).join("");
  document.getElementById("cargas").innerHTML = cargas.length
    ? `<table><thead><tr><th>Productor</th><th>Producto</th><th class="num">Cantidad</th><th class="num">Kilos</th><th>Recojo</th><th>Estado</th><th>Origen</th><th></th></tr></thead><tbody>${filas}</tbody></table>
       <p class="nota">* Kilos estimados con un factor de referencia por unidad.</p>`
    : '<p class="vacio">No hay cargas para este día.</p>';
}

async function cambiarCarga(id, cambios) {
  try {
    await api(`/api/cargas/${id}`, { method: "PATCH", body: cambios });
  } catch (error) {
    alert(error.message);
  }
  firmaCargas = "";
  cargarCargas();
}

function proyectar(puntos) {
  // Proyección simple de longitud y latitud al lienzo de 1000 x 330.
  const lons = puntos.map((p) => p[0]), lats = puntos.map((p) => p[1]);
  const [minLon, maxLon, minLat, maxLat] = [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
  const escala = Math.min(880 / (maxLon - minLon), 230 / (maxLat - minLat));
  const margenX = (1000 - (maxLon - minLon) * escala) / 2, margenY = (330 - (maxLat - minLat) * escala) / 2;
  return (lon, lat) => [margenX + (lon - minLon) * escala, margenY + (maxLat - lat) * escala];
}

function dibujarMapa(plan) {
  const ruta = corredor.geometry.coordinates;
  const mercado = catalogos.mercado;
  const a = proyectar([...ruta, ...catalogos.localidades.map((l) => [l.lon, l.lat]), [mercado.lon, mercado.lat]]);
  const linea = ruta.map(([lon, lat]) => a(lon, lat).join(",")).join(" ");
  // Qué viajes paran en cada localidad y con qué número de orden.
  const paradas = {};
  plan.viajes.forEach((viaje, i) => viaje.localidades.forEach((id, orden) => {
    (paradas[id] = paradas[id] || []).push({ color: COLORES[i % COLORES.length], orden: orden + 1 });
  }));
  let dibujo = `<polyline points="${linea}" fill="none" stroke="#9aa8a0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  catalogos.localidades.forEach((loc, indice) => {
    const [x, y] = a(loc.lon, loc.lat);
    const arriba = indice % 2 === 0;
    const marcas = paradas[loc.id] || [];
    if (!marcas.length) dibujo += `<circle cx="${x}" cy="${y}" r="6" fill="#fff" stroke="#9aa8a0" stroke-width="3"/>`;
    marcas.forEach((m, k) => {
      const cx = x + k * 26 - (marcas.length - 1) * 13;
      dibujo += `<circle cx="${cx}" cy="${y}" r="13" fill="${m.color}" stroke="#fff" stroke-width="2"/>
        <text x="${cx}" y="${y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="#fff">${m.orden}</text>`;
    });
    dibujo += `<text x="${x}" y="${arriba ? y - 22 : y + 36}" text-anchor="middle" font-size="14" fill="#1f2a24">${loc.nombre}</text>
      <text x="${x}" y="${arriba ? y - 38 : y + 52}" text-anchor="middle" font-size="11" fill="#5f6f66">${numero(loc.km_mercado, 0)} km</text>`;
  });
  const [mx, my] = a(mercado.lon, mercado.lat);
  dibujo += `<rect x="${mx - 11}" y="${my - 11}" width="22" height="22" rx="4" fill="#1f2a24"/>
    <text x="${mx}" y="${my - 20}" text-anchor="end" font-size="14" font-weight="700" fill="#1f2a24">Mercado mayorista</text>`;
  document.getElementById("mapa").innerHTML = dibujo;
  document.getElementById("pie-mapa").textContent =
    "Trazo y kilómetros reales por carretera (OpenStreetMap). Cada color es un viaje y el número es el orden de recojo.";
}

function dibujarPlan(plan) {
  planActual = plan;
  const t = plan.totales;
  document.getElementById("seccion-plan").hidden = false;
  const aprobado = plan.estado === "aprobado";
  const etiqueta = document.getElementById("estado-plan");
  etiqueta.textContent = aprobado ? "Aprobado y avisado" : "Propuesto: falta tu aprobación";
  etiqueta.className = "etiqueta " + (aprobado ? "ok" : "espera");
  document.getElementById("aprobar").disabled = aprobado || !plan.viajes.length;

  document.getElementById("cifras").innerHTML = `
    <div class="cifra"><div class="nombre">Cada uno por su cuenta</div><div class="valor">${bolivianos(t.costo_solo_bs)}</div><div class="nota">${t.viajes_solo} viajes · ${numero(t.km_solo)} km · ${numero(t.litros_solo)} L</div></div>
    <div class="cifra"><div class="nombre">Compartido</div><div class="valor">${bolivianos(t.costo_compartido_bs)}</div><div class="nota">${t.viajes_compartido} viajes · ${numero(t.km_compartido)} km · ${numero(t.litros_compartido)} L</div></div>
    <div class="cifra destacada"><div class="nombre">Ahorro en diésel</div><div class="valor">${bolivianos(t.ahorro_bs)}</div><div class="nota">${numero(t.ahorro_pct, 1)} % menos · ${numero(t.litros_solo - t.litros_compartido)} L que no se queman</div></div>
    <div class="cifra"><div class="nombre">Carga del día</div><div class="valor">${numero(t.kg)} kg</div><div class="nota">${t.cargas} cargas de productores</div></div>`;

  dibujarMapa(plan);

  document.getElementById("viajes").innerHTML = plan.viajes.map((v, i) => `
    <div class="viaje" style="border-left-color:${COLORES[i % COLORES.length]}">
      <div class="fila">
        <strong>Viaje ${v.numero} · ${escapar(v.camion.alias)}</strong>
        <span class="etiqueta ${v.compartido ? "ok" : "gris"}">${v.compartido ? "Compartido" : "Individual: compartir no convenía"}</span>
        <span class="nota">Ocupación ${numero(v.ocupacion_pct, 1)} % (${numero(v.peso_kg)} de ${numero(v.camion.capacidad_kg)} kg) · ${numero(v.km_total)} km ida y vuelta · ${numero(v.litros, 1)} L · <strong>${bolivianos(v.costo_bs)}</strong></span>
      </div>
      <div class="nota">Sale ${v.hora_salida} · llega al mercado ${v.hora_llegada}${v.llega_dia_siguiente ? " del día siguiente" : ""}</div>
      <table><thead><tr><th>Orden</th><th>Hora</th><th>Recojo</th><th>Productor</th><th>Producto</th><th class="num">Kilos</th></tr></thead><tbody>
      ${v.paradas.map((p) => `<tr><td>${p.orden}</td><td>${p.hora_recojo}</td><td>${escapar(p.localidad_nombre)}</td><td>${escapar(p.productor_alias)}</td><td>${escapar(p.producto)}</td><td class="num">${numero(p.peso_kg)}</td></tr>`).join("")}
      </tbody></table>
    </div>`).join("") || '<p class="vacio">No hay cargas confirmadas para este día.</p>';

  const paradas = plan.viajes.flatMap((v) => v.paradas.map((p) => ({ ...p, viaje: v.numero })));
  document.getElementById("reparto").innerHTML = `<table><thead><tr><th>Productor</th><th>Viaje</th><th class="num">Por su cuenta</th><th class="num">Compartido</th><th class="num">Ahorra</th></tr></thead><tbody>
    ${paradas.map((p) => `<tr><td>${escapar(p.productor_alias)} (${escapar(p.localidad_nombre)})</td><td>${p.viaje}</td><td class="num">${bolivianos(p.costo_solo_bs)}</td><td class="num"><strong>${bolivianos(p.monto_bs)}</strong></td><td class="num">${bolivianos(p.ahorro_bs)}</td></tr>`).join("")}
    </tbody></table>
    ${plan.sin_asignar.length ? `<p class="nota">Sin asignar: ${plan.sin_asignar.map((s) => `${escapar(s.productor_alias)} (${escapar(s.motivo)})`).join("; ")}</p>` : ""}
    <p class="nota">Regla de reparto: cada productor paga en proporción a lo que le costaría ir solo. Nadie paga más que por su cuenta.</p>`;

  const s = plan.supuestos;
  document.getElementById("supuestos").innerHTML = `
    <li><strong>Diésel (dato):</strong> Bs ${s.diesel.valor} por litro. ${escapar(s.diesel.fuente)}</li>
    <li><strong>Distancias (dato):</strong> ${escapar(s.distancias.rutas)}; ${escapar(s.distancias.geocodificacion)}. Consultado el ${s.distancias.fecha_consulta}.</li>
    <li><strong>Camiones (supuesto):</strong> ${escapar(s.camiones.nota)}</li>
    <li><strong>Línea base (supuesto):</strong> ${escapar(s.linea_base)}</li>
    <li><strong>Costo (supuesto):</strong> ${escapar(s.costo)}</li>
    <li><strong>Horarios (supuesto):</strong> salida a las ${s.horarios.hora_salida}, ${s.horarios.minutos_carga_por_parada} minutos de carga por parada y tiempos de carretera multiplicados por ${s.horarios.factor_tiempo_camion}.</li>`;
}

async function cargarEvaluacion() {
  const datos = await api("/api/evaluacion");
  if (!datos) return;
  document.getElementById("seccion-evaluacion").hidden = false;
  const columnas = Object.keys(datos.sistemas);
  const filas = datos.metricas.map((m) => `<tr><td>${escapar(m.nombre)}</td>${columnas.map((c) => `<td class="num">${escapar(datos.sistemas[c].test[m.clave] ?? "—")}</td>`).join("")}</tr>`).join("");
  document.getElementById("evaluacion").innerHTML = `
    <table><thead><tr><th>Métrica (20 casos de prueba)</th>${columnas.map((c) => `<th class="num">${escapar(datos.sistemas[c].nombre)}</th>`).join("")}</tr></thead><tbody>${filas}</tbody></table>
    <p class="nota">${escapar(datos.nota)}</p>`;
}

async function iniciar() {
  let salud;
  [catalogos, corredor, salud] = await Promise.all([api("/api/catalogos"), api("/api/corredor"), api("/api/salud")]);
  document.getElementById("extractor").textContent = "Mensajes entendidos con: " + NOMBRE_EXTRACTOR[salud.extractor];
  campoFecha.value = catalogos.manana;

  document.getElementById("cargas").addEventListener("click", (e) => {
    const boton = e.target.closest("button[data-accion]");
    if (boton) cambiarCarga(boton.dataset.id, { estado: boton.dataset.accion });
  });
  document.getElementById("cargas").addEventListener("change", (e) => {
    if (e.target.matches("input.kg") && e.target.value) cambiarCarga(e.target.dataset.id, { peso_kg: Number(e.target.value) });
  });
  campoFecha.addEventListener("change", async () => {
    firmaCargas = "";
    await cargarCargas();
    const plan = await api(`/api/planes/ultimo?fecha=${campoFecha.value}`);
    if (plan) dibujarPlan(plan); else document.getElementById("seccion-plan").hidden = true;
  });
  document.getElementById("armar").addEventListener("click", async () => {
    dibujarPlan(await api("/api/planes", { method: "POST", body: { fecha: campoFecha.value } }));
    document.getElementById("seccion-plan").scrollIntoView({ behavior: "smooth" });
  });
  document.getElementById("aprobar").addEventListener("click", async () => {
    dibujarPlan(await api(`/api/planes/${planActual.id}/aprobar`, { method: "POST" }));
    firmaCargas = "";
    cargarCargas();
  });
  document.getElementById("reiniciar").addEventListener("click", async () => {
    if (!confirm("Se borran los mensajes y planes y se vuelve a los datos simulados de partida.")) return;
    await api("/api/demo/reiniciar", { method: "POST" });
    document.getElementById("seccion-plan").hidden = true;
    firmaCargas = "";
    cargarCargas();
  });

  await cargarCargas();
  const plan = await api(`/api/planes/ultimo?fecha=${campoFecha.value}`);
  if (plan) dibujarPlan(plan);
  cargarEvaluacion();
  setInterval(cargarCargas, 3000);   // las cargas nuevas aparecen sin recargar la página
}

iniciar();

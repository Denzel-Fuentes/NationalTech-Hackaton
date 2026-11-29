// Chat web: canal simulado por el que escribe el productor.

const EJEMPLOS = [
  "Para mañana tengo 40 cajas de tomate en Mairana",
  "tengo 20 qq de papa",
  "sí",
  "¿cuánto me toca pagar?",
  "tomorrow I have 30 boxes of peaches in Samaipata",
];

const selector = document.getElementById("productor");
const hilo = document.getElementById("hilo");
const campo = document.getElementById("texto");
let cantidadMostrada = -1;

async function cargarHilo() {
  const mensajes = await api(`/api/mensajes?productor_id=${selector.value}`);
  if (mensajes.length === cantidadMostrada) return;
  cantidadMostrada = mensajes.length;
  hilo.innerHTML = mensajes.map((m) => {
    let pie = "";
    if (m.direccion === "entrante" && m.extractor) pie = `<small>Entendido con ${NOMBRE_EXTRACTOR[m.extractor]}</small>`;
    if (m.aviso) pie += `<small>${escapar(m.aviso)}</small>`;
    return `<div class="burbuja ${m.direccion}">${escapar(m.texto)}${pie}</div>`;
  }).join("") || '<div class="vacio">Todavía no hay mensajes.</div>';
  hilo.scrollTop = hilo.scrollHeight;
}

async function enviar(texto) {
  if (!texto.trim()) return;
  campo.value = "";
  campo.disabled = true;
  try {
    await api("/api/mensajes", { method: "POST", body: { productor_id: selector.value, texto } });
  } catch (error) {
    alert(error.message);
  }
  campo.disabled = false;
  campo.focus();
  cargarHilo();
}

async function iniciar() {
  const [catalogos, salud] = await Promise.all([api("/api/catalogos"), api("/api/salud")]);
  const nombres = Object.fromEntries(catalogos.localidades.map((l) => [l.id, l.nombre]));
  selector.innerHTML = catalogos.productores
    .map((p) => `<option value="${p.id}">${escapar(p.alias)}${nombres[p.localidad] ? ` (${nombres[p.localidad]})` : ""}</option>`).join("");
  selector.value = "p07";
  document.getElementById("extractor").textContent = "Entiende con: " + NOMBRE_EXTRACTOR[salud.extractor];
  document.getElementById("ejemplos").innerHTML = EJEMPLOS
    .map((e) => `<button type="button">${escapar(e)}</button>`).join("");
  document.querySelectorAll("#ejemplos button").forEach((b) => b.addEventListener("click", () => enviar(b.textContent)));
  selector.addEventListener("change", () => { cantidadMostrada = -1; cargarHilo(); });
  document.getElementById("formulario").addEventListener("submit", (e) => { e.preventDefault(); enviar(campo.value); });
  cargarHilo();
  setInterval(cargarHilo, 3000);   // para ver llegar el aviso cuando el coordinador aprueba
  setInterval(agregarProductoresNuevos, 5000);   // los que escriben por WhatsApp aparecen solos
}

async function agregarProductoresNuevos() {
  const { productores } = await api("/api/catalogos");
  const conocidos = new Set(Array.from(selector.options).map((o) => o.value));
  productores.filter((p) => !conocidos.has(p.id)).forEach((p) => selector.add(new Option(p.alias, p.id)));
}

iniciar();

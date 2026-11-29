// Utilidades compartidas por las dos pantallas.

async function api(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    headers: { "Content-Type": "application/json" },
    ...opciones,
    body: opciones.body ? JSON.stringify(opciones.body) : undefined,
  });
  if (!respuesta.ok) {
    const detalle = await respuesta.json().catch(() => ({}));
    throw new Error(detalle.detail || `Error ${respuesta.status}`);
  }
  return respuesta.json();
}

function bolivianos(monto) {
  return "Bs " + Number(monto).toLocaleString("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function numero(valor, decimales = 0) {
  return Number(valor).toLocaleString("es-BO", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}

function escapar(texto) {
  return String(texto ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

const NOMBRE_EXTRACTOR = { ia: "modelo de lenguaje", reglas: "reglas", manual: "manual" };

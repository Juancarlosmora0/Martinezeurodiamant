// Protección de la cuota. Dos techos distintos, porque protegen cosas distintas:
//
//   1. Por IP: evita que una sola persona (o un script) encadene peticiones.
//   2. Global de llamadas al modelo: protege las 10.000 neuronas diarias del
//      plan gratuito. Si se agotan, Cloudflare devuelve 429 y el asistente se
//      queda mudo para TODO el mundo hasta las 00:00 UTC.
//
// AVISO HONESTO SOBRE EL ALCANCE: esto vive en la memoria del isolate, no en
// una base de datos. Cloudflare puede levantar varios isolates a la vez y cada
// uno lleva su propia cuenta, así que los topes reales son algo más altos que
// los configurados y se reinician cuando un isolate se recicla. Es suficiente
// para frenar el abuso casual sin pagar nada, y no pretende ser más que eso.
// El tope duro de verdad llega en el sprint 05 con D1.

export const TOPES = {
  porIpPorMinuto: 10,
  porIpPorHora: 40,
  // ~184 neuronas por turno medido en las pruebas. 2.000 llamadas serían unas
  // 368.000 neuronas: muy por encima de las 10.000 diarias. El techo real lo
  // marca Cloudflare, pero este corta antes de dejar el día entero sin servicio
  // por culpa de un bucle.
  modeloPorDia: 45
};

const VENTANA_MINUTO = 60_000;
const VENTANA_HORA = 3_600_000;

// clave -> array de marcas de tiempo
const visitas = new Map();
let diaActual = null;
let llamadasModeloHoy = 0;

// Día natural en UTC, que es cuando Cloudflare reinicia la cuota de neuronas.
function diaUtc(ahora) {
  return new Date(ahora).toISOString().slice(0, 10);
}

function podar(ahora) {
  // Se limpia de vez en cuando para que el Map no crezca sin fin.
  if (visitas.size < 500) return;
  for (const [clave, marcas] of visitas) {
    const vivas = marcas.filter(t => ahora - t < VENTANA_HORA);
    if (vivas.length === 0) visitas.delete(clave);
    else visitas.set(clave, vivas);
  }
}

/**
 * ¿Puede pasar esta petición? No cuenta llamadas al modelo: eso es aparte,
 * porque la capa 1 responde sin gastar ni una neurona.
 */
export function permitirPeticion(ip, ahora = Date.now()) {
  const clave = ip || 'sin-ip';
  podar(ahora);

  const marcas = (visitas.get(clave) || []).filter(t => ahora - t < VENTANA_HORA);
  const enElMinuto = marcas.filter(t => ahora - t < VENTANA_MINUTO).length;

  if (enElMinuto >= TOPES.porIpPorMinuto) {
    return { ok: false, motivo: 'minuto', esperaSegundos: 60 };
  }
  if (marcas.length >= TOPES.porIpPorHora) {
    return { ok: false, motivo: 'hora', esperaSegundos: 600 };
  }

  marcas.push(ahora);
  visitas.set(clave, marcas);
  return { ok: true };
}

/**
 * Se llama JUSTO ANTES de preguntarle al modelo, nunca antes de la capa 1.
 */
export function permitirLlamadaAlModelo(ahora = Date.now()) {
  const hoy = diaUtc(ahora);
  if (hoy !== diaActual) {
    diaActual = hoy;
    llamadasModeloHoy = 0;
  }
  if (llamadasModeloHoy >= TOPES.modeloPorDia) {
    return { ok: false, motivo: 'techo_diario' };
  }
  llamadasModeloHoy += 1;
  return { ok: true, usadas: llamadasModeloHoy };
}

// Solo para las pruebas: deja los contadores a cero.
export function reiniciarLimites() {
  visitas.clear();
  diaActual = null;
  llamadasModeloHoy = 0;
}

export function estadoLimites() {
  return { llamadasModeloHoy, ipsVistas: visitas.size };
}

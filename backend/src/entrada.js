// Validación y saneado de lo que llega del cliente. Nada de esto confía en el
// navegador: el historial lo manda el frontend y podría venir manipulado.
export const LIMITES = {
  mensaje: 500,
  historial: 10,         // 5 intercambios: una venta consultiva no cabe en 3
  textoHistorial: 500,
  turnosMaximos: 30
};

const limpiar = (s) =>
  String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();

export function validarPeticion(cuerpo) {
  if (!cuerpo || typeof cuerpo !== 'object') {
    return { ok: false, error: 'Cuerpo de la petición no válido.' };
  }

  const mensaje = limpiar(cuerpo.mensaje ?? '');
  if (!mensaje) return { ok: false, error: 'Falta el mensaje.' };
  if (mensaje.length > LIMITES.mensaje) {
    return { ok: false, error: `El mensaje supera los ${LIMITES.mensaje} caracteres.` };
  }

  // El historial solo admite dos roles. Cualquier otro (system, developer,
  // tool...) se descarta: es el vector de inyección más obvio.
  const bruto = Array.isArray(cuerpo.historial) ? cuerpo.historial : [];
  const historial = [];
  for (const m of bruto.slice(-LIMITES.historial)) {
    if (!m || typeof m !== 'object') continue;
    if (m.rol !== 'cliente' && m.rol !== 'asistente') continue;
    const texto = limpiar(m.texto ?? '').slice(0, LIMITES.textoHistorial);
    if (texto) historial.push({ rol: m.rol, texto });
  }

  const turno = Number.isInteger(cuerpo.turno) ? cuerpo.turno : historial.length + 1;
  if (turno > LIMITES.turnosMaximos) {
    return { ok: false, error: 'Conversación demasiado larga.' };
  }

  const conversacion = typeof cuerpo.conversacion === 'string'
    ? cuerpo.conversacion.replace(/[^A-Za-z0-9-]/g, '').slice(0, 40)
    : '';

  // El widget del sprint 04 enseñará una bienvenida fija. Cuando lo haga,
  // mandará presentado:true y el asistente no se vuelve a presentar.
  const presentado = cuerpo.presentado === true;

  return { ok: true, mensaje, historial, turno, conversacion, presentado };
}

// Quita acentos, puntuación y dobles espacios. Para comparar, no para mostrar.
export function normalizar(texto) {
  return texto
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}\s?]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

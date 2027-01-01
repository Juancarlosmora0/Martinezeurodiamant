// CAPA 1 — Respuestas deterministas. Cero neuronas, cero riesgo de invención.
import { normalizar } from './entrada.js';
import { respuestasFijas } from './conocimiento.js';
import { estadoBreve, horarioDeFecha, tramosEnTexto } from './horario.js';
import { detectarFecha, describirFecha } from './fechas.js';
import { textoContactoAhora } from './triaje.js';
import { validar } from './capa4.js';

// Palabras que indican que se pregunta por el horario de apertura.
const PREGUNTA_HORARIO = [
  'abris', 'abren', 'abre', 'abierto', 'abierta', 'abiertos',
  'cerrais', 'cierran', 'cierra', 'cerrado', 'cerrada', 'cerrados',
  'horario', 'que hora', 'a que hora', 'teneis abierto'
];

// Señales de que la pregunta lleva más de una cosa dentro. Si aparecen, no se
// resuelve con una respuesta fija aunque coincida una palabra clave: sería
// contestar a la mitad e ignorar el resto.
const CONECTORES = [
  ' y tambien', ' y ademas', ' ademas ', ' otra cosa', ' por cierto',
  ' aparte de eso', ' y otra', ' y de paso', ' aprovecho'
];

const MAX_PALABRAS = 14;

/**
 * Si el cliente nombra un día en el que la tienda está CERRADA, eso hay que
 * decírselo aunque la pregunta no fuera de horario.
 *
 * El caso que lo motiva: "es para el 6 de enero, ¿me llega a tiempo?". La
 * capa 4 bloqueó la respuesta del modelo (intentaba aceptar la fecha) y salió
 * la respuesta de seguridad, que no decía nada del 6 de enero. El 6 es Reyes
 * y la tienda está cerrada: esa persona se planta en la puerta.
 *
 * Solo avisa de CIERRES. Soltar el horario de apertura en medio de una
 * respuesta sobre otra cosa sería ruido.
 */
export function avisoDeCierre(mensaje, estado) {
  if (!estado.conocido) return null;
  const ref = detectarFecha(normalizar(mensaje), estado.ahora.fecha);
  if (!ref || ref.fecha === estado.ahora.fecha) return null;

  const h = horarioDeFecha(ref.fecha);
  if (!h.conocido || h.abierto) return null;

  const cuando = describirFecha(ref.fecha);
  const mayus = `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)}`;
  if (h.cierre === 'festivo') return `Ojo, que ${cuando} es festivo y la tienda está cerrada.`;
  if (h.cierre === 'vacaciones') return `Ojo, que ${cuando} estamos cerrados por vacaciones.`;
  return `${mayus} es ${h.nombreDia} y los ${h.nombreDia}s cerramos.`;
}

/**
 * "¿A qué hora abrís el día 2 de enero?" -> respuesta exacta para ese día.
 * Devuelve null si la pregunta no va de horario o no nombra ningún día.
 */
export function resolverHorarioDeFecha(textoNormalizado, estado) {
  if (!estado.conocido) return null;
  if (!PREGUNTA_HORARIO.some(p => textoNormalizado.includes(p))) return null;

  const ref = detectarFecha(textoNormalizado, estado.ahora.fecha);
  if (!ref) return null;

  // "hoy" ya lo cubre la respuesta fija de siempre, que además dice la hora.
  if (ref.fecha === estado.ahora.fecha) return null;

  const h = horarioDeFecha(ref.fecha);

  // Fuera de los años verificados no se inventa nada.
  if (!h.conocido) {
    return {
      respuesta: 'Esa fecha todavía no la tengo confirmada en el calendario. ' +
        'Llámanos y te lo decimos seguro.'
    };
  }

  const cuando = describirFecha(ref.fecha);

  if (h.cierre === 'festivo') {
    return { respuesta: `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)} es festivo y la tienda está cerrada.` };
  }
  if (h.cierre === 'vacaciones') {
    return { respuesta: `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)} estamos cerrados por vacaciones.` };
  }
  if (!h.abierto) {
    return { respuesta: `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)} es ${h.nombreDia} y los ${h.nombreDia}s cerramos.` };
  }

  return {
    respuesta: `${cuando.charAt(0).toUpperCase()}${cuando.slice(1)} abrimos ${tramosEnTexto(h.tramos)}.`
  };
}

export function resolverFija(mensaje, estado, turno, yaPresentado = false) {
  const texto = normalizar(mensaje);
  const palabras = texto.split(' ').filter(Boolean).length;

  if (palabras > MAX_PALABRAS) return null;
  if ((texto.match(/\?/g) || []).length > 1) return null;
  if (CONECTORES.some(c => texto.includes(c.trim()))) return null;

  // Horario de un día CONCRETO. Va antes que las respuestas fijas: si no,
  // "¿a qué hora abrís el 2 de enero?" se lleva el horario genérico más el
  // estado de hoy, que es contestar a otra pregunta.
  const porFecha = resolverHorarioDeFecha(texto, estado);
  if (porFecha) {
    const check = validar(porFecha.respuesta, { anio: estado.ahora?.anio });
    if (check.ok) {
      return {
        respuesta: (turno <= 1 && !yaPresentado)
          ? `Soy el asistente virtual de A&E Martínez Joyeros. ${porFecha.respuesta}`
          : porFecha.respuesta,
        categoria: 'horario',
        accionSugerida: { tipo: 'como_llegar' },
        capa: 1
      };
    }
  }

  const coincidencias = respuestasFijas().filter(e =>
    e.palabras_clave.some(k => texto.includes(normalizar(k)))
  );

  // Ninguna o varias: que lo vea el modelo. Varias significa ambigüedad.
  if (coincidencias.length !== 1) return null;

  const entrada = coincidencias[0];
  let respuesta = entrada.respuesta
    .replace('{{ESTADO_HOY}}', estadoBreve(estado))
    .replace('{{CONTACTO_AHORA}}', textoContactoAhora(estado))
    .trim();

  // Las respuestas fijas pasan por la misma capa 4 que las del modelo: si
  // alguien edita el archivo y mete una promesa, no sale a producción.
  const check = validar(respuesta, { anio: estado.ahora?.anio });
  if (!check.ok) return null;

  if (turno <= 1 && !yaPresentado) {
    respuesta = `Soy el asistente virtual de A&E Martínez Joyeros. ${respuesta}`;
  }

  return {
    respuesta,
    categoria: entrada.categoria,
    accionSugerida: entrada.accion,
    capa: 1
  };
}

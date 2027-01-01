// CAPA 4 — Validación de la salida del modelo. Se aplica a lo que ESCRIBE el
// asistente, nunca a lo que escribe el cliente.
import { reglas } from './conocimiento.js';

const marcador = '\u0001';

// Las cifras legítimas (teléfono de la tienda, número de la calle, horas, el
// año de fundación) se tapan antes de buscar patrones, para no bloquear por
// ellas. Lo pedía el punto 5 del encargo.
// "No puedo confirmarte si ese modelo está disponible" es la respuesta
// CORRECTA, y sin esto la bloquearía el patrón de stock por llevar dentro
// "ese modelo está disponible". Ya nos pasó con "no tenemos taller propio".
//
// Se tapa desde la negación hasta el final de la frase, pero PARANDO EN LA
// PRIMERA COMA. Si no, "no puedo decirte el precio, pero son unos 500 euros"
// se taparía entero y la cifra se escaparía.
const COBERTURA_NEGACION =
  /\bno\s+(te\s+|os\s+|le\s+)?(puedo|podemos|sabria|sabriamos|se|sabemos)\s+(confirmar\w*|asegurar\w*|decir\w*|saber|garantizar\w*|adelantar\w*)\b[^.!?;,]{0,80}/gi;

function taparExcepciones(texto) {
  let t = texto;
  for (const lit of reglas.excepciones.literales) {
    // Sin distinguir mayúsculas, que el modelo empieza frases.
    const re = new RegExp(lit.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    t = t.replace(re, marcador);
  }
  t = t.replace(COBERTURA_NEGACION, marcador);
  return t;
}

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const MESES_NUM = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7,
  agosto: 8, septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12
};

const sinTildes = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/**
 * Caza "el lunes 2 de enero" cuando el 2 de enero es sábado.
 *
 * El modelo no sabe contar días y lo hizo: dijo "lunes 2 de enero" siendo
 * sábado, y de ahí dio el horario equivocado. Darle el calendario en el
 * prompt ayuda, pero no garantiza nada. Esto sí: se comprueba contra el
 * calendario de verdad y, si no cuadra, la respuesta no sale.
 *
 * `anioReferencia` es el año en curso: el modelo no escribe el año, así que
 * se prueba ese y el siguiente (una fecha de enero dicha en diciembre).
 */
export function fechaMalFormada(texto, anioReferencia) {
  if (!anioReferencia) return null;
  const t = sinTildes(String(texto).toLowerCase());
  const re = /\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\s+(\d{1,2})\s+de\s+([a-z]+)\b/g;

  let m;
  while ((m = re.exec(t)) !== null) {
    const diaTexto = m[1];
    const numero = Number(m[2]);
    const mes = MESES_NUM[m[3]];
    if (!mes) continue;

    // ¿Cuadra en el año en curso o en el siguiente?
    let cuadra = false;
    for (const anio of [anioReferencia, anioReferencia + 1]) {
      const d = new Date(Date.UTC(anio, mes - 1, numero));
      const existe = d.getUTCFullYear() === anio &&
        d.getUTCMonth() === mes - 1 && d.getUTCDate() === numero;
      if (existe && DIAS_SEMANA[d.getUTCDay()] === diaTexto) { cuadra = true; break; }
    }
    if (!cuadra) return `${diaTexto} ${numero} de ${m[3]}`;
  }
  return null;
}

export function validar(texto, contexto = {}) {
  const plano = String(texto);
  // Las excepciones se tapan ANTES de buscar palabras prohibidas: "no tenemos
  // taller propio" es la respuesta correcta, no una infracción.
  const bajo = taparExcepciones(plano).toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  for (const palabra of reglas.palabras_prohibidas) {
    const p = palabra.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (bajo.includes(p)) {
      return { ok: false, regla: `palabra:${palabra}` };
    }
  }

  const candidato = taparExcepciones(plano);
  for (const p of reglas.patrones) {
    const re = new RegExp(p.regex, p.flags || '');
    if (re.test(candidato)) {
      return { ok: false, regla: p.nombre };
    }
  }

  const fechaMala = fechaMalFormada(plano, contexto.anio);
  if (fechaMala) {
    return { ok: false, regla: `fecha_inventada:${fechaMala}` };
  }

  return { ok: true, regla: null };
}

export const respuestaDeSeguridad = reglas.respuesta_de_seguridad;

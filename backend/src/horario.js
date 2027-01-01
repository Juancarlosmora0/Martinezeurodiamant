// CAPA 2 — Hechos dinámicos. Nada de esto se le pregunta al modelo.
import datos from '../../datos/horario.json';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Fecha y hora reales en Europe/Madrid, sin depender del reloj del cliente.
export function ahoraEnMadrid(referencia = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: datos.zona_horaria,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
    weekday: 'short'
  }).formatToParts(referencia);

  const p = Object.fromEntries(partes.map(x => [x.type, x.value]));
  const fecha = `${p.year}-${p.month}-${p.day}`;
  // getUTCDay sobre la fecha local da el día de la semana correcto en Madrid.
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  const hora = Number(p.hour) === 24 ? 0 : Number(p.hour);
  return {
    fecha,
    anio: Number(p.year),
    diaSemana,
    nombreDia: DIAS[diaSemana],
    minutosDelDia: hora * 60 + Number(p.minute),
    horaTexto: `${String(hora).padStart(2, '0')}:${p.minute}`
  };
}

const aMinutos = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const esCierre = (fecha) => {
  if (datos.festivos_cierre.includes(fecha)) return 'festivo';
  for (const v of datos.vacaciones_cierre) {
    if (fecha >= v.desde && fecha <= v.hasta) return 'vacaciones';
  }
  return null;
};

const sumarDias = (fecha, n) => {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Devuelve siempre un objeto con `conocido`. Si es false, el asistente NO
// afirma ni que está abierto ni que está cerrado.
export function estadoHorario(referencia = new Date()) {
  const ahora = ahoraEnMadrid(referencia);

  if (!datos.anios_verificados.includes(ahora.anio)) {
    return {
      conocido: false,
      motivo: `El calendario de ${ahora.anio} no está cargado.`,
      ahora
    };
  }

  const cierre = esCierre(ahora.fecha);
  const tramos = cierre ? [] : (datos.tramos[String(ahora.diaSemana)] || []);
  const abierto = tramos.some(([a, b]) =>
    ahora.minutosDelDia >= aMinutos(a) && ahora.minutosDelDia < aMinutos(b));

  let cierraALas = null;
  if (abierto) {
    const t = tramos.find(([a, b]) =>
      ahora.minutosDelDia >= aMinutos(a) && ahora.minutosDelDia < aMinutos(b));
    cierraALas = t[1];
  }

  // Próxima apertura: resto de tramos de hoy, luego hasta 14 días por delante.
  let proxima = null;
  if (!abierto) {
    const siguienteHoy = tramos.find(([a]) => aMinutos(a) > ahora.minutosDelDia);
    if (siguienteHoy) {
      proxima = { cuando: 'hoy', dia: ahora.nombreDia, hora: siguienteHoy[0] };
    } else {
      for (let i = 1; i <= 14 && !proxima; i++) {
        const f = sumarDias(ahora.fecha, i);
        if (esCierre(f)) continue;
        const ds = new Date(`${f}T00:00:00Z`).getUTCDay();
        const t = datos.tramos[String(ds)] || [];
        if (t.length) {
          proxima = { cuando: i === 1 ? 'mañana' : 'otro día', dia: DIAS[ds], hora: t[0][0] };
        }
      }
    }
  }

  return { conocido: true, abierto, cierre, tramosHoy: tramos, cierraALas, proxima, ahora };
}

/**
 * Horario de UN DÍA CONCRETO, para preguntas del tipo "¿abrís el 2 de enero?".
 * No mira la hora: la pregunta es por el día entero.
 *
 * Devuelve { conocido, abierto, tramos, cierre } — `abierto` aquí significa
 * "ese día se abre en algún momento", no "está abierto ahora".
 */
export function horarioDeFecha(fecha) {
  const anio = Number(fecha.slice(0, 4));
  if (!datos.anios_verificados.includes(anio)) {
    return { conocido: false, motivo: `El calendario de ${anio} no está cargado.` };
  }
  const cierre = esCierre(fecha);
  const diaSemana = new Date(`${fecha}T00:00:00Z`).getUTCDay();
  const tramos = cierre ? [] : (datos.tramos[String(diaSemana)] || []);
  return {
    conocido: true,
    abierto: tramos.length > 0,
    tramos,
    cierre,
    diaSemana,
    nombreDia: DIAS[diaSemana]
  };
}

// "de 10:00 a 14:00 y de 17:00 a 20:00"
export function tramosEnTexto(tramos) {
  return tramos.map(([a, b]) => `de ${a} a ${b}`).join(' y ');
}

const NOMBRE_MES = [
  '', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

/**
 * Calendario de los próximos días, ya resuelto.
 *
 * POR QUÉ: sin esto el modelo solo sabe qué día es hoy. Ante "¿a qué hora
 * abrís el 2 de enero?" tiene que deducir el día de la semana, y se lo
 * inventa: dijo "lunes 2 de enero" cuando era sábado, y dio el horario de
 * entre semana. Un modelo no sabe contar días, así que se los damos hechos.
 */
export function calendarioProximosDias(estado, dias = 10) {
  if (!estado.conocido) return [];
  const salida = [];
  for (let i = 0; i <= dias; i++) {
    const fecha = sumarDias(estado.ahora.fecha, i);
    if (!datos.anios_verificados.includes(Number(fecha.slice(0, 4)))) break;
    const h = horarioDeFecha(fecha);
    if (!h.conocido) break;
    const d = Number(fecha.slice(8, 10));
    const m = Number(fecha.slice(5, 7));
    const cabecera = `${h.nombreDia} ${d} de ${NOMBRE_MES[m]}`;
    if (h.cierre === 'festivo') salida.push(`${cabecera}: CERRADO (festivo)`);
    else if (h.cierre === 'vacaciones') salida.push(`${cabecera}: CERRADO (vacaciones)`);
    else if (!h.abierto) salida.push(`${cabecera}: CERRADO`);
    else salida.push(`${cabecera}: ${tramosEnTexto(h.tramos)}`);
  }
  return salida;
}

// Texto que se inyecta en el prompt. El modelo solo copia de aquí.
export function hechosParaPrompt(estado) {
  if (!estado.conocido) {
    return [
      `Fecha y hora en Alcalá de Henares: ${estado.ahora.nombreDia} ${estado.ahora.fecha}, ${estado.ahora.horaTexto}.`,
      `ESTADO DE LA TIENDA: NO SE HA PODIDO DETERMINAR. ${estado.motivo}`,
      'No afirmes que está abierta ni que está cerrada. Dile que en este momento no puedes confirmárselo y que lo mejor es llamar o acercarse.'
    ].join('\n');
  }
  const l = [`Fecha y hora en Alcalá de Henares: ${estado.ahora.nombreDia} ${estado.ahora.fecha}, ${estado.ahora.horaTexto}.`];
  if (estado.abierto) {
    l.push(`ESTADO DE LA TIENDA: ABIERTA ahora. Cierra a las ${estado.cierraALas}.`);
  } else {
    l.push(`ESTADO DE LA TIENDA: CERRADA ahora${estado.cierre === 'festivo' ? ' (día festivo)' : estado.cierre === 'vacaciones' ? ' (cerrado por vacaciones)' : ''}.`);
    if (estado.proxima) l.push(`Vuelve a abrir el ${estado.proxima.dia} a las ${estado.proxima.hora}.`);
  }
  l.push('Horario habitual: lunes a viernes de 10:00 a 14:00 y de 17:00 a 20:00; sábados de 10:00 a 14:00; domingos cerrado.');

  const cal = calendarioProximosDias(estado);
  if (cal.length) {
    l.push('');
    l.push('CALENDARIO DE LOS PRÓXIMOS DÍAS (el primero es hoy). No calcules');
    l.push('días de la semana por tu cuenta: cópialos de aquí. Si te preguntan');
    l.push('por una fecha que no está en esta lista, di que todavía no la tienes');
    l.push('confirmada y que lo mejor es llamar.');
    for (const linea of cal) l.push(`- ${linea}`);
  }

  return l.join('\n');
}

// Frase corta para sustituir {{ESTADO_HOY}} en las respuestas fijas.
export function estadoBreve(estado) {
  if (!estado.conocido) return 'Ahora mismo no puedo confirmarte si estamos abiertos; lo mejor es que llames o te acerques.';
  if (estado.abierto) return `Ahora mismo estamos abiertos, hasta las ${estado.cierraALas}.`;
  if (estado.proxima) return `Ahora mismo estamos cerrados. Abrimos el ${estado.proxima.dia} a las ${estado.proxima.hora}.`;
  return 'Ahora mismo estamos cerrados.';
}

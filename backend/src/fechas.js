// Detecta a qué día se refiere una pregunta sobre el horario.
//
// POR QUÉ EXISTE ESTE ARCHIVO: "¿a qué hora abrís el día 2 de enero?" se
// resolvía con la respuesta genérica de horario más el estado de HOY, que es
// contestar a otra pregunta. Alrededor de festivos y puentes es justo cuando
// más se pregunta y cuando peor sienta equivocarse.
//
// Todo lo de aquí es determinista: cero neuronas.

const MESES = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6,
  julio: 7, agosto: 8, septiembre: 9, setiembre: 9, octubre: 10,
  noviembre: 11, diciembre: 12
};

const DIAS_SEMANA = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3,
  jueves: 4, viernes: 5, sabado: 6
};

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const NOMBRE_MES = [
  '', 'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

const iso = (a, m, d) =>
  `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

const sumarDias = (fecha, n) => {
  const x = new Date(`${fecha}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};

const diaSemanaDe = (fecha) => new Date(`${fecha}T00:00:00Z`).getUTCDay();

// ¿Existe de verdad? Evita aceptar el 31 de febrero.
function fechaValida(a, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const x = new Date(Date.UTC(a, m - 1, d));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
}

/**
 * Busca una referencia a un día concreto en el texto YA NORMALIZADO
 * (minúsculas, sin acentos, sin puntuación salvo ?).
 *
 * Devuelve { fecha: 'AAAA-MM-DD', como: '...' } o null.
 * `hoyFecha` es la fecha de hoy en Madrid, en formato AAAA-MM-DD.
 */
export function detectarFecha(texto, hoyFecha) {
  const t = ' ' + texto + ' ';
  const anioHoy = Number(hoyFecha.slice(0, 4));

  // --- Relativas simples ---
  if (/\bpasado manana\b/.test(t)) {
    return { fecha: sumarDias(hoyFecha, 2), como: 'pasado mañana' };
  }
  if (/\bmanana\b/.test(t)) {
    return { fecha: sumarDias(hoyFecha, 1), como: 'mañana' };
  }
  if (/\bhoy\b/.test(t)) {
    return { fecha: hoyFecha, como: 'hoy' };
  }

  // --- "2 de enero", "dia 2 de enero", "2 de enero de 2027" ---
  const conMes = /\b(?:dia\s+)?(\d{1,2})\s+de\s+([a-z]+)(?:\s+(?:de|del)\s+(\d{4}))?\b/.exec(t);
  if (conMes && MESES[conMes[2]]) {
    const d = Number(conMes[1]);
    const m = MESES[conMes[2]];
    let a = conMes[3] ? Number(conMes[3]) : anioHoy;

    // Sin año: el más cercano que no haya pasado ya.
    if (!conMes[3] && iso(a, m, d) < hoyFecha) a += 1;
    if (!fechaValida(a, m, d)) return null;
    return { fecha: iso(a, m, d), como: `el ${d} de ${NOMBRE_MES[m]}` };
  }

  // --- "el 2/1", "el 2-1-2027" ---
  const numerica = /\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/.exec(t);
  if (numerica) {
    const d = Number(numerica[1]);
    const m = Number(numerica[2]);
    let a = numerica[3]
      ? (numerica[3].length === 2 ? 2000 + Number(numerica[3]) : Number(numerica[3]))
      : anioHoy;
    if (!numerica[3] && fechaValida(a, m, d) && iso(a, m, d) < hoyFecha) a += 1;
    if (!fechaValida(a, m, d)) return null;
    return { fecha: iso(a, m, d), como: `el ${d} de ${NOMBRE_MES[m]}` };
  }

  // --- Días de la semana: "el sabado", "este sabado", "el sabado que viene" ---
  for (const nombre in DIAS_SEMANA) {
    const re = new RegExp('\\b' + nombre + '\\b');
    if (!re.test(t)) continue;

    const objetivo = DIAS_SEMANA[nombre];
    const hoyDs = diaSemanaDe(hoyFecha);
    let salto = (objetivo - hoyDs + 7) % 7;
    if (salto === 0) salto = 7;            // "el sábado" dicho un sábado es el siguiente

    // "que viene" / "proximo" empuja una semana más, salvo que ya hubiera
    // saltado de semana por sí solo.
    const proximo = /\b(que viene|proximo|proxima|siguiente)\b/.test(t);
    if (proximo && salto < 7) salto += 7;

    const fecha = sumarDias(hoyFecha, salto);
    return { fecha, como: `el ${DIAS[objetivo]}` };
  }

  // --- "el dia 2", "el 6" a secas: la próxima vez que caiga ese número ---
  const soloDia = /\b(?:el\s+)?(?:dia\s+)(\d{1,2})\b/.exec(t);
  if (soloDia) {
    const d = Number(soloDia[1]);
    let a = anioHoy;
    let m = Number(hoyFecha.slice(5, 7));
    if (iso(a, m, d) < hoyFecha || !fechaValida(a, m, d)) {
      m += 1;
      if (m > 12) { m = 1; a += 1; }
    }
    if (!fechaValida(a, m, d)) return null;
    return { fecha: iso(a, m, d), como: `el ${d} de ${NOMBRE_MES[m]}` };
  }

  return null;
}

// "el sábado 2 de enero"
export function describirFecha(fecha) {
  const ds = diaSemanaDe(fecha);
  const d = Number(fecha.slice(8, 10));
  const m = Number(fecha.slice(5, 7));
  return `el ${DIAS[ds]} ${d} de ${NOMBRE_MES[m]}`;
}

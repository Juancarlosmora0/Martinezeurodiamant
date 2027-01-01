// Clasificación determinista del mensaje DEL CLIENTE. No se le pregunta al
// modelo: es un dato que podemos calcular, y de él depende la derivación.
// El orden importa: gana la primera que coincide, así que las que derivan van
// antes que las genéricas.
//
// Cada clave es un texto (vale en cualquier parte del mensaje) o una expresión
// regular, para las familias de palabras y para las que aparecen dentro de
// otras. Se comparan con el mensaje ya normalizado: minúsculas y sin tildes.
import { normalizar } from './entrada.js';

// Todo lo que puede decir alguien a quien se le ha estropeado una pieza.
// Cada trampa que se esquiva está en las pruebas.
const REPARACION = [
  'compostura', 'cristal',
  /\barr?egl/, /\brepar(?!t|os?\b)/, /\brestaur(?!ante)/, /\bsold/, /\bsueld(a|as|an|ais)\b/,
  /\brot[oa]s?\b/, /\bromp(?!ed)/, /\bse (me )?partio\b/, /\b(se|me) (me )?(ha|han) partido\b/,
  /\bpartid[oa]s? (en (dos|trozos)|por)\b/,
  /\b(estrope|averi|aboll|aranad)/, /\b(doblad|rayad|rallad)[oa]s?\b/,
  /\bse (me |le )?(ha |han )?(solt|cai|caid|descos|despeg|desprend|enganch|atasc)/, /\best(a|an) suelt[oa]s?\b/,
  /\b(falta|perdido) (una?|la|el) (piedra|perla|brillante|diamante|circonita|eslabon|cierre)/,
  /\bno (me )?(funciona|cierra (bien|el|la)|abre (el|la))/, /\breloj\b.*\b(parado|atrasa|adelanta)\b/,
  /\b(ha entrado|entra) agua\b/, /\bengarz/, /\bengast(?!ad)/
];
// Aparte y más abajo: "ajustar la talla" es tallas, "ajustar los eslabones" es
// pilas_correas y "ajustaros a mi presupuesto" es precio. Lo demás, compostura.
const AJUSTE = [/\bajust(ar\w*|a|as|an|ais|e|es)\b/];

// Piezas que se nombran por su nombre. "pendientes" va en plural: "estoy
// pendiente de vuestra llamada" no habla de ninguna joya.
const JOYAS = [
  /\b(collar|collares|gargantillas?|colgantes?|cadenas?|cadenitas?|medallas?|medallitas?)\b/,
  /\b(pulseras?|pulseritas?|esclavas?|brazaletes?|tobilleras?)\b/,
  /\b(anillos?|anillitos?|sortijas?|sello de (oro|plata))\b/,
  /\b(pendientes|aretes|argollas|aros de)\b/,
  /\b(broches?|gemelos|joyas?|diamantes?|perlas)\b/,
  /\b(algo|cruz|crucifijo) de (oro|plata)\b/
];

const REGLAS = [
  ['alianzas',         ['alianza', 'alianzas', 'nos casamos', 'de boda', 'para la boda']],
  // "solitario" es el anillo de pedida por excelencia y caía en "otro".
  // "anillo de pedida" NO es una alianza: son dos piezas distintas y el
  // orden de esta lista importa, porque alianzas va antes.
  ['pedida',           ['pedida', 'compromiso', 'pedirle matrimonio', 'proponerle',
                        'solitario', 'solitarios', 'pedir matrimonio', 'anillo de pedir']],
  ['tasacion',         ['tasar', 'tasacion', 'tasarme', 'cuanto vale', 'cuanto valdria', 'cuanto me dariais', 'cuanto pagais', 'valorar esta', 'valorar mi', 'he heredado', 'herede', 'vender mi', 'vender el oro', 'comprais oro']],
  ['diseno_medida',    ['a medida', 'personalizad', 'disenar', 'diseno propio', 'encargo', 'transformar', 'fundir', 'el oro de mi', 'una pieza unica', 'hacer un colgante', 'convertir', 'reutilizar']],
  // Antes que precio y que "de mi abuela": quien pregunta cuánto cuesta
  // arreglar una cadena heredada viene a arreglarla.
  ['compostura',       REPARACION],
  // Una pieza heredada, sin decir qué se quiere hacer con ella.
  ['diseno_medida',    ['de mi abuela', 'de mi abuelo', 'que era de mi']],
  ['precio',           ['precio', 'cuanto cuesta', 'cuanto costaria', 'cuanto me saldria', 'presupuesto', 'oferta']],
  ['pilas_correas',    ['pila', 'pilas', 'correa', 'eslabon', 'eslabones']],
  ['grabado',          ['grabar', 'grabado', 'grabais', 'una fecha dentro', 'poner un nombre']],
  ['disponibilidad',   ['teneis el', 'teneis algun', 'teneis algo', 'os queda', 'en stock', 'disponible', 'disponibilidad', 'modelo ', 'referencia ', 'teneis anillos', 'teneis pendientes', 'teneis collares', 'teneis pulseras', 'teneis relojes', 'teneis alianzas']],
  ['tallas',           ['talla', 'medir el dedo', 'me queda grande', 'me queda pequeno', 'anillero']],
  ['compostura',       AJUSTE],
  ['marcas',           ['marca', 'marcas', 'luxenter', 'vidal', 'fidda', 'sobrani', 'distribuidor']],
  ['relojes',          ['reloj', 'relojes', 'viceroy', 'mark maddox']],
  ['servicios_taller', ['taller', 'limpiar', 'limpieza', 'pulir', 'pulido']],
  ['regalo',           ['regalo', 'regalar', 'envoltura', 'envolver', 'cumpleanos', 'aniversario', 'detalle para']],
  // Después de regalo: "quiero regalar un collar" es un regalo.
  ['joyas',            JOYAS],

  // --- LOGÍSTICA: siempre al final -------------------------------------
  // Una pregunta logística se responde y se acaba ahí. Una intención
  // comercial es de lo que vive la tienda. Cuando un mensaje lleva las dos
  // ("¿a qué hora abrís? ¿qué le regalo a mi hija?"), tiene que ganar la
  // comercial: si gana "horario", la conversación se clasifica como una
  // consulta de horario y se pierde el enlace a la página que el cliente
  // necesitaba.
  ['aparcamiento',     ['aparcar', 'aparcamiento', 'parking', 'dejar el coche']],
  ['como_llegar',      ['como llego', 'como se llega', 'como llegar', 'mapa', 'ruta']],
  ['horario',          ['horario', 'abris', 'cerrais', 'que hora', 'estais abiertos', 'domingo', 'festivo']],
  ['ubicacion',        ['donde estais', 'direccion', 'en que calle', 'donde os encuentro', 'ubicacion']]
];

const LOGISTICA = new Set(['aparcamiento', 'como_llegar', 'horario', 'ubicacion']);

// LÍMITE CONOCIDO: esto compara palabras, así que una falta de ortografía
// ("kiero un reglo") no la detecta y devuelve 'otro'. No es un fallo que
// merezca arreglarse aquí: esas consultas caen en la capa 3 y el modelo las
// entiende sin problema. Lo que no debe pasar nunca es que una falta haga que
// una consulta que DEBE derivar no derive, y por eso las categorías que
// derivan llevan varias formas de decir lo mismo.
// La categoría de la CONVERSACIÓN, no la del mensaje suelto. "Unos 150 euros"
// por sí solo no dice nada; dentro de una conversación de regalo, es regalo.
// Sin esto, la analítica registraría tres turnos de 'otro' por cada venta.
//
// Tres reglas:
//   - Un mensaje que nombra un producto o un servicio nunca hereda.
//   - La logística se responde y se acaba ahí: no la hereda nadie, ni borra el
//     tema que hubiera antes.
//   - Nombrar una joya dentro de una conversación de regalo no la saca de ahí.
export function categorizarConversacion(mensaje, historial = []) {
  const actual = categorizar(mensaje);
  if (LOGISTICA.has(actual)) return actual;

  let tema = 'otro';
  for (const m of historial) {
    if (m.rol === 'cliente') tema = seguirTema(tema, categorizar(m.texto));
  }
  return seguirTema(tema, actual);
}

function seguirTema(tema, nueva) {
  if (nueva === 'otro' || LOGISTICA.has(nueva)) return tema;
  if (nueva === 'joyas' && tema === 'regalo') return tema;
  return nueva;
}

const contiene = (t, claves) =>
  claves.some(k => (k instanceof RegExp ? k.test(t) : t.includes(normalizar(k))));

export const nombraJoya = mensaje => contiene(normalizar(mensaje), JOYAS);

export function categorizar(mensaje) {
  const t = normalizar(mensaje);
  for (const [categoria, claves] of REGLAS) {
    if (contiene(t, claves)) return categoria;
  }
  return 'otro';
}

// Clasificación determinista del mensaje DEL CLIENTE. No se le pregunta al
// modelo: es un dato que podemos calcular, y de él depende la derivación.
// El orden importa: gana la primera que coincide, así que las que derivan van
// antes que las genéricas.
import { normalizar } from './entrada.js';

const REGLAS = [
  ['alianzas',         ['alianza', 'alianzas', 'nos casamos', 'de boda', 'para la boda']],
  // "solitario" es el anillo de pedida por excelencia y caía en "otro".
  // "anillo de pedida" NO es una alianza: son dos piezas distintas y el
  // orden de esta lista importa, porque alianzas va antes.
  ['pedida',           ['pedida', 'compromiso', 'pedirle matrimonio', 'proponerle',
                        'solitario', 'solitarios', 'pedir matrimonio', 'anillo de pedir']],
  ['tasacion',         ['tasar', 'tasacion', 'tasarme', 'cuanto vale', 'cuanto valdria', 'cuanto me dariais', 'cuanto pagais', 'valorar esta', 'valorar mi', 'he heredado', 'herede', 'vender mi', 'vender el oro', 'comprais oro']],
  ['diseno_medida',    ['a medida', 'personalizad', 'disenar', 'diseno propio', 'encargo', 'transformar', 'fundir', 'el oro de mi', 'una pieza unica', 'de mi abuela', 'de mi abuelo', 'que era de mi', 'hacer un colgante', 'convertir', 'reutilizar']],
  ['precio',           ['precio', 'cuanto cuesta', 'cuanto costaria', 'cuanto me saldria', 'presupuesto', 'oferta']],
  ['compostura',       ['compostura', 'reparar', 'reparacion', 'arreglar', 'arreglo', 'se ha roto', 'se me ha roto', 'roto', 'cristal', 'soldar', 'restaurar']],
  ['pilas_correas',    ['pila', 'pilas', 'correa', 'eslabon', 'eslabones']],
  ['grabado',          ['grabar', 'grabado', 'grabais', 'una fecha dentro', 'poner un nombre']],
  ['disponibilidad',   ['teneis el', 'teneis algun', 'teneis algo', 'os queda', 'en stock', 'disponible', 'disponibilidad', 'modelo ', 'referencia ', 'teneis anillos', 'teneis pendientes', 'teneis collares', 'teneis pulseras', 'teneis relojes', 'teneis alianzas']],
  ['tallas',           ['talla', 'medir el dedo', 'me queda grande', 'me queda pequeno', 'anillero']],
  ['marcas',           ['marca', 'marcas', 'luxenter', 'vidal', 'fidda', 'sobrani', 'distribuidor']],
  ['relojes',          ['reloj', 'relojes', 'viceroy', 'mark maddox']],
  ['servicios_taller', ['taller', 'limpiar', 'limpieza', 'pulir', 'pulido']],
  ['regalo',           ['regalo', 'regalar', 'envoltura', 'envolver', 'cumpleanos', 'aniversario', 'detalle para']],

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

// LÍMITE CONOCIDO: esto compara palabras, así que una falta de ortografía
// ("kiero un reglo") no la detecta y devuelve 'otro'. No es un fallo que
// merezca arreglarse aquí: esas consultas caen en la capa 3 y el modelo las
// entiende sin problema. Lo que no debe pasar nunca es que una falta haga que
// una consulta que DEBE derivar no derive, y por eso las categorías que
// derivan llevan varias formas de decir lo mismo.
// La categoría de la CONVERSACIÓN, no la del mensaje suelto. "Unos 150 euros"
// por sí solo no dice nada; dentro de una conversación de regalo, es regalo.
// Sin esto, la analítica registraría tres turnos de 'otro' por cada venta.
export function categorizarConversacion(mensaje, historial = []) {
  const actual = categorizar(mensaje);
  if (actual !== 'otro') return actual;
  for (let i = historial.length - 1; i >= 0; i--) {
    if (historial[i].rol !== 'cliente') continue;
    const c = categorizar(historial[i].texto);
    if (c !== 'otro') return c;
  }
  return 'otro';
}

export function categorizar(mensaje) {
  const t = normalizar(mensaje);
  for (const [categoria, claves] of REGLAS) {
    if (claves.some(k => t.includes(normalizar(k)))) return categoria;
  }
  return 'otro';
}

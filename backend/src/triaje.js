// Derivación. El modelo puede pedirla; estas reglas la OBLIGAN.
import { canales, datosNegocio } from './conocimiento.js';
import { normalizar } from './entrada.js';

const CATEGORIAS_QUE_DERIVAN = new Set([
  'alianzas', 'pedida', 'diseno_medida', 'compostura', 'precio', 'tasacion', 'disponibilidad'
]);

const PIDE_PERSONA = [
  'hablar con alguien', 'hablar con una persona', 'con un humano',
  'que me llame', 'quiero hablar con', 'me pasas con', 'atencion al cliente',
  'con ana', 'con esther'
];

const MAX_TURNOS_SIN_RESOLVER = 5;

// Categorías con intención de compra. No todas derivan al teléfono (una
// conversación de "no sé qué regalar" tiene que respirar antes de eso), pero
// en todas conviene ofrecer la página donde el cliente puede seguir mirando.
const CATEGORIAS_COMERCIALES = new Set([
  ...CATEGORIAS_QUE_DERIVAN,
  'regalo', 'relojes', 'marcas', 'servicios_taller', 'grabado',
  'pilas_correas', 'tallas'
]);

// Frases con las que el asistente invita a venir o a llamar. Si las dice y no
// aparece el botón, se pierde la conversión justo cuando el cliente estaba
// decidido. Se mira lo que ha ESCRITO, no lo que el modelo crea.
const INVITA = [
  'pasate por la tienda', 'pasa por la tienda', 'pasad por la tienda',
  'acercate', 'acercate por la tienda', 'visitanos', 'ven a la tienda',
  'te esperamos', 'os esperamos', 'llamanos', 'puedes llamarnos',
  'en la tienda te', 'en la tienda os', 'traela a la tienda', 'traelo a la tienda',
  'lo vemos en la tienda', 'pasa a verlo', 'pasate y',
  'vengas a la tienda', 'vengais a la tienda', 'cuando vengas', 'cuando vengais',
  'te esperamos en', 'aqui te ayudamos', 'te lo mostramos', 'te mostraremos',
  'te las ensenan', 'te lo ensenan', 'que te muestren',
  // Añadidas tras verlas en pruebas reales. Esta lista siempre irá por detrás
  // del modelo: por eso las acciones secundarias ya no dependen de ella.
  'cuando llegues', 'cuando llegueis', 'te guiaran', 'os guiaran',
  'te atenderan', 'os atenderan', 'te ayudaran', 'os ayudaran',
  'en la joyeria te', 'en la joyeria os', 'al llegar'
];

export function invitaAlContacto(texto) {
  const t = normalizar(String(texto));
  return INVITA.some(f => t.includes(normalizar(f)));
}

// Páginas reales del sitio, por categoría. Las URL salen de negocio.json:
// el modelo no escribe ni inventa ninguna. Solo las categorías que tienen
// una página claramente relevante.
const PAGINA_POR_CATEGORIA = {
  relojes: ['relojes', 'Ver la relojería'],
  alianzas: ['diseno_y_joyeria', 'Diseño y joyería a medida'],
  pedida: ['diseno_y_joyeria', 'Diseño y joyería a medida'],
  diseno_medida: ['diseno_y_joyeria', 'Diseño y joyería a medida'],
  compostura: ['diseno_y_joyeria', 'Nuestros servicios'],
  servicios_taller: ['diseno_y_joyeria', 'Nuestros servicios'],
  // 'regalo' tampoco tiene página desde que se retiró ideas-de-regalo.html.
  // Mandar a "Diseño y joyería a medida" a quien solo busca un detalle sería
  // llevarle a otra cosa. Se le atiende en la conversación y se le invita a
  // la tienda, que es donde se ven las piezas.
  // 'marcas' no tiene página desde que se retiró colecciones.html: las marcas
  // son de relojería y de bisutería a la vez, así que mandar a la relojería
  // sería engañoso. Al derivar se ofrece teléfono y cómo llegar.
};

// Expuesto solo para que las pruebas comprueben que toda página referida
// aquí existe de verdad en negocio.json. Cuando se retiran páginas del sitio
// (anillos, pendientes, collares, pulseras, colecciones), el botón dejaba de
// salir sin que nadie se enterase.
export const PAGINAS_REFERIDAS = Object.entries(PAGINA_POR_CATEGORIA)
  .map(([categoria, [clave, etiqueta]]) => ({ categoria, clave, etiqueta }));

function paginaDe(categoria) {
  const p = PAGINA_POR_CATEGORIA[categoria];
  if (!p) return null;
  const url = datosNegocio.paginas?.[p[0]];
  return url ? { tipo: 'pagina', valor: url, etiqueta: p[1] } : null;
}

// Qué decirle al cliente que quiere hablar con una persona, según la hora.
export function textoContactoAhora(estado) {
  const c = canales();
  if (!estado.conocido) {
    return 'Puedes llamar a la tienda y te atienden Ana o Esther, o pasarte por la joyería.';
  }
  if (estado.abierto) {
    return 'Llama a la tienda y te atienden Ana o Esther, que están ahora mismo.';
  }
  if (c.whatsapp.activo) {
    return 'Ahora mismo la tienda está cerrada, pero puedes escribirnos por WhatsApp y te contestan en cuanto puedan.';
  }
  const p = estado.proxima;
  return p
    ? `Ahora mismo la tienda está cerrada. Abrimos el ${p.dia} a las ${p.hora}: puedes llamar entonces o pasarte por la joyería.`
    : 'Ahora mismo la tienda está cerrada. Puedes llamar cuando abramos o pasarte por la joyería.';
}

export function decidirDerivacion({ mensaje, categoria, resueltaSegunModelo, turno, sinResolverSeguidas, estado, respuesta = '', categoriasPrevias = [] }) {
  const texto = normalizar(mensaje);
  let motivo = null;

  // La categoría se pega a la conversación. Si el turno 1 fue de alianzas, el
  // turno 2 sigue siéndolo aunque el mensaje suelto sea "nos gustan sencillas":
  // perder el botón a mitad de esa conversación es perder la venta.
  const pegajosa = [categoria, ...categoriasPrevias].find(c => CATEGORIAS_QUE_DERIVAN.has(c));

  if (PIDE_PERSONA.some(p => texto.includes(normalizar(p)))) motivo = 'pide_persona';
  else if (pegajosa) motivo = `categoria:${pegajosa}`;
  // Antes había aquí una regla de "3 sin resolver seguidas". Se ha quitado:
  // resuelta_segun_modelo es siempre false desde que dejamos de fiarnos del
  // modelo, así que disparaba en el turno 4 de toda conversación, incluida una
  // de descubrimiento de regalo que no debe derivar.
  else if (turno >= MAX_TURNOS_SIN_RESOLVER) motivo = 'turno_5';
  else if (invitaAlContacto(respuesta)) motivo = 'invita_visita';

  if (!motivo) return { derivar: false, motivo: null, accion: null, acciones_secundarias: [] };

  const c = canales();

  // Horario desconocido: no se puede elegir canal por el reloj, así que se
  // ofrece el teléfono, que es el canal que siempre existe.
  const abierto = estado.conocido ? estado.abierto : true;

  // Al derivar se ofrece siempre el teléfono y, además, cómo llegar: mucha
  // gente prefiere pasarse antes que llamar.
  const comoLlegar = { tipo: 'como_llegar', valor: c.como_llegar, etiqueta: 'Cómo llegar' };
  const pagina = paginaDe(categoria);
  const secundarias = pagina ? [pagina, comoLlegar] : [comoLlegar];

  if (abierto) {
    return {
      derivar: true, motivo,
      accion: { tipo: 'telefono', valor: c.telefono.marcar, etiqueta: `Llamar al ${c.telefono.mostrar}` },
      acciones_secundarias: secundarias
    };
  }

  if (c.whatsapp.activo) {
    return {
      derivar: true, motivo,
      accion: { tipo: 'whatsapp', valor: c.whatsapp.marcar, etiqueta: 'Escribir por WhatsApp' },
      acciones_secundarias: secundarias
    };
  }

  // WhatsApp desactivado y tienda cerrada: se ofrece el teléfono para cuando
  // abran. No se promete que nadie conteste ahora.
  return {
    derivar: true, motivo,
    accion: { tipo: 'telefono', valor: c.telefono.marcar, etiqueta: `Llamar al ${c.telefono.mostrar}` },
    acciones_secundarias: secundarias
  };
}

const CON_PIEZA = new Set(['joyas', 'regalo', 'marcas']);

/**
 * Acciones para cuando NO se deriva.
 *
 * Antes, si no había derivación no salía ningún botón. Con una pregunta de
 * regalo (que a propósito no deriva, para no soltar el teléfono en el primer
 * mensaje) el cliente se quedaba sin nada donde seguir mirando.
 *
 * El coste de equivocarse aquí es asimétrico: un enlace de más no molesta a
 * nadie, uno de menos es un cliente que se va. Así que en toda categoría
 * comercial se ofrece su página, sin empujar al teléfono.
 *
 * Quien ya nombra la pieza ("quiero un collar para mi madre") está a un paso de
 * venir y no hay página a la que mandarle: se le dan el teléfono y cómo llegar.
 * No es una derivación, la conversación sigue. "Busco un regalo", sin más,
 * sigue respirando antes de eso.
 */
export function accionesSinDerivar(categoria, nombraPieza = false) {
  if (nombraPieza && CON_PIEZA.has(categoria)) {
    return [resolverAccion({ tipo: 'telefono' }), resolverAccion({ tipo: 'como_llegar' })];
  }
  if (!CATEGORIAS_COMERCIALES.has(categoria)) return [];
  const pagina = paginaDe(categoria);
  return pagina ? [pagina] : [];
}

// Convierte la acción sugerida por una respuesta fija en una acción real.
export function resolverAccion(sugerida, estado) {
  if (!sugerida) return null;
  const c = canales();
  if (sugerida.tipo === 'como_llegar') {
    return { tipo: 'como_llegar', valor: c.como_llegar, etiqueta: 'Cómo llegar' };
  }
  if (sugerida.tipo === 'telefono' || sugerida.tipo === 'auto') {
    return { tipo: 'telefono', valor: c.telefono.marcar, etiqueta: `Llamar al ${c.telefono.mostrar}` };
  }
  if (sugerida.tipo === 'pagina' && sugerida.valor) {
    return { tipo: 'pagina', valor: sugerida.valor, etiqueta: sugerida.etiqueta || 'Ver en la web' };
  }
  return null;
}

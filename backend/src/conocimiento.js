// Carga la información del cliente y la limpia ANTES de que llegue al modelo.
// Dos reglas del sprint 02: fuera comentarios y anotaciones internas, y fuera
// todo lo que esté pendiente de confirmar.
import negocio from '../clientes/ae-martinez/negocio.json';
import fijas from '../clientes/ae-martinez/respuestas-fijas.json';
import prohibido from '../clientes/ae-martinez/prohibido.json';
import promptMd from '../clientes/ae-martinez/prompt.md';
import serviciosMd from '../clientes/ae-martinez/servicios.md';
import marcasMd from '../clientes/ae-martinez/marcas.md';
import faqMd from '../clientes/ae-martinez/faq.md';

// Quita comentarios HTML y las secciones marcadas como internas.
// Se recorre línea a línea en vez de con una expresión regular: JavaScript no
// tiene \\Z y el ancla de fin de cadena con la bandera m da problemas.
export function soloPublico(markdown) {
  const sinComentarios = String(markdown).replace(/<!--[\s\S]*?-->/g, '');
  const salida = [];
  let dentroDeInterno = false;

  for (const linea of sinComentarios.split('\n')) {
    const encabezado = /^(#{1,6})\s+(.*)$/.exec(linea);
    if (encabezado) {
      dentroDeInterno = /\[INTERNO\]/i.test(encabezado[2]);
      if (dentroDeInterno) continue;
    }
    if (dentroDeInterno) continue;
    if (/\bPENDIENTE\b/.test(linea)) continue;   // nada sin confirmar viaja
    salida.push(linea);
  }

  return salida.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Las claves que empiezan por _ son notas para nosotros, no para el modelo.
function sinNotas(obj) {
  if (Array.isArray(obj)) return obj.map(sinNotas);
  if (obj && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([k]) => !k.startsWith('_'))
        .map(([k, v]) => [k, sinNotas(v)])
    );
  }
  return obj;
}

// Canales realmente disponibles. WhatsApp solo si está autorizado.
export function canales() {
  const c = negocio.contacto;
  return {
    telefono: { mostrar: c.telefono.mostrar, marcar: c.telefono.marcar, activo: true },
    whatsapp: {
      mostrar: c.whatsapp.mostrar,
      marcar: c.whatsapp.marcar,
      activo: c.whatsapp.pendiente_confirmacion !== true
    },
    como_llegar: c.como_llegar
  };
}

// Solo las entradas confirmadas de la capa 1.
export function respuestasFijas() {
  return fijas.entradas.filter(e => e.pendiente_confirmacion !== true);
}

export const reglas = prohibido;
export const datosNegocio = negocio;

export const CATEGORIAS = [
  'horario', 'ubicacion', 'como_llegar', 'aparcamiento', 'marcas',
  'servicios_taller', 'compostura', 'pilas_correas', 'grabado', 'tallas',
  'alianzas', 'pedida', 'diseno_medida', 'regalo', 'relojes', 'precio',
  'disponibilidad', 'tasacion', 'otro'
];

// El bloque de conocimiento que se le pasa al modelo, ya limpio.
export function bloqueConocimiento() {
  const n = sinNotas(negocio);
  delete n.contacto;           // el modelo no necesita, ni debe, ver teléfonos
  return [
    '## Datos del negocio',
    '```json',
    JSON.stringify(n, null, 1),
    '```',
    '',
    soloPublico(serviciosMd),
    '',
    soloPublico(marcasMd),
    '',
    soloPublico(faqMd)
  ].join('\n');
}

export const systemPrompt = soloPublico(promptMd);

// Bienvenida que mostrará el widget en el sprint 04, antes del primer mensaje.
// Es texto fijo: no pasa por el modelo y no consume ni una neurona. Mientras
// no exista el widget, el worker antepone la presentación corta.
export const BIENVENIDA = [
  // Sin emoji: la regla de marca es cero emojis en el HTML del sitio, y este
  // texto se pinta en la web. Si lo quieres de vuelta, es esta línea.
  '¡Hola! Soy el asistente virtual de IA de A&E Martínez Joyeros.',
  '',
  // Nada de "encontrar una joya": no hay catálogo en la web y esa frase
  // promete navegar por un escaparate que no existe. Lo que sí hace es
  // contar qué se puede hacer y preparar la visita.
  'Puedo contarte qué hacemos, resolver tus dudas y ayudarte a preparar tu visita a la tienda.',
  '',
  '¿En qué puedo ayudarte?'
].join('\n');

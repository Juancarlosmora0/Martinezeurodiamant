// CORS cerrado a los dominios reales.
//
// QUÉ PROTEGE Y QUÉ NO: CORS lo aplica el NAVEGADOR, no el worker. Impide que
// el JavaScript de otra web lea las respuestas de este worker, y nada más.
// Cualquiera puede seguir llamando a la API con curl, con Postman o desde un
// servidor, porque ahí no hay navegador que aplique la regla. Lo que protege la
// cuota de verdad es el límite de peticiones de limites.js, no esto.
//
// Sirve para una cosa concreta y útil: que nadie monte un chatbot en su web
// gastando las neuronas de A&E.

const ORIGENES = [
  'https://martinezeurodiamant.es',
  'https://www.martinezeurodiamant.es'
];

const BASE = {
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Debug',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin'
};

function esLocal(origen) {
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen);
}

function esPrevisualizacionVercel(origen) {
  // Las previsualizaciones de Vercel para este proyecto. Se acepta el subdominio
  // pero se ancla el final para que no valga cualquier-cosa-vercel.app.ejemplo.com
  return /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(origen);
}

/**
 * Cabeceras CORS para esta petición.
 * env.ENTORNO === 'desarrollo' añade localhost a la lista.
 */
export function cabecerasCors(request, env = {}) {
  const origen = request.headers.get('Origin') || '';
  const permitidos = [...ORIGENES];

  if (typeof env.ORIGENES_EXTRA === 'string' && env.ORIGENES_EXTRA.trim()) {
    for (const o of env.ORIGENES_EXTRA.split(',')) {
      const limpio = o.trim();
      if (limpio) permitidos.push(limpio);
    }
  }

  // localhost pasa SIEMPRE, también en producción. Una petición con
  // Origin: localhost solo la puede hacer una página servida desde el propio
  // ordenador de quien navega: ninguna web de internet puede falsificar eso.
  // No protege de nada tenerlo cerrado y rompe las pruebas con Live Server.
  const vale =
    permitidos.includes(origen) ||
    esPrevisualizacionVercel(origen) ||
    esLocal(origen);

  // Sin Origin (curl, una petición del propio servidor, /salud desde un
  // monitor) no hay nada que reflejar y tampoco nada que proteger: se responde
  // sin la cabecera.
  if (!origen) return { ...BASE };

  return vale ? { ...BASE, 'Access-Control-Allow-Origin': origen } : { ...BASE };
}

export function origenPermitido(request, env = {}) {
  const origen = request.headers.get('Origin');
  if (!origen) return true;
  return 'Access-Control-Allow-Origin' in cabecerasCors(request, env);
}

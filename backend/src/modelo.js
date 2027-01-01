// CAPA 3 — El modelo. Todo lo que depende del proveedor vive AQUÍ, para que
// cambiarlo sea tocar un archivo.
import { systemPrompt, bloqueConocimiento } from './conocimiento.js';

export const MODELO = '@cf/openai/gpt-oss-120b';
export const MAX_TOKENS = 2000;      // incluye los tokens de razonamiento
export const ESFUERZO = 'low';       // basta para un FAQ y gasta menos
export const TIMEOUT_MS = 20000;

const INSTRUCCION_SALIDA = `
## Cómo escribes

Responde en texto plano, sin markdown, sin listas y sin encabezados. Dos o tres
frases como mucho. Nada de JSON ni de etiquetas: solo lo que le dirías al
cliente de viva voz.
`.trim();

// Saca el texto del mensaje y DESCARTA el bloque de razonamiento, que la
// Responses API devuelve aparte y nunca debe salir al cliente.
export function extraerTexto(bruto) {
  if (!bruto) return { texto: '', forma: 'vacio' };
  if (typeof bruto === 'string') return { texto: bruto, forma: 'string' };

  if (Array.isArray(bruto.output)) {
    const partes = [];
    for (const item of bruto.output) {
      if (item?.type === 'reasoning') continue;           // nunca al cliente
      for (const c of (item?.content || [])) {
        if (typeof c?.text === 'string') partes.push(c.text);
      }
    }
    if (partes.length) return { texto: partes.join('\n').trim(), forma: 'output[]' };
  }
  if (typeof bruto.output_text === 'string') return { texto: bruto.output_text, forma: 'output_text' };
  if (typeof bruto.response === 'string') return { texto: bruto.response, forma: 'response' };
  const c = bruto.choices?.[0]?.message?.content;
  if (typeof c === 'string') return { texto: c, forma: 'choices[]' };

  return { texto: '', forma: 'desconocida' };
}

// La respuesta es texto. Si algún día viniera envuelta en JSON o en un bloque
// de código, se desenvuelve; pero ya no se le pide ni se depende de ello.
// Líneas de metadatos que el modelo no debe escribir y que, si las escribe,
// nunca pueden llegar al cliente.
const LINEA_META = /^\s*[*-]?\s*`?(categoria|categoría|resuelta_segun_modelo|resuelta|capa|accion|acción)`?\s*[:=]/i;

// El sistema ya antepone la presentación. Si el modelo la escribe también,
// sale duplicada, así que se corta la suya.
const PRESENTACION_MODELO = /^\s*(?:hola[,.!\s]*)?(?:soy|yo soy)\s+(?:el|la|un|una)\s+asistente[^.!?]*[.!?]\s*/i;

export function quitarPresentacion(texto) {
  return String(texto).replace(PRESENTACION_MODELO, '').trim();
}

export function quitarMetadatos(texto) {
  const lineas = String(texto).split('\n');
  while (lineas.length && (LINEA_META.test(lineas.at(-1)) || !lineas.at(-1).trim())) lineas.pop();
  return lineas.join('\n').trim();
}

export function interpretar(texto) {
  let limpio = quitarPresentacion(quitarMetadatos(String(texto).replace(/```(?:json)?/gi, '').trim()));
  if (limpio.startsWith('{') && limpio.endsWith('}')) {
    try {
      const d = JSON.parse(limpio);
      if (typeof d.respuesta === 'string' && d.respuesta.trim()) limpio = quitarMetadatos(d.respuesta.trim());
    } catch { /* se queda el texto tal cual */ }
  }
  return { respuesta: limpio, formato: 'texto' };
}

// instructions es IDÉNTICO en todas las llamadas: es el prefijo que Workers AI
// puede cachear. Los hechos del día cambian cada minuto, así que van en input,
// detrás del prefijo, y no lo invalidan.
// El prefijo estable va DELANTE y los hechos del día al FINAL, dentro de las
// instrucciones. Así la caché de Workers AI sigue cubriendo los ~5.200 tokens
// de cabecera, que es lo que se repite, y los hechos NO entran en el hilo de
// la conversación.
//
// Estuvieron un rato en el primer mensaje de input y fue un error: el modelo
// los leía como el tema del que se estaba hablando y respondía "llegáis antes
// del cierre a las 14:00" a alguien que preguntaba por su boda de septiembre.
let PREFIJO_CACHE = null;
function prefijoEstable() {
  if (PREFIJO_CACHE === null) {
    const [antes, despues] = systemPrompt.split('{{HECHOS}}');
    PREFIJO_CACHE = { antes, despues: [despues, '', bloqueConocimiento(), '', INSTRUCCION_SALIDA].join('\n') };
  }
  return PREFIJO_CACHE;
}

export function construirEntrada({ mensaje, historial, hechos }) {
  const p = prefijoEstable();
  const instructions = [
    p.antes, p.despues,
    '',
    '## Dónde estamos ahora mismo',
    '',
    'Esto es un dato de contexto, NO es parte de la conversación y el cliente',
    'no lo ha escrito. No lo menciones salvo que pregunten por el horario o por',
    'venir a la tienda. Si alguien pregunta si llega a tiempo para una fecha',
    'suya, habla de ESA fecha, nunca de la hora de cierre de hoy.',
    '',
    hechos
  ].join('\n');

  const input = [];
  for (const m of historial) {
    input.push({ role: m.rol === 'cliente' ? 'user' : 'assistant', content: m.texto });
  }
  input.push({ role: 'user', content: mensaje });
  return { instructions, input };
}

// Única función que habla con el proveedor.
export async function preguntarAlModelo(env, { mensaje, historial, hechos }) {
  const t0 = Date.now();
  const { instructions, input } = construirEntrada({ mensaje, historial, hechos });

  const corte = new Promise((_, rechazar) =>
    setTimeout(() => rechazar(new Error('timeout')), TIMEOUT_MS));

  let bruto;
  try {
    bruto = await Promise.race([
      env.AI.run(MODELO, {
        instructions,
        input,
        max_tokens: MAX_TOKENS,
        reasoning: { effort: ESFUERZO }
      }),
      corte
    ]);
  } catch (e) {
    const m = String(e?.message || e);
    // Cloudflare devuelve 429 en dos casos distintos que piden mensajes
    // distintos: cuota diaria agotada (hasta las 00:00 UTC no hay nada que
    // hacer) y modelo saturado (en un minuto suele ir).
    let error = 'error_modelo';
    if (m === 'timeout') error = 'timeout';
    else if (/quota|neuron|daily limit|free tier/i.test(m)) error = 'sin_cuota';
    else if (/429|capacity|overload|saturat|too many requests|rate limit/i.test(m)) error = 'saturado';
    return { ok: false, error, detalle: m.slice(0, 200), ms: Date.now() - t0 };
  }

  const { texto, forma } = extraerTexto(bruto);
  if (!texto) return { ok: false, error: 'respuesta_vacia', forma, ms: Date.now() - t0 };

  const d = interpretar(texto);
  const u = bruto?.usage || null;
  const cacheados = u?.prompt_tokens_details?.cached_tokens ?? u?.cached_tokens ?? null;
  return { ok: true, ...d, forma, ms: Date.now() - t0, uso: u, cacheados };
}

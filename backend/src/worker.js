// Asistente virtual de A&E Martínez Joyeros.
// Recorrido de una consulta: entrada -> capa 1 -> capa 2 -> capa 3 -> capa 4.
import { validarPeticion } from './entrada.js';
import { estadoHorario, hechosParaPrompt } from './horario.js';
import { resolverFija, avisoDeCierre } from './capa1.js';
import { preguntarAlModelo } from './modelo.js';
import { validar, respuestaDeSeguridad } from './capa4.js';
import { decidirDerivacion, resolverAccion, accionesSinDerivar } from './triaje.js';
import { categorizar, categorizarConversacion, nombraJoya } from './categorias.js';
import { BIENVENIDA } from './conocimiento.js';
import { cabecerasCors } from './cors.js';
import { permitirPeticion, permitirLlamadaAlModelo } from './limites.js';

const json = (datos, estado = 200, cors = {}) =>
  new Response(JSON.stringify(datos), {
    status: estado,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors }
  });

// Dice "de IA" explícitamente, igual que la bienvenida del widget.
const PRESENTACION = 'Soy el asistente virtual de IA de A&E Martínez Joyeros.';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = cabecerasCors(request, env);

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname === '/salud') return json({ ok: true }, 200, cors);
    // El widget pedirá la bienvenida aquí. Texto fijo, cero neuronas.
    if (url.pathname === '/bienvenida') return json({ texto: BIENVENIDA }, 200, cors);
    if (url.pathname !== '/chat') return json({ error: 'No encontrado.' }, 404, cors);
    if (request.method !== 'POST') return json({ error: 'Usa POST.' }, 405, cors);

    // Límite por IP. Va antes de leer el cuerpo: si alguien está inundando, no
    // conviene ni parsear su JSON.
    const ip = request.headers.get('CF-Connecting-IP') || '';
    const paso = permitirPeticion(ip);
    if (!paso.ok) {
      return json({
        error: 'Demasiadas consultas seguidas.',
        respuesta: 'Has escrito muy rápido y necesito un momento. Espera unos segundos y vuelve a preguntarme, o llámanos y te atendemos al momento.',
        reintentar_en: paso.esperaSegundos
      }, 429, { ...cors, 'Retry-After': String(paso.esperaSegundos) });
    }

    let cuerpo;
    try {
      cuerpo = await request.json();
    } catch {
      return json({ error: 'JSON no válido.' }, 400, cors);
    }

    const v = validarPeticion(cuerpo);
    if (!v.ok) return json({ error: v.error }, 400, cors);

    const depurar = request.headers.get('X-Debug') === '1';
    // La categoría sale del mensaje del cliente y de su conversación, nunca de
    // lo que diga el modelo.
    const categoria = categorizarConversacion(v.mensaje, v.historial);
    const t0 = Date.now();
    const estado = estadoHorario();
    const diag = { horario_conocido: estado.conocido, abierto: estado.abierto ?? null };

    // --- CAPA 1 -----------------------------------------------------------
    const fija = resolverFija(v.mensaje, estado, v.turno, v.presentado);
    let salida;

    if (fija) {
      salida = {
        respuesta: fija.respuesta,
        categoria: fija.categoria,
        resuelta: true,   // la capa 1 responde completo por construcción
        capa: 1
      };
      diag.capa = 1;
      diag.ia = false;
    } else {
      // --- CAPAS 2 y 3 ----------------------------------------------------
      // Techo diario de llamadas al modelo. Se comprueba aquí, después de la
      // capa 1, porque las respuestas fijas no gastan cuota y deben seguir
      // funcionando aunque el techo esté alcanzado.
      const cupo = permitirLlamadaAlModelo();
      if (!cupo.ok) {
        const accion = resolverAccion({ tipo: 'telefono' }, estado);
        const c = 'Hoy ya no puedo atenderte por aquí. Llámanos y te atendemos encantados.';
        return json({
          respuesta: (v.turno <= 1 && !v.presentado) ? `${PRESENTACION} ${c}` : c,
          categoria,
          accion,
          acciones_secundarias: [],
          derivacion: { derivada: true, motivo: 'techo_diario' },
          resuelta: false,
          capa: 0,
          ...(depurar ? { diagnostico: { ...diag, ms_total: Date.now() - t0 } } : {})
        }, 200, cors);
      }

      const hechos = hechosParaPrompt(estado);
      const r = await preguntarAlModelo(env, {
        mensaje: v.mensaje,
        historial: v.historial,
        hechos
      });

      diag.capa = 3;
      diag.ia = true;
      diag.ms_modelo = r.ms;
      diag.forma_respuesta = r.forma || null;
      diag.formato = r.formato || null;
      diag.uso = r.uso || null;
      diag.tokens_cacheados = r.cacheados ?? null;

      if (!r.ok) {
        diag.error_modelo = r.error;
        const MENSAJES = {
          sin_cuota: 'Hoy ya no puedo atenderte por aquí. Llámanos y te atendemos encantados.',
          saturado: 'Ahora mismo estoy saturado. Prueba otra vez en un minuto, o llámanos y te atendemos.',
          timeout: 'He tardado demasiado en responderte. Vuelve a intentarlo, o llámanos.'
        };
        const c = MENSAJES[r.error] || 'Se me ha complicado la respuesta. Si quieres, llámanos y te lo vemos en un momento.';
        const accion = resolverAccion({ tipo: 'telefono' }, estado);
        return json({
          respuesta: (v.turno <= 1 && !v.presentado) ? `${PRESENTACION} ${c}` : c,
          categoria,
          accion,
          derivacion: { derivada: true, motivo: `fallo:${r.error}` },
          resuelta: false,
          capa: 0,
          ...(depurar ? { diagnostico: { ...diag, ms_total: Date.now() - t0 } } : {})
        }, 200, cors);
      }

      // --- CAPA 4 ---------------------------------------------------------
      const check = validar(r.respuesta, { anio: estado.ahora?.anio });
      diag.capa4 = check.ok ? null : check.regla;

      // Si la capa 4 bloquea, se pierde la respuesta entera. Cuando el
      // cliente ha nombrado un día en el que la tienda cierra, ese dato es
      // seguro, lo tenemos calculado y es justo lo que necesita saber: se
      // antepone a la respuesta de seguridad.
      let texto = r.respuesta;
      if (!check.ok) {
        const aviso = avisoDeCierre(v.mensaje, estado);
        texto = aviso ? `${aviso} ${respuestaDeSeguridad}` : respuestaDeSeguridad;
        diag.aviso_cierre = Boolean(aviso);
      }

      salida = {
        respuesta: texto,
        categoria,
        resuelta: false,  // con el modelo nunca se da por resuelta sin señal externa
        capa: check.ok ? 3 : 4
      };
    }

    // El asistente se presenta en el primer mensaje, venga de donde venga,
    // salvo que el widget ya haya mostrado la bienvenida.
    if (v.turno <= 1 && !v.presentado && !salida.respuesta.startsWith('Soy el asistente')) {
      salida.respuesta = `${PRESENTACION} ${salida.respuesta}`;
    }

    // --- DERIVACIÓN -------------------------------------------------------
    const sinResolver = Number.isInteger(cuerpo.sin_resolver_seguidas) ? cuerpo.sin_resolver_seguidas : 0;
    const d = decidirDerivacion({
      mensaje: v.mensaje,
      categoria: salida.categoria,
      resueltaSegunModelo: salida.resuelta,
      turno: v.turno,
      sinResolverSeguidas: sinResolver,
      estado,
      respuesta: salida.respuesta,
      categoriasPrevias: v.historial.filter(m => m.rol === 'cliente').map(m => categorizar(m.texto))
    });

    const accion = d.derivar
      ? d.accion
      : (fija ? resolverAccion(fija.accionSugerida, estado) : null);

    return json({
      respuesta: salida.respuesta,
      categoria: salida.categoria,
      accion,
      acciones_secundarias: d.derivar
        ? (d.acciones_secundarias || [])
        : accionesSinDerivar(salida.categoria, nombraJoya(v.mensaje)),
      derivacion: { derivada: d.derivar, motivo: d.motivo },
      resuelta: salida.resuelta,
      capa: salida.capa,
      ...(depurar ? { diagnostico: { ...diag, ms_total: Date.now() - t0 } } : {})
    }, 200, cors);
  }
};

/* =========================================================================
   Asistente virtual de A&E Martínez Joyeros — widget
   -------------------------------------------------------------------------
   Sin frameworks, sin CDN, sin dependencias. Un solo archivo.

   Configuración: la URL del worker se lee del propio <script>, para poder
   cambiarla sin tocar este archivo:

     <script src="asistente.js" data-api="https://ae-martinez-asistente.TU-SUBDOMINIO.workers.dev" defer></script>

   Enganches opcionales en el HTML (ya existen en index.html):
     - <div id="asistente-ia" hidden>   -> se convierte en un bloque de entrada
     - [data-accion="asistente-joyeria-personalizada"] -> abre el chat con una
       pregunta ya escrita. El href del enlace se conserva como alternativa si
       el JavaScript falla.

   SEGURIDAD: nada de lo que devuelve el servidor se inserta como HTML. Todo
   el texto va por textContent y las direcciones de los botones se comprueban
   antes de asignarlas.
   ========================================================================= */

(function () {
  'use strict';

  var script = document.currentScript;
  var API = (script && script.dataset.api) || '';
  if (API) API = API.replace(/\/+$/, '');

  // Ruta del monograma A&E. Se puede cambiar desde el <script> con
  // data-logo="..." sin tocar este archivo. Absoluta a propósito, para que
  // funcione también en 404.html servida desde cualquier subcarpeta.
  var LOGO = (script && script.dataset.logo) || '/imagenes/branding/android-chrome-192x192.png';

  // Una respuesta en 15 milisegundos no parece pensada, parece un truco. Se
  // deja el indicador puesto al menos este tiempo aunque ya haya respuesta.
  var ESPERA_MINIMA = 1200;

  var LIMITE_MENSAJE = 500;
  var LIMITE_HISTORIAL = 10;
  var MAX_TURNOS = 30;

  var BIENVENIDA_ALTERNATIVA =
    'Hola. Soy el asistente virtual de IA de A&E Martínez Joyeros.\n\n' +
    'Puedo contarte qué hacemos, resolver tus dudas y ayudarte a preparar tu visita a la tienda.\n\n' +
    '¿En qué puedo ayudarte?';

  var TELEFONO_MOSTRAR = '918 82 54 47';
  var TELEFONO_MARCAR = '+34918825447';

  var SUGERENCIAS = [
    '¿Qué horario tenéis?',
    'Busco un regalo',
    '¿Hacéis alianzas a medida?',
    '¿Cambiáis la pila de un reloj?'
  ];

  // --- Estado de la conversación ------------------------------------------
  var estado = {
    abierto: false,
    enviando: false,
    presentado: false,
    turno: 0,
    sinResolverSeguidas: 0,
    historial: [],          // [{ rol, texto }]
    bienvenidaPedida: false
  };

  var el = {};   // referencias al DOM

  // --- Utilidades ----------------------------------------------------------

  function crear(etiqueta, clase, texto) {
    var n = document.createElement(etiqueta);
    if (clase) n.className = clase;
    if (texto != null) n.textContent = texto;
    return n;
  }

  function horaAhora() {
    var d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // Solo se aceptan estos esquemas en los botones. Las direcciones las genera
  // el worker a partir de negocio.json, pero no se da por supuesto.
  function enlaceSeguro(valor) {
    if (typeof valor !== 'string') return null;
    var v = valor.trim();
    if (/^tel:\+?[0-9\s-]{6,20}$/i.test(v)) return v;
    if (/^https?:\/\//i.test(v)) {
      try {
        var u = new URL(v);
        return (u.protocol === 'http:' || u.protocol === 'https:') ? u.href : null;
      } catch (e) { return null; }
    }
    // Un teléfono a secas llega como "+34918825447"
    if (/^\+?[0-9]{6,15}$/.test(v)) return 'tel:' + v;
    return null;
  }

  function aparcarFoco(nodo) {
    if (nodo && typeof nodo.focus === 'function') {
      try { nodo.focus({ preventScroll: true }); } catch (e) { nodo.focus(); }
    }
  }

  // --- Construcción del panel ---------------------------------------------

  function construir() {
    var panel = crear('section', 'ia-panel');
    panel.id = 'ia-panel';
    panel.hidden = true;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'ia-titulo');

    // Cabecera
    var cabecera = crear('div', 'ia-cabecera');
    var textos = crear('div', 'ia-cabecera__textos');
    var titulo = crear('h2', 'ia-cabecera__titulo', 'A&E Martínez Joyeros');
    titulo.id = 'ia-titulo';
    // Igual que en EME: decir de entrada de qué sabe.
    var alcance = crear('p', 'ia-cabecera__alcance',
      'Horarios, servicios, encargos y cómo llegar');
    textos.appendChild(titulo);
    textos.appendChild(alcance);

    var cerrar = crear('button', 'ia-cerrar', '\u2715');
    cerrar.type = 'button';
    cerrar.setAttribute('aria-label', 'Cerrar el asistente');

    cabecera.appendChild(textos);
    cabecera.appendChild(cerrar);

    // Hilo
    var hilo = crear('div', 'ia-hilo');
    hilo.setAttribute('role', 'log');
    hilo.setAttribute('aria-live', 'polite');
    hilo.setAttribute('aria-relevant', 'additions');

    // "Revisando" con tres puntos que laten: se lee como alguien trabajando,
    // no como una barra de carga.
    var esperando = crear('div', 'ia-esperando');
    esperando.hidden = true;
    esperando.setAttribute('aria-live', 'polite');
    esperando.appendChild(crear('span', 'ia-esperando__texto', 'Revisando'));
    var puntos = crear('span', 'ia-esperando__puntos');
    puntos.setAttribute('aria-hidden', 'true');
    for (var i = 0; i < 3; i++) puntos.appendChild(crear('span', 'ia-punto'));
    esperando.appendChild(puntos);

    // Sugerencias
    var sugerencias = crear('div', 'ia-sugerencias');
    SUGERENCIAS.forEach(function (s) {
      var b = crear('button', 'ia-sugerencia', s);
      b.type = 'button';
      b.addEventListener('click', function () { enviar(s); });
      sugerencias.appendChild(b);
    });

    // Pie
    var pie = crear('div', 'ia-pie');
    var forma = crear('form', 'ia-forma');

    var etiqueta = crear('label', 'ia-oculto', 'Escribe tu consulta');
    etiqueta.setAttribute('for', 'ia-campo');

    var campo = crear('textarea', 'ia-campo');
    campo.id = 'ia-campo';
    campo.rows = 1;
    campo.maxLength = LIMITE_MENSAJE;
    campo.placeholder = 'Escribe tu consulta\u2026';

    var enviarBtn = crear('button', 'ia-enviar', 'Enviar');
    enviarBtn.type = 'submit';

    forma.appendChild(etiqueta);
    forma.appendChild(campo);
    forma.appendChild(enviarBtn);

    // Una linea: es lo ultimo que se lee antes de escribir, y con el teclado
    // abierto tres lineas se comian el sitio de la conversacion.
    var aviso = crear('p', 'ia-aviso',
      'Asistente automático. Los encargos, precios y plazos se confirman en la tienda.');

    pie.appendChild(forma);
    pie.appendChild(aviso);

    panel.appendChild(cabecera);
    panel.appendChild(hilo);
    panel.appendChild(esperando);
    panel.appendChild(sugerencias);
    panel.appendChild(pie);

    // Lanzador
    var lanzador = crear('button', 'ia-lanzador');
    lanzador.type = 'button';
    lanzador.setAttribute('aria-controls', 'ia-panel');
    lanzador.setAttribute('aria-expanded', 'false');
    // El lanzador es una pastilla con el monograma y una burbuja, no un
    // botón suelto: así se lee como alguien que te habla y no como un
    // añadido pegado a la web. El "A&E" va en texto, no en imagen: se ve
    // nítido a cualquier tamaño y no añade ninguna petición al servidor.
    lanzador.setAttribute('aria-label', 'Abrir el asistente de A&E Martínez Joyeros');
    var marca = crear('span', 'ia-lanzador__marca');
    marca.setAttribute('aria-hidden', 'true');
    var logo = document.createElement('img');
    logo.src = LOGO;
    logo.alt = '';
    logo.width = 192;
    logo.height = 192;
    // Si la imagen no carga, queda el monograma en texto: nunca un icono roto.
    logo.addEventListener('error', function () {
      marca.removeChild(logo);
      marca.textContent = 'A&E';
      marca.className = 'ia-lanzador__marca ia-lanzador__marca--texto';
    });
    marca.appendChild(logo);
    lanzador.appendChild(marca);
    lanzador.appendChild(crear('span', 'ia-lanzador__burbuja', '¿En qué puedo ayudarte?'));

    // Velo. Oscurece la web de detrás y cierra al tocarlo, que es lo que
    // todo el mundo intenta hacer primero.
    var velo = crear('button', 'ia-velo');
    velo.type = 'button';
    velo.hidden = true;
    velo.setAttribute('aria-label', 'Cerrar el asistente');
    velo.setAttribute('tabindex', '-1');

    document.body.appendChild(lanzador);
    document.body.appendChild(velo);
    document.body.appendChild(panel);

    el = {
      panel: panel, hilo: hilo, campo: campo, enviar: enviarBtn,
      esperando: esperando, sugerencias: sugerencias, lanzador: lanzador,
      cerrar: cerrar, forma: forma, velo: velo
    };

    // Eventos
    lanzador.addEventListener('click', function () { abrir(); });
    cerrar.addEventListener('click', function () { cerrarPanel(); });
    velo.addEventListener('click', function () { cerrarPanel(); });

    forma.addEventListener('submit', function (ev) {
      ev.preventDefault();
      enviar(campo.value);
    });

    // Intro envía, Mayúsculas+Intro hace salto de línea.
    campo.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        enviar(campo.value);
      }
    });

    // iOS tarda un momento en levantar el teclado: se vuelve a medir despues.
    campo.addEventListener('focus', function () {
      setTimeout(medirViewportSuave, 120);
      setTimeout(medirViewportSuave, 400);
    });

    campo.addEventListener('input', function () {
      campo.style.height = 'auto';
      campo.style.height = Math.min(campo.scrollHeight, 120) + 'px';
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && estado.abierto) cerrarPanel();
    });
  }

  // --- Pintado -------------------------------------------------------------

  // Los botones viven solo en la última respuesta. Si se dejan en todas, una
  // conversación de cinco turnos acaba con cinco botones de "Llamar" apilados
  // y el que importa, el de abajo, pierde fuerza.
  function limpiarAccionesAnteriores() {
    var viejas = el.hilo.querySelectorAll('.ia-acciones');
    Array.prototype.forEach.call(viejas, function (n) {
      if (n.parentNode) n.parentNode.removeChild(n);
    });
  }

  function pintarMensaje(rol, texto, acciones) {
    if (acciones && acciones.length) limpiarAccionesAnteriores();
    var div = crear('div', 'ia-mensaje ia-mensaje--' + rol);
    div.appendChild(crear('p', 'ia-mensaje__texto', texto));
    div.appendChild(crear('span', 'ia-mensaje__hora', horaAhora()));

    if (acciones && acciones.length) {
      var caja = crear('div', 'ia-acciones');
      acciones.forEach(function (a, i) {
        if (!a || !a.etiqueta) return;
        var href = enlaceSeguro(a.valor);
        if (!href) return;
        var b = crear('a', 'ia-accion' + (i === 0 ? ' ia-accion--principal' : ''), a.etiqueta);
        b.href = href;
        if (/^https?:/i.test(href)) {
          b.target = '_blank';
          b.rel = 'noopener noreferrer';
        }
        caja.appendChild(b);
      });
      if (caja.childNodes.length) div.appendChild(caja);
    }

    el.hilo.appendChild(div);
    el.hilo.scrollTop = el.hilo.scrollHeight;
    return div;
  }

  var tEsperaDesde = 0;

  function mostrarEsperando(si) {
    el.esperando.hidden = !si;
    if (si) {
      tEsperaDesde = Date.now();
      el.hilo.scrollTop = el.hilo.scrollHeight;
    }
  }

  // Espera lo que falte para llegar a ESPERA_MINIMA y entonces sigue.
  function trasLaEspera(seguir) {
    var falta = ESPERA_MINIMA - (Date.now() - tEsperaDesde);
    if (falta > 0) setTimeout(seguir, falta);
    else seguir();
  }

  function bloquear(si) {
    estado.enviando = si;
    el.enviar.disabled = si;
    el.campo.disabled = si;
  }

  // --- Apertura y cierre ---------------------------------------------------

  function abrir(textoInicial) {
    if (!estado.abierto) {
      estado.abierto = true;
      el.velo.hidden = false;
      el.panel.hidden = false;
      el.lanzador.hidden = true;
      el.lanzador.setAttribute('aria-expanded', 'true');
      document.body.classList.add('ia-abierto');
      medirViewport();
      pedirBienvenida();
    }
    if (textoInicial) {
      enviar(textoInicial);
    } else {
      aparcarFoco(el.campo);
    }
  }

  function cerrarPanel() {
    estado.abierto = false;
    el.panel.hidden = true;
    el.velo.hidden = true;
    el.lanzador.hidden = false;
    el.lanzador.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('ia-abierto');
    aparcarFoco(el.lanzador);
  }

  // La bienvenida es texto fijo del servidor: no pasa por el modelo y no gasta
  // cuota. Si el worker no contesta, se usa la copia local.
  function pedirBienvenida() {
    if (estado.bienvenidaPedida) return;
    estado.bienvenidaPedida = true;

    function poner(texto) {
      pintarMensaje('asistente', texto, null);
      estado.presentado = true;
    }

    if (!API) { poner(BIENVENIDA_ALTERNATIVA); return; }

    fetch(API + '/bienvenida', { method: 'GET' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { poner((d && d.texto) || BIENVENIDA_ALTERNATIVA); })
      .catch(function () { poner(BIENVENIDA_ALTERNATIVA); });
  }

  // --- Envío ---------------------------------------------------------------

  function enviar(textoBruto) {
    if (estado.enviando) return;

    var texto = String(textoBruto || '').trim();
    if (!texto) return;
    if (texto.length > LIMITE_MENSAJE) texto = texto.slice(0, LIMITE_MENSAJE);

    if (estado.turno >= MAX_TURNOS) {
      pintarMensaje('asistente',
        'Llevamos ya una conversación larga. Para seguir, llámanos y te atendemos con calma.',
        [{ tipo: 'telefono', valor: TELEFONO_MARCAR, etiqueta: 'Llamar al ' + TELEFONO_MOSTRAR }]);
      return;
    }

    if (!estado.abierto) abrir();

    el.sugerencias.hidden = true;
    pintarMensaje('cliente', texto, null);
    el.campo.value = '';
    el.campo.style.height = 'auto';

    estado.turno += 1;
    bloquear(true);
    mostrarEsperando(true);

    var cuerpo = {
      mensaje: texto,
      historial: estado.historial.slice(-LIMITE_HISTORIAL),
      turno: estado.turno,
      presentado: estado.presentado,
      sin_resolver_seguidas: estado.sinResolverSeguidas
    };

    // El historial se actualiza ya, para que el turno siguiente lo lleve
    // aunque este falle.
    estado.historial.push({ rol: 'cliente', texto: texto });

    if (!API) { trasLaEspera(function () { fallo('sin_api'); }); return; }

    fetch(API + '/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    })
      .then(function (r) {
        return r.json()
          .catch(function () { return null; })
          .then(function (d) { return { estado: r.status, datos: d }; });
      })
      .then(function (res) { trasLaEspera(function () { pintarRespuesta(res); }); })
      .catch(function () { trasLaEspera(function () { fallo('red'); }); });
  }

  function pintarRespuesta(res) {
    {
        mostrarEsperando(false);
        bloquear(false);

        var d = res.datos;

        // 429 trae su propio texto para el cliente.
        if (res.estado === 429 && d && d.respuesta) {
          pintarMensaje('asistente', d.respuesta, [
            { tipo: 'telefono', valor: TELEFONO_MARCAR, etiqueta: 'Llamar al ' + TELEFONO_MOSTRAR }
          ]);
          return;
        }

        if (!d || typeof d.respuesta !== 'string') { fallo('respuesta_vacia'); return; }

        var acciones = [];
        if (d.accion) acciones.push(d.accion);
        if (Array.isArray(d.acciones_secundarias)) {
          acciones = acciones.concat(d.acciones_secundarias);
        }

        pintarMensaje('asistente', d.respuesta, acciones);
        estado.presentado = true;
        estado.historial.push({ rol: 'asistente', texto: d.respuesta });
        estado.sinResolverSeguidas = d.resuelta ? 0 : estado.sinResolverSeguidas + 1;
        aparcarFoco(el.campo);
    }
  }

  // Si algo se rompe, el cliente no se queda colgado: se le da el teléfono.
  function fallo() {
    mostrarEsperando(false);
    bloquear(false);
    pintarMensaje('asistente',
      'Ahora mismo no puedo responderte por aquí. Llámanos y te atendemos encantados.',
      [{ tipo: 'telefono', valor: TELEFONO_MARCAR, etiqueta: 'Llamar al ' + TELEFONO_MOSTRAR }]);
  }

  // --- Enganches del HTML existente ---------------------------------------

  function engancharHtml() {
    // Tarjeta de joyería personalizada: abre el chat con la pregunta escrita.
    // Si este JavaScript no llega a cargar, el href del enlace sigue siendo la
    // alternativa, que es justo para lo que está puesto.
    var disparadores = document.querySelectorAll('[data-accion="asistente-joyeria-personalizada"]');
    Array.prototype.forEach.call(disparadores, function (n) {
      n.addEventListener('click', function (ev) {
        ev.preventDefault();
        abrir('Quiero una joya personalizada. ¿Cómo funciona?');
      });
    });

    // Enganche generico: cualquier elemento con data-accion="abrir-asistente"
    // abre el chat. Sirve para enlazar el asistente desde cualquier sitio de
    // la web sin tocar este archivo.
    var genericos = document.querySelectorAll('[data-accion="abrir-asistente"]');
    Array.prototype.forEach.call(genericos, function (n) {
      n.addEventListener('click', function (ev) {
        ev.preventDefault();
        abrir();
      });
    });

    // Bloque de entrada en la portada.
    var bloque = document.getElementById('asistente-ia');
    if (!bloque) return;

    bloque.hidden = false;
    var b = crear('button', 'ia-accion ia-accion--principal', 'Pregúntanos lo que quieras');
    b.type = 'button';
    b.addEventListener('click', function () { abrir(); });
    bloque.appendChild(b);
  }

  // --- El teclado del movil ------------------------------------------------
  //
  // iOS no encoge la pantalla cuando abre el teclado: lo pone por encima. Un
  // panel position:fixed sigue midiendo la pantalla entera, la pagina se
  // desplaza por debajo y asoman las fotos de la web. Parecia roto.
  //
  // window.visualViewport si sabe cuanto sitio queda libre de verdad. Se
  // publica en dos variables y el CSS dimensiona la lamina con ellas, asi que
  // encoge y se queda justo encima del teclado.
  var vvPendiente = false;

  function medirViewport() {
    var vv = window.visualViewport;
    var raiz = document.documentElement.style;
    if (!vv) {
      // Navegadores sin visualViewport: la pantalla entera, como siempre.
      raiz.setProperty('--ia-vv-alto', window.innerHeight + 'px');
      raiz.setProperty('--ia-vv-top', '0px');
      return;
    }
    raiz.setProperty('--ia-vv-alto', Math.round(vv.height) + 'px');
    // offsetTop es lo que iOS ha desplazado la ventana hacia arriba.
    raiz.setProperty('--ia-vv-top', Math.round(vv.offsetTop) + 'px');

    // LO QUE TAPA EL TECLADO, medido desde abajo.
    //
    // Un position:fixed se coloca respecto a la ventana ENTERA, que en iOS no
    // encoge con el teclado. Calcular solo la altura dejaba una franja entre
    // el panel y el teclado por donde asomaba la web y la barra de Safari.
    // Anclando el panel a esta distancia, no hay hueco posible.
    var tapado = window.innerHeight - (vv.offsetTop + vv.height);
    raiz.setProperty('--ia-vv-abajo', Math.max(Math.round(tapado), 0) + 'px');

    // Compacto cuando de verdad queda poco sitio. Antes miraba solo el alto de
    // la ventana y con el teclado abierto no se activaba: la cabecera, las
    // sugerencias y el pie sumaban mas que el panel y el campo se salia fuera.
    var libre = vv.height - Math.max(tapado, 0);
    if (el.panel) {
      el.panel.classList.toggle('ia-panel--compacto', libre < 560 || tapado > 120);
    }
  }

  // El teclado dispara resize y scroll muchas veces seguidas mientras sube.
  function medirViewportSuave() {
    if (vvPendiente) return;
    vvPendiente = true;
    requestAnimationFrame(function () {
      vvPendiente = false;
      medirViewport();
      // Con el panel mas bajo, el ultimo mensaje tiene que seguir a la vista.
      if (estado.abierto && el.hilo) el.hilo.scrollTop = el.hilo.scrollHeight;
    });
  }

  function vigilarViewport() {
    medirViewport();
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', medirViewportSuave);
      window.visualViewport.addEventListener('scroll', medirViewportSuave);
    }
    window.addEventListener('orientationchange', medirViewportSuave);
    window.addEventListener('resize', medirViewportSuave);
  }

  // --- Convivencia con el aviso de cookies --------------------------------
  //
  // El aviso de cookies es position:fixed abajo con z-index 999999, y se
  // muestra cambiando el estilo en linea desde scripts.js, sin clase. Tapaba
  // el lanzador y, con el panel abierto, el campo de escribir. Le pasaba a
  // todo visitante nuevo, que es justo el que mas falta hace que pueda
  // preguntar.
  //
  // En vez de tocar la web, el widget se aparta: publica la altura ocupada en
  // --ia-hueco-inferior y el CSS la suma. Cuando el aviso se acepta, vuelve a
  // cero. Si algun dia desaparece ese aviso, esto no estorba.
  function vigilarAvisoInferior() {
    var aviso = document.getElementById('cookie-banner');
    if (!aviso) return;

    function medir() {
      var r = aviso.getBoundingClientRect();
      // Visible = su borde superior esta dentro de la ventana.
      var visible = r.height > 0 && r.top < (window.innerHeight - 2);
      document.documentElement.style.setProperty(
        '--ia-hueco-inferior', visible ? Math.round(r.height) + 'px' : '0px');
    }

    medir();
    aviso.addEventListener('transitionend', medir);
    window.addEventListener('resize', medir);
    // scripts.js lo muestra con un setTimeout de 2 segundos y lo oculta
    // escribiendo style.transform: un observador del atributo lo pilla.
    if (window.MutationObserver) {
      new MutationObserver(medir).observe(aviso, {
        attributes: true, attributeFilter: ['style', 'class']
      });
    }
  }

  function arrancar() {
    construir();
    engancharHtml();
    vigilarAvisoInferior();
    vigilarViewport();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', arrancar);
  } else {
    arrancar();
  }
})();

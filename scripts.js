// ===== HORARIO, FESTIVOS Y VACACIONES =====
// Tramos de apertura por día de la semana (0 = domingo ... 6 = sábado)
const HORARIO = {
  0: [],
  1: [['10:00', '14:00'], ['17:00', '20:00']],
  2: [['10:00', '14:00'], ['17:00', '20:00']],
  3: [['10:00', '14:00'], ['17:00', '20:00']],
  4: [['10:00', '14:00'], ['17:00', '20:00']],
  5: [['10:00', '14:00'], ['17:00', '20:00']],
  6: [['10:00', '14:00']]
};

// ATENCIÓN: MIENTRAS NO SE CARGUEN AQUÍ LOS FESTIVOS Y LAS VACACIONES, EL
// INDICADOR DE LA BARRA SUPERIOR PUEDE DECIR "ABIERTO" UN DÍA DE CIERRE.
//
// Días sueltos de cierre. Formato 'AAAA-MM-DD', entre comillas y separados por
// comas: ['AAAA-MM-DD', 'AAAA-MM-DD']. Hay que revisarla cada año: nacionales,
// autonómicos de Madrid y locales de Alcalá de Henares.
const FESTIVOS_CIERRE = [
  '2027-01-01', // Año Nuevo
  '2027-01-06', // Reyes
  '2027-03-19', // San José
  '2027-03-25', // Jueves Santo
  '2027-03-26', // Viernes Santo
  '2027-05-01', // Fiesta del Trabajo (sábado)
  '2027-08-06', // Santos Niños, festivo local
  '2027-08-16', // Asunción, trasladada al lunes
  '2027-10-09', // Bautismo de Cervantes, festivo local (sábado)
  '2027-10-12', // Fiesta Nacional
  '2027-11-01', // Todos los Santos
  '2027-12-06', // Constitución
  '2027-12-08', // Inmaculada
  '2027-12-25'  // Navidad (sábado)
];

// Cierres de varios días seguidos. El primer y el último día también cuentan
// como cerrados: [{ desde: 'AAAA-MM-DD', hasta: 'AAAA-MM-DD' }]
const VACACIONES_CIERRE = [];

// Espera a que el DOM esté completamente cargado
document.addEventListener('DOMContentLoaded', () => {

  // Año automático en footer
  const yearSpan = document.getElementById("year");
  if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
  }

  // Menú hamburguesa accesible
  const hamburger = document.getElementById('hamburger');
  const navList = document.getElementById('menu'); // Apuntamos al <ul> con id "menu"
  
  if (hamburger && navList) {
    hamburger.addEventListener('click', () => {
      // Alterna la clase 'active' en la lista <ul>
      const open = navList.classList.toggle('active');
      
      // Actualiza el atributo ARIA para accesibilidad
      hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    // Opcional: Cierra el menú si se hace clic en un enlace (útil en 'one-page')
    navList.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        if (navList.classList.contains('active')) {
          navList.classList.remove('active');
          hamburger.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

 // Reveal on scroll (Efecto de aparición)
const reveals = document.querySelectorAll('.reveal');

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('in'); // ← cambio clave ('show' → 'in')
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });

  reveals.forEach((el) => io.observe(el));
} else {
  // Si IntersectionObserver no es compatible (navegadores muy antiguos)
  reveals.forEach((el) => el.classList.add('in'));
}
}); // Fin del 'DOMContentLoaded'
// ===== CATEGORÍAS — Interacciones & Accesibilidad =====
(function(){
  const grid = document.querySelector('.categorias-grid');
  if (!grid) return;

  // a) Scroll suave a la sección destino
  grid.addEventListener('click', function(e){
    const a = e.target.closest('a.cat-card[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href').slice(1);
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      history.replaceState(null, "", '#' + id);
      // Opcional: resaltar destino
      target.classList.add('highlight');
      setTimeout(()=> target.classList.remove('highlight'), 800);
    }
  });

  // b) Aparición suave (IntersectionObserver)
  const cards = Array.from(document.querySelectorAll('.cat-card'));
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (!prefersReduced && 'IntersectionObserver' in window) {
    cards.forEach(c=> c.classList.add('is-hidden'));
    const io = new IntersectionObserver((entries)=>{
      entries.forEach(entry=>{
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          entry.target.classList.remove('is-hidden');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    cards.forEach(c=> io.observe(c));
  }

  // c) Accesibilidad: si se navega con teclado, muestra focus
  document.addEventListener('keydown', (ev)=>{
    if (ev.key === 'Tab') document.body.classList.add('using-keyboard');
  });
})();
// --- Scroll a anclas de la misma página, también con "index.html#..." desde "/" ---
// Sin "behavior": manda el CSS, que lo desactiva con prefers-reduced-motion
(function () {
  const ruta = url => url.pathname.replace(/index\.html$/, '');

  // Si el destino es una pregunta plegada (<details>), se abre al llegar:
  // con la página recién cargada, con atrás/adelante y al pulsar el enlace
  const abrirSiEsPregunta = el => { if (el && el.tagName === 'DETAILS') el.open = true; };
  const abrirPorHash = () => abrirSiEsPregunta(document.getElementById(location.hash.slice(1)));
  abrirPorHash();
  window.addEventListener('hashchange', abrirPorHash);

  document.querySelectorAll('a[href*="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const url = new URL(a.href);
      if (url.origin !== location.origin || ruta(url) !== ruta(location)) return;
      if (url.hash.length <= 1) return; // href="#" vacío: no es un ancla real
      const el = document.getElementById(url.hash.slice(1));
      if (!el) return;
      e.preventDefault();
      abrirSiEsPregunta(el);
      // En el siguiente fotograma: el menú móvil ya se ha cerrado
      requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }));
    });
  });
})();
// === Sticky header: añade/quita .is-sticky según el scroll ===============
(() => {
  const hdr = document.querySelector('header');
  if (!hdr) return;
  const THRESHOLD = 8; // px de scroll para activar

  const onScroll = () => {
    if (window.scrollY > THRESHOLD) hdr.classList.add('is-sticky');
    else hdr.classList.remove('is-sticky');
  };

  // primer cálculo y listeners
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
})();
// Ordenar y filtrar
(() => {
  const grid = document.getElementById('grid');
  const ord = document.getElementById('ord');
  const fil = document.getElementById('fil');
  if (!grid) return;

  const apply = () => {
    const cards = Array.from(grid.querySelectorAll('.producto'));
    // filtro
    const f = fil ? fil.value : 'all';
    cards.forEach(c=>{
      const mat = (c.getAttribute('data-badge')||'').toLowerCase();
      c.style.display = (f==='all' || f===mat) ? '' : 'none';
    });
    // orden
    const by = ord ? ord.value : 'def';
    const vis = cards.filter(c=>c.style.display!=='none');
    vis.sort((a,b)=>{
      const pa = +a.getAttribute('data-price')||0;
      const pb = +b.getAttribute('data-price')||0;
      if (by==='asc') return pa-pb;
      if (by==='desc') return pb-pa;
      return 0;
    }).forEach(el=>grid.appendChild(el));
  };
  ord && ord.addEventListener('change', apply);
  fil && fil.addEventListener('change', apply);
  apply();
})();

// Skeleton: marca .media como loaded cuando la imagen carga
document.querySelectorAll('.producto .media').forEach(box=>{
  const img = box.querySelector('img');
  const done = () => box.classList.add('loaded');
  if (img.complete) done(); else img.addEventListener('load', done, {once:true});
});
// Una joya para cada ocasión: una sola categoría abierta a la vez
(function () {
  const contenedor = document.getElementById('ocasiones');
  if (!contenedor) return;

  const escritorio = window.matchMedia('(min-width: 900px)');
  const categorias = Array.from(contenedor.querySelectorAll('.categoria'));
  const boton = categoria => categoria.querySelector('.categoria-boton');

  function abrir(elegida) {
    categorias.forEach(categoria => {
      const activa = categoria === elegida;
      categoria.classList.toggle('es-activa', activa);
      boton(categoria).setAttribute('aria-expanded', activa);
    });
  }

  categorias.forEach(categoria => {
    boton(categoria).addEventListener('click', () => {
      const yaAbierta = categoria.classList.contains('es-activa');
      // En escritorio siempre queda una abierta: el marco necesita una foto
      if (yaAbierta && escritorio.matches) return;
      abrir(yaAbierta ? null : categoria);
    });

    // En móvil, al cerrarse la anterior el título pulsado puede quedar fuera
    categoria.querySelector('.categoria-panel').addEventListener('transitionend', (e) => {
      if (e.propertyName !== 'grid-template-rows' || escritorio.matches) return;
      if (!categoria.classList.contains('es-activa')) return;
      if (boton(categoria).getBoundingClientRect().top < 76) {
        categoria.scrollIntoView({ block: 'start' });
      }
    });
  });

  // Si se pasa a escritorio con todas cerradas, se abre la primera
  escritorio.addEventListener('change', (e) => {
    if (e.matches && !contenedor.querySelector('.es-activa')) abrir(categorias[0]);
  });

  // Enlaces heredados que apuntan a una categoría concreta
  const destino = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
  const inicial = destino && contenedor.contains(destino) ? destino.closest('.categoria') : categorias[0];

  contenedor.classList.add('con-js');
  abrir(inicial);

  // Hasta entonces, las fotos de las categorías cerradas no compiten por la red
  const cargada = () => contenedor.classList.add('pagina-cargada');
  if (document.readyState === 'complete') cargada();
  else window.addEventListener('load', cargada, { once: true });
})();

// Nuestra historia: la etapa que cruza el centro de la pantalla marca la foto,
// la línea dorada y el progreso. Solo observa; nunca interviene en el scroll.
(function () {
  const relato = document.getElementById('historia-relato');
  if (!relato || !('IntersectionObserver' in window)) return;

  const etapas = Array.from(relato.querySelectorAll('.etapa'));
  const fotos = Array.from(relato.querySelectorAll('.historia-foto'));
  const tramos = Array.from(relato.querySelectorAll('.historia-progreso span'));

  function activar(indice) {
    [etapas, fotos, tramos].forEach(grupo => grupo.forEach((el, i) => {
      el.classList.toggle('es-activa', i === indice);
      el.classList.toggle('es-pasada', i < indice);
    }));
  }

  const centro = new IntersectionObserver((entradas) => {
    entradas.forEach(entrada => {
      if (entrada.isIntersecting) activar(etapas.indexOf(entrada.target));
    });
  }, { rootMargin: '-50% 0px -50% 0px' });

  const aparicion = new IntersectionObserver((entradas) => {
    entradas.forEach(entrada => {
      // También las que ya quedaron por encima al llegar desde un enlace
      if (!entrada.isIntersecting && entrada.boundingClientRect.top > 0) return;
      entrada.target.classList.add('es-vista');
      aparicion.unobserve(entrada.target);
    });
  }, { threshold: 0.3 });

  relato.classList.add('con-js');
  activar(0);
  etapas.forEach(etapa => {
    centro.observe(etapa);
    aparicion.observe(etapa);
  });
})();

// Opiniones: en móvil, el carrusel es scroll nativo; aquí solo flechas e indicador
(function () {
  const resenas = document.getElementById('resenas');
  if (!resenas || !('IntersectionObserver' in window)) return;

  const pista = resenas.querySelector('.testimonios');
  const lista = Array.from(pista.children);
  const marcas = Array.from(resenas.querySelectorAll('.carrusel-posicion span'));
  const [anterior, siguiente] = resenas.querySelectorAll('.carrusel-flecha');
  let actual = 0;

  function marcar(indice) {
    actual = indice;
    marcas.forEach((marca, i) => marca.classList.toggle('es-activa', i === indice));
    anterior.setAttribute('aria-disabled', indice === 0);
    siguiente.setAttribute('aria-disabled', indice === lista.length - 1);
  }

  // Sin "behavior": el CSS decide si es suave, según prefers-reduced-motion
  function ir(indice) {
    if (!lista[indice]) return;
    pista.scrollTo({ left: lista[indice].offsetLeft - lista[0].offsetLeft });
  }

  const visible = new IntersectionObserver((entradas) => {
    entradas.forEach(entrada => {
      if (entrada.isIntersecting) marcar(lista.indexOf(entrada.target));
    });
  }, { root: pista, threshold: 0.6 });

  anterior.addEventListener('click', () => ir(actual - 1));
  siguiente.addEventListener('click', () => ir(actual + 1));
  pista.addEventListener('keydown', (e) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!paso || escritorio.matches) return;
    e.preventDefault();
    ir(actual + paso);
  });

  // En escritorio las reseñas se ven todas: no hay nada que desplazar
  const escritorio = window.matchMedia('(min-width: 900px)');
  function ajustar() {
    visible.disconnect();
    if (escritorio.matches) {
      pista.removeAttribute('tabindex');
    } else {
      pista.tabIndex = 0;
      lista.forEach(resena => visible.observe(resena));
    }
  }

  resenas.classList.add('con-js');
  marcar(0);
  ajustar();
  escritorio.addEventListener('change', ajustar);
})();

// Preguntas frecuentes y grupos del pie: anima la altura del <details> nativo
(function () {
  const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.faq details, details.pie-grupo').forEach(pregunta => {
    const titulo = pregunta.querySelector('summary');
    let animacion = null;

    titulo.addEventListener('click', (e) => {
      if (menosMovimiento.matches || !pregunta.animate) return; // apertura nativa
      e.preventDefault();

      const desde = pregunta.offsetHeight;
      const abrir = !pregunta.open || pregunta.classList.contains('se-cierra');
      if (animacion) animacion.cancel();

      pregunta.classList.toggle('se-cierra', !abrir);
      if (abrir) pregunta.open = true;
      const borde = pregunta.offsetHeight - pregunta.clientHeight;
      const hasta = abrir ? pregunta.offsetHeight : titulo.offsetHeight + borde;

      animacion = pregunta.animate(
        { height: [desde + 'px', hasta + 'px'] },
        { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }
      );
      animacion.onfinish = () => {
        if (!abrir) pregunta.open = false;
        pregunta.classList.remove('se-cierra');
        animacion = null;
      };
    });
  });
})();

// Pie: en móvil los grupos secundarios empiezan plegados; desde tablet, abiertos
(function () {
  const grupos = document.querySelectorAll('details.pie-grupo');
  if (!grupos.length) return;

  const ancho = window.matchMedia('(min-width: 769px)');
  function ajustar() {
    grupos.forEach(grupo => {
      grupo.open = ancho.matches;
      grupo.querySelector('summary').tabIndex = ancho.matches ? -1 : 0;
    });
  }

  ajustar();
  ancho.addEventListener('change', ajustar);
})();

// Barra superior: indicador de apertura. Es un añadido: el horario está escrito
// en el HTML y sigue ahí si este bloque no llega a ejecutarse.
(function () {
  const barra = document.querySelector('.topbar');
  if (!barra) return;

  // Fecha y hora de la tienda. Nunca la hora local del dispositivo: puede estar
  // mal puesta o en otra zona horaria.
  const relojMadrid = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });

  function ahoraEnMadrid() {
    const p = {};
    relojMadrid.formatToParts(new Date()).forEach(({ type, value }) => { p[type] = value; });
    // El día se maneja en UTC solo para sumar jornadas sin cambios de hora
    return { dia: new Date(Date.UTC(p.year, p.month - 1, p.day)), hora: p.hour + ':' + p.minute };
  }

  const sumarDias = (dia, n) => new Date(dia.getTime() + n * 86400000);

  function cierreExtraordinario(dia) {
    const fecha = dia.toISOString().slice(0, 10);
    return FESTIVOS_CIERRE.includes(fecha) ||
      VACACIONES_CIERRE.some(({ desde, hasta }) => fecha >= desde && fecha <= hasta);
  }

  const tramos = dia => cierreExtraordinario(dia) ? [] : HORARIO[dia.getUTCDay()];

  function nombreDia(dia, dentroDe) {
    const formato = { timeZone: 'UTC', weekday: 'long' };
    // A partir de una semana, "el lunes" sería ambiguo: se añade la fecha
    if (dentroDe > 6) Object.assign(formato, { day: 'numeric', month: 'long' });
    return new Intl.DateTimeFormat('es-ES', formato).format(dia).replace(',', '');
  }

  // Las horas 'HH:MM' se comparan como texto: siempre llevan dos cifras
  function estadoApertura() {
    const { dia, hora } = ahoraEnMadrid();
    const hoy = tramos(dia);

    const actual = hoy.find(([abre, cierra]) => hora >= abre && hora < cierra);
    if (actual) return { abierto: true, texto: 'Abierto hasta las ' + actual[1] };

    const siguiente = hoy.find(([abre]) => hora < abre);
    if (siguiente) {
      const cuando = siguiente[0] < '12:00' ? 'hoy' : 'esta tarde';
      return { abierto: false, texto: 'Abrimos ' + cuando + ' a las ' + siguiente[0] };
    }

    const aviso = cierreExtraordinario(dia) ? 'Hoy cerrado. ' : '';
    for (let n = 1; n <= 366; n++) {
      const otro = sumarDias(dia, n);
      if (!tramos(otro).length) continue;
      const cuando = n === 1 ? 'mañana' : 'el ' + nombreDia(otro, n);
      return { abierto: false, texto: aviso + 'Abrimos ' + cuando + ' a las ' + tramos(otro)[0][0] };
    }
    return { abierto: false, texto: 'Cerrado' };
  }

  function pintar() {
    const { abierto, texto } = estadoApertura();
    barra.dataset.estado = abierto ? 'abierto' : 'cerrado';
    barra.querySelectorAll('[data-apertura]').forEach(el => {
      el.textContent = texto;
      el.hidden = false;
    });
    barra.querySelector('.topbar-control')
      .setAttribute('aria-label', texto + '. Ver horario y contacto');
  }

  pintar();
  setInterval(pintar, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pintar(); });
})();

// Barra superior: al pasar a escritorio los datos van en línea, se cierra el panel
window.matchMedia('(min-width: 1024px)').addEventListener('change', () => {
  const datos = document.getElementById('topbar-datos');
  if (datos && datos.hidePopover && datos.matches(':popover-open')) datos.hidePopover();
});

// Cabecera: menú móvil y desplegable de servicios — común a todas las páginas
(function () {
  const cabecera = document.querySelector('.main-header');
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.querySelector('.nav-menu');
  const botonServicios = document.querySelector('.nav-servicios-boton');
  if (!cabecera || !toggle || !menu || !botonServicios) return;

  cabecera.classList.add('con-js');

  // Menú móvil: bloquea el fondo y lo saca del recorrido del teclado
  const fondo = Array.from(document.body.children)
    .filter(el => el !== cabecera && !['SCRIPT', 'STYLE'].includes(el.tagName));

  function menuMovil(abrir) {
    menu.classList.toggle('active', abrir);
    toggle.setAttribute('aria-expanded', abrir);
    toggle.setAttribute('aria-label', abrir ? 'Cerrar menú' : 'Abrir menú');
    document.documentElement.classList.toggle('menu-abierto', abrir);
    fondo.forEach(el => { el.inert = abrir; });
  }

  // Desplegable de escritorio: Enter y Espacio son nativos del botón
  function servicios(abrir) {
    botonServicios.setAttribute('aria-expanded', abrir);
  }

  const estaAbierto = boton => boton.getAttribute('aria-expanded') === 'true';

  toggle.addEventListener('click', () => menuMovil(!estaAbierto(toggle)));
  botonServicios.addEventListener('click', () => servicios(!estaAbierto(botonServicios)));

  menu.querySelectorAll('a').forEach(enlace => {
    enlace.addEventListener('click', () => {
      menuMovil(false);
      servicios(false);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (estaAbierto(toggle)) {
      menuMovil(false);
      toggle.focus();
    }
    if (estaAbierto(botonServicios)) {
      servicios(false);
      botonServicios.focus();
    }
  });

  // Se cierra al pulsar fuera o al salir con el tabulador
  const grupo = botonServicios.parentElement;
  document.addEventListener('click', (e) => {
    if (!grupo.contains(e.target)) servicios(false);
  });
  grupo.addEventListener('focusout', (e) => {
    if (e.relatedTarget && !grupo.contains(e.relatedTarget)) servicios(false);
  });

  // Si se pasa a escritorio con el menú móvil abierto, se libera el fondo
  window.matchMedia('(min-width: 769px)').addEventListener('change', (e) => {
    if (e.matches) menuMovil(false);
  });
})();

// Filtros de catálogo por botones (.ani-filtro)
// Acepta llamada directa vía onclick (anillos.html) o via data-filter (pulseras.html, etc.)
function filterProducts(category, button) {
  document.querySelectorAll('.ani-filtro').forEach(btn => btn.classList.remove('active'));
  button.classList.add('active');
  document.querySelectorAll('.producto-card').forEach(product => {
    product.style.display = (category === 'all' || product.classList.contains(category)) ? '' : 'none';
  });
}

// Inicializar filtros data-filter (sin onclick inline)
document.querySelectorAll('.ani-filtro[data-filter]').forEach(btn => {
  btn.addEventListener('click', () => filterProducts(btn.dataset.filter, btn));
});

// Acordeón SEO categorías
function toggleSeo(id, btnId) {
  const content = document.getElementById(id);
  const btn = document.getElementById(btnId);
  if (!content || !btn) return;

  const estaAbierto = content.classList.contains('abierto');
  content.classList.toggle('abierto');
  btn.setAttribute('aria-expanded', !estaAbierto);
  btn.innerHTML = estaAbierto ? 'Leer más ↓' : 'Leer menos ↑';
}

// Inicializar acordeón SEO en cada página
const btnSeoPendientes = document.getElementById('btnSeoPendientes');
if (btnSeoPendientes) {
  btnSeoPendientes.addEventListener('click', () => {
    toggleSeo('seoCatPendientes', 'btnSeoPendientes');
  });
}

// Acordeón SEO Collares
const btnSeoCollares = document.getElementById('btnSeoCollares');
if (btnSeoCollares) {
  btnSeoCollares.addEventListener('click', () => {
    toggleSeo('seoCatCollares', 'btnSeoCollares');
  });
}

// ===== MODAL CONTACTO =====
(function () {
  const trigger  = document.getElementById(
    'contact-float-trigger');
  const modal    = document.getElementById(
    'contact-modal');
  const closeBtn = document.getElementById(
    'contact-modal-close');
  const form     = document.getElementById(
    'contact-modal-form');
  const feedback = document.getElementById(
    'contact-feedback');
  const submitBtn = document.getElementById(
    'contact-submit-btn');
  const subjectHeader = document.getElementById(
    'form-subject-header');
  const asuntoInput = document.getElementById(
    'contact-asunto');

  if (!trigger || !modal) return;

  function abrirModal() {
    modal.classList.add('modal-abierto');
    modal.style.pointerEvents = 'auto';
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function cerrarModal() {
    modal.classList.remove('modal-abierto');
    modal.style.pointerEvents = 'none';
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  trigger.addEventListener('click', abrirModal);

  if (closeBtn) {
    closeBtn.addEventListener('click', cerrarModal);
  }

  modal.addEventListener('click', function (e) {
    if (e.target === modal) cerrarModal();
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') cerrarModal();
  });

  if (form) {
    form.addEventListener('submit', async function (e) {
      e.preventDefault();

      const nombre = document.getElementById(
        'contact-nombre').value.trim();
      const asunto = asuntoInput
        ? asuntoInput.value.trim() : '';
      if (subjectHeader) {
        subjectHeader.value =
          '[WEB CONSULTA] - ' + asunto +
          ' (De: ' + nombre + ')';
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Enviando...';
      feedback.textContent = '';
      feedback.className = 'contact-modal-feedback';

      try {
        const data = new FormData(form);
        const response = await fetch(
          'https://api.web3forms.com/submit',
          {
            method: 'POST',
            body: data
          }
        );
        const result = await response.json();

        if (result.success) {
          feedback.textContent =
            'Mensaje enviado. Te contactamos pronto.';
          feedback.classList.add('exito');
          form.reset();
          setTimeout(cerrarModal, 2500);
        } else {
          throw new Error('Error en el envío');
        }
      } catch {
        feedback.textContent =
          'Ha ocurrido un error. Inténtalo de nuevo.';
        feedback.classList.add('error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'ENVIAR MENSAJE';
      }
    });
  }
})();

// ===== TRIGGERS DISEÑO Y JOYERÍA =====
(function () {
  const modal      = document.getElementById(
    'contact-modal');
  const asuntoInput = document.getElementById(
    'contact-asunto');

  if (!modal) return;

  document.querySelectorAll(
    '[data-modal-trigger="true"]'
  ).forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();

      // Autorrellenar asunto si existe el campo
      const asunto = el.getAttribute('data-asunto');
      if (asuntoInput && asunto) {
        asuntoInput.value = asunto;
      }

      // Abrir modal
      modal.classList.add('modal-abierto');
      modal.style.pointerEvents = 'auto';
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';

      // Foco en el primer campo
      const primerCampo = modal.querySelector(
        'input:not([type="hidden"])');
      if (primerCampo) {
        setTimeout(function () {
          primerCampo.focus();
        }, 300);
      }
    });
  });
})();

// ===== BANNER COOKIES =====
(function () {
  const banner = document.getElementById('cookie-banner');
  const acceptBtn = document.getElementById('cookie-accept-btn');
  if (!banner) return;

  window.addEventListener('load', function () {
    if (!localStorage.getItem('cookiesAccepted')) {
      setTimeout(() => {
        banner.style.transform = 'translateY(0)';
      }, 2000);
    }
  });

  if (acceptBtn) {
    acceptBtn.addEventListener('click', function () {
      localStorage.setItem('cookiesAccepted', 'true');
      banner.style.transform = 'translateY(100%)';
    });
  }
})();

// ===== SORTEO FERIAS 2026 =====
(function () {
  const btn = document.getElementById('ferias-btn');
  if (!btn) return;

  btn.addEventListener('click', function () {
    const email = document.getElementById('ferias-email').value.trim();
    const instagram = document.getElementById('ferias-instagram')
      ? document.getElementById('ferias-instagram').value.trim()
      : '';
    const checkLegal = document.getElementById('ferias-check-legal');
    const checkMkt = document.getElementById('ferias-check-marketing');
    const msg = document.getElementById('ferias-msg');

    if (!email || !checkLegal.checked) {
      msg.className = 'ferias-msg error';
      msg.textContent = 'Por favor, completa todos los campos obligatorios.';
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      msg.className = 'ferias-msg error';
      msg.textContent = 'Por favor, introduce un email válido.';
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Enviando...';
    msg.className = 'ferias-msg';
    msg.style.display = 'none';

    fetch('/api/ferias', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: email,
        instagram: instagram,
        aceptaMarketing: !!checkMkt.checked
      })
    })
      .then(function (res) {
        return res.json().then(function (data) {
          if (res.ok) return data;
          throw new Error(data.error || 'Error al registrar');
        });
      })
      .then(function () {
        window.location.href = 'ferias-gracias.html';
      })
      .catch(function (err) {
        btn.disabled = false;
        btn.textContent = 'PARTICIPAR';
        msg.className = 'ferias-msg error';
        msg.textContent = 'Ha ocurrido un error. Por favor, inténtalo de nuevo.';
        console.error('Ferias error:', err);
      });
  });
})();

// ===== FAQ ACORDEÓN FERIAS =====
document.addEventListener('DOMContentLoaded', function () {
  var items = document.querySelectorAll('.ferias-faq-item');
  if (!items.length) return;

  items.forEach(function (item) {
    var btn = item.querySelector('.ferias-faq-pregunta');
    if (!btn) return;

    btn.addEventListener('click', function () {
      var abierto = item.classList.contains('abierto');

      items.forEach(function (i) {
        i.classList.remove('abierto');
        i.querySelector('.ferias-faq-pregunta')
          .setAttribute('aria-expanded', 'false');
      });

      if (!abierto) {
        item.classList.add('abierto');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  });
});

# Chatbot antiguo: inventario de dependencias

Estado tras el sprint 03 (rama `sprint-01-home`). No se ha eliminado nada: este
documento sirve para retirarlo con seguridad cuando exista el asistente nuevo.

El "chatbot" es en realidad un botón flotante que abre un formulario en una
ventana. No hay conversación: cada envío llega por correo a través de Web3Forms.

## 1. Qué lo activa

| Activador | Dónde | Estado |
|---|---|---|
| Botón flotante `#contact-float-trigger` | 9 páginas (tabla siguiente) | Oculto por CSS, sigue en el HTML |
| Enlace "Escríbenos un mensaje" | `index.html:2001`, sección Visítanos | Activo. Asunto: Contacto general |
| Enlace "Hablar con nosotros" | `diseno-y-joyeria.html:192` | Activo. Asunto: Información general |
| "Cuéntanos tu idea", Compromiso y Bodas | `diseno-y-joyeria.html:219` | Activo. Asunto: Compromiso y Bodas |
| "Cuéntanos tu idea", Diseño a Medida | `diseno-y-joyeria.html:242` | Activo. Asunto: Diseño a Medida |
| "Cuéntanos tu idea", Taller y Restauración | `diseno-y-joyeria.html:265` | Activo. Asunto: Taller y Restauración |
| "Reservar Cita Privada" | `diseno-y-joyeria.html:320` | Activo. Asunto: Reservar cita privada |
| Bloque "Joyería personalizada" | `index.html`, `data-accion="asistente-joyeria-personalizada"` | Desenganchado en el sprint 03. Ahora enlaza a `diseno-y-joyeria.html#diseno-a-medida` |

Los seis enlaces activos comparten el atributo `data-modal-trigger="true"` y
rellenan el asunto con `data-asunto`.

| Página | Botón flotante (línea) | Ventana (línea) | Otra forma de abrirla |
|---|---|---|---|
| `index.html` | 2081 | 2110 | Sí, 1 enlace |
| `diseno-y-joyeria.html` | 390 | 557 | Sí, 5 enlaces |
| `anillos.html` | 764 | 830 | No |
| `collares.html` | 981 | 1108 | No |
| `pendientes.html` | 1294 | 1415 | No |
| `pulseras.html` | 1221 | 1288 | No |
| `relojes.html` | 946 | 1028 | No |
| `colecciones.html` | 314 | 454 | No |
| `ideas-de-regalo.html` | 658 | 669 | No |

En las siete últimas la ventana está en el código, pero hoy nadie puede abrirla.
`404`, `aviso-legal`, `bases-sorteo-ferias`, `cookies` y `privacidad` no tienen
ni botón ni ventana.

### Código en `scripts.js`

| Bloque | Línea | Qué hace |
|---|---|---|
| `MODAL CONTACTO` | 593 | Abre con el botón flotante. Cierra con la X, con Escape o al tocar fuera. Envía el formulario |
| `TRIGGERS DISEÑO Y JOYERÍA` | 693 | Abre con `[data-modal-trigger="true"]` y rellena el asunto |

## 2. De qué depende

- **Web3Forms:** `scripts.js:664` envía a `https://api.web3forms.com/submit`. Es
  el único servicio externo que usa.
- **Clave:** campo oculto `access_key`, la misma en las 9 páginas. Es una clave
  pública por diseño, pero cambiarla obliga a editar los 9 archivos.
- **Campos ocultos:** `access_key`, `subject` (`#form-subject-header`, se rellena
  al enviar) y `from_name`.
- **Campos visibles:** `name`, `asunto`, `email` y `message`.
- **Estilos:** `.contact-float-btn`, `.contact-modal-*` y `.contact-field` en
  `style.css:1922-2102`, con ajustes de tamaño en el `<style>` de
  `index.html:1369-1390`. Ningún otro componente usa estas clases.
- **Regla que oculta el botón:** `#contact-float-trigger { display: none; }`, al
  final de `style.css`.

### Qué se rompería si se retirase mañana

1. **Si se borra solo el botón flotante:** la ventana se abre desde los enlaces,
   pero deja de cerrarse y de enviarse. El bloque `MODAL CONTACTO` se detiene
   sin hacer nada si no encuentra ese botón. Es la dependencia más peligrosa.
2. **Si se borra la ventana:** los seis enlaces activos quedan sin función.
3. **Si se borra el JavaScript:** igual que el caso anterior.
4. **Si se borra o caduca la clave:** el formulario se abre y se rellena, pero
   muestra "Ha ocurrido un error" al enviar.
5. No afecta a los botones de WhatsApp del catálogo, al sorteo (`api/ferias.js`)
   ni a la cabecera, la barra inferior o el pie.

## 3. Comprobación: ningún botón sin función

Probado en navegador en las 14 páginas:

| Elemento | Resultado |
|---|---|
| Bloque "Joyería personalizada" (portada) | Lleva al bloque Diseño a Medida. Ya no abre la ventana |
| Los 6 enlaces con `data-modal-trigger` | Abren la ventana con su asunto correcto |
| Los 9 botones flotantes | Ocultos: nadie los ve ni puede pulsarlos |
| Enlaces con `href="#"` sin acción | Ninguno |

## 4. Problemas que ya tenía el formulario

- **Se puede enviar vacío.** Tiene `novalidate` y el script no comprueba los
  campos obligatorios.
- **No menciona la protección de datos.** Recoge nombre y correo, los envía a un
  tercero y no enlaza la política de privacidad, que tampoco cita el formulario.
  Conviene revisarlo con quien lleve la parte legal.
- **Teclado:** el foco puede salir de la ventana abierta y no vuelve al enlace
  que la abrió.

## 5. Orden recomendado de migración

1. **Montar el asistente nuevo sin quitar nada**, dentro de `#asistente-ia`
   (reservado y oculto en `index.html`), con una función única `abrirAsistente(asunto)`.
2. **Mantener el formulario como respaldo.** Si el asistente no carga o falla,
   `abrirAsistente` abre la ventana antigua.
3. **Enganchar primero `data-accion="asistente-joyeria-personalizada"`.** Es un
   solo punto y su enlace sigue funcionando si algo falla.
4. **Comparar durante 2 a 4 semanas** que las consultas del asistente llegan al
   mismo correo que las del formulario.
5. **Pasar los 6 enlaces `data-modal-trigger`**, de uno en uno, conservando
   `data-asunto` como contexto inicial de la conversación.
6. **Recuperar un acceso en las 7 páginas de catálogo**, que hoy no tienen.
7. **Retirar el código antiguo en este orden:** enlaces, botón flotante y ventana
   en el mismo cambio, después el JavaScript y por último los estilos.
8. **Desactivar la clave de Web3Forms al final**, cuando pase un mes sin envíos.

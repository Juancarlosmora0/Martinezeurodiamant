# Asistente virtual de A&E Martínez Joyeros

Backend del asistente. Independiente del frontend: no comparte código con la
web, solo el archivo de horarios.

## Arranque

```bash
cd backend
npm run prueba        # capas 1, 2 y 4 sin consumir IA ni necesitar cuenta
npm run dev:ia        # servidor local CON el modelo (pide credenciales)
npm run chat          # conversación de prueba en otra terminal
npm run chat:pruebas  # pasa las 20 preguntas de pruebas.md
```

`npm run dev` arranca en modo totalmente local, sin cuenta de Cloudflare, pero
el binding `AI` no funciona ahí: solo sirve para comprobar que el worker
levanta. Para probar el asistente de verdad hace falta `npm run dev:ia`.

## Autenticación

```bash
cd backend && npx wrangler login
```

Abre el navegador y guarda la sesión fuera del repositorio.

## Cuota

10.000 neuronas al día, se renuevan a las 00:00 UTC. En el plan gratuito, al
agotarse las peticiones devuelven 429 y no se factura nada. Cada consulta que
resuelve la capa 1 no gasta ninguna.

Ojo: Cloudflare devuelve 429 en dos casos distintos, cuota agotada y modelo
saturado. `modelo.js` los distingue por el texto del error y el asistente da
un mensaje diferente en cada uno: si está saturado tiene sentido reintentar,
si la cuota se ha agotado no lo tiene hasta las 00:00 UTC.

## Recorrido de una consulta

```
POST /chat
  → entrada.js    valida el mensaje y limpia el historial
  → capa1.js      ¿es una pregunta frecuente? si sí, responde y termina
  → horario.js    calcula si la tienda está abierta, en Europe/Madrid
  → modelo.js     llama a Workers AI con el prompt y el conocimiento
  → capa4.js      revisa lo que ha escrito el modelo
  → triaje.js     decide si deriva y con qué botón
```

## Archivos

| Archivo | Qué hace |
|---|---|
| `src/worker.js` | Entrada, rutas, CORS, errores |
| `src/entrada.js` | Validación y saneado. Descarta roles que no sean cliente o asistente |
| `src/horario.js` | Capa 2. Hora real en Madrid, festivos, vacaciones |
| `src/capa1.js` | Respuestas deterministas |
| `src/modelo.js` | Capa 3. Lo único que conoce al proveedor |
| `src/capa4.js` | Validación de la salida |
| `src/triaje.js` | Derivación y acciones de contacto |
| `src/conocimiento.js` | Carga los archivos del cliente y los limpia |
| `chat.mjs` | Conversación de prueba por terminal |
| `test/local.mjs` | 54 comprobaciones sin IA |

## Reglas del proyecto

`wrangler.jsonc` es la fuente de verdad. Las variables y rutas configuradas
solo en el panel de Cloudflare se pierden en el primer despliegue. Los
secretos sí se conservan.

No hay script de deploy a propósito.

`../datos/horario.json` es la fuente única de horarios. A partir del sprint 04
lo leerá también `scripts.js`. Si cambia, cambia para los dos.

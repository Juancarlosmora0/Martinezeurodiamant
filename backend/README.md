# Backend del asistente virtual

Worker de Cloudflare para el asistente de A&E Martínez Joyeros. Es independiente
del frontend: la web se publica en Vercel y esta carpeta queda fuera de ese
despliegue. Por ahora es un esqueleto que responde `Hello World!`.

## Cómo arrancar

La primera vez, instala las dependencias:

```bash
cd backend
npm install
```

| Comando | Cuándo usarlo |
|---|---|
| `npm run dev` | Para el día a día. No necesita cuenta de Cloudflare. El modelo no está disponible |
| `npm run dev:ia` | Solo cuando haga falta el modelo. Pide credenciales y consume cuota |

Los dos sirven el worker en http://localhost:8787.

Las credenciales nunca se guardan en el repositorio.

## Cuota de Workers AI

- 10.000 neuronas gratis al día. Se renuevan a las 00:00 UTC.
- En el plan gratuito, al agotarlas, las peticiones devuelven un error 429. No se
  factura nada.
- El modelo no tiene simulación local: las pruebas con `npm run dev:ia` gastan la
  misma cuota.

## Configuración

`wrangler.jsonc` es la fuente de verdad. Lo que se configure solo en el panel de
Cloudflare, como variables o rutas, se pierde en el primer deploy. La excepción
son los secretos, que se conservan.

## Despliegue

No hay script de deploy a propósito: desplegar tiene que ser una decisión
consciente, no un comando a mano.

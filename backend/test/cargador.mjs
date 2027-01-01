// Permite que node importe .md y .json igual que lo hace wrangler al empaquetar.
// Solo para las pruebas locales: el worker no lo usa.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export async function load(url, context, next) {
  if (url.endsWith('.md')) {
    const texto = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(texto)};` };
  }
  if (url.endsWith('.json')) {
    const texto = readFileSync(fileURLToPath(url), 'utf8');
    return { format: 'module', shortCircuit: true, source: `export default ${texto};` };
  }
  return next(url, context);
}

// Servidor local sin dependencias. En Vercel se usan public/ y api/ directamente.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import estaciones from './api/estaciones.js';
import historico from './api/historico.js';

const raiz = fileURLToPath(new URL('./public', import.meta.url));
const cabeceras = JSON.parse(await readFile(new URL('./vercel.json', import.meta.url))).headers[0].headers;
const puerto = Number(process.env.PORT) || 4180;
const tipos = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
};
const rutas = { '/api/estaciones': estaciones, '/api/historico': historico };

createServer(async (req, res) => {
  for (const c of cabeceras) res.setHeader(c.key, c.value);
  const { pathname } = new URL(req.url, 'http://x');
  if (rutas[pathname]) {
    res.status = (c) => { res.statusCode = c; return res; };
    res.json = (o) => {
      let cuerpo = Buffer.from(JSON.stringify(o));
      if (/gzip/.test(req.headers['accept-encoding'] || '')) { cuerpo = gzipSync(cuerpo); res.setHeader('Content-Encoding', 'gzip'); }
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(cuerpo);
    };
    return rutas[pathname](req, res);
  }
  const archivo = normalize(join(raiz, pathname === '/' ? 'index.html' : pathname));
  if (!archivo.startsWith(raiz + '/')) { res.statusCode = 403; return res.end(); }
  try {
    const cuerpo = await readFile(archivo);
    res.setHeader('Content-Type', tipos[extname(archivo)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(cuerpo);
  } catch {
    res.statusCode = 404;
    res.end('No encontrado');
  }
}).listen(puerto, '127.0.0.1', () => console.log(`Surtia en http://localhost:${puerto}`));

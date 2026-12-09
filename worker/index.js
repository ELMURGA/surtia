// Puente hacia el Ministerio: reenvía la petición sin tocar el contenido (casi sin CPU) y la guarda 10 min.
const ORIGEN = 'https://energia.serviciosmin.gob.es';
const RUTA = '/ServiciosRESTCarburantes/PreciosCarburantes/';

export default {
  async fetch(req) {
    const url = new URL(req.url);
    if (req.method !== 'GET' || !url.pathname.startsWith(RUTA) || !/^[\w\-/]+$/.test(url.pathname)) {
      return new Response('No encontrado', { status: 404 });
    }
    const r = await fetch(ORIGEN + url.pathname, {
      headers: { Accept: 'application/json' },
      cf: { cacheEverything: true, cacheTtl: url.pathname.includes('Hist') ? 86400 : 600 },
    });
    return new Response(r.body, {
      status: r.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300', 'X-Robots-Tag': 'noindex' },
    });
  },
};

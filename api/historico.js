import { historico } from '../lib/miteco.js';
import { permitido } from '../lib/limite.js';

export default async function handler(req, res) {
  if (!permitido(req, res, 40)) return;
  try {
    const q = new URL(req.url, 'http://x').searchParams;
    const data = await historico({
      municipio: q.get('municipio') || '', estacion: q.get('estacion') || '',
      fuel: q.get('fuel') || '', n: q.get('dias'),
    });
    if (data.puntos.length) res.setHeader('Cache-Control', 'public, s-maxage=21600');
    res.status(200).json(data);
  } catch (e) {
    console.error(e);
    res.status(e.status || 502).json({ error: 'No se ha podido obtener el histórico' });
  }
}

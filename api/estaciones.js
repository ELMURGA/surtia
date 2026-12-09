import { estaciones } from '../lib/miteco.js';
import { permitido } from '../lib/limite.js';

export default async function handler(req, res) {
  if (!permitido(req, res, 30)) return;
  try {
    const data = await estaciones();
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=600');
    res.status(200).json(data);
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: 'No se han podido obtener los precios oficiales' });
  }
}

import { estaciones } from '../lib/miteco.js';

export default async function handler(req, res) {
  try {
    const data = await estaciones();
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
    res.status(200).json(data);
  } catch (e) {
    console.error(e);
    res.status(502).json({ error: 'No se han podido obtener los precios oficiales' });
  }
}

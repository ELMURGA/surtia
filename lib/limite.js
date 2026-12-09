// Freno básico contra abusos: peticiones por IP y minuto (por instancia).
const visitas = new Map();

export function permitido(req, res, maximo) {
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'Método no permitido' });
    return false;
  }
  const ip = req.headers?.['x-real-ip'] || req.socket?.remoteAddress || '?';
  const clave = `${maximo}|${ip}`;
  const ahora = Date.now();
  if (visitas.size > 5000) visitas.clear();
  let v = visitas.get(clave);
  if (!v || ahora > v.hasta) visitas.set(clave, v = { n: 0, hasta: ahora + 60000 });
  if (++v.n > maximo) {
    res.setHeader('Retry-After', '60');
    res.status(429).json({ error: 'Demasiadas peticiones. Espera un minuto.' });
    return false;
  }
  return true;
}

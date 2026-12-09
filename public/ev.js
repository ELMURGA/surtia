// Cargadores: Open Charge Map si hay clave (gratuita); si no, OpenStreetMap.
import { S, distancia } from './core.js';

const ESPEJOS = [
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
];

async function overpass(filtro) {
  const body = new URLSearchParams({ data: `[out:json][timeout:25];nwr["amenity"="charging_station"]${filtro};out center 300;` });
  for (const url of ESPEJOS) {
    try {
      const r = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(25000) });
      const j = await r.json(); // los errores llegan como HTML y saltan al siguiente
      return j.elements.map((x) => {
        const t = x.tags || {};
        const kw = Object.entries(t).filter(([k]) => /output|maxpower/.test(k)).map(([, v]) => parseFloat(v)).filter((n) => n > 0 && n < 1000);
        const sockets = Object.entries(t).filter(([k]) => /^socket:[^:]+$/.test(k));
        return {
          id: `osm${x.id}`, lat: x.lat ?? x.center.lat, lon: x.lon ?? x.center.lon,
          nombre: t.name || t.operator || t.brand || 'Punto de recarga',
          kw: kw.length ? Math.max(...kw) : 0,
          conectores: sockets.map(([k, v]) => `${k.slice(7).replaceAll('_', ' ')}${Number(v) ? ` ×${v}` : ''}`).join(', '),
          precio: t.charge || (t.fee === 'no' ? 'Gratis' : ''), fuente: 'OpenStreetMap',
        };
      });
    } catch { /* siguiente espejo */ }
  }
  throw new Error('El servicio de cargadores no responde. Prueba en unos minutos.');
}

async function ocm(centro, radio) {
  const q = new URLSearchParams({ latitude: centro.lat, longitude: centro.lon, distance: radio, distanceunit: 'km', maxresults: 150, countrycode: 'ES', key: S.ocmKey });
  const r = await fetch(`https://api.openchargemap.io/v3/poi/?${q}`);
  if (!r.ok) throw new Error('Open Charge Map rechazó la clave');
  return (await r.json()).map((x) => ({
    id: `ocm${x.ID}`, lat: x.AddressInfo.Latitude, lon: x.AddressInfo.Longitude, nombre: x.AddressInfo.Title,
    kw: Math.max(0, ...(x.Connections || []).map((c) => c.PowerKW || 0)),
    conectores: (x.Connections || []).map((c) => c.ConnectionType?.Title).filter(Boolean).join(', '),
    precio: x.UsageCost || '', fuente: 'Open Charge Map',
  }));
}

export async function cargadoresCerca(centro, radio) {
  const lista = S.ocmKey ? await ocm(centro, radio) : await overpass(`(around:${radio * 1000},${centro.lat},${centro.lon})`);
  return lista.map((c) => ({ ...c, km: distancia(centro, c) })).sort((a, b) => a.km - b.km);
}

export function cargadoresRuta(puntos, metros = 500) {
  const paso = Math.max(1, Math.ceil(puntos.length / 150));
  const linea = puntos.filter((_, i) => i % paso === 0 || i === puntos.length - 1);
  return overpass(`(around:${metros},${linea.map((p) => `${p.lat.toFixed(4)},${p.lon.toFixed(4)}`).join(',')})`);
}

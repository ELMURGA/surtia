import { compactar } from './compactar.js';
// Estado, datos y cálculos. Todo lo personal se guarda solo en el dispositivo.
export const NOMBRES = {
  g95: 'Gasolina 95', diesel: 'Diésel', g98: 'Gasolina 98', dieselp: 'Diésel premium', g95p: 'Gasolina 95 premium',
  glp: 'GLP', gnc: 'GNC', gnl: 'GNL', hvo: 'Diésel renovable', gasoleob: 'Gasóleo B', adblue: 'AdBlue',
};

const INICIAL = {
  vehiculos: [{ id: 'v1', nombre: 'Mi coche', tipo: 'combustion', fuel: 'diesel', deposito: 55, consumo: 5.5, bateria: 60, consumoE: 17 }],
  activo: 'v1', nivel: 30, objetivo: 100, importe: 0, radio: 10, orden: 'real', soloAbiertas: false,
  descuentos: [], favoritas: [], alertas: [], gastos: [], ocmKey: '', mapas: '',
  pos: { lat: 40.4168, lon: -3.7038, nombre: 'Madrid', gps: false },
};

// Lo guardado o importado acaba pintado en pantalla: se valida campo a campo.
export function sanear(d) {
  const n = (x, def, min, max) => (Number.isFinite(+x) && x !== null && x !== '' ? Math.min(max, Math.max(min, +x)) : def);
  const t = (x, max = 120) => String(x ?? '').slice(0, max);
  const id = (x) => (/^\w{1,20}$/.test(x) ? String(x) : '');
  const uno = (x, validos) => (validos.includes(x) ? x : validos[0]);
  const lista = (x) => (Array.isArray(x) ? x.slice(0, 2000).filter((y) => y !== null && y !== undefined) : []);
  const fuel = (x) => (Object.hasOwn(NOMBRES, x) ? x : 'diesel');
  const base = structuredClone(INICIAL);
  const o = { ...base, ...(d && typeof d === 'object' ? d : {}) };
  const vehiculos = lista(o.vehiculos).filter((v) => id(v.id)).map((v) => ({
    id: id(v.id), nombre: t(v.nombre, 40), tipo: uno(v.tipo, ['combustion', 'electrico']), fuel: fuel(v.fuel),
    deposito: n(v.deposito, 55, 1, 2000), consumo: n(v.consumo, 5.5, 1, 100), bateria: n(v.bateria, 60, 1, 1000), consumoE: n(v.consumoE, 17, 1, 200),
  }));
  const pos = o.pos || {};
  return {
    vehiculos: vehiculos.length ? vehiculos : base.vehiculos,
    activo: id(o.activo),
    nivel: n(o.nivel, 30, 0, 100), objetivo: n(o.objetivo, 100, 10, 100), importe: uno(+o.importe, [0, 10, 20, 30]),
    radio: n(o.radio, 10, 2, 50), orden: uno(o.orden, ['real', 'precio', 'distancia']), soloAbiertas: o.soloAbiertas === true,
    descuentos: lista(o.descuentos).map((x) => ({ marca: t(x.marca, 60), tipo: uno(x.tipo, ['cts', 'pct']), valor: n(x.valor, 0, 0, 100) })),
    favoritas: lista(o.favoritas).filter((x) => /^\d{1,7}$/.test(x)).map(String),
    alertas: lista(o.alertas).map((x) => ({ estacionId: /^\d{1,7}$/.test(x.estacionId) ? String(x.estacionId) : '', fuel: fuel(x.fuel), precio: n(x.precio, 0, 0, 100) })),
    gastos: lista(o.gastos).filter((g) => id(g.id) && /^\d{4}-\d{2}-\d{2}$/.test(g.fecha)).map((g) => ({
      id: id(g.id), fecha: g.fecha, vehiculo: id(g.vehiculo), estacion: t(g.estacion, 80),
      litros: n(g.litros, 0, 0, 100000), precio: n(g.precio, 0, 0, 100), total: n(g.total, 0, 0, 1000000), odometro: n(g.odometro, 0, 0, 10000000),
    })),
    ocmKey: /^[\w-]{0,80}$/.test(o.ocmKey) ? o.ocmKey : '',
    mapas: ['google', 'waze', 'apple'].includes(o.mapas) ? o.mapas : '',
    pos: { lat: n(pos.lat, 40.4168, -90, 90), lon: n(pos.lon, -3.7038, -180, 180), nombre: t(pos.nombre || 'Madrid'), gps: pos.gps === true },
  };
}

function leer() {
  try { return sanear(JSON.parse(localStorage.getItem('gasolina') || '{}')); }
  catch { return structuredClone(INICIAL); }
}
export const S = leer();
export const guardar = () => localStorage.setItem('gasolina', JSON.stringify(S));
export const coche = () => S.vehiculos.find((v) => v.id === S.activo) || S.vehiculos[0];
export const electrico = () => coche().tipo === 'electrico';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const f = (n, d) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
export const eur = (n) => `${f(n, 2)} €`;
export const pl = (n) => f(n, 3);
export const km = (n) => (n < 1 ? `${Math.round(n * 1000)} m` : `${f(n, 1)} km`);
export const dec = (n, d = 1) => f(n, d);

export function distancia(a, b) {
  const r = Math.PI / 180;
  const x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}

export let DATOS = { fecha: '', fuels: [], estaciones: [], porId: new Map() };

const MINISTERIO = 'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes/EstacionesTerrestres/';

// Copia de los últimos precios en el dispositivo: la app abre al instante y se actualiza detrás.
const COPIA = 'surtia-datos';
const CLAVE_COPIA = '/datos-precios';

function aplicar(j) {
  const n = j.fuels.length;
  const estaciones = new Array(j.estaciones.length);
  for (let k = 0; k < estaciones.length; k++) {
    const [id, marca, dir, localidad, municipio, cp, lat, lon, horario, idMun, p] = j.estaciones[k];
    const precios = {};
    for (let i = 0; i < n; i++) if (p[i] > 0) precios[j.fuels[i]] = p[i];
    estaciones[k] = { id, marca, dir, localidad, municipio, cp, lat, lon, horario, idMun, precios };
  }
  DATOS = { fecha: j.fecha, fuels: j.fuels, estaciones, porId: new Map(estaciones.map((e) => [e.id, e])) };
}

export async function cargarCopia() {
  try {
    const r = await (await caches.open(COPIA)).match(CLAVE_COPIA);
    if (!r) return false;
    aplicar(await r.json());
    return true;
  } catch { return false; }
}

async function guardarCopia(j) {
  try { await (await caches.open(COPIA)).put(CLAVE_COPIA, new Response(JSON.stringify(j))); } catch { /* sin espacio: no pasa nada */ }
}

export async function cargarDatos() {
  let j;
  try {
    const r = await fetch('/api/estaciones', { signal: AbortSignal.timeout(25000) });
    if (!r.ok) throw new Error('servidor sin datos');
    j = await r.json();
  } catch {
    // El Ministerio a veces no deja conectar desde nuestro servidor: se descarga directamente desde el móvil.
    const r = await fetch(MINISTERIO, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('No se han podido descargar los precios');
    j = compactar(await r.json());
  }
  aplicar(j);
  guardarCopia(j);
}

export function descuentoDe(e) {
  const marca = e.marca.toLowerCase();
  return S.descuentos.find((d) => d.marca && marca.includes(d.marca.toLowerCase()));
}
export function precioFinal(e, fuel) {
  const p = e.precios[fuel];
  if (!p) return 0;
  const d = descuentoDe(e);
  if (!d) return p;
  return Math.max(0, d.tipo === 'pct' ? p * (1 - d.valor / 100) : p - d.valor / 100);
}

// Litros que se quieren repostar: hasta el objetivo, o un importe fijo.
export function litros(precioRef) {
  if (S.importe && precioRef) return S.importe / precioRef;
  return Math.max(0, coche().deposito * (S.objetivo - S.nivel) / 100);
}

// L-D: 24H · L-V: 06:00-22:00; S: 07:00-14:00 y 16:00-20:00
export function abierta(horario, ahora = new Date()) {
  const DIAS = 'LMXJVSD';
  const hoy = (ahora.getDay() + 6) % 7;
  const min = ahora.getHours() * 60 + ahora.getMinutes();
  let entendido = false;
  for (const tramo of horario.split(';')) {
    const m = tramo.trim().match(/^([LMXJVSD])(?:-([LMXJVSD]))?:\s*(.+)$/);
    if (!m) return null;
    entendido = true;
    const desde = DIAS.indexOf(m[1]);
    const hasta = m[2] ? DIAS.indexOf(m[2]) : desde;
    const dentro = desde <= hasta ? hoy >= desde && hoy <= hasta : hoy >= desde || hoy <= hasta;
    if (!dentro) continue;
    if (/24H/i.test(m[3])) return true;
    for (const [, h1, m1, h2, m2] of m[3].matchAll(/(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})/g)) {
      const a = +h1 * 60 + +m1;
      const b = +h2 * 60 + +m2;
      if (b > a ? min >= a && min < b : min >= a || min < b) return true;
    }
    return false;
  }
  return entendido ? false : null;
}

const cacheRuta = new Map();
// Distancias reales por carretera (OSRM). Si falla, se usa línea recta × 1,3 y se indica.
export async function distanciasCarretera(origen, destinos) {
  const clave = `${origen.lat.toFixed(4)},${origen.lon.toFixed(4)}`;
  const faltan = destinos.filter((d) => !cacheRuta.has(`${clave}|${d.id}`));
  if (faltan.length) {
    try {
      const coords = [origen, ...faltan].map((p) => `${p.lon},${p.lat}`).join(';');
      const r = await fetch(`https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=distance`, { signal: AbortSignal.timeout(8000) });
      const j = await r.json();
      faltan.forEach((d, i) => {
        const m = j.distances?.[0]?.[i + 1];
        if (m != null) cacheRuta.set(`${clave}|${d.id}`, m / 1000);
      });
    } catch { /* sin ruta: se estima */ }
  }
  return new Map(destinos.map((d) => {
    const real = cacheRuta.get(`${clave}|${d.id}`);
    return [d.id, real != null ? { km: real, real: true } : { km: distancia(origen, d) * 1.3, real: false }];
  }));
}

export function enRadio(centro, radio, fuel) {
  return DATOS.estaciones
    .filter((e) => e.precios[fuel] && Math.abs(e.lat - centro.lat) < radio / 100 && distancia(centro, e) <= radio)
    .filter((e) => !S.soloAbiertas || abierta(e.horario) !== false);
}

// Comparativa: coste real = litros × precio con descuento + ida y vuelta.
export async function comparar(fuel = coche().fuel) {
  let lista = enRadio(S.pos, S.radio, fuel).map((e) => ({ e, recta: distancia(S.pos, e), precio: precioFinal(e, fuel) }));
  if (!lista.length) return [];
  // Candidatas a calcular por carretera: las más baratas y las más cercanas.
  const cand = new Set([
    ...[...lista].sort((a, b) => a.precio - b.precio).slice(0, 40),
    ...[...lista].sort((a, b) => a.recta - b.recta).slice(0, 20),
  ]);
  const dist = await distanciasCarretera(S.pos, [...cand].map((x) => x.e));
  const ref = [...lista].sort((a, b) => a.precio - b.precio)[Math.floor(lista.length / 2)].precio;
  const l = litros(ref);
  return lista.map((x) => {
    const d = dist.get(x.e.id) || { km: x.recta * 1.3, real: false };
    const viaje = 2 * d.km * (electrico() ? 0 : coche().consumo) / 100 * x.precio;
    return { ...x, km: d.km, real: d.real, litros: l, viaje, total: l * x.precio + viaje };
  });
}

export const ordenar = (lista, orden) => [...lista].sort(
  orden === 'precio' ? (a, b) => a.precio - b.precio || a.km - b.km
    : orden === 'distancia' ? (a, b) => a.km - b.km
      : (a, b) => a.total - b.total || a.km - b.km,
);

export function colorPrecio(precio, precios) {
  const o = [...precios].sort((a, b) => a - b);
  if (precio <= o[Math.floor(o.length / 3)]) return 'barato';
  return precio <= o[Math.floor(o.length * 2 / 3)] ? 'medio' : 'caro';
}

export async function geocodificar(texto) {
  const r = await fetch(`https://photon.komoot.io/api/?limit=5&bbox=-18.5,27.4,4.5,43.9&q=${encodeURIComponent(texto)}`, { signal: AbortSignal.timeout(9000) });
  const j = await r.json();
  return j.features.map((x) => ({
    lat: x.geometry.coordinates[1], lon: x.geometry.coordinates[0],
    nombre: [x.properties.name, x.properties.city, x.properties.state].filter((v, i, a) => v && a.indexOf(v) === i).join(', '),
  }));
}

export const miUbicacion = () => new Promise((ok, mal) => {
  if (!navigator.geolocation) return mal(new Error('Sin GPS'));
  navigator.geolocation.getCurrentPosition(
    (p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude, nombre: 'Mi ubicación', gps: true }),
    mal, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
  );
});

// Atributos para cualquier botón "Cómo llegar": el clic lo recoge main.js y abre el selector de aplicación.
export const comoLlegar = (p, origen, paradas = '') => `data-llegar="${Number(p.lat).toFixed(6)},${Number(p.lon).toFixed(6)}" data-nombre="${esc(p.nombre || p.marca || '')}"${origen ? ` data-origen="${Number(origen.lat).toFixed(6)},${Number(origen.lon).toFixed(6)}"` : ''}${paradas ? ` data-paradas="${esc(paradas)}"` : ''}`;

export const esApple = () => /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const enlaceMapa = (app, destino, origen, paradas = []) => {
  // Waze y Apple Maps solo admiten un destino: con paradas, la ruta va a la primera.
  const d = (app === 'google' ? destino : paradas[0] ?? destino).join(','), o = origen?.join(',');
  if (app === 'waze') return `https://waze.com/ul?ll=${d}&navigate=yes`;
  if (app === 'apple') return `https://maps.apple.com/?${o ? `saddr=${o}&` : ''}daddr=${d}&dirflg=d`;
  return `https://www.google.com/maps/dir/?api=1&${o ? `origin=${o}&` : ''}destination=${d}${paradas.length ? `&waypoints=${encodeURIComponent(paradas.map((p) => p.join(',')).join('|'))}` : ''}&travelmode=driving`;
};

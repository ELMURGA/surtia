// Datos oficiales del Ministerio (MITECO). Sin clave y sin coste.
const BASE = 'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes';

import { FUELS, compactar } from '../public/compactar.js';
export { FUELS };

const num = (s) => (s ? Number(s.replace(',', '.')) || 0 : 0);

// Desde los servidores de Vercel la conexión con el Ministerio a veces no llega a abrirse
// (timeout de conexión), así que se reintenta con intentos cortos en vez de uno largo.
async function pedir(ruta, intentos = 3) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`${BASE}/${ruta}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
      if (!r.ok) throw new Error(`MITECO respondió ${r.status}`);
      const j = await r.json();
      if (j.ResultadoConsulta !== 'OK') throw new Error('MITECO no devolvió datos');
      return j;
    } catch (e) { ultimo = e; }
  }
  throw ultimo;
}

let cache = null;
const VIGENCIA = 10 * 60 * 1000; // el Ministerio regenera el fichero cada media hora o menos
let enCurso = null; // las peticiones simultáneas comparten una sola descarga
let bloqueadoHasta = 0; // si el Ministerio no deja conectar desde aquí, se usa la copia de GitHub un rato

// Copia que prepara GitHub cada media hora (rama "datos").
const COPIA = 'https://raw.githubusercontent.com/ELMURGA/gasolina/datos/estaciones.json';

export async function desdeMinisterio(intentos = 1) {
  return compactar(await pedir('EstacionesTerrestres/', intentos));
}

async function copiaGithub() {
  const r = await fetch(COPIA, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error(`Copia no disponible ${r.status}`);
  const d = await r.json();
  if (!Array.isArray(d.estaciones) || d.estaciones.length < 5000) throw new Error('Copia incompleta');
  return d;
}

export function estaciones() {
  if (cache && Date.now() - cache.t < VIGENCIA) return Promise.resolve(cache.data);
  enCurso ??= descargar().finally(() => { enCurso = null; });
  return enCurso;
}

async function descargar() {
  let data;
  try {
    if (Date.now() < bloqueadoHasta) throw new Error('bloqueado');
    data = await desdeMinisterio();
  } catch (err) {
    if (err.message !== 'bloqueado') bloqueadoHasta = Date.now() + 30 * 60 * 1000;
    try { data = await copiaGithub(); } catch { if (!cache) throw err; }
  }
  if (data) cache = { t: Date.now(), data };
  return cache.data;
}

const dias = new Map(); // los precios de días pasados no cambian

async function diaMunicipio(fecha, municipio) {
  const clave = `${fecha}/${municipio}`;
  if (!dias.has(clave)) {
    const j = await pedir(`EstacionesTerrestresHist/FiltroMunicipio/${clave}`);
    if (dias.size > 2000) dias.clear();
    dias.set(clave, j.ListaEESSPrecio);
  }
  return dias.get(clave);
}

export async function historico({ municipio, estacion, fuel, n }) {
  const campo = FUELS.find(([k]) => k === fuel)?.[1];
  if (!campo || !/^\d{1,6}$/.test(municipio) || !/^\d{1,7}$/.test(estacion)) {
    const e = new Error('Parámetros no válidos');
    e.status = 400;
    throw e;
  }
  const total = Math.min(Math.max(Math.trunc(Number(n)) || 14, 2), 30);
  const fechas = [];
  for (let i = total; i >= 1; i--) {
    const d = new Date(Date.now() - i * 864e5);
    const p = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
    fechas.push(p.replaceAll('/', '-'));
  }
  const puntos = [];
  for (let i = 0; i < fechas.length; i += 6) {
    const lote = await Promise.all(fechas.slice(i, i + 6).map(async (f) => {
      try {
        const fila = (await diaMunicipio(f, municipio)).find((e) => e.IDEESS === estacion);
        const precio = num(fila?.[campo]);
        return precio ? { fecha: f, precio } : null;
      } catch { return null; }
    }));
    puntos.push(...lote.filter(Boolean));
  }
  return { puntos };
}

// Datos oficiales del Ministerio (MITECO). Sin clave y sin coste.
const BASE = 'https://energia.serviciosmin.gob.es/ServiciosRESTCarburantes/PreciosCarburantes';

// El orden importa: el cliente usa estas posiciones.
export const FUELS = [
  ['g95', 'Precio Gasolina 95 E5'],
  ['diesel', 'Precio Gasoleo A'],
  ['g98', 'Precio Gasolina 98 E5'],
  ['dieselp', 'Precio Gasoleo Premium'],
  ['g95p', 'Precio Gasolina 95 E5 Premium'],
  ['glp', 'Precio Gases licuados del petróleo'],
  ['gnc', 'Precio Gas Natural Comprimido'],
  ['gnl', 'Precio Gas Natural Licuado'],
  ['hvo', 'Precio Diésel Renovable'],
  ['gasoleob', 'Precio Gasoleo B'],
  ['adblue', 'Precio Adblue'],
];

const num = (s) => (s ? Number(s.replace(',', '.')) || 0 : 0);

// Desde los servidores de Vercel la conexión con el Ministerio a veces no llega a abrirse
// (timeout de conexión), así que se reintenta con intentos cortos en vez de uno largo.
async function pedir(ruta, intentos = 3) {
  let ultimo;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(`${BASE}/${ruta}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(16000) });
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

export function estaciones() {
  if (cache && Date.now() - cache.t < VIGENCIA) return Promise.resolve(cache.data);
  enCurso ??= descargar().finally(() => { enCurso = null; });
  return enCurso;
}

async function descargar() {
  try {
    const j = await pedir('EstacionesTerrestres/');
    const lista = [];
    for (const e of j.ListaEESSPrecio) {
      if (e['Tipo Venta'] !== 'P') continue; // solo venta al público
      const lat = num(e.Latitud);
      const lon = num(e['Longitud (WGS84)']);
      if (!lat || !lon) continue;
      lista.push([
        e.IDEESS, e['Rótulo'].trim(), e['Dirección'].trim(), e.Localidad.trim(), e.Municipio.trim(),
        e['C.P.'], lat, lon, e.Horario.trim(), e.IDMunicipio, FUELS.map(([, campo]) => num(e[campo])),
      ]);
    }
    cache = { t: Date.now(), data: { fecha: j.Fecha, fuels: FUELS.map(([k]) => k), estaciones: lista } };
  } catch (err) {
    if (!cache) throw err; // si hay copia anterior, se sirve con su fecha real
  }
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

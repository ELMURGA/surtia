// Sugerencias de poblaciones mientras se escribe. Primero, un índice propio sacado de las gasolineras
// (instantáneo y sin conexión); después, un buscador externo para completar con pueblos pequeños.
import { DATOS, geocodificar, esc } from './core.js';
import { ico } from './icons.js';

const PROVINCIAS = ['', 'Álava', 'Albacete', 'Alicante', 'Almería', 'Ávila', 'Badajoz', 'Illes Balears', 'Barcelona', 'Burgos', 'Cáceres', 'Cádiz', 'Castellón', 'Ciudad Real', 'Córdoba', 'A Coruña', 'Cuenca', 'Girona', 'Granada', 'Guadalajara', 'Gipuzkoa', 'Huelva', 'Huesca', 'Jaén', 'León', 'Lleida', 'La Rioja', 'Lugo', 'Madrid', 'Málaga', 'Murcia', 'Navarra', 'Ourense', 'Asturias', 'Palencia', 'Las Palmas', 'Pontevedra', 'Salamanca', 'Santa Cruz de Tenerife', 'Cantabria', 'Segovia', 'Sevilla', 'Soria', 'Tarragona', 'Teruel', 'Toledo', 'Valencia', 'Valladolid', 'Bizkaia', 'Zamora', 'Zaragoza', 'Ceuta', 'Melilla'];

export const normalizar = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

const bonito = (n) => (n === n.toUpperCase() && n !== n.toLowerCase()
  ? n.toLowerCase().replace(/(^|[\s\-(/'])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Del|La|Las|Los|El|Y|Da|Do|Dos|Das)\b/g, (m, w, i) => (i ? w.toLowerCase() : w))
  : n);

let indice = null;
let indiceDe = null;
function construir() {
  if (indice && indiceDe === DATOS) return indice;
  const mapa = new Map();
  for (const e of DATOS.estaciones) {
    const prov = PROVINCIAS[Number(String(e.cp).slice(0, 2))] || '';
    for (const nombre of new Set([e.municipio, e.localidad])) {
      if (!nombre) continue;
      const clave = `${normalizar(nombre)}|${prov}`;
      const x = mapa.get(clave) ?? { nombre: bonito(nombre), prov, lat: 0, lon: 0, n: 0, norm: normalizar(nombre) };
      x.lat += e.lat; x.lon += e.lon; x.n++;
      mapa.set(clave, x);
    }
  }
  indice = [...mapa.values()].map((x) => ({ ...x, lat: x.lat / x.n, lon: x.lon / x.n }));
  indiceDe = DATOS;
  return indice;
}

export function buscarLocal(texto, max = 6) {
  const q = normalizar(texto);
  if (q.length < 2) return [];
  const sale = [];
  for (const x of construir()) {
    const i = x.norm.indexOf(q);
    if (i < 0) continue;
    if (i === 0) sale.push([0, x]);
    else if (x.norm[i - 1] === ' ' || x.norm[i - 1] === '-') sale.push([1, x]);
  }
  return sale.sort((a, b) => a[0] - b[0] || b[1].n - a[1].n).slice(0, max).map(([, x]) => x);
}

const cacheRemoto = new Map();
async function buscarRemoto(texto, senal) {
  const q = normalizar(texto);
  if (cacheRemoto.has(q)) return cacheRemoto.get(q);
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(texto)}&count=8&language=es&countryCode=ES&format=json`, { signal: senal });
  if (!r.ok) throw new Error('sin servicio');
  const j = await r.json();
  const sale = (j.results ?? []).filter((x) => x.latitude && x.longitude).map((x) => ({
    nombre: x.name, prov: (x.admin2 ?? x.admin1 ?? '').replace(/^Provinc?ia de /, ''), lat: x.latitude, lon: x.longitude, n: x.population ?? 0, norm: normalizar(x.name),
  }));
  cacheRemoto.set(q, sale);
  return sale;
}

const etiqueta = (x) => (x.prov && normalizar(x.prov) !== x.norm ? `${x.nombre}, ${x.prov}` : x.nombre);

// Para el botón Buscar / Calcular cuando no se ha elegido ninguna sugerencia.
export async function resolver(texto) {
  const [local] = buscarLocal(texto, 1);
  if (local) return { lat: local.lat, lon: local.lon, nombre: etiqueta(local) };
  try {
    const [r] = await buscarRemoto(texto, AbortSignal.timeout(6000));
    if (r) return { lat: r.lat, lon: r.lon, nombre: etiqueta(r) };
  } catch { /* se prueba con el otro servicio */ }
  return (await geocodificar(texto))[0];
}

// Desplegable propio, con los colores de la app (sin el selector nativo del móvil).
export function autocompletar(input) {
  const caja = input.closest('label') ?? input.parentElement;
  caja.classList.add('con-sug');
  const lista = document.createElement('ul');
  lista.className = 'sug';
  lista.setAttribute('role', 'listbox');
  lista.hidden = true;
  caja.append(lista);
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'words');
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-expanded', 'false');

  let items = [], activo = -1, turno = 0, espera, aborta;
  const cerrar = () => { lista.hidden = true; input.setAttribute('aria-expanded', 'false'); activo = -1; };
  const pintar = () => {
    lista.innerHTML = items.map((x, i) => `<li role="option" data-i="${i}" class="${i === activo ? 'act' : ''}" aria-selected="${i === activo}">
      ${ico('mapa')}<span><strong>${esc(x.nombre)}</strong><small>${esc(x.prov || 'España')}</small></span></li>`).join('')
      + (items.cargando ? '<li class="cargando">Buscando más lugares…</li>' : '');
    lista.hidden = !items.length && !items.cargando;
    input.setAttribute('aria-expanded', String(!lista.hidden));
  };
  const elegir = (x) => {
    input.value = etiqueta(x);
    input._lugar = { lat: x.lat, lon: x.lon, nombre: etiqueta(x) };
    cerrar();
    input.dispatchEvent(new CustomEvent('lugar', { detail: input._lugar }));
  };

  input.addEventListener('input', () => {
    input._lugar = null;
    const yo = ++turno;
    aborta?.abort();
    clearTimeout(espera);
    const t = input.value.trim();
    if (t.length < 2) { items = []; return cerrar(); }
    items = buscarLocal(t);
    activo = -1;
    const falta = t.length >= 3 && items.length < 6;
    items.cargando = falta;
    pintar();
    if (!falta) return;
    espera = setTimeout(async () => {
      aborta = new AbortController();
      const temporizador = setTimeout(() => aborta.abort(), 6000);
      try {
        const extra = await buscarRemoto(t, aborta.signal);
        if (yo !== turno) return;
        const vistos = new Set(items.map((x) => `${x.norm}|${normalizar(x.prov)}`));
        items = [...items, ...extra.filter((x) => !vistos.has(`${x.norm}|${normalizar(x.prov)}`))].slice(0, 8);
      } catch { if (yo !== turno) return; }
      clearTimeout(temporizador);
      items.cargando = false;
      pintar();
    }, 250);
  });

  input.addEventListener('keydown', (e) => {
    if (lista.hidden || !items.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      activo = (activo + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
      pintar();
    } else if (e.key === 'Enter' && activo >= 0) { e.preventDefault(); elegir(items[activo]); }
    else if (e.key === 'Escape') cerrar();
  });
  // pointerdown para que el campo no pierda el foco (y el teclado no se cierre) antes de elegir
  lista.addEventListener('pointerdown', (e) => {
    const li = e.target.closest('li[data-i]');
    if (!li) return;
    e.preventDefault();
    elegir(items[Number(li.dataset.i)]);
  });
  input.addEventListener('blur', () => setTimeout(cerrar, 120));
}

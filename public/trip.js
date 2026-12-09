// Viaje: ruta, paradas más baratas y cargadores.
import { S, DATOS, NOMBRES, coche, electrico, distancia, precioFinal, geocodificar, esc, eur, pl, km, dec } from './core.js';
import { cargadoresRuta } from './ev.js';
import { ico } from './icons.js';

export async function calcularRuta(origen, destino) {
  const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${origen.lon},${origen.lat};${destino.lon},${destino.lat}?overview=full&geometries=geojson`);
  const ruta = (await r.json()).routes?.[0];
  if (!ruta) throw new Error('No hay ruta por carretera entre esos puntos');
  const puntos = ruta.geometry.coordinates.map(([lon, lat]) => ({ lat, lon }));
  let acum = 0;
  puntos.forEach((p, i) => { if (i) acum += distancia(puntos[i - 1], p); p.km = acum; });
  return { puntos, km: ruta.distance / 1000, min: ruta.duration / 60 };
}

// Distancia al trazado y punto kilométrico (muestreo cada ~400 m).
export function junto(ruta, lista, maxKm) {
  const muestra = [ruta.puntos[0]];
  for (const p of ruta.puntos) if (p.km - muestra.at(-1).km >= 0.4) muestra.push(p);
  muestra.push(ruta.puntos.at(-1));
  const salida = [];
  for (const e of lista) {
    let d = Infinity;
    let enKm = 0;
    for (const p of muestra) {
      if (Math.abs(p.lat - e.lat) > 0.05) continue;
      const x = distancia(p, e);
      if (x < d) { d = x; enKm = p.km; }
    }
    if (d <= maxKm) salida.push({ ...e, desvio: d, enKm });
  }
  return salida.sort((a, b) => a.enKm - b.enKm);
}

// En cada tramo alcanzable, la gasolinera más barata (guardando un 10 % de reserva).
export function planParadas(total, candidatas) {
  const v = coche();
  const autonomia = v.deposito / v.consumo * 100;
  const reserva = autonomia * 0.1;
  let pos = 0;
  let alcance = autonomia * S.nivel / 100;
  const paradas = [];
  while (alcance - reserva < total - pos && paradas.length < 10) {
    const limite = pos + Math.max(0, alcance - reserva);
    const posibles = candidatas.filter((c) => c.enKm > pos + 1 && c.enKm <= limite);
    if (!posibles.length) return { paradas, incompleto: true };
    // Descartar el primer 30 % del tramo para no parar demasiado pronto.
    const lejos = posibles.filter((c) => c.enKm >= pos + (limite - pos) * 0.3);
    const mejor = (lejos.length ? lejos : posibles).reduce((a, b) => (b.precio < a.precio ? b : a));
    const queda = alcance - (mejor.enKm - pos);
    const falta = total - mejor.enKm + reserva;
    const litros = Math.max(0, Math.min(autonomia, falta) - queda) * v.consumo / 100;
    paradas.push({ ...mejor, litros, coste: litros * mejor.precio });
    pos = mejor.enKm;
    alcance = Math.min(autonomia, Math.max(queda, falta));
  }
  return { paradas, incompleto: false };
}

const duracion = (min) => `${Math.floor(min / 60)} h ${Math.round(min % 60)} min`;
const memoria = { origen: '', destino: '', html: '' };

export function vistaViaje(el, { avisar, abrirEstacion }) {
  const v = coche();
  el.innerHTML = `
    <h1>Planifica tu viaje</h1>
    <form class="caja" id="fviaje">
      <label class="campo">Origen<input name="origen" placeholder="${S.pos.gps ? 'Mi ubicación actual' : esc(S.pos.nombre)}" value="${esc(memoria.origen)}"></label>
      <label class="campo">Destino<input name="destino" required placeholder="Ciudad o dirección" value="${esc(memoria.destino)}"></label>
      <label class="campo"><span>${electrico() ? 'Batería' : 'Depósito'} al salir: <b id="nv">${S.nivel} %</b></span><input type="range" name="nivel" min="5" max="100" step="5" value="${S.nivel}"></label>
      <p class="suave">${esc(v.nombre)} · ${electrico() ? `${v.bateria} kWh · ${dec(v.consumoE)} kWh/100 km` : `${NOMBRES[v.fuel]} · ${v.deposito} L · ${dec(v.consumo)} L/100 km`}</p>
      <button class="btn principal">${electrico() ? 'Calcular ruta y cargadores' : 'Calcular ruta y paradas'}</button>
    </form>
    <div id="rviaje" class="lista">${memoria.html}</div>`;

  const form = el.querySelector('#fviaje');
  const res = el.querySelector('#rviaje');
  form.nivel.oninput = () => { S.nivel = +form.nivel.value; el.querySelector('#nv').textContent = `${S.nivel} %`; };
  res.onclick = (ev) => { const b = ev.target.closest('[data-estacion]'); if (b) abrirEstacion(b.dataset.estacion); };

  form.onsubmit = async (ev) => {
    ev.preventDefault();
    memoria.origen = form.origen.value.trim();
    memoria.destino = form.destino.value.trim();
    res.innerHTML = '<p class="suave">Calculando ruta…</p>';
    try {
      const origen = memoria.origen ? (await geocodificar(memoria.origen))[0] : S.pos;
      const destino = (await geocodificar(memoria.destino))[0];
      if (!origen || !destino) throw new Error('No encuentro esa dirección');
      const ruta = await calcularRuta(origen, destino);
      const cabecera = `<div class="caja"><h3>${km(ruta.km)} · ${duracion(ruta.min)}</h3><p class="suave">${esc(origen.nombre)} ${ico('flecha')} ${esc(destino.nombre)}</p>`;
      const maps = `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&origin=${origen.lat},${origen.lon}&destination=${destino.lat},${destino.lon}`;

      if (electrico()) {
        const kwh = ruta.km * v.consumoE / 100;
        res.innerHTML = `${cabecera}<p>${dec(kwh)} kWh estimados</p></div><p class="suave">Buscando cargadores…</p>`;
        const alcance = v.bateria * S.nivel / v.consumoE;
        const lista = junto(ruta, await cargadoresRuta(ruta.puntos), 0.6);
        res.innerHTML = `${cabecera}<p>${dec(kwh)} kWh estimados · ${lista.length} cargadores junto a la ruta</p><p class="suave">Autonomía actual estimada: ${Math.round(alcance)} km</p>${maps}">Abrir ruta en Google Maps</a></div>
          ${lista.slice(0, 80).map((c) => `<a class="item" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lon}">
            <div class="crece"><strong>${esc(c.nombre)}</strong><p class="suave">Km ${Math.round(c.enKm)}${c.kw ? ` · ${c.kw} kW` : ''} · a ${km(c.desvio)} del trazado</p>
            <p class="suave ${c.enKm <= alcance ? 'abierto' : ''}">${c.enKm <= alcance ? 'Alcanzable con la batería actual' : 'Hará falta cargar antes'}</p></div></a>`).join('')}`;
      } else {
        const cand = junto(ruta, DATOS.estaciones.filter((e) => e.precios[v.fuel]), 2).map((e) => ({ ...e, precio: precioFinal(e, v.fuel) }));
        const { paradas, incompleto } = planParadas(ruta.km, cand);
        const consumidos = ruta.km * v.consumo / 100;
        const media = cand.length ? cand.reduce((s, c) => s + c.precio, 0) / cand.length : 0;
        const conParada = paradas.map((p) => `${p.lat},${p.lon}`).join('|');
        const tarjeta = (c, extra) => `<button class="item" data-estacion="${esc(c.id)}"><div class="crece"><strong>${esc(c.marca)}</strong><p class="suave">Km ${Math.round(c.enKm)} · ${esc(c.localidad)} · a ${km(c.desvio)}</p></div><div class="valor">${pl(c.precio)}<span>${extra}</span></div></button>`;
        res.innerHTML = `${cabecera}
          <p>${dec(consumidos)} L de consumo · <span class="importe">${eur(consumidos * media)}</span> en combustible</p>
          ${maps}${conParada ? `&waypoints=${encodeURIComponent(conParada)}` : ''}">Abrir ruta${conParada ? ' con paradas' : ''}</a></div>
          <h2>${paradas.length ? 'Paradas recomendadas' : incompleto ? 'Sin gasolinera alcanzable' : 'Llegas sin repostar'}</h2>
          ${paradas.map((p) => tarjeta(p, `${dec(p.litros)} L · ${eur(p.coste)}`)).join('')}
          ${incompleto ? '<p class="suave cerrado">Ojo: hay un tramo sin gasolinera dentro de tu autonomía. Reposta antes de salir.</p>' : ''}
          <h2>Las más baratas en la ruta</h2>
          ${[...cand].sort((a, b) => a.precio - b.precio).slice(0, 15).map((c) => tarjeta(c, '€/L')).join('') || '<p class="suave">No hay gasolineras junto a la ruta.</p>'}`;
      }
      memoria.html = res.innerHTML;
    } catch (e) {
      console.error(e);
      res.innerHTML = '';
      avisar(e.message || 'No se ha podido calcular la ruta');
    }
  };
}

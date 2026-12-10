import { S, DATOS, NOMBRES, guardar, coche, electrico, cargarDatos, cargarCopia, comparar, ordenar, colorPrecio, enRadio, abierta, precioFinal, descuentoDe, litros, distancia, geocodificar, miUbicacion, comoLlegar, esc, eur, pl, km, dec } from './core.js';
import * as hojas from './sheets.js';
import { vistaViaje } from './trip.js';
import { cargadoresCerca } from './ev.js';
import { ico } from './icons.js';
import { autocompletar, resolver } from './lugares.js';

const vista = document.getElementById('vista');
const barra = document.getElementById('barra');
let actual = 'inicio';
let turno = 0; // descarta respuestas de pantallas ya abandonadas
let mapa = null;

function avisar(texto, ms = 5000, icono = '') {
  const a = document.getElementById('aviso');
  a.textContent = texto;
  if (icono) a.insertAdjacentHTML('afterbegin', `${ico(icono)} `);
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { a.textContent = ''; }, ms);
}

// Aviso de que los precios en pantalla son de la copia mientras llegan los nuevos.
function estado(texto, fallo = false, ms = 0) {
  const e = document.getElementById('estado');
  e.textContent = texto;
  e.classList.toggle('fallo', fallo);
  clearTimeout(estado.t);
  if (ms) estado.t = setTimeout(() => { e.textContent = ''; }, ms);
}

function pintarBarra() {
  const secciones = [['inicio', 'Inicio'], ['mapa', 'Mapa'], ['lista', electrico() ? 'Cargadores' : 'Gasolineras'], ['favoritos', 'Favoritos'], ['viaje', 'Viaje']];
  barra.innerHTML = secciones.map(([k, n]) => `<button data-ir="${k}" ${k === actual ? 'aria-current="page"' : ''}>${ico(k)}${n}</button>`).join('');
}
barra.onclick = (e) => { const b = e.target.closest('[data-ir]'); if (b) ir(b.dataset.ir); };

function ir(seccion) {
  actual = seccion;
  location.hash = seccion;
  render();
  scrollTo(0, 0);
}

async function cambiarPosicion(pos) {
  S.pos = pos;
  guardar();
  render();
}
async function usarGPS(silencioso) {
  try { await cambiarPosicion(await miUbicacion()); }
  catch { if (!silencioso) avisar('No he podido obtener tu ubicación. Revisa el permiso o busca tu población.'); }
}

const buscador = () => `<form class="fila" id="buscar" role="search">
  <button type="button" class="icono" id="gps" aria-label="Usar mi ubicación">${ico('gps')}</button>
  <input class="crece" name="q" aria-label="Buscar población o dirección" placeholder="${esc(S.pos.nombre)}" enterkeyhint="search">
  ${'webkitSpeechRecognition' in window ? `<button type="button" class="icono" id="voz" aria-label="Buscar por voz">${ico('micro')}</button>` : ''}</form>`;

function activarBuscador() {
  const form = vista.querySelector('#buscar');
  if (!form) return;
  autocompletar(form.q);
  form.q.addEventListener('lugar', () => buscar());
  vista.querySelector('#gps').onclick = () => usarGPS(false);
  const buscar = async () => {
    const q = form.q.value.trim();
    if (!q) return;
    try {
      const r = form.q._lugar ?? await resolver(q);
      if (!r) return avisar('No encuentro ese sitio');
      cambiarPosicion({ ...r, gps: false });
    } catch { avisar('El buscador no responde'); }
  };
  form.onsubmit = (e) => { e.preventDefault(); buscar(); };
  const voz = vista.querySelector('#voz');
  if (voz) voz.onclick = () => {
    const r = new window.webkitSpeechRecognition();
    r.lang = 'es-ES';
    r.onresult = (e) => { form.q.value = e.results[0][0].transcript; buscar(); };
    r.onerror = () => avisar('No te he oído');
    r.start();
  };
}

const selectorFuel = () => `<select id="fuel" aria-label="Combustible">${Object.entries(NOMBRES).map(([k, v]) => `<option value="${k}" ${k === coche().fuel ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
function activarFuel() {
  const s = vista.querySelector('#fuel');
  if (s) s.onchange = () => { coche().fuel = s.value; guardar(); render(); };
}

const inicial = (marca) => `<div class="logo" aria-hidden="true">${esc(marca.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 2).toUpperCase())}</div>`;

function fila(x, color = '') {
  const e = x.e;
  const estado = abierta(e.horario);
  return `<button class="item" data-estacion="${esc(e.id)}">${inicial(e.marca)}
    <div class="crece"><strong>${esc(e.marca)}</strong><p class="suave">${km(x.km)}${x.real ? '' : ' aprox.'} · ${esc(e.localidad)}</p>
    <p class="suave">${estado === false ? '<span class="cerrado">Cerrada</span> · ' : ''}${x.total && x.litros ? `Coste real ${eur(x.total)}` : ''}</p></div>
    <div class="valor ${color}">${pl(x.precio)}<span>€/L${descuentoDe(e) ? ' con dto.' : ''}</span></div></button>`;
}

vista.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-estacion]');
  if (b && actual !== 'viaje') hojas.estacion(b.dataset.estacion);
});

const cabecera = () => `<header class="fila entre"><div class="fila"><img class="marca" src="icon.svg" width="40" height="40" alt=""><h1 class="logotipo">surt<span>ia</span></h1></div><button class="icono" id="menu" aria-label="Ajustes">${ico('menu')}</button></header>`;

// ---------- Inicio ----------
async function vistaInicio(yo) {
  const v = coche();
  const accesos = [['descuentos', 'Descuentos', 'descuento'], ['alertas', 'Alertas', 'alerta'], ['gastos', 'Tickets', 'ticket'], ['vehiculos', 'Vehículo', 'coche']];
  vista.innerHTML = `${cabecera()}${buscador()}
    <div class="accesos">${accesos.map(([k, n, i]) => `<button data-hoja="${k}">${ico(i)}${n}</button>`).join('')}</div>
    <div id="mejor"><div class="caja"><p class="suave">Buscando tu mejor opción…</p></div></div>
    ${electrico() ? '' : '<div id="plan"></div>'}
    <p class="suave">Precios oficiales MITECO · ${esc(DATOS.fecha)} · ${S.pos.gps ? 'GPS' : esc(S.pos.nombre)}</p>`;
  activarBuscador();
  vista.querySelector('#menu').onclick = hojas.ajustes;
  vista.querySelectorAll('[data-hoja]').forEach((b) => { b.onclick = () => hojas[b.dataset.hoja](); });
  const mejor = vista.querySelector('#mejor');

  if (electrico()) {
    try {
      const lista = await cargadoresCerca(S.pos, S.radio);
      if (yo !== turno) return;
      const c = lista[0];
      mejor.innerHTML = c ? `<div class="caja destacada"><h2>Tu cargador más cercano</h2><h3>${esc(c.nombre)}</h3>
        <div class="datos"><div>${km(c.km)}<span>Distancia</span></div><div>${c.kw ? `${c.kw} kW` : '—'}<span>Potencia</span></div><div>${esc(c.precio || '—')}<span>Precio</span></div></div>
        <button class="btn principal" ${comoLlegar(c)}>${ico('flecha')}Cómo llegar</button></div><button class="btn" id="todas">Ver ${lista.length} cargadores</button>`
        : '<div class="caja"><p>No hay cargadores en este radio.</p></div>';
      const t = mejor.querySelector('#todas');
      if (t) t.onclick = () => ir('lista');
    } catch (e) { if (yo === turno) mejor.innerHTML = `<div class="caja"><p>${esc(e.message)}</p></div>`; }
    return;
  }

  pintarPlan();
  await pintarMejor(yo);
}

async function pintarMejor(yo) {
  const lista = await comparar();
  const mejor = vista.querySelector('#mejor');
  if (yo !== turno || !mejor) return;
  const abiertas = lista.filter((x) => abierta(x.e.horario) !== false);
  if (!abiertas.length) {
    mejor.innerHTML = `<div class="caja"><p>No hay gasolineras abiertas con ${NOMBRES[coche().fuel]} a ${S.radio} km. Cambia de zona o amplía el radio en la lista.</p></div>`;
    return;
  }
  const m = ordenar(abiertas, 'real')[0];
  const cercana = ordenar(abiertas, 'distancia')[0];
  const barata = ordenar(abiertas, 'precio')[0];
  const d = descuentoDe(m.e);
  const fav = S.favoritas.includes(m.e.id);
  const ahorro = cercana.total - m.total;
  mejor.innerHTML = `<div class="lista"><div class="caja destacada">
      <div class="fila entre"><h2>Tu mejor opción ahora</h2><button class="icono" id="fav" aria-label="Favorita" aria-pressed="${fav}">${ico('favoritos', fav ? 'lleno' : '')}</button></div>
      <div class="fila">${inicial(m.e.marca)}<div class="crece"><h3>${esc(m.e.marca)}</h3><p class="suave">${km(m.km)} ${m.real ? 'por carretera' : 'aprox.'} · ${esc(m.e.localidad)}</p></div></div>
      <div class="fila entre"><div><p class="suave">${NOMBRES[coche().fuel]}</p><p class="precio">${pl(m.precio)} <small>€/L</small></p></div><p id="tendencia" class="suave"></p></div>
      <div class="datos"><div>${d ? `-${d.valor} ${d.tipo === 'pct' ? '%' : 'cts'}` : 'No'}<span>Descuento</span></div><div>${km(m.km * 2)}<span>Ida y vuelta</span></div><div>${eur(m.viaje)}<span>Desplazamiento</span></div></div>
      <div><p class="suave">Coste real de repostar ${dec(m.litros)} L, con descuentos e ida y vuelta</p><p class="importe grande">${eur(m.total)}</p></div>
      ${ahorro > 0.05 ? `<p class="barato">Ahorras ${eur(ahorro)} frente a la más cercana (${esc(cercana.e.marca)} · ${pl(cercana.precio)})</p>` : '<p class="barato">Además es la que menos te cuesta de las cercanas.</p>'}
      <div class="dos"><button class="btn principal" ${comoLlegar(m.e)}>${ico('flecha')}Cómo llegar</button><button class="btn" data-estacion="${esc(m.e.id)}">Ver ficha</button></div>
    </div>
    <h2>También te puede interesar</h2>
    <p class="suave">La más cercana</p>${fila(cercana)}
    <p class="suave">La de precio más bajo en ${S.radio} km</p>${fila(barata, 'barato')}
    <button class="btn" id="todas">Ver todas las opciones oficiales</button></div>`;
  mejor.querySelector('#fav').onclick = () => { hojas.alternarFavorita(m.e.id); pintarMejor(turno); };
  mejor.querySelector('#todas').onclick = () => ir('lista');

  // Tendencia frente a ayer
  try {
    const r = await fetch(`/api/historico?municipio=${m.e.idMun}&estacion=${m.e.id}&fuel=${coche().fuel}&dias=2`);
    const ayer = (await r.json()).puntos?.at(-1);
    const t = mejor.querySelector('#tendencia');
    if (!ayer || !t) return;
    const dif = m.e.precios[coche().fuel] - ayer.precio;
    t.className = dif > 0.0005 ? 'caro' : dif < -0.0005 ? 'barato' : 'medio';
    t.innerHTML = Math.abs(dif) <= 0.0005 ? `${ico('igual')} igual que ayer` : `${ico(dif > 0 ? 'sube' : 'baja')} ${pl(Math.abs(dif))} desde ayer`;
  } catch { /* sin tendencia */ }
}

function pintarPlan() {
  const v = coche();
  const caja = vista.querySelector('#plan');
  const total = v.deposito / v.consumo * 100;
  const l = litros(0);
  caja.innerHTML = `<div class="caja"><h2>Planifica tu repostaje</h2>${selectorFuel()}
    <p class="suave">${v.deposito} L · ${dec(v.consumo)} L/100 km · autonomía total ${Math.round(total)} km</p>
    <label class="campo"><span>Depósito actual: <b id="t1">${Math.round(total * S.nivel / 100)} km (${S.nivel} %)</b></span><input type="range" id="nivel" min="0" max="95" step="5" value="${S.nivel}"></label>
    <label class="campo"><span>Autonomía deseada: <b id="t2">${Math.round(total * S.objetivo / 100)} km</b></span><input type="range" id="objetivo" min="10" max="100" step="5" value="${S.objetivo}"></label>
    <div class="chips">${[10, 20, 30, 0].map((n) => `<button class="btn ${S.importe === n ? 'activo' : ''}" data-importe="${n}">${n ? `${n} €` : 'Lleno'}</button>`).join('')}</div>
    <p>Repostaje: <b>${S.importe ? `${S.importe} €` : `${dec(l)} L`}</b></p></div>`;
  activarFuel();
  const mover = () => {
    const nivel = +caja.querySelector('#nivel').value;
    caja.querySelector('#t1').textContent = `${Math.round(total * nivel / 100)} km (${nivel} %)`;
    caja.querySelector('#t2').textContent = `${Math.round(total * +caja.querySelector('#objetivo').value / 100)} km`;
  };
  const soltar = () => {
    S.nivel = +caja.querySelector('#nivel').value;
    S.objetivo = Math.max(+caja.querySelector('#objetivo').value, S.nivel + 5);
    S.importe = 0;
    guardar();
    pintarPlan();
    pintarMejor(turno);
  };
  for (const id of ['#nivel', '#objetivo']) { caja.querySelector(id).oninput = mover; caja.querySelector(id).onchange = soltar; }
  caja.querySelectorAll('[data-importe]').forEach((b) => {
    b.onclick = () => { S.importe = +b.dataset.importe; if (!S.importe) S.objetivo = 100; guardar(); pintarPlan(); pintarMejor(turno); };
  });
}

// ---------- Mapa ----------
async function vistaMapa(yo) {
  vista.innerHTML = `${buscador()}${electrico() ? '' : selectorFuel()}<div id="mapa"></div><p class="suave" id="cuenta">Cargando…</p><div class="carrusel" id="carrusel"></div>`;
  activarBuscador();
  activarFuel();
  if (!window.L) { vista.querySelector('#cuenta').textContent = 'El mapa necesita conexión.'; return; }
  const L = window.L;
  mapa = L.map('mapa').setView([S.pos.lat, S.pos.lon], 13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap', referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(mapa);
  L.marker([S.pos.lat, S.pos.lon], { icon: L.divIcon({ className: 'pin yo', html: '' }), title: S.pos.nombre }).addTo(mapa);
  const capa = L.layerGroup().addTo(mapa);
  const cuenta = vista.querySelector('#cuenta');
  const carrusel = vista.querySelector('#carrusel');

  if (electrico()) {
    try {
      const lista = await cargadoresCerca(S.pos, S.radio);
      if (yo !== turno) return;
      for (const c of lista.slice(0, 150)) {
        L.marker([c.lat, c.lon], { icon: L.divIcon({ className: 'pin', html: `${ico('rayo')}${Number(c.kw) || ''}` }) })
          .bindPopup(`<b>${esc(c.nombre)}</b><br>${esc(c.conectores)}<br><a href="#" ${comoLlegar(c)}>Cómo llegar</a>`).addTo(capa);
      }
      cuenta.textContent = `${lista.length} cargadores · ${S.radio} km`;
    } catch (e) { if (yo === turno) cuenta.textContent = e.message; }
    return;
  }

  const fuel = coche().fuel;
  const dibujar = () => {
    capa.clearLayers();
    const limites = mapa.getBounds();
    let visibles = DATOS.estaciones.filter((e) => e.precios[fuel] && limites.contains([e.lat, e.lon]) && (!S.soloAbiertas || abierta(e.horario) !== false));
    const total = visibles.length;
    const centro = { lat: mapa.getCenter().lat, lon: mapa.getCenter().lng };
    visibles = visibles.sort((a, b) => distancia(centro, a) - distancia(centro, b)).slice(0, 120);
    const precios = visibles.map((e) => precioFinal(e, fuel));
    // Las baratas se pintan al final para que queden encima.
    [...visibles].sort((a, b) => precioFinal(b, fuel) - precioFinal(a, fuel)).forEach((e) => {
      const p = precioFinal(e, fuel);
      L.marker([e.lat, e.lon], { icon: L.divIcon({ className: `pin ${colorPrecio(p, precios)}`, html: pl(p) }), title: e.marca, zIndexOffset: Math.round((3 - p) * 1000) })
        .on('click', () => hojas.estacion(e.id)).addTo(capa);
    });
    cuenta.textContent = `${total} gasolineras en pantalla${total > 120 ? ' (se muestran 120, acércate)' : ''}`;
    carrusel.innerHTML = [...visibles].sort((a, b) => precioFinal(a, fuel) - precioFinal(b, fuel)).slice(0, 10)
      .map((e) => fila({ e, km: distancia(S.pos, e), real: false, precio: precioFinal(e, fuel) }, colorPrecio(precioFinal(e, fuel), precios))).join('');
  };
  mapa.on('moveend', dibujar);
  dibujar();
}

// ---------- Lista ----------
async function vistaLista(yo) {
  const ev = electrico();
  vista.innerHTML = `<h1>${ev ? 'Cargadores' : 'Gasolineras'}</h1>${buscador()}${ev ? '' : selectorFuel()}
    <label class="campo"><span>Radio: <b id="rt">${S.radio} km</b></span><input type="range" id="radio" min="2" max="50" step="1" value="${S.radio}"></label>
    ${ev ? '' : `<div class="chips">${[['real', 'Coste real'], ['precio', 'Precio'], ['distancia', 'Cercanía']].map(([k, n]) => `<button class="btn ${S.orden === k ? 'activo' : ''}" data-orden="${k}">${n}</button>`).join('')}</div>
    <label class="fila"><input type="checkbox" id="abiertas" ${S.soloAbiertas ? 'checked' : ''}> Solo abiertas ahora</label>`}
    <div class="lista" id="res"><p class="suave">Cargando…</p></div>`;
  activarBuscador();
  activarFuel();
  const radio = vista.querySelector('#radio');
  radio.oninput = () => { vista.querySelector('#rt').textContent = `${radio.value} km`; };
  radio.onchange = () => { S.radio = +radio.value; guardar(); render(); };
  vista.querySelectorAll('[data-orden]').forEach((b) => { b.onclick = () => { S.orden = b.dataset.orden; guardar(); render(); }; });
  const ab = vista.querySelector('#abiertas');
  if (ab) ab.onchange = () => { S.soloAbiertas = ab.checked; guardar(); render(); };
  const res = vista.querySelector('#res');

  if (ev) {
    try {
      const lista = await cargadoresCerca(S.pos, S.radio);
      if (yo !== turno) return;
      res.innerHTML = lista.slice(0, 100).map((c) => `<a class="item" href="#" ${comoLlegar(c)}><div class="crece"><strong>${esc(c.nombre)}</strong><p class="suave">${esc(c.conectores || 'Conectores sin datos')}</p><p class="suave">${esc(c.precio || 'Precio sin datos')} · ${esc(c.fuente)}</p></div><div class="valor">${km(c.km)}<span>${c.kw ? `${c.kw} kW` : ''}</span></div></a>`).join('') || '<p>No hay cargadores en este radio.</p>';
    } catch (e) { if (yo === turno) res.innerHTML = `<p>${esc(e.message)}</p>`; }
    return;
  }

  const lista = ordenar(await comparar(), S.orden);
  if (yo !== turno) return;
  const precios = lista.map((x) => x.precio);
  res.innerHTML = lista.length
    ? `<p class="suave">${lista.length} gasolineras${lista.length > 100 ? ' (se muestran 100)' : ''}</p>${lista.slice(0, 100).map((x) => fila(x, colorPrecio(x.precio, precios))).join('')}`
    : '<p>No hay gasolineras con ese combustible en este radio.</p>';
}

// ---------- Favoritos ----------
function vistaFavoritos() {
  const fuel = coche().fuel;
  const favs = S.favoritas.map((id) => DATOS.porId.get(id)).filter(Boolean);
  vista.innerHTML = `<h1>Favoritos</h1>${electrico() ? '' : selectorFuel()}<div class="lista">${favs.map((e) => (e.precios[fuel]
    ? fila({ e, km: distancia(S.pos, e), real: false, precio: precioFinal(e, fuel) })
    : `<button class="item" data-estacion="${esc(e.id)}"><div class="crece"><strong>${esc(e.marca)}</strong><p class="suave">${esc(e.localidad)} · sin ${NOMBRES[fuel]}</p></div></button>`)).join('')
    || '<p class="suave">Toca el corazón en una gasolinera para tenerla siempre a mano.</p>'}</div>`;
  activarFuel();
}

async function render() {
  const yo = ++turno;
  if (mapa) { mapa.remove(); mapa = null; }
  pintarBarra();
  try {
    if (actual === 'inicio') await vistaInicio(yo);
    else if (actual === 'mapa') await vistaMapa(yo);
    else if (actual === 'lista') await vistaLista(yo);
    else if (actual === 'favoritos') vistaFavoritos();
    else vistaViaje(vista, { avisar, abrirEstacion: hojas.estacion });
  } catch (e) {
    console.error(e);
    avisar('Algo ha fallado al cargar esta pantalla');
  }
}

function comprobarAlertas() {
  const cumplidas = hojas.alertasCumplidas((fuel) => enRadio(S.pos, S.radio, fuel));
  if (!cumplidas.length) return;
  const texto = cumplidas.map((c) => `${NOMBRES[c.a.fuel]} a ${pl(c.precio)} €/L en ${c.e.marca} (${c.e.localidad})`).join(' · ');
  avisar(texto, 9000, 'alerta');
  if ('Notification' in window && Notification.permission === 'granted' && texto !== comprobarAlertas.ultimo) {
    navigator.serviceWorker?.ready.then((r) => r.showNotification('Precio alcanzado', { body: texto, icon: 'icon-180.png' }));
  }
  comprobarAlertas.ultimo = texto;
}

async function arrancar() {
  const desde = location.hash.slice(1);
  if (['inicio', 'mapa', 'lista', 'favoritos', 'viaje'].includes(desde)) actual = desde;
  const conCopia = await cargarCopia();
  let ultima = Date.now();
  const actualizar = async () => {
    estado('Actualizando precios…');
    try {
      await cargarDatos();
      ultima = Date.now();
      estado('Precios actualizados', false, 2000);
      // No se repinta si estás escribiendo en una hoja o viendo la ruta.
      if (!document.getElementById('hoja').open && actual !== 'viaje') render();
      comprobarAlertas();
    } catch {
      ultima = 0; // se reintenta en un minuto
      estado(`No se han podido actualizar: ves precios del ${DATOS.fecha}`, true);
    }
  };
  if (conCopia) {
    // Se enseña ya lo último guardado y los precios nuevos llegan detrás, sin esperas.
    hojas.configurar(render);
    render();
    usarGPS(true);
    actualizar();
  } else {
    vista.innerHTML = '<p class="suave">Descargando los precios oficiales…</p>';
    try {
      await cargarDatos();
    } catch (e) {
      vista.innerHTML = `<div class="caja"><p>${esc(e.message)}</p><button class="btn principal" id="reintentar">Reintentar</button></div>`;
      vista.querySelector('#reintentar').onclick = arrancar;
      return;
    }
    hojas.configurar(render);
    render();
    comprobarAlertas();
    usarGPS(true);
    ultima = Date.now();
  }
  const refrescar = () => {
    if (document.hidden || Date.now() - ultima < 10 * 60 * 1000) return;
    ultima = Date.now(); // evita descargas solapadas
    actualizar();
  };
  // Cualquier botón "Cómo llegar" (fichas, tarjetas, mapa, viaje) abre el selector de aplicación.
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-llegar]');
  if (!b) return;
  e.preventDefault();
  const d = b.dataset;
  hojas.elegirMapa({ llegar: d.llegar, nombre: d.nombre, origen: d.origen, paradas: d.paradas });
});

document.addEventListener('visibilitychange', refrescar);
  setInterval(refrescar, 60 * 1000);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
arrancar();

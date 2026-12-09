// Hojas: ficha de gasolinera, vehículos, descuentos, alertas, gastos y ajustes.
import { S, DATOS, NOMBRES, guardar, coche, abierta, precioFinal, descuentoDe, comoLlegar, enlaceMapa, esApple, sanear, esc, eur, pl, dec } from './core.js';
import { ico } from './icons.js';

const hoja = document.getElementById('hoja');

// Mientras hay una ventana abierta, la página de detrás no debe moverse (en iPhone tampoco).
let bloqueos = 0, guardadoY = 0;
export function bloquearFondo(dialogo) {
  if (bloqueos++ === 0) {
    guardadoY = window.scrollY;
    document.body.style.cssText += `;position:fixed;top:-${guardadoY}px;left:0;right:0;overflow:hidden`;
  }
  dialogo.addEventListener('close', () => {
    if (--bloqueos > 0) return;
    document.body.style.position = document.body.style.top = document.body.style.left = document.body.style.right = document.body.style.overflow = '';
    window.scrollTo(0, guardadoY);
  }, { once: true });
}
let alCerrar = () => {};
export const configurar = (fn) => { alCerrar = fn; };
hoja.addEventListener('close', () => alCerrar());
hoja.addEventListener('click', (e) => { if (e.target === hoja) hoja.close(); });

function abrir(titulo, html) {
  hoja.innerHTML = `<div class="fila entre"><h1>${esc(titulo)}</h1><button class="icono" data-cerrar aria-label="Cerrar">${ico('cerrar')}</button></div>${html}`;
  hoja.querySelector('[data-cerrar]').onclick = () => hoja.close();
  if (!hoja.open) { hoja.showModal(); bloquearFondo(hoja); }
  hoja.scrollTop = 0;
}
const $ = (s) => hoja.querySelector(s);
const nuevoId = () => Date.now().toString(36);
const opciones = (obj, sel) => Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');

export function alternarFavorita(id) {
  S.favoritas = S.favoritas.includes(id) ? S.favoritas.filter((x) => x !== id) : [...S.favoritas, id];
  guardar();
}

export function estacion(id) {
  const e = DATOS.porId.get(id);
  if (!e) return;
  const estado = abierta(e.horario);
  const fav = S.favoritas.includes(id);
  const fuel = e.precios[coche().fuel] ? coche().fuel : Object.keys(e.precios)[0];
  const d = descuentoDe(e);
  abrir(e.marca, `
    <p class="suave">${esc(e.dir)}, ${esc(e.cp)} ${esc(e.localidad)}</p>
    <p class="${estado ? 'abierto' : estado === false ? 'cerrado' : 'suave'}">${estado ? 'Abierta ahora' : estado === false ? 'Cerrada ahora' : 'Horario'} · <span class="suave">${esc(e.horario)}</span></p>
    <div class="dos"><button class="btn principal" ${comoLlegar(e)}>${ico('flecha')}Cómo llegar</button><button class="btn ${fav ? 'activo' : ''}" id="fav">${ico('favoritos', fav ? 'lleno' : '')}${fav ? 'En favoritos' : 'Guardar'}</button></div>
    <div class="caja"><h2>Precios oficiales</h2><table>${Object.entries(e.precios).map(([k]) => `<tr><td>${NOMBRES[k]}</td><td>${d ? `<s class="suave">${pl(e.precios[k])}</s> ` : ''}${pl(precioFinal(e, k))} €</td></tr>`).join('')}</table>
    <p class="suave">${d ? 'Con tu descuento aplicado. ' : ''}Datos MITECO de ${esc(DATOS.fecha)}.</p></div>
    <div class="caja"><div class="fila entre"><h2>Histórico</h2><select id="hfuel" class="corto">${opciones(Object.fromEntries(Object.keys(e.precios).map((k) => [k, NOMBRES[k]])), fuel)}</select></div>
      <div class="chips">${[7, 14, 30].map((n) => `<button class="btn" data-dias="${n}">${n} días</button>`).join('')}</div><div id="graf"></div></div>
    <div class="dos"><button class="btn" id="alerta">Crear alerta</button><button class="btn" id="gasto">Anotar repostaje</button></div>`);
  $('#fav').onclick = () => { alternarFavorita(id); estacion(id); };
  $('#alerta').onclick = () => alertas({ estacionId: id, fuel });
  $('#gasto').onclick = () => gastos({ estacion: e.marca, precio: precioFinal(e, fuel) });

  let dias = 14;
  const pintar = async () => {
    const caja = $('#graf');
    const f = $('#hfuel').value;
    hoja.querySelectorAll('[data-dias]').forEach((b) => b.classList.toggle('activo', +b.dataset.dias === dias));
    caja.innerHTML = '<p class="suave">Consultando al Ministerio…</p>';
    try {
      const r = await fetch(`/api/historico?municipio=${e.idMun}&estacion=${e.id}&fuel=${f}&dias=${dias}`);
      const { puntos = [] } = await r.json();
      if (!caja.isConnected) return;
      const todos = [...puntos, { fecha: 'Hoy', precio: e.precios[f] }];
      if (todos.length < 2) { caja.innerHTML = '<p class="suave">No hay histórico para esta gasolinera.</p>'; return; }
      caja.innerHTML = grafica(todos);
    } catch { caja.innerHTML = '<p class="suave">No se ha podido cargar el histórico.</p>'; }
  };
  hoja.querySelectorAll('[data-dias]').forEach((b) => { b.onclick = () => { dias = +b.dataset.dias; pintar(); }; });
  $('#hfuel').onchange = pintar;
  pintar();
}

function grafica(puntos) {
  const v = puntos.map((p) => p.precio);
  const min = Math.min(...v);
  const max = Math.max(...v);
  const y = (n) => 110 - (max === min ? 50 : (n - min) / (max - min) * 100);
  const linea = puntos.map((p, i) => `${(i / (puntos.length - 1) * 400).toFixed(1)},${y(p.precio).toFixed(1)}`).join(' ');
  const dif = v.at(-1) - v[0];
  return `<svg class="grafica" viewBox="-4 0 408 120" preserveAspectRatio="none" role="img" aria-label="Evolución del precio"><polyline points="${linea}" fill="none" stroke="#6ea8ff" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg>
    <div class="fila entre suave"><span>${esc(puntos[0].fecha)}</span><span>Hoy</span></div>
    <p>Mínimo ${pl(min)} · Máximo ${pl(max)} · <span class="${dif > 0 ? 'caro' : dif < 0 ? 'barato' : 'medio'}">${dif > 0.0005 ? `ha subido ${pl(dif)}` : dif < -0.0005 ? `ha bajado ${pl(-dif)}` : 'sin cambios'}</span></p>`;
}

export function vehiculos(editar) {
  const v = S.vehiculos.find((x) => x.id === editar) || (editar === 'nuevo' ? { id: nuevoId(), nombre: '', tipo: 'combustion', fuel: 'g95', deposito: 50, consumo: 6, bateria: 60, consumoE: 17 } : coche());
  abrir('Vehículos', `
    <div class="chips">${S.vehiculos.map((x) => `<button class="btn ${x.id === v.id ? 'activo' : ''}" data-v="${x.id}">${esc(x.nombre)}</button>`).join('')}<button class="btn" data-v="nuevo">+ Añadir</button></div>
    <form class="caja">
      <label class="campo">Nombre<input name="nombre" required value="${esc(v.nombre)}"></label>
      <label class="campo">Tipo<select name="tipo">${opciones({ combustion: 'Combustión / híbrido', electrico: 'Eléctrico' }, v.tipo)}</select></label>
      <div data-solo="combustion" class="grupo"><label class="campo">Combustible<select name="fuel">${opciones(NOMBRES, v.fuel)}</select></label>
        <div class="dos"><label class="campo">Depósito (L)<input name="deposito" type="number" min="1" step="1" required value="${v.deposito}"></label><label class="campo">Consumo (L/100 km)<input name="consumo" type="number" min="1" step="0.1" required value="${v.consumo}"></label></div></div>
      <div data-solo="electrico" class="dos"><label class="campo">Batería (kWh)<input name="bateria" type="number" min="1" step="0.1" required value="${v.bateria}"></label><label class="campo">Consumo (kWh/100 km)<input name="consumoE" type="number" min="1" step="0.1" required value="${v.consumoE}"></label></div>
      <button class="btn principal">Guardar y usar</button>
      ${S.vehiculos.length > 1 && editar !== 'nuevo' ? '<button type="button" class="btn peligro" id="borrar">Eliminar vehículo</button>' : ''}
    </form>`);
  const form = $('form');
  const tipo = () => hoja.querySelectorAll('[data-solo]').forEach((d) => { d.hidden = d.dataset.solo !== form.tipo.value; });
  form.tipo.onchange = tipo;
  tipo();
  hoja.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => vehiculos(b.dataset.v); });
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    for (const k of ['deposito', 'consumo', 'bateria', 'consumoE']) d[k] = +d[k];
    S.vehiculos = [...S.vehiculos.filter((x) => x.id !== v.id), { id: v.id, ...d }];
    S.activo = v.id;
    guardar();
    hoja.close();
  };
  if ($('#borrar')) $('#borrar').onclick = () => {
    S.vehiculos = S.vehiculos.filter((x) => x.id !== v.id);
    S.activo = S.vehiculos[0].id;
    guardar();
    vehiculos();
  };
}

export function descuentos() {
  const marcas = [...new Set(DATOS.estaciones.map((e) => e.marca))].sort();
  abrir('Descuentos', `
    <p class="suave">Tarjetas, apps o cupones que ya usas. Se restan al comparar.</p>
    <div class="lista">${S.descuentos.map((d, i) => `<div class="item"><div class="crece"><strong>${esc(d.marca)}</strong></div><div class="valor">-${dec(d.valor, 0 + (d.valor % 1 ? 1 : 0))} ${d.tipo === 'pct' ? '%' : 'cts/L'}</div><button class="icono" data-quitar="${i}" aria-label="Quitar">${ico('cerrar')}</button></div>`).join('')}</div>
    <form class="caja"><label class="campo">Marca<input name="marca" list="marcas" required placeholder="Repsol, Cepsa, Ballenoil…"></label><datalist id="marcas">${marcas.map((m) => `<option value="${esc(m)}">`).join('')}</datalist>
      <div class="dos"><label class="campo">Descuento<input name="valor" type="number" min="0.1" step="0.1" required></label><label class="campo">Tipo<select name="tipo">${opciones({ cts: 'céntimos por litro', pct: '% sobre el precio' }, 'cts')}</select></label></div>
      <button class="btn principal">Añadir descuento</button></form>`);
  hoja.querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => { S.descuentos.splice(+b.dataset.quitar, 1); guardar(); descuentos(); }; });
  $('form').onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    S.descuentos.push({ marca: d.marca.trim(), tipo: d.tipo, valor: +d.valor });
    guardar();
    descuentos();
  };
}

// Devuelve las alertas que se cumplen ahora mismo.
export function alertasCumplidas(zona) {
  return S.alertas.map((a) => {
    let lista = a.estacionId ? [DATOS.porId.get(a.estacionId)].filter(Boolean) : zona(a.fuel);
    lista = lista.filter((e) => e.precios[a.fuel] && precioFinal(e, a.fuel) <= a.precio).sort((x, y) => precioFinal(x, a.fuel) - precioFinal(y, a.fuel));
    return lista.length ? { a, e: lista[0], precio: precioFinal(lista[0], a.fuel) } : null;
  }).filter(Boolean);
}

export function alertas(previo = {}) {
  const e = DATOS.porId.get(previo.estacionId);
  const fuel = previo.fuel || coche().fuel;
  abrir('Alertas de precio', `
    <p class="suave">Se comprueban cada vez que abres la app (y cada 30 minutos mientras esté abierta).</p>
    <div class="lista">${S.alertas.map((a, i) => `<div class="item"><div class="crece"><strong>${esc(a.estacionId ? DATOS.porId.get(a.estacionId)?.marca || 'Gasolinera' : 'En mi zona')}</strong><p class="suave">${NOMBRES[a.fuel]}</p></div><div class="valor">${pl(a.precio)}<span>o menos</span></div><button class="icono" data-quitar="${i}" aria-label="Quitar">${ico('cerrar')}</button></div>`).join('')}</div>
    <form class="caja"><p>${e ? `Para <strong>${esc(e.marca)}</strong> (${esc(e.localidad)})` : 'Cualquier gasolinera de mi zona'}</p>
      <div class="dos"><label class="campo">Combustible<select name="fuel">${opciones(NOMBRES, fuel)}</select></label><label class="campo">Avisar si baja a (€/L)<input name="precio" type="number" min="0.1" step="0.001" required value="${e ? (precioFinal(e, fuel) - 0.02).toFixed(3) : ''}"></label></div>
      <button class="btn principal">Crear alerta</button></form>`);
  hoja.querySelectorAll('[data-quitar]').forEach((b) => { b.onclick = () => { S.alertas.splice(+b.dataset.quitar, 1); guardar(); alertas(); }; });
  $('form').onsubmit = (ev) => {
    ev.preventDefault();
    const d = Object.fromEntries(new FormData(ev.target));
    S.alertas.push({ estacionId: previo.estacionId || '', fuel: d.fuel, precio: +d.precio });
    guardar();
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    alertas();
  };
}

// Lectura del ticket en el propio móvil (Tesseract). Siempre se revisa antes de guardar.
export function interpretarTicket(texto) {
  const t = texto.replace(/(\d)\s*[.,]\s*(\d)/g, '$1.$2');
  const numero = (re) => { const m = t.match(re); return m ? +m[1] : null; };
  const litros = numero(/(\d{1,3}\.\d{2,3})\s*(?:l\b|lt|litros)/i) ?? numero(/(?:litros|volumen|cantidad)\D{0,10}(\d{1,3}\.\d{1,3})/i);
  const precio = numero(/([0-2]\.\d{3})\s*(?:€|eur)?\s*\/\s*l/i) ?? numero(/(?:precio|pvp|€\/l)\D{0,10}([0-2]\.\d{3})/i);
  const total = numero(/(?:total|importe)\D{0,15}(\d{1,4}\.\d{2})\b/i);
  const f = t.match(/\b(\d{2})[/-](\d{2})[/-](\d{4}|\d{2})\b/);
  const fecha = f ? `${f[3].length === 2 ? '20' : ''}${f[3]}-${f[2]}-${f[1]}` : null;
  return { litros, precio, total, fecha };
}

async function leerTicket(archivo, estado) {
  estado.textContent = 'Cargando el lector…';
  if (!window.Tesseract) {
    await new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.integrity = 'sha256-qOKZGNCYsrBuEBK9rv+0rsBEXF1WVHCQI+C9H0QqgOg=';
      s.crossOrigin = 'anonymous';
      s.onload = ok;
      s.onerror = () => { s.remove(); mal(new Error('Sin conexión')); };
      document.head.append(s);
    });
  }
  estado.textContent = 'Leyendo el ticket…';
  const { data } = await window.Tesseract.recognize(archivo, 'spa', { workerPath: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js' });
  return interpretarTicket(data.text);
}

export function resumenGastos(lista) {
  const total = lista.reduce((s, g) => s + g.total, 0);
  const litros = lista.reduce((s, g) => s + (g.litros || 0), 0);
  const mes = new Date().toISOString().slice(0, 7);
  const delMes = lista.filter((g) => g.fecha.startsWith(mes)).reduce((s, g) => s + g.total, 0);
  // Consumo real: litros repostados desde el primer cuentakilómetros hasta el último.
  const conKm = lista.filter((g) => g.odometro).sort((a, b) => a.odometro - b.odometro);
  const recorrido = conKm.length > 1 ? conKm.at(-1).odometro - conKm[0].odometro : 0;
  const consumo = recorrido > 0 ? conKm.slice(1).reduce((s, g) => s + (g.litros || 0), 0) / recorrido * 100 : 0;
  return { total, litros, delMes, consumo };
}

function descargar(nombre, tipo, contenido) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function gastos(previo = {}, filtro = S.activo) {
  const lista = S.gastos.filter((g) => filtro === 'todos' || g.vehiculo === filtro).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const r = resumenGastos(lista);
  const coches = Object.fromEntries(S.vehiculos.map((v) => [v.id, v.nombre]));
  abrir('Gastos y tickets', `
    <select id="filtro" aria-label="Vehículo">${opciones({ ...coches, todos: 'Todos los vehículos' }, filtro)}</select>
    <div class="datos"><div>${eur(r.delMes)}<span>Este mes</span></div><div>${eur(r.total)}<span>Total</span></div><div>${r.consumo && filtro !== 'todos' ? `${dec(r.consumo)} L` : '—'}<span>Real /100 km</span></div></div>
    <form class="caja"><h2>Añadir repostaje</h2>
      <label class="campo">Foto del ticket (opcional)<input type="file" accept="image/*" id="foto"></label><p class="suave" id="estado" role="status"></p>
      <div class="dos"><label class="campo">Fecha<input name="fecha" type="date" required value="${new Date().toLocaleDateString('sv')}"></label><label class="campo">Vehículo<select name="vehiculo">${opciones(coches, S.activo)}</select></label></div>
      <label class="campo">Gasolinera<input name="estacion" value="${esc(previo.estacion || '')}"></label>
      <div class="dos"><label class="campo">Litros<input name="litros" type="number" min="0" step="0.01"></label><label class="campo">€/L<input name="precio" type="number" min="0" step="0.001" value="${previo.precio ? previo.precio.toFixed(3) : ''}"></label>
        <label class="campo">Total (€)<input name="total" type="number" min="0.01" step="0.01" required></label><label class="campo">Km del coche<input name="odometro" type="number" min="0" step="1"></label></div>
      <button class="btn principal">Guardar</button></form>
    <div class="lista">${lista.map((g) => `<div class="item"><div class="crece"><strong>${esc(g.estacion || 'Repostaje')}</strong><p class="suave">${esc(g.fecha)} · ${esc(coches[g.vehiculo] || '')}${g.litros ? ` · ${dec(g.litros, 2)} L` : ''}</p></div><div class="valor">${eur(g.total)}</div><button class="icono" data-quitar="${esc(g.id)}" aria-label="Borrar">${ico('cerrar')}</button></div>`).join('')}</div>
    ${lista.length ? '<button class="btn" id="csv">Exportar CSV</button>' : ''}`);
  const form = $('form');
  const calcular = (e) => {
    const l = +form.litros.value;
    const p = +form.precio.value;
    if (e.target.name !== 'total' && l && p) form.total.value = (l * p).toFixed(2);
    else if (e.target.name === 'total' && p && !l) form.litros.value = (+form.total.value / p).toFixed(2);
  };
  form.oninput = calcular;
  $('#filtro').onchange = (e) => gastos({}, e.target.value);
  $('#foto').onchange = async (e) => {
    const estado = $('#estado');
    try {
      const d = await leerTicket(e.target.files[0], estado);
      for (const k of ['litros', 'precio', 'total', 'fecha']) if (d[k]) form[k].value = d[k];
      estado.textContent = d.total || d.litros ? 'Revisa los datos antes de guardar.' : 'No he podido leer los importes. Escríbelos a mano.';
    } catch { estado.textContent = 'No se ha podido leer la foto.'; }
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(form));
    S.gastos.push({ id: nuevoId(), fecha: d.fecha, vehiculo: d.vehiculo, estacion: d.estacion.trim(), litros: +d.litros || 0, precio: +d.precio || 0, total: +d.total, odometro: +d.odometro || 0 });
    guardar();
    gastos({}, d.vehiculo);
  };
  hoja.querySelectorAll('[data-quitar]').forEach((b) => {
    b.onclick = () => {
      if (!confirm('¿Borrar este gasto?')) return;
      S.gastos = S.gastos.filter((g) => g.id !== b.dataset.quitar);
      guardar();
      gastos({}, filtro);
    };
  });
  if ($('#csv')) $('#csv').onclick = () => {
    // Las comillas y el apóstrofo evitan que Excel ejecute fórmulas.
    const celda = (x) => `"${String(x).replace(/^[=+\-@]/, "'$&").replaceAll('"', '""')}"`;
    const filas = lista.map((g) => [g.fecha, coches[g.vehiculo] || '', g.estacion, g.litros, g.precio, g.total, g.odometro].map(celda).join(';'));
    descargar('gastos-surtia.csv', 'text/csv', `﻿Fecha;Vehículo;Gasolinera;Litros;€/L;Total;Km\n${filas.join('\n')}`);
  };
}

export function ajustes() {
  abrir('Ajustes', `
    <div class="caja"><h2>Copia de seguridad</h2><p class="suave">Tus coches, favoritos y gastos se guardan solo en este dispositivo.</p>
      <button class="btn" id="exportar">Descargar copia</button><label class="campo">Restaurar copia<input type="file" accept="application/json" id="importar"></label></div>
    <div class="caja"><h2>Cómo llegar</h2><label class="campo">Aplicación de mapas<select id="mapas"><option value="" ${S.mapas ? '' : 'selected'}>Preguntar cada vez</option><option value="google" ${S.mapas === 'google' ? 'selected' : ''}>Google Maps</option><option value="waze" ${S.mapas === 'waze' ? 'selected' : ''}>Waze</option>${esApple() ? `<option value="apple" ${S.mapas === 'apple' ? 'selected' : ''}>Apple Mapas</option>` : ''}</select></label></div>
    <div class="caja"><h2>Cargadores eléctricos</h2><label class="campo">Clave de Open Charge Map (opcional, gratuita)<input id="ocm" type="password" autocomplete="off" value="${esc(S.ocmKey)}"></label>
      <p class="suave">Sin clave se usa OpenStreetMap. La clave se pide en <a href="https://openchargemap.org/site/develop/api" target="_blank" rel="noopener">openchargemap.org</a>.</p></div>
    <div class="caja"><h2>Instalar en el móvil</h2><p class="suave">iPhone: en Safari, pulsa Compartir y luego «Añadir a pantalla de inicio». Android: en el menú de Chrome, «Instalar aplicación».</p></div>
    <p class="suave">Precios: Ministerio para la Transición Ecológica (MITECO), ${esc(DATOS.fecha)}. Mapas y direcciones: © OpenStreetMap, OSRM y Photon.</p>`);
  $('#mapas').onchange = (e) => { S.mapas = e.target.value; guardar(); };
  $('#ocm').onchange = (e) => { S.ocmKey = e.target.value.trim(); guardar(); };
  $('#exportar').onclick = () => { const { ocmKey, ...copia } = S; descargar('surtia-copia.json', 'application/json', JSON.stringify(copia)); };
  $('#importar').onchange = async (e) => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(d.vehiculos) || !d.vehiculos.length) throw new Error();
      if (!confirm('Se sustituirán los datos de este dispositivo. ¿Continuar?')) return;
      Object.assign(S, sanear({ ...d, ocmKey: S.ocmKey }));
      guardar();
      location.reload();
    } catch { alert('Ese archivo no es una copia válida.'); }
  };
}

// Selector de aplicación de mapas: Google Maps, Waze y, en Apple, Mapas.
const selector = document.createElement('dialog');
selector.id = 'selector';
selector.className = 'centrado';
document.body.append(selector);
selector.addEventListener('click', (e) => { if (e.target === selector) selector.close(); });

const par = (t) => (t ? t.split(',').map(Number) : null);
export function elegirMapa({ llegar, nombre, origen, paradas }) {
  const destino = par(llegar);
  if (!destino || destino.some((n) => !Number.isFinite(n))) return;
  const ruta = paradas ? paradas.split('|').map(par) : [];
  if (S.mapas && (S.mapas !== 'apple' || esApple())) { window.open(enlaceMapa(S.mapas, destino, par(origen), ruta), '_blank', 'noopener'); return; }
  const apps = [['google', 'Google Maps'], ['waze', 'Waze'], ...(esApple() ? [['apple', 'Apple Mapas']] : [])];
  selector.innerHTML = `<div class="fila entre"><h1>Cómo llegar</h1><button class="icono" data-cerrar aria-label="Cerrar">${ico('cerrar')}</button></div>
    <p class="suave">${esc(nombre || 'Destino')}</p>
    ${apps.map(([k, n]) => `<a class="btn ${S.mapas === k ? 'principal' : ''}" data-app="${k}" target="_blank" rel="noopener" href="${esc(enlaceMapa(k, destino, par(origen), ruta))}">${ico('flecha')}${n}</a>`).join('')}
    ${ruta.length ? '<p class="suave">Waze y Apple Mapas no admiten paradas: te llevan a la primera.</p>' : ''}
    <label class="fila"><input type="checkbox" id="recordar" ${S.mapas ? 'checked' : ''}> Recordar mi elección</label>`;
  selector.querySelector('[data-cerrar]').onclick = () => selector.close();
  selector.querySelectorAll('[data-app]').forEach((a) => a.addEventListener('click', () => {
    S.mapas = selector.querySelector('#recordar').checked ? a.dataset.app : '';
    guardar();
    selector.close();
  }));
  selector.showModal();
  bloquearFondo(selector);
}

// Iconos SVG de línea, todos con el mismo trazo. Sin emojis.
const TRAZOS = {
  inicio: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  mapa: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',
  lista: 'M4 21V5a2 2 0 012-2h6a2 2 0 012 2v16M2 21h14M4 10h10M14 8h2a2 2 0 012 2v6a2 2 0 004 0V8l-3-3',
  favoritos: 'M12 20s-8-4.9-8-11a4.5 4.5 0 018-2.8A4.5 4.5 0 0120 9c0 6.1-8 11-8 11z',
  viaje: 'M6 19a2 2 0 100-4 2 2 0 000 4zM18 9a2 2 0 100-4 2 2 0 000 4zM8 17h7a3 3 0 000-6H9a3 3 0 010-6h7',
  descuento: 'M3 7h18v4a2 2 0 000 4v3H3v-3a2 2 0 000-4V7zM14 8v2M14 14v2',
  alerta: 'M6 16V11a6 6 0 0112 0v5l2 2H4l2-2zM10 21h4',
  ticket: 'M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6',
  coche: 'M5 17h14M4 17v-5l2-5h12l2 5v5M4 12h16M7 17v2M17 17v2',
  gps: 'M12 19a7 7 0 100-14 7 7 0 000 14zM12 14a2 2 0 100-4 2 2 0 000 4zM12 2v3M12 19v3M2 12h3M19 12h3',
  micro: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',
  menu: 'M4 7h16M4 12h16M4 17h16',
  cerrar: 'M6 6l12 12M18 6L6 18',
  rayo: 'M13 2L4 14h7l-1 8 9-12h-7l1-8z',
  sube: 'M12 19V5M6 11l6-6 6 6',
  baja: 'M12 5v14M6 13l6 6 6-6',
  igual: 'M5 9h14M5 15h14',
  flecha: 'M5 12h14M13 6l6 6-6 6',
};

export const ico = (nombre, clase = '') => `<svg class="i ${clase}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRAZOS[nombre]}"/></svg>`;

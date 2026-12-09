// Compartido por el servidor y por el móvil (cuando descarga directamente del Ministerio).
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

export function compactar(j) {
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
  return { fecha: j.Fecha, fuels: FUELS.map(([k]) => k), estaciones: lista };
}

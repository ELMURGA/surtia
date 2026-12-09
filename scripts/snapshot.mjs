// Descarga los precios del Ministerio ya compactados (lo usa la tarea programada de GitHub).
import { writeFileSync } from 'node:fs';
import { desdeMinisterio } from '../lib/miteco.js';

const datos = await desdeMinisterio(3);
if (datos.estaciones.length < 5000) throw new Error('Datos incompletos: ' + datos.estaciones.length);
writeFileSync(process.argv[2] ?? 'estaciones.json', JSON.stringify(datos));
console.log('Guardadas', datos.estaciones.length, 'gasolineras, fecha', datos.fecha);

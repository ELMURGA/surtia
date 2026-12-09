# Surtia

App web (PWA) de uso propio: precios oficiales de carburante en España, mejor gasolinera según coste real, mapa, favoritos, viaje, cargadores, descuentos, alertas y gastos. Sin anuncios, sin cuentas y sin coste.

## Arrancar en local

```bash
npm start
```

Abre http://localhost:4180. No hay dependencias que instalar.

## Fuentes de datos

| Qué | De dónde |
|---|---|
| Precios e histórico | MITECO (API REST oficial) |
| Mapa | OpenStreetMap + Leaflet |
| Distancias y rutas | OSRM (servidor público de demostración) |
| Búsqueda de direcciones | Photon |
| Cargadores | OpenStreetMap (Overpass) u Open Charge Map con clave propia |

Los servicios públicos de mapas y rutas son para poco tráfico: bien para uso personal, no para publicarla a miles de personas.

## No incluido respecto a FuelSave

CarPlay, widget de iPhone (necesitan app nativa), avisos con la app cerrada (necesitan servidor de notificaciones), gestión de flotas con roles y países distintos de España.

Código: https://github.com/ELMURGA/surtia

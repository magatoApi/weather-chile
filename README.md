# 🌦️ Clima Chile

Plataforma web de clima para las ciudades de Chile, con **Pitrufquén (Región de La Araucanía)** como ubicación por defecto.

## Qué muestra

| Sección | Contenido | Fuente |
|---|---|---|
| **Condición actual** | Temperatura, sensación térmica, humedad, punto de rocío, viento y ráfagas, presión, nubosidad, índice UV, visibilidad, amanecer/atardecer | Open-Meteo · OpenWeather (opcional) |
| **Próximas 48 horas** | Temperatura, sensación térmica y probabilidad de lluvia hora a hora | Open-Meteo |
| **Pronóstico 16 días** | Máximas, mínimas, precipitación, ráfagas, UV | Open-Meteo |
| **Hidrología** | Caudal del río más cercano (histórico 1 año + pronóstico 30 días por ensamble), balance hídrico (lluvia vs. evapotranspiración ET₀), humedad del suelo por profundidad | Open-Meteo Flood API (GloFAS) |
| **Calidad del aire** | Índice europeo, MP2,5 / MP10 / O₃ / NO₂ / SO₂ / CO, promedio móvil 24 h de MP2,5 comparado con la norma chilena | Open-Meteo Air Quality (CAMS) |
| **Histórico** | Temperaturas y lluvia de 30 días a 5 años, récords del período, lluvia acumulada del año vs. años anteriores, climatología mensual | Open-Meteo Archive (ERA5) |

Incluye búsqueda de cualquier ciudad o comuna de Chile, accesos rápidos a ciudades principales, geolocalización y URLs compartibles (`?ciudad=Temuco&lat=-38.73&lon=-72.59`).

## Tecnología

HTML + CSS + JavaScript sin paso de compilación. Gráficos con [Chart.js](https://www.chartjs.org/), mapa con [Leaflet](https://leafletjs.com/) y teselas de CARTO, iconos [Weather Icons](https://erikflowers.github.io/weather-icons/).

```
index.html
css/styles.css
js/config.js   ← configuración opcional
js/app.js      ← lógica, llamadas a APIs y gráficos
```

## Ejecutar en local

```bash
python3 -m http.server 8080
# abrir http://localhost:8080
```

## Publicación y API key de OpenWeather

El sitio se publica en GitHub Pages con el workflow `.github/workflows/deploy.yml` en cada push a `main`.

La condición actual viene de **OpenWeather** cuando hay API key; si no, de Open-Meteo. La llave **no está en el código**:

1. En el repositorio: *Settings → Secrets and variables → Actions → New repository secret*
   - Nombre: `OPENWEATHER_API_KEY`
   - Valor: tu API key
2. *Settings → Pages → Build and deployment → Source:* **GitHub Actions**
3. Ejecuta el workflow (*Actions → Publicar en GitHub Pages → Run workflow*) o haz un push.

El workflow inserta la llave en `js/config.js` solo en la copia publicada. Como es un sitio estático, la llave sigue siendo visible en las peticiones del navegador; para ocultarla por completo haría falta un proxy en servidor (por ejemplo un Cloudflare Worker).

También se puede pegar una llave desde el botón ⚙ de la web; esa tiene prioridad y se guarda solo en ese navegador.

## Notas sobre los datos

- El histórico (ERA5) tiene un desfase de ~5 días.
- El caudal es un valor **modelado** (GloFAS, celda de ~5 km), no una medición de la DGA; sirve para tendencias y comparaciones.
- La calidad del aire es una estimación de modelo (CAMS), no una estación oficial del SINCA.

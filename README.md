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

## API key de OpenWeather (opcional)

Todo funciona sin llaves gracias a Open-Meteo. Si quieres que la condición actual venga de OpenWeather:

- **Recomendado:** abre la web, pulsa ⚙ y pega tu API key. Se guarda solo en tu navegador (`localStorage`).
- **Alternativa:** ponla en `js/config.js`. Ojo: en un sitio estático cualquiera que vea la página o el repositorio puede leerla.

## Notas sobre los datos

- El histórico (ERA5) tiene un desfase de ~5 días.
- El caudal es un valor **modelado** (GloFAS, celda de ~5 km), no una medición de la DGA; sirve para tendencias y comparaciones.
- La calidad del aire es una estimación de modelo (CAMS), no una estación oficial del SINCA.

// Configuración de la plataforma.
//
// OPENWEATHER_API_KEY se deja vacío en el repositorio a propósito: el workflow
// .github/workflows/deploy.yml lo rellena al publicar en GitHub Pages con el secreto
// del repositorio OPENWEATHER_API_KEY. Así la llave no queda en el código fuente.
//
// Para probar en local puedes pegarla aquí (sin hacer commit) o usar el botón ⚙ de la web.
window.WEATHER_CONFIG = {
  OPENWEATHER_API_KEY: "",
  DEFAULT_CITY: { name: "Pitrufquén", region: "Región de La Araucanía", lat: -38.9833, lon: -72.6333 },
};

/* Clima Chile — plataforma de clima actual, pronóstico, histórico, hidrología y calidad del aire.
 * Fuentes: Open-Meteo (forecast, archive ERA5, flood GloFAS, air-quality CAMS, geocoding)
 *          OpenWeather (condición actual, opcional con API key).
 */
(() => {
  "use strict";

  const CFG = window.WEATHER_CONFIG || {};
  const DEFAULT_CITY = CFG.DEFAULT_CITY || { name: "Pitrufquén", region: "Región de La Araucanía", lat: -38.9833, lon: -72.6333 };
  const TZ = "America/Santiago";

  const PRESETS = [
    { name: "Arica", region: "Región de Arica y Parinacota", lat: -18.4783, lon: -70.3126 },
    { name: "Iquique", region: "Región de Tarapacá", lat: -20.2133, lon: -70.1503 },
    { name: "Antofagasta", region: "Región de Antofagasta", lat: -23.6509, lon: -70.3975 },
    { name: "Copiapó", region: "Región de Atacama", lat: -27.3668, lon: -70.3323 },
    { name: "La Serena", region: "Región de Coquimbo", lat: -29.9027, lon: -71.2519 },
    { name: "Valparaíso", region: "Región de Valparaíso", lat: -33.0472, lon: -71.6127 },
    { name: "Santiago", region: "Región Metropolitana", lat: -33.4489, lon: -70.6693 },
    { name: "Maipú", region: "Región Metropolitana", lat: -33.5106, lon: -70.7572 },
    { name: "Talca", region: "Región del Maule", lat: -35.4264, lon: -71.6554 },
    { name: "Concepción", region: "Región del Biobío", lat: -36.8201, lon: -73.0444 },
    { name: "Temuco", region: "Región de La Araucanía", lat: -38.7359, lon: -72.5904 },
    { name: "Pitrufquén", region: "Región de La Araucanía", lat: -38.9833, lon: -72.6333 },
    { name: "Villarrica", region: "Región de La Araucanía", lat: -39.2857, lon: -72.2279 },
    { name: "Valdivia", region: "Región de Los Ríos", lat: -39.8142, lon: -73.2459 },
    { name: "Puerto Montt", region: "Región de Los Lagos", lat: -41.4693, lon: -72.9424 },
    { name: "Coyhaique", region: "Región de Aysén", lat: -45.5712, lon: -72.0685 },
    { name: "Punta Arenas", region: "Región de Magallanes", lat: -53.1638, lon: -70.9171 },
  ];

  const COLORS = {
    text: "#0f172a", muted: "#64748b", grid: "rgba(15,23,42,0.07)",
    warm: "#f97316", hot: "#e11d48", cool: "#3b82f6", rain: "#2563eb",
    river: "#0d9488", leaf: "#16a34a", sun: "#f59e0b", violet: "#7c3aed",
  };

  // ---------- Utilidades ----------
  const $ = (s, el = document) => el.querySelector(s);
  const fmt = (n, d = 0) =>
    n == null || Number.isNaN(n) ? "—" : Number(n).toLocaleString("es-CL", { minimumFractionDigits: d, maximumFractionDigits: d });
  const sum = (a) => a.reduce((s, v) => s + (v || 0), 0);
  const mean = (a) => { const v = a.filter((x) => x != null); return v.length ? sum(v) / v.length : null; };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const ymdToDate = (s) => { const [y, m, d] = s.slice(0, 10).split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const dateToYmd = (d) => d.toISOString().slice(0, 10);
  const addDays = (ymd, n) => { const d = ymdToDate(ymd); d.setUTCDate(d.getUTCDate() + n); return dateToYmd(d); };
  const todayCL = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  const fmtDate = (ymd, opts) => new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", ...opts }).format(ymdToDate(ymd));
  const hhmm = (iso) => iso.slice(11, 16);
  const minutesOf = (iso) => { const [h, m] = iso.slice(11, 16).split(":").map(Number); return h * 60 + m; };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSO", "SO", "OSO", "O", "ONO", "NO", "NNO"];
  const compass = (deg) => (deg == null ? "—" : COMPASS[Math.round(deg / 22.5) % 16]);

  async function getJSON(url, timeout = 20000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) { const e = new Error(body.reason || body.message || `HTTP ${r.status}`); e.status = r.status; throw e; }
      return body;
    } finally { clearTimeout(t); }
  }
  const qs = (o) => new URLSearchParams(o).toString();

  function toast(msg, ms = 4200) {
    const t = $("#toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
  }

  // ---------- Códigos WMO ----------
  const WMO = {
    0: ["Despejado", "wi-day-sunny", "wi-night-clear"],
    1: ["Mayormente despejado", "wi-day-sunny-overcast", "wi-night-alt-partly-cloudy"],
    2: ["Parcialmente nublado", "wi-day-cloudy", "wi-night-alt-cloudy"],
    3: ["Nublado", "wi-cloudy", "wi-cloudy"],
    45: ["Niebla", "wi-day-fog", "wi-night-fog"],
    48: ["Niebla con escarcha", "wi-day-fog", "wi-night-fog"],
    51: ["Llovizna débil", "wi-day-sprinkle", "wi-night-alt-sprinkle"],
    53: ["Llovizna", "wi-sprinkle", "wi-sprinkle"],
    55: ["Llovizna intensa", "wi-sprinkle", "wi-sprinkle"],
    56: ["Llovizna helada", "wi-rain-mix", "wi-rain-mix"],
    57: ["Llovizna helada intensa", "wi-rain-mix", "wi-rain-mix"],
    61: ["Lluvia débil", "wi-day-rain", "wi-night-alt-rain"],
    63: ["Lluvia moderada", "wi-rain", "wi-rain"],
    65: ["Lluvia intensa", "wi-rain", "wi-rain"],
    66: ["Lluvia helada", "wi-rain-mix", "wi-rain-mix"],
    67: ["Lluvia helada intensa", "wi-rain-mix", "wi-rain-mix"],
    71: ["Nevada débil", "wi-day-snow", "wi-night-alt-snow"],
    73: ["Nevada", "wi-snow", "wi-snow"],
    75: ["Nevada intensa", "wi-snow", "wi-snow"],
    77: ["Granos de nieve", "wi-snow", "wi-snow"],
    80: ["Chubascos débiles", "wi-day-showers", "wi-night-alt-showers"],
    81: ["Chubascos", "wi-showers", "wi-showers"],
    82: ["Chubascos violentos", "wi-showers", "wi-showers"],
    85: ["Chubascos de nieve", "wi-day-snow", "wi-night-alt-snow"],
    86: ["Chubascos de nieve intensos", "wi-snow", "wi-snow"],
    95: ["Tormenta eléctrica", "wi-thunderstorm", "wi-thunderstorm"],
    96: ["Tormenta con granizo", "wi-hail", "wi-hail"],
    99: ["Tormenta con granizo intensa", "wi-hail", "wi-hail"],
  };
  const wmo = (code, day = true) => { const w = WMO[code] || ["—", "wi-na", "wi-na"]; return { text: w[0], icon: day ? w[1] : w[2] }; };
  const OWM_ICON = {
    "01d": "wi-day-sunny", "01n": "wi-night-clear", "02d": "wi-day-cloudy", "02n": "wi-night-alt-cloudy",
    "03d": "wi-cloud", "03n": "wi-cloud", "04d": "wi-cloudy", "04n": "wi-cloudy",
    "09d": "wi-showers", "09n": "wi-showers", "10d": "wi-day-rain", "10n": "wi-night-alt-rain",
    "11d": "wi-thunderstorm", "11n": "wi-thunderstorm", "13d": "wi-snow", "13n": "wi-snow", "50d": "wi-day-fog", "50n": "wi-night-fog",
  };

  function setMood(code, isDay) {
    const root = document.documentElement.style;
    let g1 = "#bfdbfe", g2 = "#fde7c8", accent = "rgba(245,158,11,0.22)";
    if (!isDay) { g1 = "#c7d2fe"; g2 = "#e0e7ff"; accent = "rgba(124,58,237,0.16)"; }
    else if (code >= 51) { g1 = "#bfd3ea"; g2 = "#dbe5f1"; accent = "rgba(37,99,235,0.18)"; }
    else if (code >= 2) { g1 = "#cfdcec"; g2 = "#e6edf6"; accent = "rgba(100,116,139,0.16)"; }
    root.setProperty("--g1", g1); root.setProperty("--g2", g2); root.setProperty("--accent", accent);
  }

  // ---------- Chart.js ----------
  Chart.defaults.color = COLORS.muted;
  Chart.defaults.font.family = "Inter, system-ui, sans-serif";
  Chart.defaults.font.size = 11.5;
  Chart.defaults.borderColor = COLORS.grid;
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.legend.labels.boxWidth = 8;
  Chart.defaults.plugins.legend.labels.boxHeight = 8;
  Chart.defaults.plugins.legend.labels.padding = 16;
  Chart.defaults.plugins.tooltip.backgroundColor = "rgba(255,255,255,0.97)";
  Chart.defaults.plugins.tooltip.borderColor = "rgba(15,23,42,0.1)";
  Chart.defaults.plugins.tooltip.borderWidth = 1;
  Chart.defaults.plugins.tooltip.padding = 12;
  Chart.defaults.plugins.tooltip.cornerRadius = 10;
  Chart.defaults.plugins.tooltip.titleColor = COLORS.text;
  Chart.defaults.plugins.tooltip.bodyColor = "#334155";
  Chart.defaults.plugins.tooltip.titleFont = { weight: "600" };
  Chart.defaults.elements.point.radius = 0;
  Chart.defaults.elements.point.hoverRadius = 5;
  Chart.defaults.elements.line.tension = 0.35;
  Chart.defaults.elements.line.borderWidth = 2.2;
  Chart.defaults.interaction.mode = "index";
  Chart.defaults.interaction.intersect = false;
  Chart.defaults.maintainAspectRatio = false;
  Chart.defaults.animation.duration = 700;

  // Línea vertical "Hoy / Ahora"
  Chart.register({
    id: "nowLine",
    afterDatasetsDraw(chart, _a, opts) {
      if (opts == null || opts.index == null || opts.index < 0) return;
      const x = chart.scales.x.getPixelForValue(opts.index);
      const { top, bottom } = chart.chartArea;
      const ctx = chart.ctx;
      ctx.save();
      ctx.strokeStyle = "rgba(15,23,42,0.35)"; ctx.setLineDash([4, 4]); ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
      ctx.setLineDash([]); ctx.fillStyle = COLORS.text; ctx.font = "600 10.5px Inter"; ctx.textAlign = "center";
      ctx.fillText(opts.label || "Hoy", x, top - 6);
      ctx.restore();
    },
  });

  const charts = {};
  function makeChart(id, config) {
    if (charts[id]) charts[id].destroy();
    const canvas = document.getElementById(id);
    canvas.parentElement.classList.remove("loading");
    const empty = canvas.parentElement.querySelector(".empty"); if (empty) empty.remove();
    canvas.style.display = "";
    charts[id] = new Chart(canvas, config);
    return charts[id];
  }
  function chartMessage(id, msg) {
    if (charts[id]) { charts[id].destroy(); delete charts[id]; }
    const canvas = document.getElementById(id); const wrap = canvas.parentElement;
    wrap.classList.remove("loading"); canvas.style.display = "none";
    let e = wrap.querySelector(".empty"); if (!e) { e = document.createElement("div"); e.className = "empty"; wrap.appendChild(e); }
    e.textContent = msg;
  }
  function gradient(ctx, area, from, to) {
    if (!area) return from;
    const g = ctx.createLinearGradient(0, area.top, 0, area.bottom);
    g.addColorStop(0, from); g.addColorStop(1, to); return g;
  }
  const axisTitle = (t) => ({ display: true, text: t, color: COLORS.muted, font: { size: 11 } });
  const xTicks = (max = 10) => ({ maxRotation: 0, autoSkip: true, maxTicksLimit: max });

  // ---------- Estado ----------
  let city = null;
  let map, marker, riverMarker;
  let loadToken = 0;
  const cache = { forecast: null, flood: null, archive: null };

  // ---------- APIs ----------
  const api = {
    forecast: (c) => getJSON("https://api.open-meteo.com/v1/forecast?" + qs({
      latitude: c.lat, longitude: c.lon, timezone: "auto", forecast_days: 16,
      current: "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m",
      hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,precipitation_probability,precipitation,weather_code,visibility,uv_index,is_day,soil_moisture_0_to_1cm,soil_moisture_3_to_9cm,soil_moisture_9_to_27cm,soil_moisture_27_to_81cm",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,daylight_duration,uv_index_max,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,et0_fao_evapotranspiration",
    })),
    hourlyWindow: (c) => getJSON("https://api.open-meteo.com/v1/forecast?" + qs({
      latitude: c.lat, longitude: c.lon, timezone: "auto", past_days: 1, forecast_days: 3,
      current: "temperature_2m",
      hourly: "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,is_day",
    })),
    owm: (c, key) => getJSON("https://api.openweathermap.org/data/2.5/weather?" + qs({ lat: c.lat, lon: c.lon, appid: key, units: "metric", lang: "es" })),
    air: (c) => getJSON("https://air-quality-api.open-meteo.com/v1/air-quality?" + qs({
      latitude: c.lat, longitude: c.lon, timezone: "auto", past_days: 1, forecast_days: 3,
      current: "european_aqi,pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide",
      hourly: "pm2_5,pm10",
    })),
    flood: async (c) => {
      const today = todayCL();
      try {
        return await getJSON("https://flood-api.open-meteo.com/v1/flood?" + qs({
          latitude: c.lat, longitude: c.lon, start_date: addDays(today, -365), end_date: addDays(today, 30),
          daily: "river_discharge,river_discharge_mean,river_discharge_max,river_discharge_min,river_discharge_p25,river_discharge_p75",
        }));
      } catch {
        return getJSON("https://flood-api.open-meteo.com/v1/flood?" + qs({
          latitude: c.lat, longitude: c.lon, past_days: 92, forecast_days: 30, daily: "river_discharge",
        }));
      }
    },
    archive: async (c) => {
      const today = todayCL();
      const params = (end) => qs({
        latitude: c.lat, longitude: c.lon, timezone: "auto", start_date: addDays(today, -1830), end_date: end,
        daily: "weather_code,temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,et0_fao_evapotranspiration,wind_speed_10m_max",
      });
      try { return await getJSON("https://archive-api.open-meteo.com/v1/archive?" + params(addDays(today, -5)), 40000); }
      catch { return getJSON("https://archive-api.open-meteo.com/v1/archive?" + params(addDays(today, -10)), 40000); }
    },
    geocode: (q) => getJSON("https://geocoding-api.open-meteo.com/v1/search?" + qs({ name: q, count: 10, language: "es", countryCode: "CL", format: "json" })),
  };

  // ---------- Render: actual ----------
  function tile(icon, label, val, unit = "", sub = "") {
    return `<div class="tile"><div class="label"><i class="wi ${icon}"></i>${label}</div><div class="val">${val}<small>${unit}</small></div>${sub ? `<div class="sub">${sub}</div>` : ""}</div>`;
  }
  function uvLabel(u) { if (u == null) return ""; if (u < 3) return "Bajo"; if (u < 6) return "Moderado"; if (u < 8) return "Alto"; if (u < 11) return "Muy alto"; return "Extremo"; }

  function renderCurrent(f, owm) {
    const c = f.current, h = f.hourly, d = f.daily;
    const hi = Math.max(0, h.time.findIndex((t) => t >= c.time.slice(0, 13) + ":00"));
    const isDay = owm ? owm.weather?.[0]?.icon?.endsWith("d") : !!c.is_day;
    const w = wmo(c.weather_code, !!c.is_day);

    const v = owm ? {
      temp: owm.main.temp, feels: owm.main.feels_like, hum: owm.main.humidity, pres: owm.main.pressure,
      wind: owm.wind.speed * 3.6, dir: owm.wind.deg, gust: owm.wind.gust != null ? owm.wind.gust * 3.6 : c.wind_gusts_10m,
      clouds: owm.clouds?.all, vis: owm.visibility, desc: owm.weather?.[0]?.description, icon: OWM_ICON[owm.weather?.[0]?.icon] || w.icon,
    } : {
      temp: c.temperature_2m, feels: c.apparent_temperature, hum: c.relative_humidity_2m, pres: c.pressure_msl,
      wind: c.wind_speed_10m, dir: c.wind_direction_10m, gust: c.wind_gusts_10m, clouds: c.cloud_cover,
      vis: h.visibility?.[hi], desc: w.text, icon: w.icon,
    };

    setMood(c.weather_code, isDay);
    $("#srcBadge").textContent = owm ? "OpenWeather" : "Open-Meteo";
    $("#curIcon").className = "wi current-icon " + v.icon;
    $("#curTemp").textContent = fmt(v.temp);
    $("#curDesc").textContent = v.desc ? cap(v.desc) : "—";
    $("#curFeels").textContent = `Sensación térmica ${fmt(v.feels)}°`;
    $("#curMax").textContent = fmt(Math.max(d.temperature_2m_max[0], v.temp)) + "°";
    $("#curMin").textContent = fmt(Math.min(d.temperature_2m_min[0], v.temp)) + "°";
    $("#locTime").textContent = cap(fmtDate(c.time, { weekday: "long", day: "numeric", month: "long" })) + ` · ${hhmm(c.time)} hora local`;

    const uv = h.uv_index?.[hi];
    const visKm = v.vis != null ? v.vis / 1000 : null;
    $("#curTiles").innerHTML = [
      tile("wi-humidity", "Humedad", fmt(v.hum), "%", `Punto de rocío ${fmt(h.dew_point_2m?.[hi])}°`),
      tile("wi-strong-wind", "Viento", fmt(v.wind), "km/h", `<i class="wi wi-wind from-${Math.round(v.dir || 0)}-deg"></i> Desde ${compass(v.dir)}`),
      tile("wi-windy", "Ráfagas", fmt(v.gust), "km/h", `Máx. hoy ${fmt(d.wind_gusts_10m_max[0])} km/h`),
      tile("wi-barometer", "Presión", fmt(v.pres), "hPa", "Nivel del mar"),
      tile("wi-cloud", "Nubosidad", fmt(v.clouds), "%", ""),
      tile("wi-hot", "Índice UV", fmt(uv, 1), "", `${uvLabel(uv)} · máx ${fmt(d.uv_index_max[0], 1)}`),
      tile("wi-fog", "Visibilidad", visKm == null ? "—" : fmt(visKm, visKm < 10 ? 1 : 0), "km", ""),
      tile("wi-raindrops", "Lluvia hoy", fmt(d.precipitation_sum[0], 1), "mm", `Prob. ${fmt(d.precipitation_probability_max[0])}%`),
    ].join("");

    // Sol
    const sr = d.sunrise[0], ss = d.sunset[0];
    $("#sunrise").textContent = hhmm(sr); $("#sunset").textContent = hhmm(ss);
    const dl = d.daylight_duration[0]; $("#daylen").textContent = `${Math.floor(dl / 3600)} h ${Math.round((dl % 3600) / 60)} min de luz`;
    const p = clamp((minutesOf(c.time) - minutesOf(sr)) / (minutesOf(ss) - minutesOf(sr)), 0, 1);
    const L = Math.PI * 90; const arc = $("#sunArc");
    arc.style.strokeDasharray = L; arc.style.strokeDashoffset = L * (1 - p);
    $("#sunDot").setAttribute("cx", 100 - 90 * Math.cos(Math.PI * p));
    $("#sunDot").setAttribute("cy", 95 - 90 * Math.sin(Math.PI * p));
  }

  // ---------- Render: horario (24 h atrás + 48 h adelante, desplazable) ----------
  const PAST_H = 24, NEXT_H = 48, PX_PER_HOUR = 26;
  let hourlyData = null;

  function renderHourly(hw) {
    hourlyData = hw;
    const h = hw.hourly;
    let nowI = h.time.findIndex((t) => t > hw.current.time.slice(0, 13) + ":00") - 1;
    if (nowI < 0) nowI = h.time.findIndex((t) => t >= hw.current.time.slice(0, 13) + ":00");
    const from = Math.max(0, nowI - PAST_H), to = Math.min(h.time.length - 1, nowI + NEXT_H);
    const idx = []; for (let i = from; i <= to; i++) idx.push(i);
    const nowPos = nowI - from;
    const labels = idx.map((i) => { const t = h.time[i]; return t.slice(11, 13) === "00" ? [hhmm(t), cap(fmtDate(t, { weekday: "short", day: "numeric" }))] : hhmm(t); });

    // Ancho del lienzo: ~26 px por hora, al menos el ancho visible
    const scroller = $("#hourlyScroll"), inner = $("#hourlyInner");
    inner.style.width = Math.max(scroller.clientWidth, idx.length * PX_PER_HOUR) + "px";

    const past = (c) => c.p0DataIndex < nowPos;
    makeChart("hourlyChart", {
      data: {
        labels,
        datasets: [
          { type: "line", label: "Temperatura (°C)", data: idx.map((i) => h.temperature_2m[i]), borderColor: COLORS.warm, yAxisID: "y", fill: true,
            segment: { borderColor: (c) => (past(c) ? "rgba(249,115,22,0.55)" : undefined) },
            backgroundColor: (c) => gradient(c.chart.ctx, c.chart.chartArea, "rgba(249,115,22,0.30)", "rgba(249,115,22,0)"), order: 1 },
          { type: "line", label: "Sensación (°C)", data: idx.map((i) => h.apparent_temperature[i]), borderColor: "rgba(245,158,11,0.8)", borderDash: [5, 5], borderWidth: 1.6, yAxisID: "y", order: 2 },
          { type: "bar", label: "Prob. lluvia (%)", data: idx.map((i) => h.precipitation_probability[i]), yAxisID: "y1", order: 3, borderRadius: 4,
            backgroundColor: idx.map((_, k) => (k < nowPos ? "rgba(37,99,235,0.22)" : "rgba(37,99,235,0.45)")), hoverBackgroundColor: COLORS.rain },
        ],
      },
      options: {
        animation: { duration: 500 },
        scales: {
          x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: Math.ceil(idx.length / 3) } },
          y: { title: axisTitle("°C"), grace: "10%" },
          y1: { position: "right", min: 0, max: 100, grid: { display: false }, title: axisTitle("% lluvia") },
        },
        plugins: {
          nowLine: { index: nowPos, label: "Ahora" },
          tooltip: { callbacks: {
            title: (it) => { const t = h.time[idx[it[0].dataIndex]]; return cap(fmtDate(t, { weekday: "long", day: "numeric" })) + " · " + hhmm(t) + (it[0].dataIndex < nowPos ? " (pasado)" : ""); },
            afterBody: (it) => { const i = idx[it[0].dataIndex]; return [`Lluvia: ${fmt(h.precipitation[i], 1)} mm`, `Humedad: ${fmt(h.relative_humidity_2m[i])}%`, `Cielo: ${wmo(h.weather_code[i], !!h.is_day[i]).text}`]; },
          } },
        },
      },
    });

    // Posición inicial: "Ahora" cerca del borde izquierdo, con unas horas pasadas visibles
    requestAnimationFrame(() => {
      const x = charts.hourlyChart.scales.x.getPixelForValue(nowPos);
      scroller.scrollLeft = Math.max(0, x - scroller.clientWidth * 0.18);
      updateScrollHints();
    });
  }

  // Copia las zonas de los ejes Y a lienzos fijos para que no se pierdan al desplazar
  function pinAxes(chart) {
    if (chart.canvas.id !== "hourlyChart") return;
    const src = chart.canvas, r = src.width / src.clientWidth, a = chart.chartArea;
    const parts = [["#hourlyAxisL", 0, a.left], ["#hourlyAxisR", a.right, src.clientWidth - a.right]];
    for (const [sel, x, w] of parts) {
      const cv = $(sel); if (w <= 0) continue;
      cv.width = Math.round(w * r); cv.height = src.height;
      cv.style.width = w + "px"; cv.style.height = src.clientHeight + "px"; cv.style.display = "block";
      const ctx = cv.getContext("2d");
      ctx.fillStyle = "#fcfdfe"; ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.drawImage(src, Math.round(x * r), 0, cv.width, cv.height, 0, 0, cv.width, cv.height);
    }
  }
  Chart.register({ id: "pinAxes", afterRender: pinAxes });

  function updateScrollHints() {
    const sc = $("#hourlyScroll");
    $("#hourlyBack").disabled = sc.scrollLeft <= 2;
    $("#hourlyFwd").disabled = sc.scrollLeft >= sc.scrollWidth - sc.clientWidth - 2;
  }

  function setupHourlyScroll() {
    const sc = $("#hourlyScroll");
    const step = () => sc.clientWidth * 0.6;
    $("#hourlyBack").addEventListener("click", () => sc.scrollBy({ left: -step(), behavior: "smooth" }));
    $("#hourlyFwd").addEventListener("click", () => sc.scrollBy({ left: step(), behavior: "smooth" }));
    $("#hourlyNow").addEventListener("click", () => {
      if (!charts.hourlyChart) return;
      const nowPos = charts.hourlyChart.options.plugins.nowLine.index;
      sc.scrollTo({ left: Math.max(0, charts.hourlyChart.scales.x.getPixelForValue(nowPos) - sc.clientWidth * 0.18), behavior: "smooth" });
    });
    sc.addEventListener("scroll", updateScrollHints, { passive: true });
    // Arrastrar con el mouse para desplazar
    let down = false, startX = 0, startLeft = 0;
    sc.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; down = true; startX = e.clientX; startLeft = sc.scrollLeft; sc.classList.add("dragging"); });
    window.addEventListener("pointermove", (e) => { if (down) sc.scrollLeft = startLeft - (e.clientX - startX); });
    window.addEventListener("pointerup", () => { down = false; sc.classList.remove("dragging"); });
    let rt; window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => hourlyData && renderHourly(hourlyData), 200); });
  }

  // ---------- Render: diario ----------
  function renderDaily(f) {
    const d = f.daily;
    $("#days").innerHTML = d.time.map((t, i) => {
      const w = wmo(d.weather_code[i]);
      const name = i === 0 ? "Hoy" : i === 1 ? "Mañana" : fmtDate(t, { weekday: "short" });
      const pr = d.precipitation_sum[i];
      return `<div class="day ${i === 0 ? "today" : ""}" title="${w.text}">
        <div class="dname">${name}</div><div class="ddate">${fmtDate(t, { day: "numeric", month: "short" })}</div>
        <i class="wi ${w.icon}"></i>
        <div class="dt">${fmt(d.temperature_2m_max[i])}°<span>${fmt(d.temperature_2m_min[i])}°</span></div>
        <div class="dp">${pr >= 0.1 ? `<i class="wi wi-raindrop"></i> ${fmt(pr, 1)} mm` : ""}</div></div>`;
    }).join("");

    makeChart("dailyChart", {
      data: {
        labels: d.time.map((t) => cap(fmtDate(t, { weekday: "short", day: "numeric" }))),
        datasets: [
          { type: "line", label: "Máxima (°C)", data: d.temperature_2m_max, borderColor: COLORS.warm, yAxisID: "y", fill: "+1",
            backgroundColor: "rgba(249,115,22,0.12)", pointRadius: 3, pointBackgroundColor: COLORS.warm },
          { type: "line", label: "Mínima (°C)", data: d.temperature_2m_min, borderColor: COLORS.cool, yAxisID: "y", pointRadius: 3, pointBackgroundColor: COLORS.cool },
          { type: "bar", label: "Precipitación (mm)", data: d.precipitation_sum, backgroundColor: "rgba(37,99,235,0.5)", hoverBackgroundColor: COLORS.rain, borderRadius: 5, yAxisID: "y1", maxBarThickness: 26 },
        ],
      },
      options: {
        scales: {
          x: { grid: { display: false }, ticks: xTicks(16) },
          y: { title: axisTitle("°C"), grace: "8%" },
          y1: { position: "right", beginAtZero: true, grid: { display: false }, title: axisTitle("mm"), suggestedMax: 10 },
        },
        plugins: { tooltip: { callbacks: { afterBody: (it) => { const i = it[0].dataIndex; return [`Prob. lluvia: ${fmt(d.precipitation_probability_max[i])}%`, `Ráfagas: ${fmt(d.wind_gusts_10m_max[i])} km/h`, `UV máx: ${fmt(d.uv_index_max[i], 1)}`]; } } } },
      },
    });
  }

  // ---------- Render: hidrología ----------
  function renderBalance(f) {
    const d = f.daily; let acc = 0;
    const bal = d.time.map((_, i) => (acc += (d.precipitation_sum[i] || 0) - (d.et0_fao_evapotranspiration[i] || 0)));
    makeChart("balanceChart", {
      data: {
        labels: d.time.map((t) => fmtDate(t, { day: "numeric", month: "short" })),
        datasets: [
          { type: "bar", label: "Precipitación (mm)", data: d.precipitation_sum, backgroundColor: "rgba(37,99,235,0.6)", borderRadius: 4, maxBarThickness: 18 },
          { type: "bar", label: "ET₀ (mm)", data: d.et0_fao_evapotranspiration.map((v) => (v == null ? null : -v)), backgroundColor: "rgba(245,158,11,0.55)", borderRadius: 4, maxBarThickness: 18 },
          { type: "line", label: "Balance acumulado (mm)", data: bal, borderColor: COLORS.river, pointRadius: 2.5, pointBackgroundColor: COLORS.river },
        ],
      },
      options: {
        scales: { x: { stacked: true, grid: { display: false }, ticks: xTicks(8) }, y: { stacked: false, title: axisTitle("mm") } },
        plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(Math.abs(c.raw), 1)}${c.datasetIndex === 2 ? (c.raw < 0 ? " (déficit)" : " (superávit)") : ""}` } } },
      },
    });
  }

  function renderSoil(f) {
    const h = f.hourly; const start = Math.max(0, h.time.findIndex((t) => t >= f.current.time.slice(0, 13) + ":00"));
    const idx = [...Array(168).keys()].map((i) => i + start).filter((i) => i < h.time.length);
    const layers = [
      ["soil_moisture_0_to_1cm", "0–1 cm", COLORS.sun],
      ["soil_moisture_3_to_9cm", "3–9 cm", COLORS.leaf],
      ["soil_moisture_9_to_27cm", "9–27 cm", COLORS.river],
      ["soil_moisture_27_to_81cm", "27–81 cm", COLORS.violet],
    ].filter(([k]) => h[k] && h[k].some((v) => v != null));
    if (!layers.length) return chartMessage("soilChart", "Sin datos de humedad del suelo para esta ubicación.");
    makeChart("soilChart", {
      type: "line",
      data: {
        labels: idx.map((i) => cap(fmtDate(h.time[i], { weekday: "short" })) + " " + h.time[i].slice(11, 13) + "h"),
        datasets: layers.map(([k, l, col]) => ({ label: l, data: idx.map((i) => (h[k][i] == null ? null : h[k][i] * 100)), borderColor: col, borderWidth: 2 })),
      },
      options: { scales: { x: { grid: { display: false }, ticks: xTicks(7) }, y: { title: axisTitle("% vol."), grace: "10%" } },
        plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} %` } } } },
    });
  }

  let riverRange = 90;
  function renderRiver() {
    const fl = cache.flood; if (!fl) return;
    const d = fl.daily; const today = todayCL();
    let tIdx = d.time.findIndex((t) => t >= today); if (tIdx < 0) tIdx = d.time.length - 1;
    const from = Math.max(0, tIdx - riverRange);
    const sl = (a) => (a ? a.slice(from) : null);
    const time = d.time.slice(from); const q = sl(d.river_discharge);
    const nowI = tIdx - from;
    const ds = [];
    if (d.river_discharge_p75 && d.river_discharge_p75.some((v) => v != null)) {
      ds.push({ type: "line", label: "Rango p25–p75 (ensamble)", data: sl(d.river_discharge_p75), borderWidth: 0, fill: "+1", backgroundColor: "rgba(13,148,136,0.18)", pointRadius: 0 });
      ds.push({ type: "line", label: "_p25", data: sl(d.river_discharge_p25), borderWidth: 0, pointRadius: 0 });
      ds.push({ type: "line", label: "Máximo ensamble", data: sl(d.river_discharge_max), borderColor: "rgba(13,148,136,0.45)", borderDash: [3, 4], borderWidth: 1.2 });
    }
    ds.push({
      type: "line", label: "Caudal (m³/s)", data: q, borderColor: COLORS.river, fill: "origin",
      backgroundColor: (c) => gradient(c.chart.ctx, c.chart.chartArea, "rgba(13,148,136,0.28)", "rgba(13,148,136,0)"),
      segment: { borderDash: (c) => (c.p0DataIndex >= nowI ? [6, 5] : undefined) },
    });
    makeChart("riverChart", {
      data: { labels: time.map((t) => fmtDate(t, { day: "numeric", month: "short", ...(riverRange > 120 ? { year: "2-digit" } : {}) })), datasets: ds },
      options: {
        scales: { x: { grid: { display: false }, ticks: xTicks(10) }, y: { beginAtZero: true, title: axisTitle("m³/s") } },
        plugins: {
          nowLine: { index: nowI, label: "Hoy" },
          legend: { labels: { filter: (l) => !l.text.startsWith("_") } },
          tooltip: { filter: (i) => !i.dataset.label.startsWith("_"), callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)} m³/s` } },
        },
      },
    });

    // Estadísticas
    const qAll = d.river_discharge; const qNow = qAll[tIdx];
    const past = qAll.slice(0, tIdx + 1).filter((v) => v != null); const avg = mean(past);
    const q7 = qAll[tIdx - 7];
    const fut = qAll.slice(tIdx + 1).map((v, i) => [v, d.time[tIdx + 1 + i]]).filter(([v]) => v != null);
    const peak = fut.reduce((m, x) => (x[0] > m[0] ? x : m), [-Infinity, null]);
    const pct = avg ? ((qNow / avg) - 1) * 100 : null;
    const tr = q7 ? ((qNow / q7) - 1) * 100 : null;
    const pr7 = cache.forecast ? sum(cache.forecast.daily.precipitation_sum.slice(0, 7)) : null;
    const pastMax = past.length ? Math.max(...past) : null;
    $("#riverStats").innerHTML = `
      <div class="stat"><div class="k">Caudal modelado hoy</div><div class="v">${fmt(qNow, qNow < 100 ? 1 : 0)}<small>m³/s</small></div>
        <div class="s ${pct > 0 ? "trend-up" : "trend-down"}">${pct == null ? "" : `${pct > 0 ? "▲" : "▼"} ${fmt(Math.abs(pct))}% vs promedio del período (${fmt(avg, 0)} m³/s)`}</div></div>
      <div class="stat"><div class="k">Tendencia 7 días</div><div class="v ${tr > 0 ? "trend-up" : "trend-down"}">${tr == null ? "—" : (tr > 0 ? "+" : "") + fmt(tr) + "%"}</div>
        <div class="s">Respecto al caudal de hace una semana</div></div>
      <div class="stat"><div class="k">Pico pronosticado (30 días)</div><div class="v">${peak[1] ? fmt(peak[0], peak[0] < 100 ? 1 : 0) : "—"}<small>m³/s</small></div>
        <div class="s">${peak[1] ? cap(fmtDate(peak[1], { weekday: "long", day: "numeric", month: "long" })) : ""}</div></div>
      <div class="stat"><div class="k">Máximo último año</div><div class="v">${fmt(pastMax, 0)}<small>m³/s</small></div></div>
      <div class="stat"><div class="k">Lluvia próximos 7 días</div><div class="v">${fmt(pr7, 1)}<small>mm</small></div>
        <div class="s">Celda GloFAS: ${fmt(fl.latitude, 3)}, ${fmt(fl.longitude, 3)}</div></div>`;

    // Marcador de la celda del río en el mapa
    if (map) {
      if (riverMarker) riverMarker.remove();
      riverMarker = L.circleMarker([fl.latitude, fl.longitude], { radius: 7, color: COLORS.river, weight: 2, fillColor: COLORS.river, fillOpacity: 0.35 })
        .bindTooltip("Punto de caudal (GloFAS)").addTo(map);
    }
  }

  // ---------- Render: aire ----------
  const EAQI = [[20, "Buena", "#50f0e6"], [40, "Aceptable", "#50ccaa"], [60, "Moderada", "#f0e641"], [80, "Mala", "#ff5050"], [100, "Muy mala", "#c2185b"], [Infinity, "Extremadamente mala", "#7d2181"]];
  // Norma chilena MP2,5 (media móvil 24 h) para episodios críticos
  const CL_PM25 = [[50, "Bueno"], [80, "Regular"], [110, "Alerta"], [170, "Preemergencia"], [Infinity, "Emergencia"]];

  function renderAir(a) {
    const c = a.current; const aqi = c.european_aqi;
    const band = EAQI.find(([m]) => aqi < m) || EAQI[EAQI.length - 1];
    const h = a.hourly; const nowI = Math.max(0, h.time.findIndex((t) => t >= c.time.slice(0, 13) + ":00"));
    const last24 = h.pm2_5.slice(Math.max(0, nowI - 23), nowI + 1);
    const pm24 = mean(last24);
    const clBand = pm24 == null ? null : CL_PM25.find(([m]) => pm24 < m)[1];
    const L = Math.PI * 90; const frac = clamp((aqi || 0) / 100, 0, 1);
    $("#aqiCard").innerHTML = `
      <div class="card-head" style="margin-bottom:0"><div><h3>Índice de calidad del aire</h3><p class="muted">Índice europeo (CAMS)</p></div></div>
      <div class="gauge"><svg viewBox="0 0 200 110"><path d="M10 100 A90 90 0 0 1 190 100" class="g-bg"/>
        <path d="M10 100 A90 90 0 0 1 190 100" class="g-fg" stroke="${band[2]}" style="stroke-dasharray:${L};stroke-dashoffset:${L * (1 - frac)}"/></svg>
        <div class="g-val"><strong>${fmt(aqi)}</strong></div></div>
      <div class="aqi-label" style="color:${band[2]}">${band[1]}</div>
      <p class="muted" style="text-align:center">MP2,5 promedio 24 h: <strong style="color:var(--text)">${fmt(pm24, 1)} µg/m³</strong>${clBand ? ` · Norma chilena: <strong style="color:var(--text)">${clBand}</strong>` : ""}</p>
      <div class="pollutants">
        <div><span>MP2,5</span><strong>${fmt(c.pm2_5, 1)}</strong></div>
        <div><span>MP10</span><strong>${fmt(c.pm10, 1)}</strong></div>
        <div><span>O₃</span><strong>${fmt(c.ozone, 0)}</strong></div>
        <div><span>NO₂</span><strong>${fmt(c.nitrogen_dioxide, 1)}</strong></div>
        <div><span>SO₂</span><strong>${fmt(c.sulphur_dioxide, 1)}</strong></div>
        <div><span>CO</span><strong>${fmt(c.carbon_monoxide, 0)}</strong></div>
      </div><p class="muted" style="font-size:.75rem;text-align:center">Concentraciones en µg/m³ · estimación de modelo, no estación oficial SINCA</p>`;

    makeChart("airChart", {
      type: "line",
      data: {
        labels: h.time.map((t) => (t.slice(11, 13) === "00" ? cap(fmtDate(t, { weekday: "short", day: "numeric" })) : hhmm(t))),
        datasets: [
          { label: "MP2,5", data: h.pm2_5, borderColor: COLORS.hot, fill: true, backgroundColor: (x) => gradient(x.chart.ctx, x.chart.chartArea, "rgba(225,29,72,0.3)", "rgba(225,29,72,0)") },
          { label: "MP10", data: h.pm10, borderColor: COLORS.sun, borderWidth: 1.8 },
          { label: "Norma diaria MP2,5 (50)", data: h.time.map(() => 50), borderColor: "rgba(15,23,42,0.35)", borderDash: [6, 6], borderWidth: 1 },
        ],
      },
      options: {
        scales: { x: { grid: { display: false }, ticks: xTicks(12) }, y: { beginAtZero: true, title: axisTitle("µg/m³") } },
        plugins: { nowLine: { index: nowI, label: "Ahora" },
          tooltip: { callbacks: { title: (it) => { const t = h.time[it[0].dataIndex]; return cap(fmtDate(t, { weekday: "long", day: "numeric" })) + " · " + hhmm(t); }, label: (x) => `${x.dataset.label}: ${fmt(x.raw, 1)} µg/m³` } } },
      },
    });
  }

  // ---------- Render: histórico ----------
  let histRange = 90;
  function archiveRows() {
    const d = cache.archive.daily; const rows = [];
    for (let i = 0; i < d.time.length; i++) {
      if (d.temperature_2m_max[i] == null && d.precipitation_sum[i] == null) continue;
      rows.push({ t: d.time[i], max: d.temperature_2m_max[i], min: d.temperature_2m_min[i], avg: d.temperature_2m_mean[i], p: d.precipitation_sum[i], et0: d.et0_fao_evapotranspiration[i], wind: d.wind_speed_10m_max[i] });
    }
    return rows;
  }

  function renderHistory() {
    if (!cache.archive) return;
    const all = archiveRows(); if (!all.length) return chartMessage("histChart", "Sin datos históricos.");
    const rows = all.slice(-histRange);
    const first = rows[0].t, last = rows[rows.length - 1].t;
    $("#histSub").textContent = `${cap(fmtDate(first, { day: "numeric", month: "long", year: "numeric" }))} – ${fmtDate(last, { day: "numeric", month: "long", year: "numeric" })}`;

    // Récords
    const by = (k, f) => rows.filter((r) => r[k] != null).reduce((m, r) => (f(r[k], m[k]) ? r : m));
    const rMax = by("max", (a, b) => a > b), rMin = by("min", (a, b) => a < b), rWet = by("p", (a, b) => a > b);
    const tot = sum(rows.map((r) => r.p)); const rainy = rows.filter((r) => r.p >= 1).length;
    const dshort = (t) => fmtDate(t, { day: "numeric", month: "short", year: histRange > 90 ? "numeric" : undefined });
    $("#records").innerHTML = `
      <div class="stat"><div class="k">Máxima</div><div class="v" style="color:var(--warm)">${fmt(rMax.max, 1)}°</div><div class="s">${dshort(rMax.t)}</div></div>
      <div class="stat"><div class="k">Mínima</div><div class="v" style="color:var(--cool)">${fmt(rMin.min, 1)}°</div><div class="s">${dshort(rMin.t)}</div></div>
      <div class="stat"><div class="k">Temp. media</div><div class="v">${fmt(mean(rows.map((r) => r.avg)), 1)}°</div><div class="s">Promedio diario</div></div>
      <div class="stat"><div class="k">Lluvia total</div><div class="v" style="color:var(--rain)">${fmt(tot, 0)}<small>mm</small></div><div class="s">${histRange > 365 ? `≈ ${fmt(tot / (rows.length / 365.25), 0)} mm/año` : "En el período"}</div></div>
      <div class="stat"><div class="k">Días con lluvia</div><div class="v">${rainy}</div><div class="s">≥ 1 mm · ${fmt((rainy / rows.length) * 100)}% de los días</div></div>
      <div class="stat"><div class="k">Día más lluvioso</div><div class="v">${fmt(rWet.p, 1)}<small>mm</small></div><div class="s">${dshort(rWet.t)}</div></div>`;

    // Agregación semanal para 5 años
    let series = rows, labelOf = (r) => fmtDate(r.t, { day: "numeric", month: "short", ...(histRange > 90 ? { year: "2-digit" } : {}) });
    if (histRange > 365) {
      series = [];
      for (let i = 0; i < rows.length; i += 7) {
        const ch = rows.slice(i, i + 7);
        series.push({ t: ch[0].t, max: mean(ch.map((r) => r.max)), min: mean(ch.map((r) => r.min)), p: sum(ch.map((r) => r.p)) });
      }
      labelOf = (r) => fmtDate(r.t, { month: "short", year: "numeric" });
    }
    makeChart("histChart", {
      data: {
        labels: series.map(labelOf),
        datasets: [
          { type: "line", label: histRange > 365 ? "Máxima (prom. semanal)" : "Máxima (°C)", data: series.map((r) => r.max), borderColor: COLORS.warm, fill: "+1", backgroundColor: "rgba(249,115,22,0.12)", borderWidth: 1.8, yAxisID: "y" },
          { type: "line", label: histRange > 365 ? "Mínima (prom. semanal)" : "Mínima (°C)", data: series.map((r) => r.min), borderColor: COLORS.cool, borderWidth: 1.8, yAxisID: "y" },
          { type: "bar", label: histRange > 365 ? "Precipitación semanal (mm)" : "Precipitación (mm)", data: series.map((r) => r.p), backgroundColor: "rgba(37,99,235,0.55)", hoverBackgroundColor: COLORS.rain, borderRadius: 3, yAxisID: "y1" },
        ],
      },
      options: {
        scales: {
          x: { grid: { display: false }, ticks: xTicks(12) },
          y: { title: axisTitle("°C"), grace: "8%" },
          y1: { position: "right", beginAtZero: true, grid: { display: false }, title: axisTitle("mm") },
        },
        plugins: { tooltip: { callbacks: { title: (it) => { const r = series[it[0].dataIndex]; return (histRange > 365 ? "Semana del " : "") + fmtDate(r.t, { weekday: histRange > 365 ? undefined : "long", day: "numeric", month: "long", year: "numeric" }); }, label: (c) => `${c.dataset.label}: ${fmt(c.raw, 1)}` } } },
      },
    });
  }

  function renderCumulative() {
    const rows = archiveRows(); if (!rows.length) return;
    const lastT = rows[rows.length - 1].t; const Y = +lastT.slice(0, 4);
    const ref = []; for (let d = ymdToDate("2001-01-01"); d.getUTCFullYear() === 2001; d.setUTCDate(d.getUTCDate() + 1)) ref.push(dateToYmd(d).slice(5));
    const byMD = (year) => { const m = new Map(); rows.filter((r) => r.t.startsWith(year + "-")).forEach((r) => m.set(r.t.slice(5), r.p || 0)); return m; };
    const cum = (m, stopMD) => { let a = 0; return ref.map((md) => { if (stopMD && md > stopMD) return null; if (!m.has(md) && !stopMD) return a; a += (m.get(md) || 0) + (md === "02-28" ? m.get("02-29") || 0 : 0); return a; }); };
    const cur = cum(byMD(Y), lastT.slice(5)); const prev = cum(byMD(Y - 1));
    const prev2 = cum(byMD(Y - 2));
    $("#cumSub").textContent = `${Y} (hasta ${fmtDate(lastT, { day: "numeric", month: "short" })}) vs ${Y - 1} y ${Y - 2} · mm`;
    const curNow = cur.filter((v) => v != null).pop(); const prevSame = prev[cur.filter((v) => v != null).length - 1];
    makeChart("cumChart", {
      type: "line",
      data: {
        labels: ref.map((md) => fmtDate("2001-" + md, { day: "numeric", month: "short" })),
        datasets: [
          { label: String(Y), data: cur, borderColor: COLORS.rain, borderWidth: 2.6, fill: true, backgroundColor: (c) => gradient(c.chart.ctx, c.chart.chartArea, "rgba(37,99,235,0.28)", "rgba(37,99,235,0)") },
          { label: String(Y - 1), data: prev, borderColor: "rgba(51,65,85,0.6)", borderWidth: 1.6, borderDash: [5, 4] },
          { label: String(Y - 2), data: prev2, borderColor: "rgba(100,116,139,0.45)", borderWidth: 1.2, borderDash: [2, 4] },
        ],
      },
      options: {
        scales: { x: { grid: { display: false }, ticks: xTicks(12) }, y: { beginAtZero: true, title: axisTitle("mm acumulados") } },
        plugins: {
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, 0)} mm` } },
          subtitle: { display: prevSame > 0, text: prevSame > 0 ? `${Y} lleva ${fmt(curNow, 0)} mm: ${fmt(Math.abs((curNow / prevSame - 1) * 100))}% ${curNow >= prevSame ? "más" : "menos"} que a la misma fecha de ${Y - 1}` : "", color: COLORS.text, padding: { bottom: 8 }, font: { size: 12, weight: "500" } },
        },
      },
    });
  }

  function renderClimatology() {
    const rows = archiveRows(); if (!rows.length) return;
    const months = [...Array(12)].map(() => ({ max: [], min: [], p: new Map() }));
    rows.forEach((r) => {
      const m = +r.t.slice(5, 7) - 1; const y = r.t.slice(0, 4);
      if (r.max != null) months[m].max.push(r.max); if (r.min != null) months[m].min.push(r.min);
      months[m].p.set(y, (months[m].p.get(y) || 0) + (r.p || 0));
    });
    // Usar solo meses completos para la lluvia mensual (descarta meses parciales)
    const daysIn = (y, m) => new Date(Date.UTC(+y, m + 1, 0)).getUTCDate();
    const countBy = new Map(); rows.forEach((r) => { const k = r.t.slice(0, 7); countBy.set(k, (countBy.get(k) || 0) + 1); });
    const pAvg = months.map((mo, m) => mean([...mo.p.entries()].filter(([y]) => countBy.get(`${y}-${String(m + 1).padStart(2, "0")}`) === daysIn(y, m)).map(([, v]) => v)));
    const names = [...Array(12).keys()].map((m) => cap(fmtDate(`2001-${String(m + 1).padStart(2, "0")}-01`, { month: "short" }).replace(".", "")));
    makeChart("climChart", {
      data: {
        labels: names,
        datasets: [
          { type: "line", label: "Máx. media (°C)", data: months.map((m) => mean(m.max)), borderColor: COLORS.warm, pointRadius: 3, pointBackgroundColor: COLORS.warm, yAxisID: "y" },
          { type: "line", label: "Mín. media (°C)", data: months.map((m) => mean(m.min)), borderColor: COLORS.cool, pointRadius: 3, pointBackgroundColor: COLORS.cool, yAxisID: "y" },
          { type: "bar", label: "Lluvia mensual (mm)", data: pAvg, backgroundColor: "rgba(37,99,235,0.5)", hoverBackgroundColor: COLORS.rain, borderRadius: 6, yAxisID: "y1" },
        ],
      },
      options: {
        scales: { x: { grid: { display: false } }, y: { title: axisTitle("°C"), grace: "10%" }, y1: { position: "right", beginAtZero: true, grid: { display: false }, title: axisTitle("mm") } },
        plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmt(c.raw, c.datasetIndex === 2 ? 0 : 1)}` } } },
      },
    });
  }

  // ---------- Carga ----------
  function setLoading() {
    document.querySelectorAll(".chart-wrap").forEach((w) => w.classList.add("loading"));
  }

  async function loadCity(c, { push = true } = {}) {
    city = c; const token = ++loadToken;
    $("#locName").textContent = c.name;
    $("#locRegion").textContent = `${c.region ? c.region + " · " : ""}Chile`;
    document.title = `Clima ${c.name} · Clima Chile`;
    document.querySelectorAll(".chip").forEach((ch) => ch.classList.toggle("on", ch.dataset.name === c.name));
    if (push) {
      const u = new URL(location.href);
      if (c.name === DEFAULT_CITY.name) u.search = ""; else u.search = qs({ ciudad: c.name, region: c.region || "", lat: c.lat, lon: c.lon });
      history.replaceState(null, "", u);
    }
    setLoading();
    updateMap(c);

    const key = CFG.OPENWEATHER_API_KEY || "";
    const pF = api.forecast(c), pO = key ? api.owm(c, key) : Promise.resolve(null);

    // Pronóstico + actual (crítico)
    Promise.allSettled([pF, pO]).then(([f, o]) => {
      if (token !== loadToken) return;
      if (f.status !== "fulfilled") { toast("No se pudo cargar el pronóstico: " + f.reason.message); ["dailyChart", "balanceChart", "soilChart"].forEach((id) => chartMessage(id, "No disponible")); return; }
      cache.forecast = f.value;
      let owm = null;
      if (o.status === "fulfilled") owm = o.value;
      else if (key) toast(o.reason.status === 401 ? "OpenWeather rechazó la API key. Mostrando datos de Open-Meteo." : "OpenWeather no respondió. Usando Open-Meteo.");
      renderCurrent(f.value, owm); renderDaily(f.value); renderBalance(f.value); renderSoil(f.value);
      if (cache.flood) renderRiver();
    });

    api.hourlyWindow(c).then((hw) => token === loadToken && renderHourly(hw)).catch(() => token === loadToken && chartMessage("hourlyChart", "Pronóstico horario no disponible"));

    api.air(c).then((a) => token === loadToken && renderAir(a)).catch(() => {
      if (token !== loadToken) return;
      $("#aqiCard").innerHTML = `<div class="empty">Calidad del aire no disponible.</div>`; chartMessage("airChart", "No disponible");
    });

    cache.flood = null;
    api.flood(c).then((fl) => { if (token !== loadToken) return; cache.flood = fl; renderRiver(); }).catch(() => {
      if (token !== loadToken) return;
      chartMessage("riverChart", "No hay datos de caudal para esta ubicación."); $("#riverStats").innerHTML = `<div class="empty">Sin datos de caudal.</div>`;
    });

    cache.archive = null;
    api.archive(c).then((ar) => { if (token !== loadToken) return; cache.archive = ar; renderHistory(); renderCumulative(); renderClimatology(); }).catch((e) => {
      if (token !== loadToken) return;
      ["histChart", "cumChart", "climChart"].forEach((id) => chartMessage(id, "Histórico no disponible: " + e.message));
    });
  }

  // ---------- Mapa ----------
  function updateMap(c) {
    if (typeof L === "undefined") return;
    if (!map) {
      map = L.map("map", { zoomControl: false, attributionControl: true, scrollWheelZoom: false }).setView([c.lat, c.lon], 10);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        maxZoom: 16, attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, &copy; OpenStreetMap",
      }).addTo(map);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16, pane: "overlayPane" }).addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      // El contenedor del mapa cambia de alto cuando terminan de cargar las tarjetas
      new ResizeObserver(() => map.invalidateSize()).observe(document.getElementById("map"));
    } else map.flyTo([c.lat, c.lon], 10, { duration: 1.2 });
    if (marker) marker.remove();
    if (riverMarker) { riverMarker.remove(); riverMarker = null; }
    marker = L.marker([c.lat, c.lon], { icon: L.divIcon({ className: "", html: '<div class="pin"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }) }).bindTooltip(c.name).addTo(map);
  }

  // ---------- Búsqueda ----------
  function setupSearch() {
    const input = $("#searchInput"), list = $("#searchResults");
    let timer, results = [], active = -1;
    const close = () => { list.hidden = true; active = -1; };
    const draw = () => {
      list.innerHTML = results.length
        ? results.map((r, i) => `<li data-i="${i}" class="${i === active ? "active" : ""}"><span>${r.name}</span><small>${r.region || ""}</small></li>`).join("")
        : `<li><small>Sin resultados en Chile</small></li>`;
      list.hidden = false;
    };
    const pick = (r) => { input.value = ""; close(); input.blur(); loadCity(r); };
    input.addEventListener("input", () => {
      clearTimeout(timer); const q = input.value.trim();
      if (q.length < 2) return close();
      const local = PRESETS.filter((p) => p.name.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").includes(q.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")));
      results = local; active = -1; if (local.length) draw();
      timer = setTimeout(async () => {
        try {
          const g = await api.geocode(q);
          const remote = (g.results || []).map((r) => ({ name: r.name, region: r.admin1 || "", lat: r.latitude, lon: r.longitude }));
          const seen = new Set(local.map((r) => r.name));
          results = [...local, ...remote.filter((r) => !seen.has(r.name))].slice(0, 10);
          active = -1; draw();
        } catch { if (!results.length) draw(); }
      }, 250);
    });
    input.addEventListener("keydown", (e) => {
      if (list.hidden) return;
      if (e.key === "ArrowDown") { active = Math.min(results.length - 1, active + 1); draw(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { active = Math.max(0, active - 1); draw(); e.preventDefault(); }
      else if (e.key === "Enter" && results.length) pick(results[Math.max(0, active)]);
      else if (e.key === "Escape") close();
    });
    list.addEventListener("mousedown", (e) => { const li = e.target.closest("li[data-i]"); if (li) pick(results[+li.dataset.i]); });
    input.addEventListener("blur", () => setTimeout(close, 150));
  }

  function setupChips() {
    const names = ["Pitrufquén", "Maipú", "Temuco", "Villarrica", "Valdivia", "Puerto Montt", "Concepción", "Santiago", "Valparaíso", "La Serena", "Antofagasta", "Arica", "Coyhaique", "Punta Arenas"];
    const el = $("#chips");
    el.innerHTML = names.map((n) => `<button class="chip" data-name="${n}">${n}</button>`).join("") + `<button class="chip" id="geoChip">◎ Mi ubicación</button>`;
    el.addEventListener("click", (e) => {
      const b = e.target.closest(".chip"); if (!b) return;
      if (b.id === "geoChip") {
        if (!navigator.geolocation) return toast("Tu navegador no permite geolocalización.");
        navigator.geolocation.getCurrentPosition(
          (p) => loadCity({ name: "Mi ubicación", region: "", lat: +p.coords.latitude.toFixed(4), lon: +p.coords.longitude.toFixed(4) }),
          () => toast("No se pudo obtener tu ubicación."), { timeout: 10000 });
        return;
      }
      loadCity(PRESETS.find((p) => p.name === b.dataset.name));
    });
  }

  // ---------- Configuración ----------
  function bindSeg(id, set) {
    $(id).addEventListener("click", (e) => {
      const b = e.target.closest("button[data-r]"); if (!b) return;
      $(id).querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); set(+b.dataset.r);
    });
  }

  // ---------- Inicio ----------
  function initialCity() {
    const p = new URLSearchParams(location.search);
    const lat = parseFloat(p.get("lat")), lon = parseFloat(p.get("lon"));
    if (!Number.isNaN(lat) && !Number.isNaN(lon)) return { name: p.get("ciudad") || "Ubicación", region: p.get("region") || "", lat, lon };
    return DEFAULT_CITY;
  }

  setupSearch(); setupChips(); setupHourlyScroll();
  bindSeg("#riverRange", (r) => { riverRange = r; renderRiver(); });
  bindSeg("#histRange", (r) => { histRange = r; renderHistory(); });
  loadCity(initialCity(), { push: false });
})();

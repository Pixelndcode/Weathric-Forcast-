/* =====================================================================
   SKYLINE WEATHER APP — MAIN SCRIPT
   Author: Senior Frontend Dev
   -----------------------------------------------------------------
   TABLE OF CONTENTS
   1.  CONFIG  (a8984f6b7e915b48faa7527a130805c4)
   2.  DOM ELEMENT REFERENCES
   3.  APP STATE
   4.  LOCAL STORAGE HELPERS
   5.  UTILITY / HELPER FUNCTIONS
   6.  API FUNCTIONS (fetch + async/await)
   7.  RENDER FUNCTIONS (paint data to the DOM)
   8.  BACKGROUND / THEME ENGINE (sun, moon, rain, snow, clouds)
   9.  EVENT LISTENERS
   10. INIT (app bootstrap)
   ===================================================================== */


/* =====================================================================
   1. CONFIG
   =====================================================================
   a8984f6b7e915b48faa7527a130805c4

   1. Go to https://openweathermap.org/
   2. Create a free account and verify your email.
   3. Go to "My API Keys" in your profile.
   4. Copy your key and paste it between the quotes below.
   5. New keys can take up to 2 hours to activate — this is normal.

   This single key powers:
     - Current Weather Data API
     - 5 Day / 3 Hour Forecast API
     - Geocoding API (city search + reverse lookup)
     - Air Pollution API
     - One Call API 3.0 (used only for UV Index, optional)
   ===================================================================== */
const API_KEY = "a8984f6b7e915b48faa7527a130805c4"; // <-- a8984f6b7e915b48faa7527a130805c4

// Base endpoints
const BASE_URL = "https://api.openweathermap.org/data/2.5";
const GEO_URL = "https://api.openweathermap.org/geo/1.0";
const ONECALL_URL = "https://api.openweathermap.org/data/3.0/onecall";
const ICON_URL = (icon) => `https://openweathermap.org/img/wn/${icon}@4x.png`;

// Maximum number of recent searches / favourites to keep
const MAX_RECENT = 6;


/* =====================================================================
   2. DOM ELEMENT REFERENCES
   ===================================================================== */
const elements = {
  // Navbar
  unitToggleBtn: document.getElementById("unitToggleBtn"),
  unitLabel: document.getElementById("unitLabel"),
  themeToggleBtn: document.getElementById("themeToggleBtn"),
  themeIcon: document.getElementById("themeIcon"),
  refreshBtn: document.getElementById("refreshBtn"),

  // Search
  cityInput: document.getElementById("cityInput"),
  locationBtn: document.getElementById("locationBtn"),
  suggestionsBox: document.getElementById("suggestionsBox"),

  // Chips
  recentChips: document.getElementById("recentChips"),
  favChips: document.getElementById("favChips"),

  // Error + Loading
  errorBox: document.getElementById("errorBox"),
  errorText: document.getElementById("errorText"),
  errorCloseBtn: document.getElementById("errorCloseBtn"),
  skeletonWrapper: document.getElementById("skeletonWrapper"),
  mainContent: document.getElementById("mainContent"),

  // Current weather card
  favBtn: document.getElementById("favBtn"),
  favIcon: document.getElementById("favIcon"),
  cityName: document.getElementById("cityName"),
  countryName: document.getElementById("countryName"),
  dateTime: document.getElementById("dateTime"),
  weatherIcon: document.getElementById("weatherIcon"),
  tempValue: document.getElementById("tempValue"),
  weatherDesc: document.getElementById("weatherDesc"),
  feelsLike: document.getElementById("feelsLike"),
  tempMax: document.getElementById("tempMax"),
  tempMin: document.getElementById("tempMin"),

  // Alerts
  alertCard: document.getElementById("alertCard"),
  alertTitle: document.getElementById("alertTitle"),
  alertDesc: document.getElementById("alertDesc"),

  // Stats
  humidityValue: document.getElementById("humidityValue"),
  humidityBar: document.getElementById("humidityBar"),
  windValue: document.getElementById("windValue"),
  windNeedle: document.getElementById("windNeedle"),
  pressureValue: document.getElementById("pressureValue"),
  visibilityValue: document.getElementById("visibilityValue"),
  uvValue: document.getElementById("uvValue"),
  uvLabel: document.getElementById("uvLabel"),
  aqiValue: document.getElementById("aqiValue"),
  aqiLabel: document.getElementById("aqiLabel"),
  popValue: document.getElementById("popValue"),
  feelsCardValue: document.getElementById("feelsCardValue"),

  // Sunrise / sunset
  sunriseValue: document.getElementById("sunriseValue"),
  sunsetValue: document.getElementById("sunsetValue"),
  arcDot: document.getElementById("arcDot"),

  // Forecast
  hourlyScroll: document.getElementById("hourlyScroll"),
  dailyList: document.getElementById("dailyList"),

  // Background layer
  weatherBg: document.getElementById("weatherBg"),
  rainEl: document.getElementById("rainEl"),
  snowEl: document.getElementById("snowEl"),
};


/* =====================================================================
   3. APP STATE
   ===================================================================== */
const state = {
  unit: localStorage.getItem("skyline_unit") || "metric", // 'metric' = °C, 'imperial' = °F
  theme: localStorage.getItem("skyline_theme") || "light",
  currentData: null,      // raw "current weather" API response
  forecastData: null,     // raw "5 day / 3 hour forecast" API response
  airData: null,          // raw air pollution API response
  uvData: null,           // raw one-call response (may be null if unavailable)
  currentCoords: null,    // { lat, lon } of the city currently displayed
  searchDebounceTimer: null,
};


/* =====================================================================
   4. LOCAL STORAGE HELPERS
   ===================================================================== */

// ---- Recent Searches ----
function getRecentSearches() {
  return JSON.parse(localStorage.getItem("skyline_recent") || "[]");
}

function addRecentSearch(cityLabel) {
  let recent = getRecentSearches();
  // Remove duplicate (case-insensitive) before re-adding to the front
  recent = recent.filter((c) => c.toLowerCase() !== cityLabel.toLowerCase());
  recent.unshift(cityLabel);
  recent = recent.slice(0, MAX_RECENT);
  localStorage.setItem("skyline_recent", JSON.stringify(recent));
  renderRecentChips();
}

// ---- Favourite Cities ----
function getFavorites() {
  return JSON.parse(localStorage.getItem("skyline_favorites") || "[]");
}

function isFavorite(cityLabel) {
  return getFavorites().some((c) => c.toLowerCase() === cityLabel.toLowerCase());
}

function toggleFavorite(cityLabel) {
  let favs = getFavorites();
  if (isFavorite(cityLabel)) {
    favs = favs.filter((c) => c.toLowerCase() !== cityLabel.toLowerCase());
  } else {
    favs.unshift(cityLabel);
  }
  localStorage.setItem("skyline_favorites", JSON.stringify(favs));
  renderFavChips();
  updateFavButtonUI(cityLabel);
}

// ---- Last viewed city (so refresh/reload restores it) ----
function saveLastCity(cityLabel) {
  localStorage.setItem("skyline_last_city", cityLabel);
}
function getLastCity() {
  return localStorage.getItem("skyline_last_city");
}


/* =====================================================================
   5. UTILITY / HELPER FUNCTIONS
   ===================================================================== */

// Debounce helper — used to limit geocoding API calls while typing
function debounce(fn, delay) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

// Convert a UNIX timestamp (+ timezone offset in seconds) to a readable time "HH:MM AM/PM"
function formatTime(unixSeconds, tzOffsetSeconds) {
  const date = new Date((unixSeconds + tzOffsetSeconds) * 1000);
  let hours = date.getUTCHours();
  const minutes = date.getUTCMinutes().toString().padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

// Format the full current date/time string for a city using its timezone offset
function formatFullDateTime(tzOffsetSeconds) {
  const nowUTC = Date.now() + new Date().getTimezoneOffset() * 60000;
  const cityTime = new Date(nowUTC + tzOffsetSeconds * 1000);
  const options = { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" };
  return cityTime.toLocaleString("en-US", options);
}

// Get short weekday name from a UNIX timestamp
function getWeekdayShort(unixSeconds, tzOffsetSeconds) {
  const date = new Date((unixSeconds + tzOffsetSeconds) * 1000);
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return days[date.getUTCDay()];
}

// Get "DD Mon" from a UNIX timestamp
function getDayMonth(unixSeconds, tzOffsetSeconds) {
  const date = new Date((unixSeconds + tzOffsetSeconds) * 1000);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]}`;
}

// Convert Celsius <-> Fahrenheit
function celsiusToFahrenheit(c) {
  return (c * 9) / 5 + 32;
}

// Round + append degree symbol, respecting the current unit.
// All raw API temperatures are fetched in metric (Celsius); we convert on the fly for display.
function formatTemp(celsiusValue) {
  if (celsiusValue === undefined || celsiusValue === null || isNaN(celsiusValue)) return "--°";
  const value = state.unit === "imperial" ? celsiusToFahrenheit(celsiusValue) : celsiusValue;
  return `${Math.round(value)}°`;
}

// Convert wind speed (m/s from API) into km/h or mph depending on unit
function formatWind(speedMS) {
  if (state.unit === "imperial") {
    return `${Math.round(speedMS * 2.23694)} mph`;
  }
  return `${Math.round(speedMS * 3.6)} km/h`;
}

// Map an AQI number (1-5 from OpenWeatherMap) to a human label
function aqiLabelFromIndex(aqi) {
  const map = { 1: "Good", 2: "Fair", 3: "Moderate", 4: "Poor", 5: "Very Poor" };
  return map[aqi] || "Unknown";
}

// Map UV index number to a human label
function uvLabelFromIndex(uv) {
  if (uv === null || uv === undefined) return "--";
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very High";
  return "Extreme";
}

// Determine if it is currently "night" at the city, using sunrise/sunset + current time
function isNightTime(currentUnix, sunrise, sunset) {
  return currentUnix < sunrise || currentUnix > sunset;
}

// Show a temporary error message banner
function showError(message) {
  elements.errorText.textContent = message;
  elements.errorBox.classList.add("active");
  // Auto-hide after 5 seconds
  clearTimeout(showError._timer);
  showError._timer = setTimeout(() => elements.errorBox.classList.remove("active"), 5000);
}
function hideError() {
  elements.errorBox.classList.remove("active");
}

// Toggle the loading skeleton vs main content
function setLoading(isLoading) {
  elements.skeletonWrapper.classList.toggle("active", isLoading);
  if (isLoading) {
    elements.mainContent.classList.remove("active");
  }
}


/* =====================================================================
   6. API FUNCTIONS (fetch + async/await)
   ===================================================================== */

// ---------------------------------------------------------------
// Convert a city name into { lat, lon, name, country } using the
// OpenWeatherMap Geocoding API.
// ---------------------------------------------------------------
async function geocodeCity(cityName) {
  const url = `${GEO_URL}/direct?q=${encodeURIComponent(cityName)}&limit=5&appid=${API_KEY}`;

  const response = await fetch(url);

  const data = await response.json();

  console.log(data);

  if (!response.ok) throw new Error("GEOCODE_FAILED");
  if (!data || data.length === 0) throw new Error("CITY_NOT_FOUND");

  return data;
}

// ---------------------------------------------------------------
// Reverse geocode lat/lon -> city name & country (used for "Use My Location")
// ---------------------------------------------------------------
async function reverseGeocode(lat, lon) {
  const url = `${GEO_URL}/reverse?lat=${lat}&lon=${lon}&limit=1&appid=${API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("REVERSE_GEOCODE_FAILED");
  const data = await response.json();
  return data[0] || null;
}

// ---------------------------------------------------------------
// Fetch current weather by coordinates (always requested in metric units;
// we convert client-side so toggling °C/°F never needs a re-fetch)
// ---------------------------------------------------------------
async function fetchCurrentWeather(lat, lon) {
  const url = `${BASE_URL}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("WEATHER_FETCH_FAILED");
  return response.json();
}

// ---------------------------------------------------------------
// Fetch 5 day / 3 hour forecast (used to build both the Hourly
// Forecast row and the Daily Forecast list)
// ---------------------------------------------------------------
async function fetchForecast(lat, lon) {
  const url = `${BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("FORECAST_FETCH_FAILED");
  return response.json();
}

// ---------------------------------------------------------------
// Fetch Air Quality Index
// ---------------------------------------------------------------
async function fetchAirPollution(lat, lon) {
  const url = `${BASE_URL}/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error("AIR_FETCH_FAILED");
  return response.json();
}

// ---------------------------------------------------------------
// Fetch UV Index + any weather alerts via One Call 3.0.
// NOTE: One Call 3.0 requires a separate (still free-tier) subscription
// on OpenWeatherMap. If the key doesn't have access, we fail silently
// and simply show "--" for UV / hide the alerts card, so the rest of
// the app keeps working perfectly.
// ---------------------------------------------------------------
async function fetchOneCall(lat, lon) {
  return null;
}

// ---------------------------------------------------------------
// Master function: gathers ALL weather data for a given lat/lon
// in parallel, then hands everything off to the render pipeline.
// ---------------------------------------------------------------
async function loadWeatherForCoords(lat, lon, cityLabelOverride) {
  try {
    setLoading(true);
    hideError();

    const [current, forecast, air, oneCall] = await Promise.all([
      fetchCurrentWeather(lat, lon),
      fetchForecast(lat, lon),
      fetchAirPollution(lat, lon).catch(() => null),
      fetchOneCall(lat, lon),
    ]);

    state.currentData = current;
    state.forecastData = forecast;
    state.airData = air;
    state.uvData = oneCall;
    state.currentCoords = { lat, lon };

    const cityLabel = cityLabelOverride || `${current.name}, ${current.sys.country}`;
    saveLastCity(cityLabel);
    addRecentSearch(cityLabel);

    renderEverything();

    setLoading(false);
    elements.mainContent.classList.add("active");
  } catch (err) {
    setLoading(false);
    console.warn("Weather load error:", err.message);
    if (err.message === "CITY_NOT_FOUND") {
      showError("City not found. Please check the spelling and try again.");
    } else {
      showError("Something went wrong while fetching weather data. Please try again.");
    }
  }
}

// ---------------------------------------------------------------
// Search entry point — geocodes a typed city name, then loads weather
// ---------------------------------------------------------------
async function searchCity(cityName) {
  try {
    console.log("Searching:", cityName);

    setLoading(true);
    console.log("Searching:", cityName);

    const matches = await geocodeCity(cityName);
    const best = matches[0];

    const label = best.state
      ? `${best.name}, ${best.state}, ${best.country}`
      : `${best.name}, ${best.country}`;

    await loadWeatherForCoords(best.lat, best.lon, label);

  } catch (err) {
    setLoading(false);
    showError("City not found. Please check the spelling and try again.");
  }
}

// ---------------------------------------------------------------
// Use browser Geolocation API to detect the user's current position
// ---------------------------------------------------------------
function useCurrentLocation() {
  if (!navigator.geolocation) {
    showError("Geolocation is not supported by your browser.");
    return;
  }
  setLoading(true);
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      const { latitude, longitude } = position.coords;
      try {
        const place = await reverseGeocode(latitude, longitude);
        const label = place ? `${place.name}, ${place.country}` : "Current Location";
        await loadWeatherForCoords(latitude, longitude, label);
      } catch {
        await loadWeatherForCoords(latitude, longitude, "Current Location");
      }
    },
    () => {
      setLoading(false);
      showError("Unable to access your location. Please allow location access or search manually.");
    }
  );
}


/* =====================================================================
   7. RENDER FUNCTIONS
   ===================================================================== */

// Master render — calls every individual render function in order
function renderEverything() {
  renderCurrentCard();
  renderAlerts();
  renderStats();
  renderSunArc();
  renderHourlyForecast();
  renderDailyForecast();
  applyWeatherBackground();
}

// ---------------- CURRENT WEATHER CARD ----------------
function renderCurrentCard() {
  const c = state.currentData;
  const tz = c.timezone;

  elements.cityName.textContent = c.name;
  elements.countryName.innerHTML = `<i class="fa-solid fa-earth-asia"></i> ${c.sys.country}`;
  elements.dateTime.textContent = formatFullDateTime(tz);

  const iconCode = c.weather[0].icon;
  elements.weatherIcon.src = ICON_URL(iconCode);
  elements.weatherIcon.alt = c.weather[0].description;

  elements.tempValue.textContent = formatTemp(c.main.temp);
  elements.weatherDesc.textContent = c.weather[0].description;
  elements.feelsLike.textContent = `Feels like ${formatTemp(c.main.feels_like)}`;
  elements.tempMax.textContent = formatTemp(c.main.temp_max);
  elements.tempMin.textContent = formatTemp(c.main.temp_min);
  elements.feelsCardValue.textContent = formatTemp(c.main.feels_like);

  const cityLabel = `${c.name}, ${c.sys.country}`;
  updateFavButtonUI(cityLabel);
}

function updateFavButtonUI(cityLabel) {
  const active = isFavorite(cityLabel);
  elements.favBtn.classList.toggle("active", active);
  elements.favIcon.className = active ? "fa-solid fa-star" : "fa-regular fa-star";
}

// ---------------- WEATHER ALERTS ----------------
function renderAlerts() {
  const alerts = state.uvData && state.uvData.alerts;
  if (alerts && alerts.length > 0) {
    elements.alertCard.style.display = "flex";
    elements.alertTitle.textContent = alerts[0].event || "Weather Alert";
    elements.alertDesc.textContent = alerts[0].description
      ? alerts[0].description.slice(0, 180) + (alerts[0].description.length > 180 ? "…" : "")
      : "Please stay safe and check local advisories.";
  } else {
    elements.alertCard.style.display = "none";
  }
}

// ---------------- STAT CARDS ----------------
function renderStats() {
  const c = state.currentData;

  // Humidity
  elements.humidityValue.textContent = `${c.main.humidity}%`;
  elements.humidityBar.style.width = `${c.main.humidity}%`;

  // Wind
  elements.windValue.textContent = formatWind(c.wind.speed);
  const deg = c.wind.deg || 0;
  elements.windNeedle.style.transform = `rotate(${deg}deg)`;

  // Pressure
  elements.pressureValue.textContent = `${c.main.pressure} hPa`;

  // Visibility (meters -> km, or miles for imperial)
  const visKm = (c.visibility / 1000).toFixed(1);
  const visMiles = (c.visibility / 1609.34).toFixed(1);
  elements.visibilityValue.textContent = state.unit === "imperial" ? `${visMiles} mi` : `${visKm} km`;

  // UV Index (from One Call, if available)
  const uv = state.uvData && state.uvData.current ? state.uvData.current.uvi : null;
  elements.uvValue.textContent = uv !== null && uv !== undefined ? Math.round(uv) : "--";
  elements.uvLabel.textContent = uvLabelFromIndex(uv);

  // Air Quality Index
  if (state.airData && state.airData.list && state.airData.list.length > 0) {
    const aqi = state.airData.list[0].main.aqi;
    elements.aqiValue.textContent = aqi;
    elements.aqiLabel.textContent = aqiLabelFromIndex(aqi);
  } else {
    elements.aqiValue.textContent = "--";
    elements.aqiLabel.textContent = "Unavailable";
  }

  // Chance of rain — use the nearest forecast entry's "pop" (probability of precipitation)
  const nextEntry = state.forecastData && state.forecastData.list && state.forecastData.list[0];
  const pop = nextEntry ? Math.round(nextEntry.pop * 100) : 0;
  elements.popValue.textContent = `${pop}%`;
}

// ---------------- SUNRISE / SUNSET ARC ----------------
function renderSunArc() {
  const c = state.currentData;
  const tz = c.timezone;
  const sunrise = c.sys.sunrise;
  const sunset = c.sys.sunset;
  const now = c.dt;

  elements.sunriseValue.textContent = formatTime(sunrise, tz);
  elements.sunsetValue.textContent = formatTime(sunset, tz);

  // Calculate how far along the sunrise->sunset arc we currently are (0 to 1)
  let progress = (now - sunrise) / (sunset - sunrise);
  progress = Math.max(0, Math.min(1, progress));

  // The arc path goes from (10,90) to (190,90) along a half-circle peaking near (100,10)
  const angle = Math.PI * (1 - progress); // PI -> 0 as progress goes 0 -> 1
  const cx = 100 + 90 * Math.cos(angle) * -1;
  const cy = 90 - 80 * Math.sin(angle);
  elements.arcDot.setAttribute("cx", cx);
  elements.arcDot.setAttribute("cy", cy);
}

// ---------------- HOURLY FORECAST ----------------
function renderHourlyForecast() {
  const list = state.forecastData.list.slice(0, 8); // next 24 hours (3-hour steps)
  const tz = state.forecastData.city.timezone;

  elements.hourlyScroll.innerHTML = list
    .map((item) => {
      const time = formatTime(item.dt, tz);
      const icon = item.weather[0].icon;
      const pop = Math.round(item.pop * 100);
      return `
        <div class="hour-item glass hover-scale">
          <span class="hour-time">${time}</span>
          <img src="${ICON_URL(icon)}" alt="${item.weather[0].description}" />
          <span class="hour-temp">${formatTemp(item.main.temp)}</span>
          <span class="hour-pop"><i class="fa-solid fa-droplet"></i> ${pop}%</span>
        </div>
      `;
    })
    .join("");
}

// ---------------- DAILY FORECAST (grouped from 3-hour data) ----------------
function renderDailyForecast() {
  const tz = state.forecastData.city.timezone;
  const list = state.forecastData.list;

  // Group forecast entries by calendar date (YYYY-MM-DD in the city's local time)
  const groups = {};
  list.forEach((item) => {
    const localDate = new Date((item.dt + tz) * 1000);
    const key = localDate.toISOString().slice(0, 10);
    if (!groups[key]) groups[key] = [];
    groups[key].push(item);
  });

  const dayKeys = Object.keys(groups).slice(0, 7); // OpenWeatherMap free tier gives ~5-6 unique days

  // Find the overall min/max across all days for the mini bar visualization
  let globalMin = Infinity;
  let globalMax = -Infinity;
  dayKeys.forEach((key) => {
    groups[key].forEach((item) => {
      globalMin = Math.min(globalMin, item.main.temp_min);
      globalMax = Math.max(globalMax, item.main.temp_max);
    });
  });

  elements.dailyList.innerHTML = dayKeys
    .map((key, index) => {
      const entries = groups[key];
      const dayMin = Math.min(...entries.map((e) => e.main.temp_min));
      const dayMax = Math.max(...entries.map((e) => e.main.temp_max));
      // Prefer the midday entry for a representative icon (closest to 12:00)
      const midday = entries.reduce((prev, curr) => {
        const prevHour = new Date((prev.dt + tz) * 1000).getUTCHours();
        const currHour = new Date((curr.dt + tz) * 1000).getUTCHours();
        return Math.abs(currHour - 12) < Math.abs(prevHour - 12) ? curr : prev;
      });
      const avgPop = Math.round((entries.reduce((s, e) => s + e.pop, 0) / entries.length) * 100);

      const label = index === 0 ? "Today" : getWeekdayShort(midday.dt, tz);
      const dateLabel = getDayMonth(midday.dt, tz);

      // Position + width of the little range bar relative to the global min/max
      const leftPct = ((dayMin - globalMin) / (globalMax - globalMin || 1)) * 100;
      const widthPct = ((dayMax - dayMin) / (globalMax - globalMin || 1)) * 100;

      return `
        <div class="day-item glass hover-scale">
          <div>
            <span class="day-name">${label}</span>
            <span class="day-date">${dateLabel}</span>
          </div>
          <img src="${ICON_URL(midday.weather[0].icon)}" alt="${midday.weather[0].description}" />
          <div class="day-bar-wrap">
            <div class="day-bar"><span style="left:${leftPct}%; width:${Math.max(widthPct, 8)}%;"></span></div>
          </div>
          <div class="day-pop"><i class="fa-solid fa-droplet"></i>${avgPop}%</div>
          <div class="day-range">
            <span class="low">${formatTemp(dayMin)}</span>
            <span class="high">${formatTemp(dayMax)}</span>
          </div>
        </div>
      `;
    })
    .join("");
}

// ---------------- RECENT / FAVOURITE CHIPS ----------------
function renderRecentChips() {
  const recent = getRecentSearches();
  elements.recentChips.innerHTML = recent
    .map((city) => `<button class="chip" data-city="${city}"><i class="fa-solid fa-clock"></i>${city}</button>`)
    .join("") || `<span class="stat-sub">No recent searches yet</span>`;
}

function renderFavChips() {
  const favs = getFavorites();
  elements.favChips.innerHTML = favs
    .map((city) => `<button class="chip" data-city="${city}"><i class="fa-solid fa-star"></i>${city}</button>`)
    .join("") || `<span class="stat-sub">No favourites yet</span>`;
}


/* =====================================================================
   8. BACKGROUND / THEME ENGINE
   ===================================================================== */

// Decide which animated background layer to show based on the
// current weather condition code + whether it's day or night.
function applyWeatherBackground() {
  const c = state.currentData;
  const conditionId = c.weather[0].id; // OpenWeatherMap condition code
  const night = isNightTime(c.dt, c.sys.sunrise, c.sys.sunset);

  const bg = elements.weatherBg;
  bg.classList.remove("show-sun", "show-moon", "show-clouds", "show-rain", "show-snow", "show-stars");

  // Gradient palettes per condition (light mode). Dark mode variables
  // are still respected as a base but the gradient stops are tuned per-scene.
  let gradient1, gradient2, gradient3;

  if (night) {
    bg.classList.add("show-moon", "show-stars");
    gradient1 = "#0f2027"; gradient2 = "#203a43"; gradient3 = "#2c5364";
  } else if (conditionId >= 200 && conditionId < 600) {
    // Thunderstorm / Drizzle / Rain
    bg.classList.add("show-clouds", "show-rain");
    gradient1 = "#485563"; gradient2 = "#29323c"; gradient3 = "#3a4a5c";
    generateRainDrops();
  } else if (conditionId >= 600 && conditionId < 700) {
    // Snow
    bg.classList.add("show-clouds", "show-snow");
    gradient1 = "#e6dada"; gradient2 = "#d3d9e0"; gradient3 = "#b8c6db";
    generateSnowFlakes();
  } else if (conditionId >= 700 && conditionId < 800) {
    // Atmosphere: mist / fog / haze
    bg.classList.add("show-clouds");
    gradient1 = "#bdc3c7"; gradient2 = "#a7b3bd"; gradient3 = "#8fa0ad";
  } else if (conditionId === 800) {
    // Clear sky
    bg.classList.add("show-sun");
    gradient1 = "#56ccf2"; gradient2 = "#8fd3f4"; gradient3 = "#a1c4fd";
  } else {
    // Clouds (801-804)
    bg.classList.add("show-sun", "show-clouds");
    gradient1 = "#93a5cf"; gradient2 = "#b8c6db"; gradient3 = "#e0ebf5";
  }

  document.documentElement.style.setProperty("--bg-grad-1", gradient1);
  document.documentElement.style.setProperty("--bg-grad-2", gradient2);
  document.documentElement.style.setProperty("--bg-grad-3", gradient3);
}

// Dynamically create rain drop elements with randomized position/speed
function generateRainDrops() {
  if (elements.rainEl.childElementCount > 0) return; // avoid re-creating every render
  const dropCount = 60;
  let html = "";
  for (let i = 0; i < dropCount; i++) {
    const left = Math.random() * 100;
    const duration = 0.5 + Math.random() * 0.6;
    const delay = Math.random() * 2;
    html += `<span style="left:${left}%; animation-duration:${duration}s; animation-delay:${delay}s;"></span>`;
  }
  elements.rainEl.innerHTML = html;
}

// Dynamically create snowflake elements with randomized position/speed/size
function generateSnowFlakes() {
  if (elements.snowEl.childElementCount > 0) return;
  const flakeCount = 45;
  let html = "";
  for (let i = 0; i < flakeCount; i++) {
    const left = Math.random() * 100;
    const duration = 6 + Math.random() * 6;
    const delay = Math.random() * 5;
    const size = 4 + Math.random() * 5;
    html += `<span style="left:${left}%; width:${size}px; height:${size}px; animation-duration:${duration}s; animation-delay:${delay}s;"></span>`;
  }
  elements.snowEl.innerHTML = html;
}

// ---------------- DARK / LIGHT MODE ----------------
function applyTheme() {
  document.body.setAttribute("data-theme", state.theme);
  elements.themeIcon.className = state.theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  localStorage.setItem("skyline_theme", state.theme);
  applyTheme();
}

// ---------------- UNIT TOGGLE (°C / °F) ----------------
function applyUnitLabel() {
  elements.unitLabel.textContent = state.unit === "imperial" ? "°F" : "°C";
}

function toggleUnit() {
  state.unit = state.unit === "imperial" ? "metric" : "imperial";
  localStorage.setItem("skyline_unit", state.unit);
  applyUnitLabel();
  // Re-render using already-fetched data — no need to call the API again
  if (state.currentData) {
    renderEverything();
  }
}


/* =====================================================================
   9. EVENT LISTENERS
   ===================================================================== */

// ---- Search input: Enter key triggers a search ----
elements.cityInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && elements.cityInput.value.trim().length > 0) {
    elements.suggestionsBox.classList.remove("active");
    searchCity(elements.cityInput.value.trim());
  }
});

// ---- Search input: live suggestions (debounced geocoding lookup) ----
elements.cityInput.addEventListener(
  "input",
  debounce(async () => {
    const query = elements.cityInput.value.trim();
    if (query.length < 2) {
      elements.suggestionsBox.classList.remove("active");
      return;
    }
    //if (API_KEY === "a8984f6b7e915b48faa7527a130805c4") return;//don't hit the API without a key

    try {
      const matches = await geocodeCity(query);
      elements.suggestionsBox.innerHTML = matches
        .map((m) => {
          const label = m.state ? `${m.name}, ${m.state}, ${m.country}` : `${m.name}, ${m.country}`;
          return `<div class="suggestion-item" data-lat="${m.lat}" data-lon="${m.lon}" data-label="${label}">
                    <i class="fa-solid fa-location-dot"></i>${label}
                  </div>`;
        })
        .join("");
      elements.suggestionsBox.classList.add("active");
    } catch {
      elements.suggestionsBox.classList.remove("active");
    }
  }, 400)
);

// ---- Clicking a suggestion loads that exact city ----
elements.suggestionsBox.addEventListener("click", (e) => {
  const item = e.target.closest(".suggestion-item");
  if (!item) return;
  const { lat, lon, label } = item.dataset;
  elements.suggestionsBox.classList.remove("active");
  elements.cityInput.value = "";
  loadWeatherForCoords(parseFloat(lat), parseFloat(lon), label);
});

// ---- Hide suggestions when clicking outside the search box ----
document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-section")) {
    elements.suggestionsBox.classList.remove("active");
  }
});

// ---- Location button: auto-detect current location ----
elements.locationBtn.addEventListener("click", useCurrentLocation);

// ---- Recent / favourite chip clicks (event delegation) ----
elements.recentChips.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) searchCity(chip.dataset.city);
});
elements.favChips.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) searchCity(chip.dataset.city);
});

// ---- Favourite star button on the current weather card ----
elements.favBtn.addEventListener("click", () => {
  if (!state.currentData) return;
  const cityLabel = `${state.currentData.name}, ${state.currentData.sys.country}`;
  toggleFavorite(cityLabel);
});

// ---- Error box close button ----
elements.errorCloseBtn.addEventListener("click", hideError);

// ---- Theme + unit toggles ----
elements.themeToggleBtn.addEventListener("click", toggleTheme);
elements.unitToggleBtn.addEventListener("click", toggleUnit);

// ---- Refresh button: re-fetch weather for the currently displayed city ----
elements.refreshBtn.addEventListener("click", () => {
  if (!state.currentCoords) return;
  elements.refreshBtn.classList.add("spinning");
  loadWeatherForCoords(state.currentCoords.lat, state.currentCoords.lon).finally(() => {
    setTimeout(() => elements.refreshBtn.classList.remove("spinning"), 600);
  });
});


/* =====================================================================
   10. INIT — APP BOOTSTRAP
   ===================================================================== */
function init() {
  // Restore saved theme + unit preferences immediately (before any API call)
  applyTheme();
  applyUnitLabel();

  // Paint recent/favourite chips from local storage
  renderRecentChips();
  renderFavChips();

  // Warn in the console (not the UI) if the developer forgot to add a key
 if (API_KEY === "a8984f6b7e915b48faa7527a130805c4") {
    console.warn("API Key Loaded");
}

  // Decide which city to load first:
  // 1) The last city the user viewed (saved in localStorage)
  // 2) Otherwise, try auto-detecting their current location
  // 3) Otherwise, fall back to a sensible default city
  const lastCity = getLastCity();
  if (lastCity) {
    searchCity(lastCity);
  } else if (navigator.geolocation) {
    useCurrentLocation();
  } else {
    searchCity("New Delhi");
  }
}

// Kick everything off once the DOM is fully parsed
document.addEventListener("DOMContentLoaded", init);
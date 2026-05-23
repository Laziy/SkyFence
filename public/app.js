const AREAS = {
  bangkok: {
    label: "Bangkok",
    center: [13.69, 100.75],
    zoom: 8,
    bbox: { lamin: 12.8, lomin: 99.9, lamax: 14.5, lomax: 101.6 }
  },
  thailand: {
    label: "Thailand",
    center: [14.8, 101.1],
    zoom: 6,
    bbox: { lamin: 5.6, lomin: 97.2, lamax: 20.6, lomax: 105.8 }
  },
  singapore: {
    label: "Singapore",
    center: [1.35, 103.99],
    zoom: 8,
    bbox: { lamin: 0.7, lomin: 102.9, lamax: 2.1, lomax: 104.7 }
  },
  tokyo: {
    label: "Tokyo",
    center: [35.55, 139.78],
    zoom: 8,
    bbox: { lamin: 34.7, lomin: 138.7, lamax: 36.4, lomax: 140.9 }
  }
};

const REFRESH_MS = 30000;
const markers = new Map();

const countEl = document.querySelector("#aircraftCount");
const lastUpdateEl = document.querySelector("#lastUpdate");
const currentAreaEl = document.querySelector("#currentArea");
const statusTextEl = document.querySelector("#statusText");
const statusDotEl = document.querySelector("#statusDot");
const areaSelectEl = document.querySelector("#areaSelect");
const refreshButtonEl = document.querySelector("#refreshButton");

const map = L.map("map", {
  zoomControl: false
}).setView(AREAS.bangkok.center, AREAS.bangkok.zoom);

L.control.zoom({ position: "bottomright" }).addTo(map);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 18,
  attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

setTimeout(() => map.invalidateSize(), 0);
window.addEventListener("resize", () => map.invalidateSize());

function formatTime(unixSeconds) {
  if (!unixSeconds) {
    return "Unknown";
  }

  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(unixSeconds * 1000));
}

function formatNumber(value, unit, fractionDigits = 0) {
  if (value === null || value === undefined) {
    return "Unknown";
  }

  return `${Number(value).toFixed(fractionDigits)} ${unit}`;
}

function aircraftIcon(track) {
  const rotation = Number.isFinite(track) ? track : 0;

  return L.divIcon({
    className: "aircraft-marker",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `
      <svg viewBox="0 0 32 32" style="transform: rotate(${rotation}deg)" aria-hidden="true">
        <path
          d="M16 2.5 21.2 14l7.8 2.4v3.1l-8.4-.8-2.5 8.8h-4.2l-2.5-8.8-8.4.8v-3.1L10.8 14 16 2.5Z"
          fill="#2fbf9f"
          stroke="#07110f"
          stroke-width="1.3"
          stroke-linejoin="round"
        />
      </svg>
    `
  });
}

function popupContent(aircraft) {
  return `
    <p class="popup-title">${aircraft.callsign || aircraft.icao24}</p>
    <div class="popup-row"><span>ICAO24</span><strong>${aircraft.icao24}</strong></div>
    <div class="popup-row"><span>Country</span><strong>${aircraft.originCountry || "Unknown"}</strong></div>
    <div class="popup-row"><span>Altitude</span><strong>${formatNumber(aircraft.baroAltitude, "m")}</strong></div>
    <div class="popup-row"><span>Speed</span><strong>${formatNumber(aircraft.velocity, "m/s", 1)}</strong></div>
    <div class="popup-row"><span>Heading</span><strong>${formatNumber(aircraft.trueTrack, "deg")}</strong></div>
    <div class="popup-row"><span>Last contact</span><strong>${formatTime(aircraft.lastContact)}</strong></div>
  `;
}

function setStatus(kind, text) {
  statusDotEl.classList.toggle("ok", kind === "ok");
  statusDotEl.classList.toggle("error", kind === "error");
  statusTextEl.textContent = text;
}

function syncMarkers(aircraftList) {
  const seen = new Set();

  for (const aircraft of aircraftList) {
    seen.add(aircraft.icao24);
    const latLng = [aircraft.latitude, aircraft.longitude];
    const existing = markers.get(aircraft.icao24);

    if (existing) {
      existing.setLatLng(latLng);
      existing.setIcon(aircraftIcon(aircraft.trueTrack));
      existing.setPopupContent(popupContent(aircraft));
    } else {
      const marker = L.marker(latLng, {
        icon: aircraftIcon(aircraft.trueTrack),
        title: aircraft.callsign || aircraft.icao24
      }).bindPopup(popupContent(aircraft));

      marker.addTo(map);
      markers.set(aircraft.icao24, marker);
    }
  }

  for (const [icao24, marker] of markers) {
    if (!seen.has(icao24)) {
      marker.remove();
      markers.delete(icao24);
    }
  }
}

async function loadAircraft() {
  const area = AREAS[areaSelectEl.value];
  const params = new URLSearchParams(area.bbox);

  setStatus("loading", "Fetching aircraft from OpenSky...");
  refreshButtonEl.disabled = true;

  try {
    const response = await fetch(`/api/aircraft?${params.toString()}`);
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "OpenSky request failed.");
    }

    syncMarkers(data.aircraft);
    countEl.textContent = data.aircraft.length;
    lastUpdateEl.textContent = formatTime(data.time);
    currentAreaEl.textContent = area.label;
    setStatus("ok", `Showing aircraft reported by OpenSky in ${area.label}.`);
  } catch (error) {
    setStatus("error", error.message);
  } finally {
    refreshButtonEl.disabled = false;
  }
}

areaSelectEl.addEventListener("change", () => {
  const area = AREAS[areaSelectEl.value];
  map.setView(area.center, area.zoom);
  loadAircraft();
});

refreshButtonEl.addEventListener("click", loadAircraft);

loadAircraft();
setInterval(loadAircraft, REFRESH_MS);

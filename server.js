const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 5500);
const PUBLIC_DIR = path.join(__dirname, "public");
const OPEN_SKY_URL = "https://opensky-network.org/api/states/all";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

function parseBbox(searchParams) {
  const lamin = Number(searchParams.get("lamin"));
  const lomin = Number(searchParams.get("lomin"));
  const lamax = Number(searchParams.get("lamax"));
  const lomax = Number(searchParams.get("lomax"));

  if ([lamin, lomin, lamax, lomax].some((value) => Number.isNaN(value))) {
    return null;
  }

  if (lamin < -90 || lamax > 90 || lomin < -180 || lomax > 180 || lamin >= lamax || lomin >= lomax) {
    return null;
  }

  return { lamin, lomin, lamax, lomax };
}

function normalizeAircraft(state) {
  return {
    icao24: state[0],
    callsign: state[1] ? state[1].trim() : "Unknown",
    originCountry: state[2],
    timePosition: state[3],
    lastContact: state[4],
    longitude: state[5],
    latitude: state[6],
    baroAltitude: state[7],
    onGround: state[8],
    velocity: state[9],
    trueTrack: state[10],
    verticalRate: state[11],
    geoAltitude: state[13],
    squawk: state[14],
    spi: state[15],
    positionSource: state[16]
  };
}

async function handleAircraftRequest(req, res, url) {
  const bbox = parseBbox(url.searchParams);

  if (!bbox) {
    sendJson(res, 400, { error: "Invalid bounding box." });
    return;
  }

  const upstreamUrl = new URL(OPEN_SKY_URL);
  upstreamUrl.searchParams.set("lamin", String(bbox.lamin));
  upstreamUrl.searchParams.set("lomin", String(bbox.lomin));
  upstreamUrl.searchParams.set("lamax", String(bbox.lamax));
  upstreamUrl.searchParams.set("lomax", String(bbox.lomax));

  try {
    const upstream = await fetch(upstreamUrl, {
      headers: {
        "User-Agent": "SkyFence/0.1"
      }
    });

    if (!upstream.ok) {
      sendJson(res, upstream.status, {
        error: "OpenSky request failed.",
        status: upstream.status
      });
      return;
    }

    const data = await upstream.json();
    const aircraft = Array.isArray(data.states)
      ? data.states
          .map(normalizeAircraft)
          .filter((item) => item.latitude !== null && item.longitude !== null)
      : [];

    sendJson(res, 200, {
      time: data.time,
      aircraft
    });
  } catch (error) {
    sendJson(res, 502, {
      error: "Unable to reach OpenSky.",
      detail: error.message
    });
  }
}

function serveStatic(res, pathname) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  fs.readFile(filePath, (error, data) => {
    if (error) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath);
    res.writeHead(200, {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (url.pathname === "/api/aircraft") {
    handleAircraftRequest(req, res, url);
    return;
  }

  serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`SkyFence running at http://localhost:${PORT}`);
});

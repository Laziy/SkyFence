# SkyFence

SkyFence is a web dashboard for tracking live aircraft positions from the OpenSky API.

## P1 Scope

- Show a live map.
- Fetch aircraft state vectors from OpenSky.
- Display aircraft markers with callsign, altitude, speed, heading, and last contact.
- Refresh automatically every 30 seconds.

## Run

```powershell
npm start
```

Then open:

```text
http://localhost:5500
```

## Notes

OpenSky does not provide airline schedule, delay, gate, or cancellation data. SkyFence P1 only uses aircraft position state data.

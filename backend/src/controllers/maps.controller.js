const { ApiError, asyncHandler } = require('../utils/helpers');

/*
 * Google Maps for the mobile apps, through the server so the key never ships inside an app.
 * Key: GOOGLE_MAPS_SERVER_KEY (server key, no HTTP-referrer restriction) with "Places API (New)" and "Routes API" enabled.
 * Without the key these return 503 and the apps fall back to tap-on-map / straight-line distance.
 */
const KEY = () => process.env.GOOGLE_MAPS_SERVER_KEY;

async function google(url, { body, fieldMask } = {}) {
  if (!KEY()) throw new ApiError(503, 'Map search is not configured on the server');
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY(), ...(fieldMask ? { 'X-Goog-FieldMask': fieldMask } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(502, data.error?.message || 'Google Maps request failed');
  return data;
}

const num = (v) => (v === undefined || v === '' ? null : Number(v));

/** GET /maps/autocomplete?q=&lat=&lng=&session=  →  { items: [{ placeId, title, subtitle }] } */
exports.autocomplete = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 3) return res.json({ items: [] });
  const lat = num(req.query.lat);
  const lng = num(req.query.lng);
  const data = await google('https://places.googleapis.com/v1/places:autocomplete', {
    body: {
      input: q,
      includedRegionCodes: ['in'],
      sessionToken: req.query.session || undefined,
      ...(Number.isFinite(lat) && Number.isFinite(lng) ? { locationBias: { circle: { center: { latitude: lat, longitude: lng }, radius: 50000 } } } : {}),
    },
  });
  const items = (data.suggestions || []).filter((s) => s.placePrediction).map(({ placePrediction: p }) => ({
    placeId: p.placeId,
    title: p.structuredFormat?.mainText?.text || p.text?.text,
    subtitle: p.structuredFormat?.secondaryText?.text || '',
  }));
  res.json({ items });
});

/** GET /maps/place/:id?session=  →  { lat, lng, line, city, state, pincode } (same fields as the web MapPicker) */
exports.place = asyncHandler(async (req, res) => {
  const session = req.query.session ? `?sessionToken=${encodeURIComponent(req.query.session)}` : '';
  const p = await google(`https://places.googleapis.com/v1/places/${encodeURIComponent(req.params.id)}${session}`, { fieldMask: 'formattedAddress,location,addressComponents' });
  const part = (type) => (p.addressComponents || []).find((c) => c.types?.includes(type))?.longText || '';
  res.json({
    lat: p.location?.latitude,
    lng: p.location?.longitude,
    line: p.formattedAddress || '',
    city: part('locality') || part('administrative_area_level_3') || part('administrative_area_level_2'),
    state: part('administrative_area_level_1'),
    pincode: part('postal_code'),
  });
});

/** Google's encoded polyline → [{ lat, lng }] */
function decodePolyline(str = '') {
  const points = [];
  let index = 0; let lat = 0; let lng = 0;
  while (index < str.length) {
    for (const axis of ['lat', 'lng']) {
      let shift = 0; let result = 0; let b;
      do { b = str.charCodeAt(index++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 'lat') lat += delta; else lng += delta;
    }
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}

const durationText = (s) => {
  const mins = Math.round(s / 60);
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60} min`;
};

/** GET /maps/route?from=lat,lng&to=lat,lng  →  { distanceText, durationText, points } (driving, live traffic) */
exports.route = asyncHandler(async (req, res) => {
  const parse = (v) => String(v || '').split(',').map(Number);
  const [fLat, fLng] = parse(req.query.from);
  const [tLat, tLng] = parse(req.query.to);
  if (![fLat, fLng, tLat, tLng].every(Number.isFinite)) throw new ApiError(400, 'from and to are required as lat,lng');
  const data = await google('https://routes.googleapis.com/directions/v2:computeRoutes', {
    fieldMask: 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    body: {
      origin: { location: { latLng: { latitude: fLat, longitude: fLng } } },
      destination: { location: { latLng: { latitude: tLat, longitude: tLng } } },
      travelMode: 'TWO_WHEELER',
      routingPreference: 'TRAFFIC_AWARE',
      regionCode: 'IN',
    },
  });
  const r = data.routes?.[0];
  if (!r) throw new ApiError(404, 'No road route found');
  const km = (r.distanceMeters || 0) / 1000;
  res.json({
    distanceText: km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`,
    durationText: durationText(parseInt(r.duration, 10) || 0),
    points: decodePolyline(r.polyline?.encodedPolyline),
  });
});

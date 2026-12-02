// Place search (OpenStreetMap Nominatim), distances and external map links.

const NOMINATIM = 'https://nominatim.openstreetmap.org/search';

/**
 * Search places by free text. `near` ([[s, w], [n, e]]) biases results toward
 * the trip's existing stops without excluding other results.
 */
export async function searchPlaces(query, { near, signal } = {}) {
  const params = new URLSearchParams({
    format: 'jsonv2',
    q: query,
    limit: '6',
    addressdetails: '1',
    namedetails: '1',
    'accept-language': navigator.language || 'en',
  });
  if (near) {
    const [[s, w], [n, e]] = near;
    params.set('viewbox', `${w},${n},${e},${s}`);
  }
  const res = await fetch(`${NOMINATIM}?${params}`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  return data.map((d) => {
    const nd = d.namedetails || {};
    return {
      name: d.name || nd.name || String(d.display_name || '').split(',')[0],
      localName: nd['name:ko'] || nd.name || '',
      address: d.display_name || '',
      lat: Number(d.lat),
      lng: Number(d.lon),
      countryCode: String(d.address?.country_code || '').toLowerCase(),
    };
  });
}

export const hasCoords = (loc) => !!loc && Number.isFinite(loc.lat) && Number.isFinite(loc.lng);

const HANGUL = /[가-힣]/;

/** Whether a location is in South Korea (decides if a Naver Map link is shown). */
export function inKorea(loc) {
  if (!loc) return false;
  if (loc.countryCode) return loc.countryCode === 'kr';
  if (hasCoords(loc)) {
    // Rough South Korea bounding box (Jeju to the DMZ, Yellow Sea to Ulleungdo/Dokdo).
    return loc.lat >= 33 && loc.lat <= 38.62 && loc.lng >= 124.5 && loc.lng <= 131.95;
  }
  return HANGUL.test(`${loc.name || ''} ${loc.localName || ''}`);
}

const placeText = (loc) => loc.name || loc.address || '';

// Search by name and address so Google opens the real place (with photos, hours and
// reviews) even if the saved pin is slightly off. Coordinates are only a fallback.
export function googleMapsUrl(loc) {
  const name = loc.name || '';
  const addr = loc.address || '';
  const text = addr.toLowerCase().startsWith(name.toLowerCase()) ? addr : [name, addr].filter(Boolean).join(', ');
  const query = text || (hasCoords(loc) ? `${loc.lat},${loc.lng}` : '');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function naverMapUrl(loc) {
  const q = encodeURIComponent(loc.localName || loc.name || loc.address || '');
  const center = hasCoords(loc) ? `?c=${loc.lng},${loc.lat},16,0,0,0,dh` : '';
  if (q) return `https://map.naver.com/p/search/${q}${center}`;
  return `https://map.naver.com/p${center}`;
}

export function directionsUrl(from, to, km) {
  const mode = km != null && km < 1.2 ? 'walking' : 'transit';
  const p = (l) => (hasCoords(l) ? `${l.lat},${l.lng}` : placeText(l));
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(p(from))}&destination=${encodeURIComponent(p(to))}&travelmode=${mode}`;
}

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const R = 6371;
  const rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function fmtDistance(km) {
  if (km < 1) return `${Math.round(km * 1000 / 10) * 10} m`;
  return `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
}

/** Icon guess for a leg between two stops, by straight-line distance. */
export const legIcon = (km) => (km < 1.2 ? '🚶' : km < 40 ? '🚇' : km < 250 ? '🚆' : '✈️');

/** Padded bounds around a list of located points, or null. */
export function boundsOf(points, pad = 0.5) {
  const pts = points.filter(hasCoords);
  if (!pts.length) return null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  return [
    [Math.min(...lats) - pad, Math.min(...lngs) - pad],
    [Math.max(...lats) + pad, Math.max(...lngs) + pad],
  ];
}

// Leaflet map wrapper. Leaflet is vendored in /vendor and exposed as window.L.

let map = null;
let markers = new Map();
let meMarker = null;

/**
 * @param {HTMLElement} el
 * @param {{points: Array<{id,lat,lng,label,color,popup}>, routes: Array<{color, coords}>}} data
 */
export function mountMap(el, { points, routes }) {
  unmountMap();
  const L = window.L;
  if (!L) {
    el.innerHTML = '<div class="map-fallback">The map could not load. Check your connection and reopen this tab.</div>';
    return;
  }
  map = L.map(el, { zoomControl: true, tap: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);

  for (const r of routes) {
    if (r.coords.length > 1) {
      L.polyline(r.coords, { color: r.color, weight: 3, opacity: 0.75, dashArray: '6 8' }).addTo(map);
    }
  }

  const bounds = [];
  for (const p of points) {
    const icon = L.divIcon({
      className: 'pin',
      html: `<span style="--c:${p.color}">${p.label}</span>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -14],
    });
    const m = L.marker([p.lat, p.lng], { icon, title: p.title || '' }).addTo(map).bindPopup(p.popup, { maxWidth: 260, autoPanPaddingTopLeft: [16, 80], autoPanPaddingBottomRight: [16, 16] });
    markers.set(p.id, m);
    bounds.push([p.lat, p.lng]);
  }

  if (bounds.length === 1) map.setView(bounds[0], 15);
  else if (bounds.length) map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
  else map.setView([30, 10], 2);

  const Locate = L.Control.extend({
    onAdd() {
      const b = L.DomUtil.create('button', 'map-locate');
      b.type = 'button';
      b.title = 'Show my location';
      b.setAttribute('aria-label', 'Show my location');
      b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      L.DomEvent.on(b, 'click', locate);
      return b;
    },
  });
  new Locate({ position: 'topright' }).addTo(map);

  // The container may have just been laid out; make Leaflet re-measure it.
  requestAnimationFrame(() => map && map.invalidateSize());
}

function locate() {
  if (!map || !navigator.geolocation) return;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (!map) return;
      const ll = [pos.coords.latitude, pos.coords.longitude];
      if (meMarker) meMarker.remove();
      meMarker = window.L.circleMarker(ll, { radius: 8, color: '#fff', weight: 3, fillColor: '#2563eb', fillOpacity: 1 })
        .addTo(map)
        .bindPopup('You are here');
      map.setView(ll, Math.max(map.getZoom(), 14));
    },
    () => alert('Could not get your location. Check location permissions for this site.'),
    { enableHighAccuracy: true, timeout: 10000 },
  );
}

export function focusMarker(id) {
  const m = markers.get(id);
  if (!map || !m) return;
  map.setView(m.getLatLng(), Math.max(map.getZoom(), 15));
  m.openPopup();
}

export function unmountMap() {
  if (map) map.remove();
  map = null;
  meMarker = null;
  markers = new Map();
}

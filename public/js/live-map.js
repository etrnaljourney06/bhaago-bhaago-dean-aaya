import { getSpotter, zoneLabel } from './data.js';
import { renderAvatarSvg, renderDeanSvg } from './avatars.js';

let mapInstance = null;
let zoneLayersGroup = null;
let markerLayersGroup = null;
let userDotMarker = null;
let currentTileLayer = null;
let currentLabelsLayer = null;
let currentStyle = 'satellite'; // Default to real Satellite Mode!
let lastCenterKey = '';

function addBaseTiles(map, style) {
  if (currentTileLayer) {
    map.removeLayer(currentTileLayer);
    currentTileLayer = null;
  }
  if (currentLabelsLayer) {
    map.removeLayer(currentLabelsLayer);
    currentLabelsLayer = null;
  }
  if (style === 'satellite') {
    currentTileLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 20, attribution: '© Esri Satellite' }
    ).addTo(map);
    currentLabelsLayer = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 20, opacity: 0.9 }
    ).addTo(map);
  } else {
    currentTileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '© OpenStreetMap'
    }).addTo(map);
  }
}

export function isLeafletReady() {
  return typeof window !== 'undefined' && typeof window.L !== 'undefined';
}

let centeredOnUserOnce = false;

export function destroyLiveMap() {
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
    zoneLayersGroup = null;
    markerLayersGroup = null;
    userDotMarker = null;
    currentTileLayer = null;
    currentLabelsLayer = null;
    lastCenterKey = '';
    centeredOnUserOnce = false;
  }
}

export function toggleRealMapStyle() {
  currentStyle = currentStyle === 'satellite' ? 'street' : 'satellite';
  if (mapInstance && isLeafletReady()) {
    addBaseTiles(mapInstance, currentStyle);
  }
  return currentStyle;
}

export function getRealMapStyle() {
  return currentStyle;
}

function computeCampusBounds(group) {
  const zones = (group?.zones || []).filter((z) => Number.isFinite(z.lat) && Number.isFinite(z.lng));
  if (!zones.length) {
    const c = group?.campusCenter || { lat: 23.318502, lng: 77.413466 };
    return L.latLngBounds([c.lat - 0.0022, c.lng - 0.0026], [c.lat + 0.0022, c.lng + 0.0026]);
  }
  let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
  for (const z of zones) {
    if (z.lat < minLat) minLat = z.lat;
    if (z.lat > maxLat) maxLat = z.lat;
    if (z.lng < minLng) minLng = z.lng;
    if (z.lng > maxLng) maxLng = z.lng;
  }
  // Tight cozy padding (~100m) strictly around the college campus boundary!
  const padLat = 0.00095;
  const padLng = 0.00115;
  return L.latLngBounds([minLat - padLat, minLng - padLng], [maxLat + padLat, maxLng + padLng]);
}

function lockMapToCampus(map, group) {
  const bounds = computeCampusBounds(group);
  map.setMaxBounds(bounds);
  map.options.maxBoundsViscosity = 1.0;
  map.setMinZoom(17);
  map.setMaxZoom(20);
  map.fitBounds(bounds, { padding: [10, 10], maxZoom: 18, animate: false });
}

export function panToCoords(lat, lng, zoom = 18) {
  if (mapInstance && Number.isFinite(lat) && Number.isFinite(lng)) {
    mapInstance.panTo([lat, lng], { animate: true });
    if (zoom) mapInstance.setZoom(Math.max(17, Math.min(20, zoom)), { animate: true });
  }
}

export function fitAllZones(group) {
  if (!mapInstance || !isLeafletReady() || !group) return;
  const bounds = computeCampusBounds(group);
  mapInstance.setMaxBounds(bounds);
  mapInstance.fitBounds(bounds, { padding: [10, 10], maxZoom: 18, animate: true });
}

function approxKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function invalidateLiveMap() {
  if (mapInstance) {
    setTimeout(() => mapInstance?.invalidateSize(), 120);
  }
}

export function renderLiveLeafletMap(container, state) {
  if (!isLeafletReady()) return false;
  const { group, currentMemberId, userGps, lang, onZoneClick } = state;
  if (!group) return false;

  const center = group.campusCenter || { lat: 28.6139, lng: 77.2090 };
  const centerKey = `${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;

  // Create map host once so panning/zooming stays silky-smooth!
  let host = container.querySelector('#real-leaflet-host');
  if (!host || !mapInstance) {
    container.innerHTML = `<div id="real-leaflet-host" class="real-leaflet-host"></div>`;
    host = container.querySelector('#real-leaflet-host');
    mapInstance = L.map(host, {
      center: [center.lat, center.lng],
      zoom: 17,
      minZoom: 17,
      maxZoom: 20,
      maxBounds: computeCampusBounds(group),
      maxBoundsViscosity: 1.0,
      bounceAtZoomLimits: false,
      zoomControl: false,
      attributionControl: false
    });
    addBaseTiles(mapInstance, currentStyle);
    zoneLayersGroup = L.layerGroup().addTo(mapInstance);
    markerLayersGroup = L.layerGroup().addTo(mapInstance);
    lastCenterKey = centerKey;
    lockMapToCampus(mapInstance, group);
    // Ensure tiles & tight campus bounds render cleanly on mobile after splash fades!
    [120, 420, 950].forEach((ms) => setTimeout(() => {
      mapInstance?.invalidateSize();
      if (ms === 420) lockMapToCampus(mapInstance, group);
    }, ms));
  } else if (center.calibrated && lastCenterKey !== centerKey) {
    lastCenterKey = centerKey;
    lockMapToCampus(mapInstance, group);
  }

  zoneLayersGroup.clearLayers();
  markerLayersGroup.clearLayers();

  const activeAlerts = (group.alerts || []).filter((a) => a.status === 'active');
  const alertByZone = new Map();
  activeAlerts.forEach((a) => {
    if (!alertByZone.has(a.zoneId)) alertByZone.set(a.zoneId, a);
  });

  // Sort real members for #1 / #2 radar pin badges
  const ranked = [...(group.members || [])].sort(
    (a, b) => (b.alertsSent || 0) - (a.alertsSent || 0) || (b.points || 0) - (a.points || 0)
  );
  const rankMap = new Map();
  ranked.forEach((m, i) => rankMap.set(m.id, i + 1));

  // Subtle campus boundary outline rectangle around the locked college area!
  const cBounds = computeCampusBounds(group);
  L.rectangle(cBounds, {
    color: '#22C55E',
    weight: 3,
    dashArray: '8,8',
    fill: false,
    interactive: false
  }).addTo(zoneLayersGroup);

  // Draw real GPS Zone Geofence Circles
  (group.zones || []).forEach((zone) => {
    if (!Number.isFinite(zone.lat) || !Number.isFinite(zone.lng)) return;
    const alert = alertByZone.get(zone.id);
    const sp = alert ? getSpotter(alert.spotterType) : null;
    const color = alert ? sp.color : (zone.color || '#22C55E');

    const circle = L.circle([zone.lat, zone.lng], {
      radius: zone.radius || 55,
      color: alert ? '#D90429' : '#162044',
      weight: alert ? 4 : 2.5,
      dashArray: alert ? null : '6,6',
      fillColor: color,
      fillOpacity: alert ? 0.36 : 0.24
    }).addTo(zoneLayersGroup);

    circle.on('click', () => onZoneClick?.(zone.id));

    // Floating crisp zone label pill
    const labelHtml = `<div class="lf-zone-pill ${alert ? 'is-danger' : ''}">
      <span>${zone.emoji || '📍'}</span> ${zoneLabel(zone, lang)}
    </div>`;
    const labelMarker = L.marker([zone.lat, zone.lng], {
      icon: L.divIcon({
        className: 'lf-div-icon',
        html: labelHtml,
        iconSize: [140, 28],
        iconAnchor: [70, alert ? -18 : -10]
      })
    }).addTo(zoneLayersGroup);
    labelMarker.on('click', () => onZoneClick?.(zone.id));

    // Active Dean/HOD/Principal/Proctor marker with pulsing crimson radar cone!
    if (alert) {
      const deanHtml = `<div class="lf-dean-pin">
        <div class="lf-dean-ring"></div>
        <div class="lf-dean-badge">${renderDeanSvg(44, alert.spotterType)}</div>
        <div class="lf-dean-tag">${sp.label.toUpperCase()}!</div>
      </div>`;
      const dm = L.marker([zone.lat, zone.lng], {
        zIndexOffset: 900,
        icon: L.divIcon({
          className: 'lf-div-icon',
          html: deanHtml,
          iconSize: [60, 70],
          iconAnchor: [30, 35]
        })
      }).addTo(markerLayersGroup);
      dm.on('click', () => onZoneClick?.(zone.id));
    }
  });

  // Draw directional dashed path arrows for active alerts
  activeAlerts.forEach((al) => {
    if (!al.headingToZoneId) return;
    const fromZ = (group.zones || []).find((z) => z.id === al.zoneId);
    const toZ = (group.zones || []).find((z) => z.id === al.headingToZoneId);
    if (!fromZ || !toZ) return;
    L.polyline(
      [[fromZ.lat, fromZ.lng], [toZ.lat, toZ.lng]],
      { color: '#D90429', weight: 4.5, dashArray: '10,10', opacity: 0.9 }
    ).addTo(markerLayersGroup);
  });

  // Draw REAL connected student pins with concentric Manhunt blue radar rings!
  const zoneCounts = new Map();
  (group.members || []).forEach((m) => {
    const z = (group.zones || []).find((x) => x.id === m.zoneId);
    const hasRealGps = m.gps && Number.isFinite(m.gps.lat) && Number.isFinite(m.gps.lng);
    let lat = hasRealGps ? m.gps.lat : z?.lat ?? center.lat;
    let lng = hasRealGps ? m.gps.lng : z?.lng ?? center.lng;

    // Slight radial offset when multiple students stand in the exact same zone center
    if (!hasRealGps) {
      const k = m.zoneId || 'z';
      const n = zoneCounts.get(k) || 0;
      zoneCounts.set(k, n + 1);
      if (n > 0) {
        const ang = (n * 1.9);
        lat += Math.sin(ang) * 0.00011;
        lng += Math.cos(ang) * 0.00013;
      }
    }

    const isMe = m.id === currentMemberId;
    const rank = rankMap.get(m.id) || '';
    const pinHtml = `<div class="lf-student-pin ${isMe ? 'is-me' : ''}">
      <div class="lf-radar-ring r1"></div>
      <div class="lf-radar-ring r2"></div>
      <div class="lf-avatar-circle">${renderAvatarSvg(m.avatar || 'chai', 34)}</div>
      ${rank === 1 && (m.alertsSent || 0) > 0 ? `<span class="lf-crown">👑</span>` : ''}
      <span class="lf-name-tag">${isMe ? 'YOU' : m.name.slice(0, 8)}</span>
    </div>`;

    const mk = L.marker([lat, lng], {
      zIndexOffset: isMe ? 700 : 400,
      icon: L.divIcon({
        className: 'lf-div-icon',
        html: pinHtml,
        iconSize: [52, 62],
        iconAnchor: [26, 28]
      })
    }).addTo(markerLayersGroup);
    mk.on('click', () => z && onZoneClick?.(z.id));
  });

  // Live user GPS blue pulse dot
  if (userGps && Number.isFinite(userGps.lat) && Number.isFinite(userGps.lng)) {
    if (userDotMarker) mapInstance.removeLayer(userDotMarker);
    userDotMarker = L.circleMarker([userGps.lat, userGps.lng], {
      radius: 8,
      color: '#FFFFFF',
      weight: 3,
      fillColor: '#0EA5E9',
      fillOpacity: 1
    }).addTo(markerLayersGroup);
  }

  return true;
}

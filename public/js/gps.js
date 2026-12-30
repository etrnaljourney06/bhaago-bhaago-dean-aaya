import { getSpotter, zoneLabel } from './data.js';

export function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function detectClosestZone(lat, lng, zones = []) {
  if (!zones.length) return null;
  let best = null;
  let minDist = Infinity;
  for (const z of zones) {
    if (!Number.isFinite(z.lat) || !Number.isFinite(z.lng)) continue;
    const d = distanceMeters(lat, lng, z.lat, z.lng);
    if (d < minDist) {
      minDist = d;
      best = z;
    }
  }
  if (!best) return null;
  return {
    zone: best,
    distance: Math.round(minDist),
    insideRadius: minDist <= (best.radius || 55)
  };
}

export function getCurrentGpsOnce() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      return reject(new Error('GPS not supported on this device/browser'));
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy)
        }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    );
  });
}

// Render a cute 2D GPS coordinate radar canvas (works 100% offline AND with real lat/lng!)
export function renderGpsRadarMap(container, state) {
  const { group, userGps, selectedZoneId, lang, onZoneClick } = state;
  if (!group) return;

  const center = group.campusCenter || { lat: 28.6139, lng: 77.2090 };
  const zones = group.zones || [];
  const activeAlerts = (group.alerts || []).filter((a) => a.status === 'active');
  const alertMap = new Map();
  activeAlerts.forEach((a) => {
    if (!alertMap.has(a.zoneId)) alertMap.set(a.zoneId, a);
  });

  // Compute projection bounds in meters relative to campusCenter
  const mPerDegLat = 111320;
  const mPerDegLng = 111320 * Math.cos((center.lat * Math.PI) / 180);

  const projected = zones.map((z) => {
    const dx = ((z.lng ?? center.lng) - center.lng) * mPerDegLng;
    const dy = ((z.lat ?? center.lat) - center.lat) * mPerDegLat;
    return { zone: z, dx, dy };
  });

  const maxSpan = Math.max(
    180,
    ...projected.map((p) => Math.max(Math.abs(p.dx), Math.abs(p.dy)) + (p.zone.radius || 55) + 25)
  );
  const scale = 230 / maxSpan; // fit inside 800x580 canvas
  const cx = 400;
  const cy = 290;

  const toScreen = (lat, lng) => ({
    x: cx + (lng - center.lng) * mPerDegLng * scale,
    y: cy - (lat - center.lat) * mPerDegLat * scale
  });

  const userPt = userGps ? toScreen(userGps.lat, userGps.lng) : null;
  const closest = userGps ? detectClosestZone(userGps.lat, userGps.lng, zones) : null;

  const rings = [60, 120, 180, 240]
    .map((m) => {
      const r = Math.min(270, m * scale);
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#231F3B" stroke-width="1.5" opacity="0.18" stroke-dasharray="6 6"/>
        <text x="${cx + 6}" y="${cy - r + 13}" font-family="Fredoka, Arial" font-size="10" fill="#52606D" font-weight="600">${m}m</text>`;
    })
    .join('');

  const zoneCircles = projected
    .map(({ zone, dx, dy }) => {
      const sx = cx + dx * scale;
      const sy = cy - dy * scale;
      const rPx = Math.max(22, Math.min(72, (zone.radius || 55) * scale));
      const alert = alertMap.get(zone.id);
      const sp = alert ? getSpotter(alert.spotterType) : null;
      const isSelected = selectedZoneId === zone.id;
      const distText = userGps
        ? `${Math.round(distanceMeters(userGps.lat, userGps.lng, zone.lat, zone.lng))}m`
        : `${zone.radius || 55}m r`;
      return `<g class="gps-zone-node" data-zone-id="${zone.id}" role="button" tabindex="0">
        <circle cx="${sx}" cy="${sy}" r="${rPx}"
          fill="${alert ? sp.color : zone.color}" fill-opacity="${alert ? '0.35' : '0.38'}"
          stroke="${alert ? sp.color : isSelected ? '#231F3B' : '#231F3B'}"
          stroke-width="${alert ? 4 : isSelected ? 3.5 : 2.2}"
          ${alert ? 'class="zone-radar-pulse"' : ''}/>
        <circle cx="${sx}" cy="${sy}" r="14" fill="${alert ? sp.color : '#FFF9EF'}" stroke="#231F3B" stroke-width="2.2"/>
        <text x="${sx}" y="${sy + 5}" text-anchor="middle" font-size="14">${alert ? sp.emoji : zone.emoji}</text>
        <rect x="${sx - 56}" y="${sy + 18}" width="112" height="22" rx="11" fill="#FFF9EF" stroke="#231F3B" stroke-width="1.8"/>
        <text x="${sx}" y="${sy + 33}" text-anchor="middle" font-family="Fredoka, 'Noto Sans Devanagari', Arial" font-size="10.5" font-weight="700" fill="#231F3B">
          ${zoneLabel(zone, lang).slice(0, 14)} · ${distText}
        </text>
      </g>`;
    })
    .join('');

  container.innerHTML = `<svg class="campus-svg" viewBox="0 0 800 580" xmlns="http://www.w3.org/2000/svg">
    <rect x="0" y="0" width="800" height="580" rx="28" fill="#E8F4FF"/>
    <!-- Subtle grid -->
    <g stroke="#B8D4F0" stroke-width="1">
      ${[100,200,300,400,500,600,700].map((x) => `<line x1="${x}" y1="0" x2="${x}" y2="580"/>`).join('')}
      ${[100,200,300,400,500].map((y) => `<line x1="0" y1="${y}" x2="800" y2="${y}"/>`).join('')}
    </g>
    <!-- Radar Sweep Circle -->
    <circle cx="${cx}" cy="${cy}" r="245" fill="#D5EBFF" opacity="0.55" stroke="#231F3B" stroke-width="2.5"/>
    <!-- Crosshair -->
    <line x1="${cx - 245}" y1="${cy}" x2="${cx + 245}" y2="${cy}" stroke="#231F3B" stroke-width="1" opacity="0.2"/>
    <line x1="${cx}" y1="${cy - 245}" x2="${cx}" y2="${cy + 245}" stroke="#231F3B" stroke-width="1" opacity="0.2"/>
    <!-- Animated Sweep Cone -->
    <g class="radar-sweep-arm" style="transform-origin: ${cx}px ${cy}px">
      <path d="M ${cx} ${cy} L ${cx} ${cy - 245} A 245 245 0 0 1 ${cx + 150} ${cy - 194} Z" fill="#20C97B" opacity="0.14"/>
    </g>
    ${rings}
    ${zoneCircles}
    <!-- User GPS Blip -->
    ${userPt && userPt.x > 20 && userPt.x < 780 && userPt.y > 20 && userPt.y < 560 ? `
      <g transform="translate(${userPt.x}, ${userPt.y})">
        <circle cx="0" cy="0" r="18" fill="#0EA5E9" opacity="0.25" class="radar-ring"/>
        <circle cx="0" cy="0" r="8" fill="#0EA5E9" stroke="#FFF" stroke-width="3"/>
      </g>` : ''}
    <!-- Top Info Pill -->
    <g transform="translate(24, 24)">
      <rect x="0" y="0" width="330" height="36" rx="18" fill="#FFF9EF" stroke="#231F3B" stroke-width="2.4"/>
      <text x="16" y="22.5" font-family="Fredoka, Arial" font-size="12" font-weight="700" fill="#231F3B">
        📡 ${center.lat.toFixed(4)}, ${center.lng.toFixed(4)} ${center.calibrated ? '· Calibrated ✅' : '· Demo Coords'}
      </text>
    </g>
    <!-- Bottom GPS status badge -->
    <g transform="translate(24, 520)">
      <rect x="0" y="0" width="340" height="36" rx="18" fill="#FFF9EF" stroke="#231F3B" stroke-width="2.4"/>
      <text x="16" y="22.5" font-family="Fredoka, 'Noto Sans Devanagari', Arial" font-size="12" font-weight="700" fill="#231F3B">
        ${closest
          ? `📍 Nearest: ${zoneLabel(closest.zone, lang)} (${closest.distance}m${closest.insideRadius ? ' · INSIDE' : ''})`
          : '📍 Enable Auto GPS Zone to detect your live distance'}
      </text>
    </g>
    <g transform="translate(558, 520)">
      <rect x="0" y="0" width="218" height="36" rx="18" fill="#FFE07D" stroke="#231F3B" stroke-width="2.4"/>
      <text x="109" y="22.5" text-anchor="middle" font-family="Fredoka, Arial" font-size="11.5" font-weight="700" fill="#231F3B">
        Tap zone to inspect / edit GPS
      </text>
    </g>
  </svg>`;

  container.querySelectorAll('.gps-zone-node').forEach((el) => {
    const zoneId = el.getAttribute('data-zone-id');
    el.addEventListener('click', () => onZoneClick?.(zoneId));
  });
}

let authToken = localStorage.getItem('bbda_admin_token') || '';
let activeGroup = null;
let adminMap = null;
let adminTile = null;
let adminLabels = null;
let adminMapStyle = 'satellite'; // Default to real Satellite Mode!
let adminOverlay = null;
let dropMode = false;
let liveWatchId = null;
let liveUserMarker = null;
let liveUserAccCircle = null;
let latestLiveCoords = null;

function headers() {
  const h = { 'Content-Type': 'application/json' };
  if (authToken) h.Authorization = `Bearer ${authToken}`;
  return h;
}

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window.__t);
  window.__t = setTimeout(() => el.classList.add('hidden'), 3200);
}

function esc(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
}

async function api(url, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { ...headers(), ...(opts.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function applyAdminBaseTiles(map, style) {
  if (adminTile) {
    map.removeLayer(adminTile);
    adminTile = null;
  }
  if (adminLabels) {
    map.removeLayer(adminLabels);
    adminLabels = null;
  }
  if (style === 'satellite') {
    adminTile = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 20, attribution: '© Esri Satellite' }
    ).addTo(map);
    adminLabels = L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
      { maxZoom: 20, opacity: 0.9 }
    ).addTo(map);
  } else {
    adminTile = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 20,
      attribution: '© OpenStreetMap'
    }).addTo(map);
  }
}

function ensureAdminMap() {
  if (!window.L || !activeGroup) return;
  const c = activeGroup.campusCenter || { lat: 28.6139, lng: 77.2090 };
  if (!adminMap) {
    adminMap = L.map('admin-map', { center: [c.lat, c.lng], zoom: c.calibrated ? 18 : 16 });
    applyAdminBaseTiles(adminMap, adminMapStyle);
    adminOverlay = L.layerGroup().addTo(adminMap);

    adminMap.on('click', (e) => {
      if (!dropMode) return;
      collectZonesFromDom();
      const n = activeGroup.zones.length + 1;
      const palette = ['#7EE2A0', '#7CC6FE', '#FFE07D', '#FF9E9E', '#C7B8FF', '#FFC08A', '#FFADCB', '#9AE8D8'];
      activeGroup.zones.push({
        id: `zone-${Date.now().toString(36).slice(-5)}`,
        name: `Zone ${n}`,
        nameHi: `ज़ोन ${n}`,
        emoji: '📍',
        color: palette[n % palette.length],
        risk: 'low',
        lat: Number(e.latlng.lat.toFixed(6)),
        lng: Number(e.latlng.lng.toFixed(6)),
        radius: 55
      });
      activeGroup.campusCenter.calibrated = true;
      toggleDropMode(false);
      renderZones();
      renderAdminMapZones();
      toast('Zone dropped! Rename it below & hit Save All Changes!');
    });
  } else {
    adminMap.setView([c.lat, c.lng], Math.max(adminMap.getZoom(), c.calibrated ? 18 : 16));
  }
  setTimeout(() => adminMap?.invalidateSize(), 150);
  renderAdminMapZones();
}

function renderAdminMapZones() {
  if (!adminMap || !adminOverlay || !activeGroup) return;
  adminOverlay.clearLayers();

  (activeGroup.zones || []).forEach((z, idx) => {
    if (!Number.isFinite(z.lat) || !Number.isFinite(z.lng)) return;

    const circle = L.circle([z.lat, z.lng], {
      radius: z.radius || 55,
      color: '#162044',
      weight: 2.5,
      fillColor: z.color || '#7EE2A0',
      fillOpacity: 0.34
    }).addTo(adminOverlay);

    const marker = L.marker([z.lat, z.lng], {
      draggable: true,
      icon: L.divIcon({
        className: 'adm-pin-icon',
        html: `<div class="adm-pin-bubble">${esc(z.emoji)} ${esc(z.name)}</div>`,
        iconAnchor: [45, 16]
      })
    }).addTo(adminOverlay);

    marker.on('drag', (e) => {
      circle.setLatLng(e.latlng);
    });

    marker.on('dragend', (e) => {
      const pos = e.target.getLatLng();
      activeGroup.zones[idx].lat = Number(pos.lat.toFixed(6));
      activeGroup.zones[idx].lng = Number(pos.lng.toFixed(6));
      activeGroup.campusCenter.calibrated = true;
      const box = document.querySelector(`.zone-box[data-idx="${idx}"]`);
      if (box) {
        box.querySelector('.zb-lat').value = activeGroup.zones[idx].lat;
        box.querySelector('.zb-lng').value = activeGroup.zones[idx].lng;
      }
      toast(`Moved "${z.name}" — click Save All Changes!`);
    });
  });
}

function toggleDropMode(force) {
  dropMode = typeof force === 'boolean' ? force : !dropMode;
  const btn = document.getElementById('btn-drop-mode');
  btn.classList.toggle('active-drop', dropMode);
  btn.textContent = dropMode ? '🎯 Click Map Now!' : '📍 Tap Map to Add Zone';
  const mapEl = document.getElementById('admin-map');
  if (mapEl) mapEl.style.cursor = dropMode ? 'crosshair' : '';
}

async function checkSession() {
  try {
    const res = await api('/api/admin/session');
    if (res.authenticated) {
      showDash();
      return;
    }
  } catch {}
  showLogin();
}

function showLogin() {
  document.getElementById('login-view').classList.remove('hidden');
  document.getElementById('dash-view').classList.add('hidden');
}

async function showDash() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('dash-view').classList.remove('hidden');
  await refreshOverview();
}

async function refreshOverview() {
  try {
    const data = await api('/api/admin/overview');
    const code = data.primaryGroupCode;
    activeGroup = data.groups.find((g) => g.code === code) || data.groups[0];
    if (!activeGroup) return;

    document.getElementById('st-live').textContent = `${data.totalLiveClients} online`;
    document.getElementById('st-members').textContent = `${activeGroup.members.length} / ${activeGroup.maxMembers || 500}`;
    document.getElementById('st-alerts').textContent = activeGroup.activeAlertsCount || 0;
    document.getElementById('st-health').textContent = `${data.memoryMb}MB RAM`;

    const invite = `${location.origin}/?group=${encodeURIComponent(activeGroup.code)}`;
    document.getElementById('admin-invite-url').value = invite;
    document.getElementById('open-student-link').href = invite;

    document.getElementById('cfg-college').value = activeGroup.collegeName || '';
    document.getElementById('cfg-name').value = activeGroup.name || '';
    document.getElementById('cfg-ttl').value = activeGroup.alertTtlMinutes || 3;
    document.getElementById('cfg-max').value = activeGroup.maxMembers || 500;
    document.getElementById('announce-input').value = activeGroup.announcement?.text || '';

    const c = activeGroup.campusCenter;
    document.getElementById('cfg-gps-status').textContent = c?.calibrated
      ? `✅ Calibrated College GPS: ${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`
      : `⚠️ Search your college or tap "Lock My College GPS Here" to center the real map on your campus!`;

    renderZones();
    renderMembers();
    renderFeedbacks();
    checkBackupBanner();
    ensureAdminMap();
  } catch (err) {
    if (err.message.includes('login')) showLogin();
    else toast('Error: ' + err.message);
  }
}

function renderZones() {
  const wrap = document.getElementById('zones-list');
  wrap.innerHTML = (activeGroup.zones || [])
    .map(
      (z, idx) => `<div class="zone-box" data-idx="${idx}" data-id="${esc(z.id)}">
        <div class="zb-top">
          <input class="zb-emoji" value="${esc(z.emoji)}" maxlength="4" title="Emoji" />
          <input class="zb-name" value="${esc(z.name)}" placeholder="English Name" />
          <button type="button" class="zb-del" data-del="${idx}" title="Delete Zone">🗑️</button>
        </div>
        <input class="zb-name-hi" value="${esc(z.nameHi || '')}" placeholder="Hindi Name" />
        <div class="zb-row">
          <select class="zb-risk">
            <option value="low" ${z.risk === 'low' ? 'selected' : ''}>Low Risk</option>
            <option value="medium" ${z.risk === 'medium' ? 'selected' : ''}>Medium Risk</option>
            <option value="high" ${z.risk === 'high' ? 'selected' : ''}>High Risk</option>
          </select>
          <input type="color" class="zb-color" value="${esc(z.color || '#7EE2A0')}" title="Color" />
        </div>
        <div class="zb-row">
          <input type="number" step="0.00001" class="zb-lat" value="${z.lat ?? ''}" placeholder="Lat" />
          <input type="number" step="0.00001" class="zb-lng" value="${z.lng ?? ''}" placeholder="Lng" />
        </div>
        <label class="field">
          <span>Radius: <b class="rad-val">${z.radius || 55}m</b></span>
          <input type="range" min="15" max="300" class="zb-radius" value="${z.radius || 55}" />
        </label>
      </div>`
    )
    .join('');

  wrap.querySelectorAll('.zone-box').forEach((box) => {
    const idx = Number(box.dataset.idx);
    box.querySelector('.zb-radius').addEventListener('input', (e) => {
      const r = Number(e.target.value) || 55;
      box.querySelector('.rad-val').textContent = `${r}m`;
      activeGroup.zones[idx].radius = r;
      renderAdminMapZones();
    });
    box.querySelector('.zb-name').addEventListener('input', (e) => {
      activeGroup.zones[idx].name = e.target.value;
      renderAdminMapZones();
    });
    box.querySelector('.zb-emoji').addEventListener('input', (e) => {
      activeGroup.zones[idx].emoji = e.target.value;
      renderAdminMapZones();
    });
    box.querySelector('.zb-color').addEventListener('input', (e) => {
      activeGroup.zones[idx].color = e.target.value;
      renderAdminMapZones();
    });
  });

  wrap.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', () => {
      if (activeGroup.zones.length <= 1) {
        toast('Minimum 1 zone required!');
        return;
      }
      collectZonesFromDom();
      activeGroup.zones.splice(Number(b.dataset.del), 1);
      renderZones();
      renderAdminMapZones();
    });
  });
}

const BACKUP_KEY = 'bbda_admin_zones_backup_v1';

function saveLocalBackup() {
  if (!activeGroup) return;
  try {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({
      collegeName: activeGroup.collegeName,
      name: activeGroup.name,
      alertTtlMinutes: activeGroup.alertTtlMinutes,
      maxMembers: activeGroup.maxMembers,
      campusCenter: activeGroup.campusCenter,
      zones: activeGroup.zones,
      savedAt: Date.now()
    }));
    checkBackupBanner();
  } catch {}
}

function getLocalBackup() {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function checkBackupBanner() {
  const btn = document.getElementById('btn-restore-backup');
  if (!btn) return;
  const b = getLocalBackup();
  if (b && Array.isArray(b.zones) && b.zones.length > 0) {
    btn.classList.remove('hidden');
  } else {
    btn.classList.add('hidden');
  }
}

async function renderFeedbacks() {
  const wrap = document.getElementById('feedback-list');
  if (!wrap || !activeGroup) return;
  try {
    const res = await api(`/api/admin/groups/${activeGroup.code}/feedback`);
    const items = res.feedbacks || [];
    if (!items.length) {
      wrap.innerHTML = `<div class="muted small">Abhi koi student feedback nahi aaya hai.</div>`;
      return;
    }
    wrap.innerHTML = items
      .map(
        (f) => `<div class="mem-row" style="flex-direction:column;align-items:stretch">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <strong>${esc(f.senderName)} · ${'⭐'.repeat(f.rating || 5)}</strong>
            <span class="mem-meta">${esc(f.category)}</span>
          </div>
          <div style="font-size:0.86rem;font-weight:700;margin:4px 0">${esc(f.text)}</div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="mem-meta">${new Date(f.timestamp).toLocaleString()}</span>
            <button class="btn btn-ghost" style="padding:4px 8px;font-size:0.74rem" data-del-fb="${esc(f.id)}">✓ Done</button>
          </div>
        </div>`
      )
      .join('');
    wrap.querySelectorAll('[data-del-fb]').forEach((b) => {
      b.addEventListener('click', async () => {
        await api(`/api/admin/groups/${activeGroup.code}/feedback/${encodeURIComponent(b.dataset.delFb)}`, { method: 'DELETE' });
        toast('Feedback marked done!');
        renderFeedbacks();
      });
    });
  } catch {}
}

function collectZonesFromDom() {
  const boxes = document.querySelectorAll('.zone-box');
  activeGroup.zones = [...boxes].map((box, i) => ({
    id: box.dataset.id || `zone-${i + 1}`,
    emoji: box.querySelector('.zb-emoji').value.trim() || '📍',
    name: box.querySelector('.zb-name').value.trim() || `Zone ${i + 1}`,
    nameHi: box.querySelector('.zb-name-hi').value.trim() || box.querySelector('.zb-name').value.trim(),
    risk: box.querySelector('.zb-risk').value,
    color: box.querySelector('.zb-color').value,
    lat: Number(box.querySelector('.zb-lat').value) || activeGroup.campusCenter.lat,
    lng: Number(box.querySelector('.zb-lng').value) || activeGroup.campusCenter.lng,
    radius: Number(box.querySelector('.zb-radius').value) || 55
  }));
}

function renderMembers() {
  const ranked = [...(activeGroup.members || [])].sort((a, b) => (b.alertsSent || 0) - (a.alertsSent || 0));
  if (!ranked.length) {
    document.getElementById('members-table').innerHTML = `<div class="muted small">Abhi koi real student join nahi hua hai — invite link share karo!</div>`;
    return;
  }
  document.getElementById('members-table').innerHTML = ranked
    .map(
      (m) => `<div class="mem-row">
        <div>
          <strong>${esc(m.name)}</strong>
          <div class="mem-meta">🚨 ${m.alertsSent || 0} alerts · 🪙 ${m.points || 0} · Zone: ${esc(m.zoneId)}</div>
        </div>
        <button class="btn btn-danger" style="padding:5px 9px;font-size:0.75rem" data-kick="${esc(m.id)}">Remove</button>
      </div>`
    )
    .join('');

  document.querySelectorAll('[data-kick]').forEach((b) => {
    b.addEventListener('click', async () => {
      try {
        await api(`/api/admin/groups/${activeGroup.code}/members/${encodeURIComponent(b.dataset.kick)}`, { method: 'DELETE' });
        toast('Member removed');
        refreshOverview();
      } catch (e) {
        toast(e.message);
      }
    });
  });
}

// Events
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  try {
    const res = await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ password: document.getElementById('admin-pass').value })
    });
    authToken = res.token || '';
    localStorage.setItem('bbda_admin_token', authToken);
    showDash();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
});

document.getElementById('btn-logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
  authToken = '';
  localStorage.removeItem('bbda_admin_token');
  showLogin();
});

document.getElementById('btn-refresh').addEventListener('click', refreshOverview);
document.getElementById('btn-drop-mode').addEventListener('click', () => toggleDropMode());

document.getElementById('btn-map-style').addEventListener('click', () => {
  adminMapStyle = adminMapStyle === 'satellite' ? 'street' : 'satellite';
  if (adminMap) applyAdminBaseTiles(adminMap, adminMapStyle);
  document.getElementById('btn-map-style').textContent = adminMapStyle === 'satellite' ? '🗺️ Street Map' : '🛰️ Satellite';
});

document.getElementById('map-search-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = document.getElementById('map-search-input').value.trim();
  if (!q) return;
  toast('Searching college location...');
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`);
    const results = await res.json();
    if (!results.length) {
      toast('Location nahi mili — thoda clear naam try karo!');
      return;
    }
    const lat = Number(results[0].lat);
    const lng = Number(results[0].lon);
    const oldC = activeGroup.campusCenter;
    activeGroup.campusCenter = { lat, lng, calibrated: true };
    activeGroup.zones = activeGroup.zones.map((z) => ({
      ...z,
      lat: Number((lat + (z.lat - oldC.lat)).toFixed(6)),
      lng: Number((lng + (z.lng - oldC.lng)).toFixed(6))
    }));
    adminMap?.setView([lat, lng], 18, { animate: true });
    document.getElementById('cfg-gps-status').textContent = `✅ Centered on: ${results[0].display_name.slice(0, 65)}`;
    renderZones();
    renderAdminMapZones();
    toast('Found! Drag zones onto exact buildings & hit Save!');
  } catch {
    toast('Search failed — try GPS button instead!');
  }
});

document.getElementById('btn-copy-invite').addEventListener('click', async () => {
  const url = document.getElementById('admin-invite-url').value;
  await navigator.clipboard.writeText(url).catch(() => {});
  toast('Live student link copied!');
});

document.getElementById('btn-rotate-code').addEventListener('click', async () => {
  if (!confirm('Generate new invite code? Old links will stop working.')) return;
  try {
    const res = await api(`/api/admin/groups/${activeGroup.code}/rotate-code`, { method: 'POST' });
    toast(`New code: ${res.newCode}`);
    refreshOverview();
  } catch (e) {
    toast(e.message);
  }
});

document.getElementById('announce-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const text = document.getElementById('announce-input').value.trim();
  try {
    await api(`/api/admin/groups/${activeGroup.code}/announce`, {
      method: 'POST',
      body: JSON.stringify({ text })
    });
    toast(text ? '📢 Notice sent to all students!' : 'Notice cleared');
  } catch (err) {
    toast(err.message);
  }
});

document.getElementById('btn-clear-announce').addEventListener('click', async () => {
  document.getElementById('announce-input').value = '';
  await api(`/api/admin/groups/${activeGroup.code}/announce`, { method: 'POST', body: JSON.stringify({ text: '' }) });
  toast('Notice cleared');
});

document.getElementById('btn-live-track').addEventListener('click', () => {
  const btn = document.getElementById('btn-live-track');
  const dropHereBtn = document.getElementById('btn-drop-here');

  if (liveWatchId !== null) {
    navigator.geolocation.clearWatch(liveWatchId);
    liveWatchId = null;
    if (liveUserMarker && adminMap) adminMap.removeLayer(liveUserMarker);
    if (liveUserAccCircle && adminMap) adminMap.removeLayer(liveUserAccCircle);
    liveUserMarker = null;
    liveUserAccCircle = null;
    btn.classList.remove('live-on');
    btn.textContent = '📡 Start Live Location';
    dropHereBtn.classList.add('hidden');
    toast('Live location tracking stopped');
    return;
  }

  if (!navigator.geolocation) {
    toast('GPS not supported on this device/browser!');
    return;
  }

  btn.classList.add('live-on');
  btn.textContent = '🟢 Live Location ON';
  toast('Tracking your live GPS location...');

  let centeredOnce = false;
  liveWatchId = navigator.geolocation.watchPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Math.round(pos.coords.accuracy || 10);
      latestLiveCoords = { lat, lng, acc };
      dropHereBtn.classList.remove('hidden');

      document.getElementById('cfg-gps-status').textContent =
        `🟢 Live GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)} (±${acc}m accuracy)`;

      if (adminMap) {
        if (liveUserAccCircle) adminMap.removeLayer(liveUserAccCircle);
        if (liveUserMarker) adminMap.removeLayer(liveUserMarker);
        liveUserAccCircle = L.circle([lat, lng], {
          radius: Math.max(8, Math.min(80, acc)),
          color: '#0EA5E9',
          weight: 2,
          fillColor: '#38BDF8',
          fillOpacity: 0.22
        }).addTo(adminMap);
        liveUserMarker = L.circleMarker([lat, lng], {
          radius: 9,
          color: '#FFFFFF',
          weight: 3.5,
          fillColor: '#0284C7',
          fillOpacity: 1
        }).addTo(adminMap).bindTooltip('You (Live GPS)', { permanent: false });

        if (!centeredOnce) {
          centeredOnce = true;
          adminMap.setView([lat, lng], 19, { animate: true });
        }
      }
    },
    (err) => {
      toast('Location permission allow karo! (' + (err.message || 'denied') + ')');
      btn.classList.remove('live-on');
      btn.textContent = '📡 Start Live Location';
      if (liveWatchId !== null) navigator.geolocation.clearWatch(liveWatchId);
      liveWatchId = null;
    },
    { enableHighAccuracy: true, maximumAge: 3000, timeout: 15000 }
  );
});

document.getElementById('btn-drop-here').addEventListener('click', () => {
  if (!latestLiveCoords) {
    toast('Waiting for live GPS signal...');
    return;
  }
  collectZonesFromDom();
  const n = activeGroup.zones.length + 1;
  const palette = ['#7EE2A0', '#7CC6FE', '#FFE07D', '#FF9E9E', '#C7B8FF', '#FFC08A', '#FFADCB', '#9AE8D8'];
  activeGroup.zones.push({
    id: `zone-${Date.now().toString(36).slice(-5)}`,
    name: `Spot ${n}`,
    nameHi: `ज़ोन ${n}`,
    emoji: '📍',
    color: palette[n % palette.length],
    risk: 'low',
    lat: Number(latestLiveCoords.lat.toFixed(6)),
    lng: Number(latestLiveCoords.lng.toFixed(6)),
    radius: 50
  });
  activeGroup.campusCenter = {
    lat: latestLiveCoords.lat,
    lng: latestLiveCoords.lng,
    calibrated: true
  };
  renderZones();
  renderAdminMapZones();
  toast('📍 Zone added right where you are standing! Name it & hit Save!');
});

document.getElementById('btn-gps-center').addEventListener('click', () => {
  if (!navigator.geolocation) return toast('GPS not supported on this device');
  toast('Locking campus GPS...');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const oldC = activeGroup.campusCenter;
      activeGroup.campusCenter = { lat, lng, calibrated: true };
      activeGroup.zones = activeGroup.zones.map((z) => ({
        ...z,
        lat: Number((lat + (z.lat - oldC.lat)).toFixed(6)),
        lng: Number((lng + (z.lng - oldC.lng)).toFixed(6))
      }));
      adminMap?.setView([lat, lng], 18, { animate: true });
      document.getElementById('cfg-gps-status').textContent = `✅ Ready to save GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      renderZones();
      renderAdminMapZones();
      toast('GPS locked! Drag zones & click "Save All Changes"!');
    },
    () => toast('Allow location permission first!'),
    { enableHighAccuracy: true }
  );
});

document.getElementById('btn-add-zone').addEventListener('click', () => {
  collectZonesFromDom();
  const c = adminMap ? adminMap.getCenter() : activeGroup.campusCenter;
  const n = activeGroup.zones.length + 1;
  activeGroup.zones.push({
    id: `zone-${Date.now().toString(36).slice(-4)}`,
    name: `New Block ${n}`,
    nameHi: `नया ज़ोन ${n}`,
    emoji: '🏫',
    color: '#A5F3FC',
    risk: 'low',
    lat: Number(c.lat.toFixed(6)),
    lng: Number(c.lng.toFixed(6)),
    radius: 55
  });
  renderZones();
  renderAdminMapZones();
  toast('New zone added at map center — drag it into place & Save!');
});

document.getElementById('btn-save-config').addEventListener('click', async () => {
  try {
    collectZonesFromDom();
    activeGroup.collegeName = document.getElementById('cfg-college').value.trim();
    activeGroup.name = document.getElementById('cfg-name').value.trim();
    activeGroup.alertTtlMinutes = Math.max(2, Math.min(12, Number(document.getElementById('cfg-ttl').value) || 3));
    activeGroup.maxMembers = Number(document.getElementById('cfg-max').value) || 500;
    await api(`/api/admin/groups/${activeGroup.code}/config`, {
      method: 'PUT',
      body: JSON.stringify({
        collegeName: activeGroup.collegeName,
        name: activeGroup.name,
        alertTtlMinutes: activeGroup.alertTtlMinutes,
        maxMembers: activeGroup.maxMembers,
        campusCenter: activeGroup.campusCenter,
        zones: activeGroup.zones
      })
    });
    saveLocalBackup();
    toast('✅ Saved & backed up! Live on ALL student phones!');
    refreshOverview();
  } catch (e) {
    toast(e.message);
  }
});

document.getElementById('btn-force-clear').addEventListener('click', async () => {
  await api(`/api/admin/groups/${activeGroup.code}/clear-alerts`, { method: 'POST' });
  toast('✅ All alerts cleared!');
  refreshOverview();
});

document.getElementById('btn-reset-scores').addEventListener('click', async () => {
  if (!confirm('Reset EVERYONE scoreboard coins & alert counts to 0?')) return;
  await api(`/api/admin/groups/${activeGroup.code}/reset-scoreboard`, { method: 'POST' });
  toast('Scoreboard reset!');
  refreshOverview();
});

document.getElementById('btn-refresh-fb')?.addEventListener('click', renderFeedbacks);

document.getElementById('btn-restore-backup')?.addEventListener('click', async () => {
  const b = getLocalBackup();
  if (!b) return toast('No local backup found');
  activeGroup.collegeName = b.collegeName || activeGroup.collegeName;
  activeGroup.name = b.name || activeGroup.name;
  activeGroup.campusCenter = b.campusCenter || activeGroup.campusCenter;
  activeGroup.zones = b.zones || activeGroup.zones;
  await api(`/api/admin/groups/${activeGroup.code}/config`, {
    method: 'PUT',
    body: JSON.stringify(b)
  });
  toast('♻️ Zones restored & pushed live to all phones!');
  refreshOverview();
});

document.getElementById('btn-export-zones')?.addEventListener('click', () => {
  collectZonesFromDom();
  const data = {
    collegeName: activeGroup.collegeName,
    name: activeGroup.name,
    campusCenter: activeGroup.campusCenter,
    zones: activeGroup.zones
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'college-zones-backup.json';
  a.click();
  toast('⬇️ Zones backup downloaded!');
});

document.getElementById('inp-import-zones')?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!Array.isArray(parsed.zones) || !parsed.zones.length) throw new Error('Invalid JSON file');
    await api(`/api/admin/groups/${activeGroup.code}/config`, {
      method: 'PUT',
      body: JSON.stringify(parsed)
    });
    saveLocalBackup();
    toast('⬆️ Zones imported & live on all phones!');
    refreshOverview();
  } catch (err) {
    toast('Import failed: ' + err.message);
  }
  e.target.value = '';
});

checkSession();

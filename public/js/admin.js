let authToken = localStorage.getItem('bbda_admin_token') || '';
let activeGroup = null;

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
  window.__t = setTimeout(() => el.classList.add('hidden'), 3000);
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
    document.getElementById('cfg-ttl').value = activeGroup.alertTtlMinutes || 12;
    document.getElementById('cfg-max').value = activeGroup.maxMembers || 500;
    document.getElementById('announce-input').value = activeGroup.announcement?.text || '';

    const c = activeGroup.campusCenter;
    document.getElementById('cfg-gps-status').textContent = c?.calibrated
      ? `✅ Calibrated College GPS: ${c.lat.toFixed(6)}, ${c.lng.toFixed(6)}`
      : `⚠️ Using demo coords (${c?.lat?.toFixed(4)}, ${c?.lng?.toFixed(4)}) — tap "Lock My College GPS Here" while standing on campus!`;

    renderZones();
    renderMembers();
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
        <input type="number" min="15" max="400" class="zb-radius" value="${z.radius || 55}" placeholder="Radius (meters)" />
      </div>`
    )
    .join('');

  wrap.querySelectorAll('[data-del]').forEach((b) => {
    b.addEventListener('click', () => {
      if (activeGroup.zones.length <= 2) {
        toast('Minimum 2 zones required!');
        return;
      }
      collectZonesFromDom();
      activeGroup.zones.splice(Number(b.dataset.del), 1);
      renderZones();
    });
  });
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
  document.getElementById('members-table').innerHTML = ranked
    .map(
      (m) => `<div class="mem-row">
        <div>
          <strong>${esc(m.name)}</strong> ${m.isBot ? '<span class="mem-meta">(demo)</span>' : ''}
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
      document.getElementById('cfg-gps-status').textContent = `✅ Ready to save GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      renderZones();
      toast('GPS locked! Click "Save All Changes"!');
    },
    () => toast('Allow location permission first!'),
    { enableHighAccuracy: true }
  );
});

document.getElementById('btn-add-zone').addEventListener('click', () => {
  collectZonesFromDom();
  const n = activeGroup.zones.length + 1;
  activeGroup.zones.push({
    id: `zone-${Date.now().toString(36).slice(-4)}`,
    name: `New Block ${n}`,
    nameHi: `नया ज़ोन ${n}`,
    emoji: '🏫',
    color: '#A5F3FC',
    risk: 'low',
    lat: activeGroup.campusCenter.lat,
    lng: activeGroup.campusCenter.lng,
    radius: 55
  });
  renderZones();
  toast('New zone added — edit & hit Save!');
});

document.getElementById('btn-save-config').addEventListener('click', async () => {
  try {
    collectZonesFromDom();
    await api(`/api/admin/groups/${activeGroup.code}/config`, {
      method: 'PUT',
      body: JSON.stringify({
        collegeName: document.getElementById('cfg-college').value.trim(),
        name: document.getElementById('cfg-name').value.trim(),
        alertTtlMinutes: Number(document.getElementById('cfg-ttl').value) || 12,
        maxMembers: Number(document.getElementById('cfg-max').value) || 500,
        campusCenter: activeGroup.campusCenter,
        zones: activeGroup.zones
      })
    });
    toast('✅ Saved! Live on all student phones!');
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

checkSession();

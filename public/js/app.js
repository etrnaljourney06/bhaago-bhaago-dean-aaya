import {
  AVATARS,
  I18N,
  MOODS,
  QUICK_NOTES,
  SPOTTERS,
  formatCountdown,
  formatTimeAgo,
  getSpotter,
  zoneLabel
} from './data.js';
import { renderAvatarSvg, renderDeanSvg } from './avatars.js';
import {
  playCuteAlertSiren,
  playSafeChime,
  requestNotificationPermission,
  showBrowserNotification,
  triggerVibration
} from './sound.js';
import { areZonesAdjacent, renderCute2DMap } from './map2d.js';
import { detectClosestZone, getCurrentGpsOnce, renderGpsRadarMap } from './gps.js';
import {
  destroyLiveMap,
  fitAllZones,
  getRealMapStyle,
  invalidateLiveMap,
  isLeafletReady,
  panToCoords,
  renderLiveLeafletMap,
  toggleRealMapStyle
} from './live-map.js';
import { CampusStore } from './store.js';

const PROFILE_KEY = 'namune_radar_profile_v1';
const SETTINGS_KEY = 'namune_radar_settings_v1';

const store = new CampusStore();

const state = {
  lang: 'en',
  soundOn: true,
  mapMode: 'live', // 'live' (Real Leaflet Map) | 'gps' (Radar View) | '2d'
  activeTab: 'map',
  group: null,
  profile: loadJson(PROFILE_KEY, null),
  settings: loadJson(SETTINGS_KEY, { lang: 'en', soundOn: true }),
  selectedZoneId: null,
  selectedSpotter: 'dean',
  selectedMood: 'angry',
  selectedAvatar: 'chai',
  gpsWatchId: null,
  gpsAutoOn: false,
  userGps: null,
  activeSirenAlert: null,
  seenAlertIds: new Set(),
  serverInfo: { lanUrls: [] }
};

state.lang = state.settings.lang || 'en';
state.soundOn = state.settings.soundOn !== false;

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore
  }
}

function t(key) {
  return I18N[state.lang]?.[key] || I18N.en[key] || key;
}

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getMe() {
  if (!state.group || !state.profile) return null;
  return state.group.members.find((m) => m.id === state.profile.memberId) || null;
}

function getMyZoneId() {
  return getMe()?.zoneId || state.profile?.zoneId || 'ground';
}

function getZone(zoneId) {
  return state.group?.zones?.find((z) => z.id === zoneId) || null;
}

function getRankedMembers() {
  return [...(state.group?.members || [])].sort(
    (a, b) =>
      (b.alertsSent || 0) - (a.alertsSent || 0) ||
      (b.points || 0) - (a.points || 0) ||
      (b.confirmsGiven || 0) - (a.confirmsGiven || 0)
  );
}

function showToast(text, tone = '') {
  const wrap = document.getElementById('toast-container');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 3800);
}

function inviteUrl() {
  const code = state.group?.code || 'NAMUNE26';
  const base =
    location.hostname === 'localhost' && state.serverInfo.lanUrls?.length
      ? state.serverInfo.lanUrls[0]
      : `${location.protocol}//${location.host}`;
  return `${base}/?group=${encodeURIComponent(code)}`;
}

function initServiceWorker() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
}

function updateNotifButton() {
  const btn = document.getElementById('notif-btn');
  if (!btn) return;
  if (!('Notification' in window)) {
    btn.classList.add('hidden');
    return;
  }
  btn.classList.toggle('notif-on', Notification.permission === 'granted');
  btn.textContent = Notification.permission === 'granted' ? '🔔' : '🔕';
}

function applyI18n() {
  document.getElementById('lang-btn').textContent = state.lang === 'en' ? 'HI' : 'EN';
  document.getElementById('sound-btn').textContent = state.soundOn ? '🔊' : '🔇';
  document.getElementById('btn-gps-auto').classList.toggle('gps-active', state.gpsAutoOn);
  const liveChip = document.getElementById('btn-live-loc-chip');
  const liveLbl = document.getElementById('live-loc-label');
  if (liveChip && liveLbl) {
    liveChip.classList.toggle('is-live', state.gpsAutoOn);
    liveLbl.textContent = state.gpsAutoOn
      ? (state.lang === 'hi' ? '🟢 लाइव लोकेशन चालू' : '🟢 Live Location: ON')
      : (state.lang === 'hi' ? '📡 लाइव लोकेशन ऑन करो' : '📡 Live Location: OFF');
  }
  document.getElementById('btn-map-toggle').textContent = state.mapMode === 'live' ? '📡' : '🗺️';
  const satBtn = document.getElementById('btn-sat-toggle');
  if (satBtn) satBtn.textContent = getRealMapStyle() === 'satellite' ? '🗺️' : '🛰️';

  document.getElementById('nav-map').textContent = t('tabMap');
  document.getElementById('nav-feed').textContent = t('tabFeed');
  document.getElementById('nav-score').textContent = t('tabScore');
  document.getElementById('nav-squad').textContent = t('tabSquad');

  document.getElementById('score-title').textContent = `🏆 ${t('scoreboardTitle')}`;
  document.getElementById('score-sub').textContent = t('scoreboardSub');

  document.getElementById('invite-title').textContent = t('inviteTitle');
  document.getElementById('invite-sub').textContent = t('inviteSub');
  document.getElementById('btn-copy-link').textContent = t('copyLink');
  document.getElementById('btn-whatsapp').textContent = `💬 ${t('whatsappShare')}`;
  document.getElementById('members-title').textContent = t('membersTitle');
  document.getElementById('chat-input-mobile').placeholder = t('sendChatPlaceholder');
  document.getElementById('chat-input-side').placeholder = t('sendChatPlaceholder');
  document.getElementById('join-title').textContent = t('appName');
  document.getElementById('join-sub').textContent = t('joinSub');
  document.getElementById('lbl-your-name').textContent = t('yourName');
  document.getElementById('lbl-pick-avatar').textContent = t('pickAvatar');
  document.getElementById('lbl-start-zone').textContent = t('pickStartZone');
  document.getElementById('lbl-group-code').textContent = t('createOrJoin');
  document.getElementById('btn-join-submit').textContent = `🚀 ${t('joinBtn')}`;
  document.getElementById('siren-escape-btn').textContent = `🏃 ${t('safeEscapeBtn')}`;
  document.getElementById('siren-move-label').textContent = t('moveToZone');
  document.getElementById('zm-im-here').textContent = `📍 ${t('imHere')}`;
  document.getElementById('zm-spot-here').textContent = `🚨 ${t('spotHere')} (+25)`;
  document.getElementById('zm-squad-title').textContent = t('squadHere');
  document.getElementById('btn-submit-alert').textContent = `🚨 ${t('sendAlert')} (+25 🪙)`;
  document.getElementById('lbl-rep-note').textContent = t('optionalNote');
  updateNotifButton();
}

function renderAll() {
  if (!state.group) return;
  applyI18n();
  renderHudAndProximity();
  renderAdminNotice();
  renderConfirmAlertBar();
  renderMap();
  renderQuickZones();
  renderScoreboard();
  renderActiveAlerts();
  renderFeed();
  renderSquad();
  renderProfileTab();
}

let profAvatarSelected = 'chai';
function renderProfileTab() {
  const avBig = document.getElementById('prof-avatar-big');
  if (!avBig) return;
  const me = getMe();
  const alias = state.profile?.name || me?.name || 'SecretSpy';
  const avatar = state.profile?.avatar || me?.avatar || 'chai';
  const coins = me?.points || 0;
  const alerts = me?.alertsSent || 0;
  const ranked = getRankedMembers();
  const myRank = ranked.findIndex((m) => m.id === state.profile?.memberId);

  avBig.innerHTML = renderAvatarSvg(avatar, 72);
  document.getElementById('prof-alias-title').textContent = alias;
  document.getElementById('prof-private-id').textContent = state.profile?.username
    ? `🔒 Private Login ID: @${state.profile.username} (hidden from everyone!)`
    : `🔒 Set your Private Login ID + PIN via Logout / Login`;
  const coinsPill = document.getElementById('prof-coins-pill');
  coinsPill.textContent = `🪙 ${coins}`;
  coinsPill.style.background = coins < 0 ? '#ff4d6d' : '#ffd94a';
  coinsPill.style.color = coins < 0 ? '#fff' : '#162044';
  document.getElementById('prof-alerts-pill').textContent = `🚨 ${alerts} verified`;
  document.getElementById('prof-rank-pill').textContent = myRank >= 0 ? `Rank #${myRank + 1}` : 'Rank #—';

  const inp = document.getElementById('prof-rename-input');
  if (inp && document.activeElement !== inp) inp.value = alias;

  profAvatarSelected = profAvatarSelected || avatar;
  const grid = document.getElementById('prof-avatar-grid');
  if (grid && !grid.dataset.ready) {
    profAvatarSelected = avatar;
    grid.dataset.ready = '1';
    grid.innerHTML = AVATARS.map(
      (a) => `<button type="button" class="av-choice ${profAvatarSelected === a.id ? 'active' : ''}" data-pav="${a.id}">
        ${renderAvatarSvg(a.id, 44)}
        <span>${state.lang === 'hi' ? a.nameHi : a.name}</span>
      </button>`
    ).join('');
    grid.querySelectorAll('.av-choice').forEach((b) =>
      b.addEventListener('click', () => {
        profAvatarSelected = b.dataset.pav;
        grid.querySelectorAll('.av-choice').forEach((x) => x.classList.toggle('active', x.dataset.pav === profAvatarSelected));
      })
    );
  }
}

function randomSpyAlias() {
  const a = ['Shadow', 'Ninja', 'Ghost', 'Stealth', 'Turbo', 'Agent', 'Silent', 'Chill'];
  const b = ['Chai', 'Samosa', 'Bencher', 'Maggi', 'Scooty', 'Hawk', 'Panda', 'Fox'];
  return `${a[Math.floor(Math.random() * a.length)]}${b[Math.floor(Math.random() * b.length)]}${Math.floor(10 + Math.random() * 89)}`;
}

function renderConfirmAlertBar() {
  const bar = document.getElementById('confirm-alert-bar');
  if (!bar) return;
  const active = (state.group?.alerts || []).filter((a) => a.status === 'active');
  if (!active.length) {
    bar.classList.add('hidden');
    return;
  }
  const al = active[0];
  const z = getZone(al.zoneId);
  const sp = getSpotter(al.spotterType);
  const myId = state.profile?.memberId;
  const isReporter = Boolean(myId && al.reporterId === myId);
  const already = Boolean(myId && (al.confirmedBy || []).includes(myId));
  const label = isReporter
    ? (al.verified ? '✅ Verified (+25!)' : '⏳ Waiting confirm')
    : already
      ? '✓ Confirmed'
      : '👍 Confirm (+10)';

  bar.classList.remove('hidden');
  bar.innerHTML = `<div class="cab-info">${sp.emoji} ${esc(sp.label)} @ ${esc(zoneLabel(z, state.lang))} · <span data-expires="${al.expiresAt}">${formatCountdown(al.expiresAt)}</span> · ${al.verified ? '✅ Verified' : '⏳ Pending'}</div>
    <div class="cab-actions">
      <button id="cab-confirm-btn" class="mini-btn chip-yellow" ${(already || isReporter) ? 'disabled' : ''}>${label}</button>
      <button id="cab-clear-btn" class="mini-btn chip-mint">✅ Safe</button>
    </div>`;

  if (!already && !isReporter) {
    bar.querySelector('#cab-confirm-btn')?.addEventListener('click', () => handleConfirmAlert(al.id));
  }
  bar.querySelector('#cab-clear-btn')?.addEventListener('click', () => handleClearAlert(al.id));
}

function renderAdminNotice() {
  const bar = document.getElementById('admin-notice-bar');
  const txt = document.getElementById('admin-notice-text');
  if (!bar || !txt) return;
  if (state.group?.announcement?.text) {
    txt.textContent = state.group.announcement.text;
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }
}

function computeProximityLevel() {
  const activeAlerts = (state.group?.alerts || []).filter((a) => a.status === 'active');
  if (!activeAlerts.length) return { level: 'safe', alert: null };
  const myZoneId = getMyZoneId();
  const same = activeAlerts.find((a) => a.zoneId === myZoneId);
  if (same) return { level: 'danger', alert: same };
  const nearby = activeAlerts.find(
    (a) => areZonesAdjacent(myZoneId, a.zoneId) || a.headingToZoneId === myZoneId
  );
  if (nearby) return { level: 'near', alert: nearby };
  return { level: 'near', alert: activeAlerts[0] };
}

function renderHudAndProximity() {
  const activeAlerts = (state.group.alerts || []).filter((a) => a.status === 'active');
  const myZone = getZone(getMyZoneId());
  const me = getMe();
  const prox = computeProximityLevel();

  // Body edge vignette glow class
  document.body.classList.remove('state-safe', 'state-near', 'state-danger');
  document.body.classList.add(`state-${prox.level}`);

  // HUD Role Pill
  const roleBadge = document.getElementById('hud-role-badge');
  const roleIcon = document.getElementById('hud-role-icon');
  const roleText = document.getElementById('hud-role-text');
  if (prox.level === 'danger') {
    roleBadge.className = 'hud-role-pill role-danger';
    roleIcon.textContent = '🧐';
    roleText.textContent = t('roleDanger');
  } else {
    roleBadge.className = 'hud-role-pill role-safe';
    roleIcon.textContent = '🏃';
    roleText.textContent = t('roleRunner');
  }

  // HUD Timer Center
  const timerLabel = document.getElementById('hud-timer-label');
  const timerVal = document.getElementById('hud-timer-value');
  if (prox.alert) {
    timerLabel.textContent = 'ALERT EXPIRES';
    timerVal.textContent = formatCountdown(prox.alert.expiresAt);
    timerVal.dataset.expires = prox.alert.expiresAt;
  } else {
    timerLabel.textContent = 'CAMPUS STATUS';
    timerVal.textContent = 'SAFE ✓';
    delete timerVal.dataset.expires;
  }

  // Coins & Counters
  document.getElementById('hud-my-coins').textContent = me?.points || 0;
  document.getElementById('hud-students-count').textContent = `🏃 ${state.group.members.length} students`;
  document.getElementById('hud-deans-count').textContent = `🧐 ${activeAlerts.length} dean${activeAlerts.length === 1 ? '' : 's'}`;
  document.getElementById('group-pill-text').textContent = state.group.code;
  document.getElementById('sync-badge').textContent = store.mode === 'server' ? '🟢' : '🟡';
  document.getElementById('side-sync-label').textContent = store.mode === 'server' ? 'Live Multi-Phone' : 'Local Mode';

  // Action Strip under HUD
  const strip = document.getElementById('hud-action-strip');
  const stripText = document.getElementById('hud-action-text');
  if (prox.alert) {
    const z = getZone(prox.alert.zoneId);
    const sp = getSpotter(prox.alert.spotterType);
    strip.className = 'hud-action-strip danger';
    stripText.textContent = `⚠️ ${sp.label.toUpperCase()} AT ${zoneLabel(z, state.lang).toUpperCase()} — ${t('pingBarDanger')}`;
  } else {
    strip.className = 'hud-action-strip safe';
    stripText.textContent = `↔ ${t('pingBarSafe')} · TAP TO SPOT DEAN (+25 🪙)`;
  }

  // Current Zone Chip on Map
  document.getElementById('my-zone-label').textContent = myZone
    ? `${myZone.emoji} ${zoneLabel(myZone, state.lang)}`
    : '📍 Campus';

  // Heartbeat 3-Bar Proximity Card (Image 3!)
  const proxCard = document.getElementById('proximity-card');
  const proxLabel = document.getElementById('prox-label');
  const proxHeart = document.getElementById('prox-heart');
  proxCard.className = `proximity-card level-${prox.level}`;
  if (prox.level === 'danger') {
    proxHeart.textContent = '🤍';
    proxLabel.textContent = t('proxVeryClose');
  } else if (prox.level === 'near') {
    proxHeart.textContent = '🧡';
    proxLabel.textContent = t('proxNear');
  } else {
    proxHeart.textContent = '💚';
    proxLabel.textContent = t('proxSafe');
  }
}

function renderMap() {
  const container = document.getElementById('map-container');
  const opts = {
    group: state.group,
    currentMemberId: state.profile?.memberId,
    selectedZoneId: state.selectedZoneId,
    userGps: state.userGps,
    lang: state.lang,
    onZoneClick: (zoneId) => openZoneModal(zoneId)
  };
  if (state.mapMode === 'live' && isLeafletReady()) {
    renderLiveLeafletMap(container, opts);
    return;
  }
  destroyLiveMap();
  if (state.mapMode === 'gps') {
    renderGpsRadarMap(container, opts);
  } else {
    renderCute2DMap(container, opts);
  }
}

function renderQuickZones() {
  const row = document.getElementById('quick-zone-row');
  const myZoneId = getMyZoneId();
  const activeZones = new Set((state.group.alerts || []).filter((a) => a.status === 'active').map((a) => a.zoneId));
  row.innerHTML = (state.group.zones || [])
    .map((z) => {
      const cls = ['zone-chip'];
      if (z.id === myZoneId) cls.push('is-me');
      if (activeZones.has(z.id)) cls.push('is-danger');
      return `<button class="${cls.join(' ')}" data-qid="${z.id}">
        <span>${z.emoji}</span>
        <span>${esc(zoneLabel(z, state.lang))}</span>
        ${activeZones.has(z.id) ? '<span>🚨</span>' : z.id === myZoneId ? '<span>• You</span>' : ''}
      </button>`;
    })
    .join('');
  row.querySelectorAll('.zone-chip').forEach((btn) =>
    btn.addEventListener('click', () => openZoneModal(btn.dataset.qid))
  );
}

// ---------- SCOREBOARD / LEADERBOARD ----------
function renderScoreboard() {
  const ranked = getRankedMembers();
  const myId = state.profile?.memberId;
  const myRankIdx = ranked.findIndex((m) => m.id === myId);
  document.getElementById('my-rank-badge').textContent = myRankIdx >= 0 ? `#${myRankIdx + 1}` : '#—';

  // Top 3 Podium (display order: #2, #1, #3 for classic podium visual!)
  const podiumWrap = document.getElementById('score-podium');
  const first = ranked[0];
  const second = ranked[1];
  const third = ranked[2];
  const slots = [
    second ? { m: second, place: 2, medal: '🥈' } : null,
    first ? { m: first, place: 1, medal: '👑' } : null,
    third ? { m: third, place: 3, medal: '🥉' } : null
  ].filter(Boolean);

  if (!ranked.length) {
    podiumWrap.innerHTML = `<div class="muted small" style="grid-column:1/-1;text-align:center;padding:12px">Abhi koi real spy nahi hai — join karke pehla Dean alert bhejo aur #1 bano! 👑</div>`;
    document.getElementById('score-list').innerHTML = '';
    document.getElementById('side-score-list').innerHTML = `<div class="muted small" style="text-align:center;padding:8px">No real spies yet — be #1!</div>`;
    const inlineEl = document.getElementById('inline-score-list');
    if (inlineEl) inlineEl.innerHTML = `<div class="muted small" style="text-align:center;padding:8px">No real spies yet — ping Dean to be #1! 👑</div>`;
    return;
  }

  podiumWrap.innerHTML = slots
    .map(({ m, place, medal }) => `<div class="podium-slot place-${place}">
      <div class="podium-crown">${medal}</div>
      ${renderAvatarSvg(m.avatar, place === 1 ? 56 : 44)}
      <div class="podium-name">${esc(m.name)}${m.id === myId ? ' ★' : ''}</div>
      <div class="podium-stat">🚨 ${m.alertsSent || 0} ${t('alertsWord')}</div>
      <div class="podium-coins">🪙 ${m.points || 0}</div>
    </div>`)
    .join('');

  // Full ranked list
  const rowHtml = (list) =>
    list
      .map((m, idx) => {
        const isMe = m.id === myId;
        const medal = idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1;
        return `<div class="score-row ${isMe ? 'is-me' : ''} ${idx === 0 ? 'top-1' : ''}">
          <div class="score-rank">${medal}</div>
          ${renderAvatarSvg(m.avatar, 36)}
          <div class="score-info">
            <div class="score-name">${esc(m.name)} ${isMe ? '(You)' : ''}</div>
            <div class="score-sub">👍 ${m.confirmsGiven || 0} confirms · ✅ ${m.clearsGiven || 0} clears</div>
          </div>
          <div class="score-right">
            <span class="score-alerts-pill">🚨 ${m.alertsSent || 0}</span>
            <div class="score-pts">🪙 ${m.points || 0} pts</div>
          </div>
        </div>`;
      })
      .join('');

  document.getElementById('score-list').innerHTML = rowHtml(ranked);
  document.getElementById('side-score-list').innerHTML = rowHtml(ranked.slice(0, 4));
  const inlineScore = document.getElementById('inline-score-list');
  if (inlineScore) inlineScore.innerHTML = rowHtml(ranked.slice(0, 5));
}

function renderActiveAlerts() {
  const box = document.getElementById('active-alerts-box');
  const countEl = document.getElementById('active-alert-count');
  const active = (state.group.alerts || []).filter((a) => a.status === 'active');
  countEl.textContent = active.length;

  if (!active.length) {
    box.innerHTML = `<div class="safe-empty">✨ Campus chill hai! Dean dikhe toh ping karo (+25 🪙)</div>`;
    return;
  }

  box.innerHTML = active
    .map((al) => {
      const sp = getSpotter(al.spotterType);
      const z = getZone(al.zoneId);
      const heading = getZone(al.headingToZoneId);
      return `<div class="alert-item-card" style="background:${sp.bg}">
        <div class="alert-item-head">
          ${renderDeanSvg(36, al.spotterType)}
          <div>
            <div class="alert-item-title">${esc(sp.label)} @ ${esc(zoneLabel(z, state.lang))}</div>
            <div class="small muted">by ${esc(al.reporterName)} · ${formatTimeAgo(al.createdAt)} · 👍 ${al.confirmations || 1}</div>
          </div>
          <span class="alert-timer-pill" data-expires="${al.expiresAt}">${formatCountdown(al.expiresAt)}</span>
        </div>
        ${heading ? `<div class="alert-item-note">➡️ Moving toward ${esc(zoneLabel(heading, state.lang))}</div>` : ''}
        ${al.note ? `<div class="alert-item-note">“${esc(al.note)}”</div>` : ''}
        <div class="alert-item-actions">
          <button class="mini-btn chip-yellow" data-confirm="${al.id}">+1 ${t('stillThere')} (+10)</button>
          <button class="mini-btn chip-mint" data-clear="${al.id}">✅ ${t('allClear')} (+10)</button>
        </div>
      </div>`;
    })
    .join('');

  box.querySelectorAll('[data-confirm]').forEach((b) =>
    b.addEventListener('click', () => handleConfirmAlert(b.dataset.confirm))
  );
  box.querySelectorAll('[data-clear]').forEach((b) =>
    b.addEventListener('click', () => handleClearAlert(b.dataset.clear))
  );
}

function renderFeed() {
  const msgs = [...(state.group.messages || [])].slice(-60).reverse();
  document.getElementById('feed-count').textContent = state.group.messages?.length || 0;
  const myId = state.profile?.memberId;

  const html = msgs
    .map((m) => {
      const reacts = m.reactions || {};
      const isMine = myId && m.senderId && m.senderId === myId && m.type === 'chat';
      const z = m.zoneId ? getZone(m.zoneId) : null;
      const reactButtons = ['😱', '🏃', '😂', '✅']
        .map(
          (emo) => `<button class="react-btn" data-react-id="${m.id}" data-emoji="${emo}">${emo}${reacts[emo] ? ` ${reacts[emo]}` : ''}</button>`
        )
        .join('');
      const avSvg = m.avatar === 'dean' || m.type === 'alert'
        ? renderDeanSvg(32, m.spotterType || 'dean')
        : renderAvatarSvg(m.avatar || 'chai', 32);
      return `<div class="msg-row type-${m.type || 'chat'} ${isMine ? 'is-mine' : ''}">
        <div>${avSvg}</div>
        <div class="msg-body">
          <div class="msg-meta">
            <span>${esc(isMine ? 'You' : (m.senderName || 'Squad'))}${z ? ` · ${z.emoji} ${esc(zoneLabel(z, state.lang))}` : ''}</span>
            <span>${formatTimeAgo(m.timestamp)}</span>
          </div>
          <div class="msg-text">${esc(m.text)}</div>
          <div class="msg-reacts">${reactButtons}</div>
        </div>
      </div>`;
    })
    .join('');

  ['feed-list-mobile', 'feed-list-side', 'feed-list-inline'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = html || `<div class="muted small">Abhi koi message nahi hai — pehla message bhejo! 💬</div>`;
    el.querySelectorAll('.react-btn').forEach((btn) =>
      btn.addEventListener('click', () => store.reactMessage(btn.dataset.reactId, btn.dataset.emoji))
    );
  });
  const ic = document.getElementById('inline-chat-count');
  if (ic) ic.textContent = state.group.messages?.length || 0;

  // Unread badge counter on Chat dock button when user is on another tab!
  const badge = document.getElementById('chat-unread-badge');
  if (badge) {
    const total = state.group.messages?.length || 0;
    if (state.activeTab === 'feed') {
      state.lastReadMsgCount = total;
      badge.classList.add('hidden');
    } else {
      const unread = Math.max(0, total - (state.lastReadMsgCount ?? total));
      badge.textContent = unread > 9 ? '9+' : unread;
      badge.classList.toggle('hidden', unread === 0);
    }
  }
}

function renderSquad() {
  const code = state.group.code;
  const link = inviteUrl();
  document.getElementById('invite-code-big').textContent = code;
  document.getElementById('invite-link-input').value = link;

  const lanTip = document.getElementById('lan-tip');
  if (store.mode === 'server' && state.serverInfo.lanUrls?.length) {
    lanTip.classList.remove('hidden');
    lanTip.textContent = `📶 Same WiFi/Hotspot link: Friends can open ${link} directly on their phones!`;
  } else {
    lanTip.classList.add('hidden');
  }

  const activeZones = new Set((state.group.alerts || []).filter((a) => a.status === 'active').map((a) => a.zoneId));
  const members = state.group.members || [];
  document.getElementById('members-count').textContent = members.length;

  document.getElementById('members-list').innerHTML = members
    .map((m) => {
      const z = getZone(m.zoneId);
      const isMe = m.id === state.profile?.memberId;
      const danger = activeZones.has(m.zoneId);
      return `<div class="member-card ${isMe ? 'is-me' : ''} ${danger ? 'in-danger' : ''}">
        ${renderAvatarSvg(m.avatar, 42)}
        <div>
          <div class="member-name">${esc(m.name)} ${isMe ? '(You)' : ''}</div>
          <div class="member-zone">${z ? `${z.emoji} ${esc(zoneLabel(z, state.lang))}` : 'Campus'} · 🚨 ${m.alertsSent || 0}</div>
        </div>
      </div>`;
    })
    .join('');
}

let zonesEditorDirty = false;
function renderZonesEditorIfInactive() {
  if (zonesEditorDirty) return;
  document.getElementById('inp-college-name').value = state.group.collegeName || '';
  document.getElementById('inp-group-name').value = state.group.name || '';
  document.getElementById('inp-alert-timer').value = state.group.alertTtlMinutes || 12;

  const c = state.group.campusCenter;
  document.getElementById('gps-center-info').textContent = c?.calibrated
    ? `✅ Real campus set: ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}`
    : `Demo coords: ${c?.lat?.toFixed(4)}, ${c?.lng?.toFixed(4)} — tap button at college!`;

  const list = document.getElementById('zones-editor-list');
  list.innerHTML = (state.group.zones || [])
    .map(
      (z) => `<div class="zone-edit-card" data-ze-id="${z.id}">
        <div class="ze-head">
          <div class="ze-emoji" style="background:${z.color}">${z.emoji}</div>
          <input type="text" class="ze-name input-chunky" value="${esc(z.name)}" placeholder="English name" />
        </div>
        <input type="text" class="ze-name-hi input-chunky" value="${esc(z.nameHi || '')}" placeholder="हिंदी नाम" />
        <div class="ze-row">
          <input type="number" step="0.00001" class="ze-lat" value="${z.lat ?? ''}" placeholder="Lat" />
          <input type="number" step="0.00001" class="ze-lng" value="${z.lng ?? ''}" placeholder="Lng" />
        </div>
        <div class="ze-row">
          <input type="number" min="20" max="300" class="ze-radius" value="${z.radius || 55}" />
          <span class="muted small" style="align-self:center">meters radius</span>
        </div>
      </div>`
    )
    .join('');

  list.querySelectorAll('input').forEach((inp) => {
    inp.addEventListener('input', () => { zonesEditorDirty = true; });
  });
}

// ---------- Zone-Targeted Notification Engine ----------
function handleIncomingAlert(alert, group, isTest = false) {
  if (!alert || (!isTest && state.seenAlertIds.has(alert.id))) return;
  if (!isTest) state.seenAlertIds.add(alert.id);

  const myZoneId = getMyZoneId();
  const z = (group || state.group)?.zones?.find((x) => x.id === alert.zoneId);
  const sp = getSpotter(alert.spotterType);
  const inMyZone = alert.zoneId === myZoneId;
  const zName = zoneLabel(z, state.lang) || alert.zoneName;

  if (inMyZone) {
    if (state.soundOn) playCuteAlertSiren(true);
    triggerVibration(true);
    showBrowserNotification(
      `🚨 ${sp.label.toUpperCase()} IN ${zName}!`,
      alert.note ? `${alert.note} — Bhaago bhai!` : `Spotted by ${alert.reporterName}. Jaldi niklo!`,
      true
    );
    openZoneSirenOverlay(alert);
  } else {
    if (state.soundOn) playCuteAlertSiren(false);
    triggerVibration(false);
    showBrowserNotification(
      `${sp.emoji} Heads up: ${sp.label} @ ${zName}`,
      `Avoid ${zName}! You're currently in ${zoneLabel(getZone(myZoneId), state.lang)}.`,
      false
    );
    showToast(`${sp.emoji} ${t('headsUpBanner')} ${zName}!`, 'amber');
  }
}

function openZoneSirenOverlay(alert) {
  state.activeSirenAlert = alert;
  const sp = getSpotter(alert.spotterType);
  const z = getZone(alert.zoneId);
  document.getElementById('siren-mascot').innerHTML = renderDeanSvg(96, alert.spotterType);
  document.getElementById('siren-title').textContent = `${sp.label.toUpperCase()} IN ${zoneLabel(z, state.lang).toUpperCase()}!`;
  document.getElementById('siren-subtitle').textContent = `Reported by ${alert.reporterName} • ${formatTimeAgo(alert.createdAt)}`;
  const noteEl = document.getElementById('siren-note');
  if (alert.note) {
    noteEl.textContent = `“${alert.note}”`;
    noteEl.classList.remove('hidden');
  } else {
    noteEl.classList.add('hidden');
  }

  const safeZones = (state.group.zones || []).filter((x) => x.id !== alert.zoneId).slice(0, 4);
  const wrap = document.getElementById('siren-escape-chips');
  wrap.innerHTML = safeZones
    .map((sz) => `<button class="mini-btn chip-sky" data-escape="${sz.id}">${sz.emoji} ${esc(zoneLabel(sz, state.lang))}</button>`)
    .join('');
  wrap.querySelectorAll('[data-escape]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      await moveMyZone(btn.dataset.escape);
      closeZoneSirenOverlay();
      showToast(`🏃 Escaped to ${zoneLabel(getZone(btn.dataset.escape), state.lang)}! Safe!`, 'green');
    })
  );
  document.getElementById('zone-siren-overlay').classList.remove('hidden');
}

function closeZoneSirenOverlay() {
  state.activeSirenAlert = null;
  document.getElementById('zone-siren-overlay').classList.add('hidden');
}

// ---------- Modals ----------
function openZoneModal(zoneId) {
  state.selectedZoneId = zoneId;
  const z = getZone(zoneId);
  if (!z) return;
  document.getElementById('zm-emoji').textContent = z.emoji;
  document.getElementById('zm-emoji').style.background = z.color;
  document.getElementById('zm-title').textContent = zoneLabel(z, state.lang);
  document.getElementById('zm-sub').textContent =
    state.userGps && Number.isFinite(z.lat)
      ? `~${Math.round(distanceQuick(state.userGps.lat, state.userGps.lng, z.lat, z.lng))}m away · radius ${z.radius || 55}m`
      : `Risk level: ${z.risk || 'low'} · ${z.radius || 55}m zone radius`;

  const activeAlert = (state.group.alerts || []).find((a) => a.status === 'active' && a.zoneId === zoneId);
  const alBox = document.getElementById('zm-alert-box');
  if (activeAlert) {
    const sp = getSpotter(activeAlert.spotterType);
    alBox.classList.remove('hidden');
    alBox.innerHTML = `<div class="alert-item-card" style="background:${sp.bg}">
      <div class="alert-item-head">
        ${renderDeanSvg(36, activeAlert.spotterType)}
        <div>
          <div class="alert-item-title">${sp.label} SPOTTED HERE!</div>
          <div class="small muted">by ${esc(activeAlert.reporterName)} · ${formatTimeAgo(activeAlert.createdAt)}</div>
        </div>
        <span class="alert-timer-pill">${formatCountdown(activeAlert.expiresAt)}</span>
      </div>
      ${activeAlert.note ? `<div class="alert-item-note">“${esc(activeAlert.note)}”</div>` : ''}
      <div class="alert-item-actions">
        <button class="mini-btn chip-yellow" id="zm-confirm-btn">+1 ${t('stillThere')} (+10)</button>
        <button class="mini-btn chip-mint" id="zm-clear-btn">✅ ${t('allClear')} (+10)</button>
      </div>
    </div>`;
    document.getElementById('zm-confirm-btn').onclick = () => {
      handleConfirmAlert(activeAlert.id);
      closeModal('zone-modal');
    };
    document.getElementById('zm-clear-btn').onclick = () => {
      handleClearAlert(activeAlert.id);
      closeModal('zone-modal');
    };
  } else {
    alBox.classList.add('hidden');
  }

  const members = (state.group.members || []).filter((m) => m.zoneId === zoneId);
  document.getElementById('zm-members').innerHTML = members.length
    ? members
        .map(
          (m) => `<span class="member-chip">${renderAvatarSvg(m.avatar, 24)} ${esc(m.name)}${m.id === state.profile?.memberId ? ' (You)' : ''}</span>`
        )
        .join('')
    : `<span class="muted small">${t('nobodyHere')}</span>`;

  document.getElementById('zone-modal').classList.remove('hidden');
  renderMap();
}

function distanceQuick(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function openReportModal(defaultZoneId = null) {
  const myId = state.profile?.memberId;
  if (myId) {
    const myActive = (state.group?.alerts || []).find((a) => a.status === 'active' && a.reporterId === myId);
    if (myActive) {
      const z = getZone(myActive.zoneId);
      showToast(`⏳ Ek time pe sirf 1 alert! Tumhara ${zoneLabel(z, state.lang)} wala alert abhi active hai.`, 'amber');
      return;
    }
  }
  const zones = state.group.zones || [];
  const zoneSel = document.getElementById('rep-zone-select');
  const headSel = document.getElementById('rep-heading-select');

  zoneSel.innerHTML = zones
    .map((z) => `<option value="${z.id}">${z.emoji} ${esc(zoneLabel(z, state.lang))}</option>`)
    .join('');
  zoneSel.value = defaultZoneId || getMyZoneId() || zones[0].id;

  headSel.innerHTML =
    `<option value="">— Unknown / Staying here —</option>` +
    zones.map((z) => `<option value="${z.id}">→ ${z.emoji} ${esc(zoneLabel(z, state.lang))}</option>`).join('');

  document.getElementById('report-mascot').innerHTML = renderDeanSvg(52, state.selectedSpotter);

  const spWrap = document.getElementById('spotter-picker');
  spWrap.innerHTML = SPOTTERS.map(
    (s) => `<button type="button" class="pick-pill ${state.selectedSpotter === s.id ? 'active' : ''}" data-spotter="${s.id}">
      <span style="font-size:1.3rem">${s.emoji}</span>
      <span>${state.lang === 'hi' ? s.labelHi : s.label}</span>
    </button>`
  ).join('');
  spWrap.querySelectorAll('.pick-pill').forEach((b) =>
    b.addEventListener('click', () => {
      state.selectedSpotter = b.dataset.spotter;
      spWrap.querySelectorAll('.pick-pill').forEach((x) => x.classList.toggle('active', x.dataset.spotter === state.selectedSpotter));
      document.getElementById('report-mascot').innerHTML = renderDeanSvg(52, state.selectedSpotter);
    })
  );

  const moodWrap = document.getElementById('mood-picker');
  moodWrap.innerHTML = MOODS.map(
    (m) => `<button type="button" class="pick-pill ${state.selectedMood === m.id ? 'active' : ''}" data-mood="${m.id}">
      <span style="font-size:1.15rem">${m.emoji}</span>
      <span>${state.lang === 'hi' ? m.labelHi : m.label}</span>
    </button>`
  ).join('');
  moodWrap.querySelectorAll('.pick-pill').forEach((b) =>
    b.addEventListener('click', () => {
      state.selectedMood = b.dataset.mood;
      moodWrap.querySelectorAll('.pick-pill').forEach((x) => x.classList.toggle('active', x.dataset.mood === state.selectedMood));
    })
  );

  const qnWrap = document.getElementById('quick-notes-row');
  qnWrap.innerHTML = QUICK_NOTES.map((q) => {
    const txt = state.lang === 'hi' ? q.hi : q.en;
    return `<button type="button" class="qnote">${esc(txt)}</button>`;
  }).join('');
  qnWrap.querySelectorAll('.qnote').forEach((b) =>
    b.addEventListener('click', () => {
      document.getElementById('rep-note-input').value = b.textContent;
    })
  );

  document.getElementById('report-modal').classList.remove('hidden');
}

function openJoinModal(presetCode = null) {
  document.getElementById('join-code').value = presetCode || state.group?.code || 'DEAN26';
  if (state.profile?.name) document.getElementById('join-name').value = state.profile.name;

  const zoneSel = document.getElementById('join-zone');
  zoneSel.innerHTML = (state.group?.zones || [])
    .map((z) => `<option value="${z.id}">${z.emoji} ${esc(zoneLabel(z, state.lang))}</option>`)
    .join('');
  zoneSel.value = state.profile?.zoneId || 'ground';

  const avWrap = document.getElementById('avatar-picker');
  state.selectedAvatar = state.profile?.avatar || 'chai';
  avWrap.innerHTML = AVATARS.map(
    (a) => `<button type="button" class="av-choice ${state.selectedAvatar === a.id ? 'active' : ''}" data-av="${a.id}">
      ${renderAvatarSvg(a.id, 46)}
      <span>${state.lang === 'hi' ? a.nameHi : a.name}</span>
    </button>`
  ).join('');
  avWrap.querySelectorAll('.av-choice').forEach((b) =>
    b.addEventListener('click', () => {
      state.selectedAvatar = b.dataset.av;
      avWrap.querySelectorAll('.av-choice').forEach((x) => x.classList.toggle('active', x.dataset.av === state.selectedAvatar));
    })
  );

  document.getElementById('join-modal').classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id)?.classList.add('hidden');
}

// ---------- Actions ----------
async function moveMyZone(zoneId, gps = null) {
  if (!state.profile) return;
  state.profile.zoneId = zoneId;
  saveJson(PROFILE_KEY, state.profile);
  const res = await store.updateMemberZone(state.profile.memberId, zoneId, gps);
  if (res?.group) {
    state.group = res.group;
    renderAll();
  }
}

async function handleConfirmAlert(alertId) {
  const res = await store.confirmAlert(alertId, state.profile?.memberId);
  if (res?.group) {
    state.group = res.group;
    renderAll();
  }
  showToast('👍 Confirmed! +10 coins added to your score!', 'amber');
}

async function handleClearAlert(alertId) {
  const res = await store.clearAlert(
    alertId,
    state.profile?.name || 'Squad',
    state.profile?.avatar || 'chai',
    state.profile?.memberId
  );
  if (res?.group) {
    state.group = res.group;
    renderAll();
  }
  if (state.soundOn) playSafeChime();
  closeZoneSirenOverlay();
  showToast('✅ All Clear! +10 coins earned!', 'green');
}

async function toggleAutoGps() {
  if (state.gpsAutoOn) {
    if (state.gpsWatchId !== null && navigator.geolocation) navigator.geolocation.clearWatch(state.gpsWatchId);
    state.gpsWatchId = null;
    state.gpsAutoOn = false;
    applyI18n();
    showToast('GPS switched to manual zone mode');
    return;
  }
  if (!navigator.geolocation) {
    showToast('GPS not available on this device', 'amber');
    return;
  }
  try {
    showToast('Checking live GPS location...');
    const pos = await getCurrentGpsOnce();
    state.userGps = pos;
    state.gpsAutoOn = true;
    const hit = detectClosestZone(pos.lat, pos.lng, state.group.zones);
    if (hit) {
      await moveMyZone(hit.zone.id, pos);
      showToast(`📡 GPS locked: ${zoneLabel(hit.zone, state.lang)} (${hit.distance}m)`, 'green');
    }
    state.gpsWatchId = navigator.geolocation.watchPosition(
      (p) => {
        state.userGps = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) };
        const nearest = detectClosestZone(state.userGps.lat, state.userGps.lng, state.group.zones);
        if (nearest && nearest.insideRadius && nearest.zone.id !== getMyZoneId()) {
          moveMyZone(nearest.zone.id, state.userGps);
          showToast(`📍 Entered ${zoneLabel(nearest.zone, state.lang)}`);
        } else if (state.mapMode === 'gps') {
          renderMap();
        }
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 6000 }
    );
    applyI18n();
    renderMap();
  } catch (err) {
    showToast(`GPS permission needed (${err.message || 'denied'})`, 'amber');
  }
}

async function calibrateCampusGps() {
  try {
    showToast('Locking your real campus GPS center...');
    const pos = await getCurrentGpsOnce();
    state.userGps = pos;
    const offsets = state.group.zones.map((z) => {
      const dLat = Number.isFinite(z.dLat) ? z.dLat : ((z.lat - state.group.campusCenter.lat) || 0);
      const dLng = Number.isFinite(z.dLng) ? z.dLng : ((z.lng - state.group.campusCenter.lng) || 0);
      return {
        ...z,
        dLat,
        dLng,
        lat: Number((pos.lat + dLat).toFixed(6)),
        lng: Number((pos.lng + dLng).toFixed(6))
      };
    });
    const res = await store.saveZones({
      campusCenter: { lat: pos.lat, lng: pos.lng, calibrated: true },
      zones: offsets
    });
    if (res?.group) {
      state.group = res.group;
      zonesEditorDirty = false;
      renderAll();
    }
    showToast('✅ Real college campus coordinates locked!', 'green');
  } catch {
    showToast('Could not read GPS — allow location permission!', 'amber');
  }
}

function triggerDemoPatrol() {
  const myZoneId = getMyZoneId();
  const sampleAlerts = [
    { zoneId: myZoneId, spotterType: 'dean', note: 'Demo Alert! Ground ki taraf aa rahe hain, bhaago!' },
    { zoneId: 'canteen', spotterType: 'hod', note: 'Chai stall pe checking chal rahi hai!' },
    { zoneId: 'main-gate', spotterType: 'proctor', note: 'ID cards check ho rahe hain gate pe!' }
  ];
  const pick = sampleAlerts[Math.floor(Math.random() * sampleAlerts.length)];
  store.reportAlert({
    zoneId: pick.zoneId,
    spotterType: pick.spotterType,
    headingToZoneId: pick.zoneId === 'ground' ? 'canteen' : 'ground',
    mood: 'angry',
    note: pick.note,
    reporterId: 'bot-kittu',
    reporterName: 'Kittu (Demo)',
    reporterAvatar: 'hoodie'
  });
}

function switchTab(tab) {
  state.activeTab = tab;
  document.querySelectorAll('.tab-view').forEach((el) => el.classList.remove('active'));
  document.getElementById(`view-${tab}`)?.classList.add('active');
  document.querySelectorAll('.dock-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'feed') {
    state.lastReadMsgCount = state.group?.messages?.length || 0;
    document.getElementById('chat-unread-badge')?.classList.add('hidden');
  }
  if (tab === 'map') {
    renderMap();
    invalidateLiveMap();
  }
  if (tab === 'score') renderScoreboard();
  if (tab === 'squad') renderSquad();
  if (tab === 'profile') renderProfileTab();
}

function bindEvents() {
  document.querySelectorAll('.dock-btn').forEach((btn) =>
    btn.addEventListener('click', () => switchTab(btn.dataset.tab))
  );

  document.getElementById('group-pill').addEventListener('click', () => switchTab('squad'));
  document.getElementById('hud-coin-pill').addEventListener('click', () => switchTab('score'));
  document.getElementById('btn-open-full-score').addEventListener('click', () => switchTab('score'));
  document.getElementById('btn-inline-all-score')?.addEventListener('click', () => switchTab('score'));
  document.getElementById('btn-spot-for-points').addEventListener('click', () => openReportModal());
  document.getElementById('hud-action-strip').addEventListener('click', () => openReportModal());
  document.getElementById('btn-flag-spot').addEventListener('click', () => openReportModal());
  document.getElementById('hud-role-badge').addEventListener('click', () => openZoneModal(getMyZoneId()));
  document.getElementById('my-zone-chip').addEventListener('click', () => openZoneModal(getMyZoneId()));

  document.getElementById('lang-btn').addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'hi' : 'en';
    state.settings.lang = state.lang;
    saveJson(SETTINGS_KEY, state.settings);
    renderAll();
  });
  document.getElementById('sound-btn').addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    state.settings.soundOn = state.soundOn;
    saveJson(SETTINGS_KEY, state.settings);
    applyI18n();
    showToast(state.soundOn ? '🔊 Siren sound ON' : '🔇 Alert sound muted');
  });
  document.getElementById('notif-btn').addEventListener('click', async () => {
    const perm = await requestNotificationPermission();
    updateNotifButton();
    if (perm === 'granted') {
      showBrowserNotification('Namune Radar Ready! 🔔', 'Dean aapke zone mein aate hi alarm bajega!', false);
      showToast('🔔 Push alerts enabled!', 'green');
    } else if (perm === 'denied') {
      showToast('Browser blocked notifications — enable in site settings!', 'amber');
    }
  });

  document.getElementById('btn-map-toggle').addEventListener('click', () => {
    state.mapMode = state.mapMode === 'live' ? 'gps' : 'live';
    applyI18n();
    renderMap();
    showToast(state.mapMode === 'live' ? '🗺️ Real Campus Map' : '📡 Radar View');
  });
  document.getElementById('btn-sat-toggle')?.addEventListener('click', () => {
    const mode = toggleRealMapStyle();
    applyI18n();
    showToast(mode === 'satellite' ? '🛰️ Satellite View' : '🗺️ Street Map');
  });
  document.getElementById('btn-fit-zones')?.addEventListener('click', () => {
    fitAllZones(state.group, state.userGps);
    showToast('🎯 All campus zones centered!', 'green');
  });
  document.getElementById('btn-gps-auto').addEventListener('click', async () => {
    await toggleAutoGps();
    if (state.userGps) fitAllZones(state.group, state.userGps);
  });
  document.getElementById('btn-live-loc-chip')?.addEventListener('click', async () => {
    await toggleAutoGps();
    if (state.userGps) fitAllZones(state.group, state.userGps);
  });

  // Student Feedback Modal
  let fbRating = 5;
  document.getElementById('btn-open-feedback')?.addEventListener('click', () => {
    document.getElementById('feedback-modal').classList.remove('hidden');
  });
  document.querySelectorAll('#fb-stars [data-star]').forEach((btn) => {
    btn.addEventListener('click', () => {
      fbRating = Number(btn.dataset.star) || 5;
      document.querySelectorAll('#fb-stars [data-star]').forEach((x) =>
        x.classList.toggle('active', Number(x.dataset.star) === fbRating)
      );
    });
  });
  document.getElementById('feedback-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = document.getElementById('fb-text').value.trim();
    const category = document.getElementById('fb-category').value;
    if (!text) return;
    try {
      const code = state.group?.code || 'DEAN26';
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}/feedback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderId: state.profile?.memberId || '',
          senderName: state.profile?.name || 'Student',
          category,
          rating: fbRating,
          zoneId: getMyZoneId(),
          text
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not send feedback');
      document.getElementById('fb-text').value = '';
      closeModal('feedback-modal');
      showToast('🙏 Thanks bhai! Feedback Owner ko bhej diya!', 'green');
    } catch (err) {
      showToast(err.message || 'Feedback failed', 'amber');
    }
  });

  document.querySelectorAll('[data-close]').forEach((btn) =>
    btn.addEventListener('click', () => closeModal(btn.dataset.close))
  );
  document.querySelectorAll('.modal').forEach((m) =>
    m.addEventListener('click', (e) => {
      if (e.target === m && m.id !== 'join-modal') m.classList.add('hidden');
    })
  );

  document.getElementById('zm-im-here').addEventListener('click', async () => {
    if (!state.selectedZoneId) return;
    await moveMyZone(state.selectedZoneId);
    closeModal('zone-modal');
    showToast(`📍 Moved to ${zoneLabel(getZone(state.selectedZoneId), state.lang)}`, 'green');
  });
  document.getElementById('zm-spot-here').addEventListener('click', () => {
    closeModal('zone-modal');
    openReportModal(state.selectedZoneId);
  });

  document.getElementById('report-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const zoneId = document.getElementById('rep-zone-select').value;
    const headingToZoneId = document.getElementById('rep-heading-select').value || null;
    const note = document.getElementById('rep-note-input').value.trim();
    try {
      const res = await store.reportAlert({
        zoneId,
        spotterType: state.selectedSpotter,
        headingToZoneId,
        mood: state.selectedMood,
        note,
        reporterId: state.profile?.memberId,
        reporterName: state.profile?.name || 'SecretSpy',
        reporterAvatar: state.profile?.avatar || 'chai'
      });
      document.getElementById('rep-note-input').value = '';
      closeModal('report-modal');
      if (res?.group) {
        state.group = res.group;
        renderAll();
      }
      showToast(`🚨 Alert sent! Dusra student confirm karega tabhi +25 coins (nahi toh -15 penalty!)`, 'amber');
    } catch (err) {
      closeModal('report-modal');
      showToast(`⏳ ${err.message || 'Active alert pehle clear hone do!'}`, 'amber');
    }
  });

  document.getElementById('siren-escape-btn').addEventListener('click', () => {
    closeZoneSirenOverlay();
    showToast('Stay safe & chill! 🏃', 'green');
  });
  document.getElementById('siren-clear-btn').addEventListener('click', () => {
    if (state.activeSirenAlert) handleClearAlert(state.activeSirenAlert.id);
    else closeZoneSirenOverlay();
  });

  document.getElementById('prof-random-btn')?.addEventListener('click', () => {
    const inp = document.getElementById('prof-rename-input');
    if (inp) inp.value = randomSpyAlias();
  });

  document.getElementById('prof-rename-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newName = document.getElementById('prof-rename-input').value.trim();
    if (!newName || !state.profile) {
      openJoinModal(state.group?.code);
      return;
    }
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(state.group.code)}/member/${encodeURIComponent(state.profile.memberId)}/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, avatar: profAvatarSelected || state.profile.avatar })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update profile');
      state.profile.name = newName;
      state.profile.avatar = profAvatarSelected || state.profile.avatar;
      saveJson(PROFILE_KEY, state.profile);
      const me = getMe();
      if (me) {
        me.name = state.profile.name;
        me.avatar = state.profile.avatar;
      }
      renderAll();
      showToast(`🎭 Secret name updated to "${newName}"!`, 'green');
    } catch (err) {
      showToast(err.message, 'amber');
    }
  });

  document.getElementById('btn-prof-logout')?.addEventListener('click', () => {
    localStorage.removeItem(PROFILE_KEY);
    state.profile = null;
    const grid = document.getElementById('prof-avatar-grid');
    if (grid) delete grid.dataset.ready;
    openJoinModal(state.group?.code);
  });

  document.getElementById('btn-random-alias')?.addEventListener('click', () => {
    document.getElementById('join-name').value = randomSpyAlias();
  });
  document.getElementById('btn-random-rename')?.addEventListener('click', () => {
    document.getElementById('rename-input').value = randomSpyAlias();
  });

  // Open Rename Secret Identity Modal
  let renameAvatar = state.profile?.avatar || 'chai';
  document.getElementById('btn-open-rename')?.addEventListener('click', () => {
    document.getElementById('rename-input').value = state.profile?.name || '';
    renameAvatar = state.profile?.avatar || 'chai';
    const wrap = document.getElementById('rename-avatar-picker');
    wrap.innerHTML = AVATARS.map(
      (a) => `<button type="button" class="av-choice ${renameAvatar === a.id ? 'active' : ''}" data-rav="${a.id}">
        ${renderAvatarSvg(a.id, 44)}
        <span>${state.lang === 'hi' ? a.nameHi : a.name}</span>
      </button>`
    ).join('');
    wrap.querySelectorAll('.av-choice').forEach((b) =>
      b.addEventListener('click', () => {
        renameAvatar = b.dataset.rav;
        wrap.querySelectorAll('.av-choice').forEach((x) => x.classList.toggle('active', x.dataset.rav === renameAvatar));
      })
    );
    document.getElementById('rename-modal').classList.remove('hidden');
  });

  document.getElementById('rename-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const newName = document.getElementById('rename-input').value.trim();
    if (!newName || !state.profile) return;
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(state.group.code)}/member/${encodeURIComponent(state.profile.memberId)}/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName, avatar: renameAvatar })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not rename');
      state.profile.name = newName;
      state.profile.avatar = renameAvatar;
      saveJson(PROFILE_KEY, state.profile);
      const me = getMe();
      if (me) {
        me.name = newName;
        me.avatar = renameAvatar;
      }
      closeModal('rename-modal');
      renderAll();
      showToast(`🎭 Identity changed to "${newName}"!`, 'green');
    } catch (err) {
      showToast(err.message, 'amber');
    }
  });

  document.getElementById('join-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = document.getElementById('join-error');
    if (errEl) errEl.textContent = '';
    const username = (document.getElementById('join-username')?.value || '').trim().toLowerCase();
    const pin = (document.getElementById('join-pin')?.value || '').trim();
    const name = document.getElementById('join-name').value.trim() || randomSpyAlias();
    const zoneId = document.getElementById('join-zone').value || state.group?.zones?.[0]?.id || 'main-gate';
    const code = (document.getElementById('join-code').value || 'DEAN26').toUpperCase().replace(/[^A-Z0-9]/g, '');

    try {
      state.group = await store.loadOrCreateGroup(code);
      if (store.mode === 'server') {
        const res = await fetch(`/api/groups/${encodeURIComponent(code)}/auth`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, pin, name, avatar: state.selectedAvatar, zoneId })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Login failed');
        state.profile = {
          memberId: data.member.id,
          username,
          name: data.member.name,
          avatar: data.member.avatar,
          zoneId: data.member.zoneId,
          groupCode: code
        };
        state.group = data.group;
        saveJson(PROFILE_KEY, state.profile);
      } else {
        const memberId = state.profile?.memberId || 'm-' + Math.random().toString(36).slice(2, 10);
        state.profile = { memberId, username, name, avatar: state.selectedAvatar, zoneId, groupCode: state.group.code };
        saveJson(PROFILE_KEY, state.profile);
        const joined = await store.joinMember({ memberId, name, avatar: state.selectedAvatar, zoneId });
        if (joined?.group) state.group = joined.group;
      }

      (state.group.alerts || []).forEach((a) => state.seenAlertIds.add(a.id));
      history.replaceState({}, '', `/?group=${encodeURIComponent(state.group.code)}`);
      closeModal('join-modal');
      renderAll();
      showToast(`🎭 Logged in as ${state.profile.name}! (Private ID hidden)`, 'green');
    } catch (err) {
      if (errEl) errEl.textContent = err.message;
      else showToast(err.message, 'red');
    }
  });

  document.getElementById('btn-copy-link').addEventListener('click', async () => {
    const link = inviteUrl();
    try { await navigator.clipboard.writeText(link); } catch {
      const inp = document.getElementById('invite-link-input');
      inp.select();
      document.execCommand('copy');
    }
    const btn = document.getElementById('btn-copy-link');
    btn.textContent = t('copied');
    setTimeout(() => (btn.textContent = t('copyLink')), 1500);
    showToast('🔗 Invite link copied!', 'green');
  });

  document.getElementById('btn-whatsapp').addEventListener('click', () => {
    const link = inviteUrl();
    const msg = `🚨 Join "${state.group.name}" Dean Alert Squad on Namune Radar!\nTap to join & compete on the Top Spies Scoreboard:\n${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank');
  });

  document.getElementById('btn-native-share').addEventListener('click', async () => {
    const link = inviteUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Namune Radar — Dean Alert Squad', text: `Join ${state.group.name}!`, url: link });
      } catch {}
    } else {
      document.getElementById('btn-copy-link').click();
    }
  });

  const switchBtn = document.getElementById('btn-switch-group');
  if (switchBtn) {
    switchBtn.addEventListener('click', () => {
      document.getElementById('switch-code-input').value = '';
      document.getElementById('switch-modal').classList.remove('hidden');
    });
  }

  document.getElementById('btn-do-join-code')?.addEventListener('click', async () => {
    const code = document.getElementById('switch-code-input').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code) return;
    await switchToGroup(code);
    closeModal('switch-modal');
  });

  document.getElementById('create-group-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('new-group-name').value.trim();
    const collegeName = document.getElementById('new-college-name').value.trim();
    const g = await store.createGroup(name, collegeName);
    await switchToGroup(g.code);
    closeModal('switch-modal');
    showToast(`✨ Squad "${g.name}" created! Code: ${g.code}`, 'green');
  });

  // One-tap quick student chat callouts
  document.querySelectorAll('[data-qchat]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.qchat;
      const res = await store.sendMessage({
        senderId: state.profile?.memberId,
        senderName: state.profile?.name || 'Student',
        avatar: state.profile?.avatar || 'chai',
        zoneId: getMyZoneId(),
        text
      });
      if (res?.group) {
        state.group = res.group;
        renderFeed();
      }
      showToast('💬 Sent to squad!', 'green');
    });
  });

  ['mobile', 'side', 'inline'].forEach((kind) => {
    const form = document.getElementById(`chat-form-${kind}`);
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = document.getElementById(`chat-input-${kind}`);
      const text = inp.value.trim();
      if (!text) return;
      inp.value = '';
      const res = await store.sendMessage({
        senderId: state.profile?.memberId,
        senderName: state.profile?.name || 'Namuna',
        avatar: state.profile?.avatar || 'chai',
        zoneId: getMyZoneId(),
        text
      });
      if (res?.group) {
        state.group = res.group;
        renderFeed();
      }
    });
  });
}

async function switchToGroup(code) {
  const g = await store.loadOrCreateGroup(code);
  state.group = g;
  state.seenAlertIds = new Set((g.alerts || []).map((a) => a.id));
  if (state.profile) {
    state.profile.groupCode = g.code;
    saveJson(PROFILE_KEY, state.profile);
    const joined = await store.joinMember({
      memberId: state.profile.memberId,
      name: state.profile.name,
      avatar: state.profile.avatar,
      zoneId: getMyZoneId()
    });
    if (joined?.group) state.group = joined.group;
  }
  history.replaceState({}, '', `/?group=${encodeURIComponent(g.code)}`);
  zonesEditorDirty = false;
  renderAll();
  switchTab('squad');
}

function startTicker() {
  setInterval(() => {
    document.querySelectorAll('[data-expires]').forEach((el) => {
      const exp = Number(el.dataset.expires);
      if (exp) el.textContent = formatCountdown(exp);
    });
  }, 1000);
}

function setSplashProgress(pct, label) {
  const fill = document.getElementById('splash-bar-fill');
  const txt = document.getElementById('splash-pct');
  const cap = document.querySelector('.splash-caption');
  if (fill) fill.style.width = `${Math.max(8, Math.min(100, pct))}%`;
  if (txt) txt.textContent = `${Math.round(pct)}%`;
  if (cap && label) cap.textContent = label;
}

function hideSplash() {
  const splash = document.getElementById('loading-splash');
  if (!splash) return;
  setSplashProgress(100, 'Ready! Bhaago bhaago! 🚀');
  setTimeout(() => {
    splash.classList.add('fade-out');
    invalidateLiveMap();
    setTimeout(() => {
      splash.remove();
      invalidateLiveMap();
    }, 500);
  }, 380);
}

async function bootstrap() {
  initServiceWorker();
  bindEvents();
  setSplashProgress(28, 'Connecting to college radar...');

  await store.detectBackend();
  state.serverInfo = await store.fetchServerInfo();
  setSplashProgress(58, 'Loading campus zones...');

  store.subscribe((group) => {
    state.group = group;
    renderAll();
  });

  store.onAlertCreated = (alert, group) => {
    state.group = group;
    renderAll();
    handleIncomingAlert(alert, group);
  };

  store.onAlertCleared = (alert, group) => {
    state.group = group;
    if (state.activeSirenAlert?.id === alert?.id) closeZoneSirenOverlay();
    renderAll();
  };

  const urlParams = new URLSearchParams(location.search);
  const urlGroupCode = urlParams.get('group')?.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const initialCode = urlGroupCode || state.profile?.groupCode || state.serverInfo.primaryGroup || 'DEAN26';

  state.group = await store.loadOrCreateGroup(initialCode);
  (state.group.alerts || []).forEach((a) => state.seenAlertIds.add(a.id));
  setSplashProgress(84, 'Syncing Top Spies scoreboard...');

  if (state.profile && state.profile.name) {
    const joined = await store.joinMember({
      memberId: state.profile.memberId,
      name: state.profile.name,
      avatar: state.profile.avatar,
      zoneId: state.profile.zoneId || 'ground'
    });
    if (joined?.group) state.group = joined.group;
    renderAll();
  } else {
    renderAll();
    openJoinModal(initialCode);
  }

  hideSplash();
  startTicker();
}

bootstrap().catch((err) => {
  console.error('Failed to boot Namune Radar:', err);
  showToast('Startup issue: ' + err.message, 'red');
});

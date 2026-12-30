import { createDefaultZones } from './data.js';

const STORAGE_KEY = 'namune_radar_local_v1';
const CHANNEL_NAME = 'namune_radar_sync_v1';

function createLocalSeed(code = 'NAMUNE26', name = 'Backbenchers Gang', collegeName = 'Apna Mast College') {
  const now = Date.now();
  return {
    code,
    name,
    collegeName,
    createdAt: now,
    alertTtlMinutes: 12,
    campusCenter: { lat: 28.6139, lng: 77.2090, calibrated: false },
    zones: createDefaultZones(28.6139, 77.2090),
    members: [
      { id: 'bot-kittu', name: 'Kittu', avatar: 'hoodie', zoneId: 'admin', lastSeen: now, online: true, isBot: true, alertsSent: 9, confirmsGiven: 4, clearsGiven: 3, points: 295 },
      { id: 'bot-rohan', name: 'Rohan', avatar: 'chai', zoneId: 'canteen', lastSeen: now, online: true, isBot: true, alertsSent: 7, confirmsGiven: 5, clearsGiven: 2, points: 245 },
      { id: 'bot-priya', name: 'Priya', avatar: 'specs', zoneId: 'library', lastSeen: now, online: true, isBot: true, alertsSent: 5, confirmsGiven: 6, clearsGiven: 1, points: 195 },
      { id: 'bot-bunty', name: 'Bunty', avatar: 'cricket', zoneId: 'ground', lastSeen: now, online: true, isBot: true, alertsSent: 4, confirmsGiven: 3, clearsGiven: 2, points: 150 },
      { id: 'bot-neha', name: 'Neha', avatar: 'scooty', zoneId: 'parking', lastSeen: now, online: true, isBot: true, alertsSent: 2, confirmsGiven: 2, clearsGiven: 1, points: 80 }
    ],
    alerts: [],
    messages: [
      {
        id: 'msg-w1',
        type: 'system',
        senderName: 'Namune Radar',
        avatar: 'dean',
        text: 'Squad ready! Ground mein chill karo — Dean dikhe toh turant ALERT dabana.',
        timestamp: now - 1000 * 60 * 10
      },
      {
        id: 'msg-w2',
        type: 'chat',
        senderId: 'bot-rohan',
        senderName: 'Rohan',
        avatar: 'chai',
        zoneId: 'canteen',
        text: 'Canteen mein garam samosa nikla hai, safe hai aa jao ☕',
        timestamp: now - 1000 * 60 * 3
      }
    ]
  };
}

function readLocalDb() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.groups) return parsed;
    }
  } catch {
    // Ignore
  }
  const db = { groups: { NAMUNE26: createLocalSeed() } };
  writeLocalDb(db);
  return db;
}

function writeLocalDb(db) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore
  }
}

export class CampusStore {
  constructor() {
    this.mode = 'unknown'; // 'server' | 'local'
    this.groupCode = null;
    this.eventSource = null;
    this.channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
    this.listeners = new Set();
    this.onAlertCreated = null;
    this.onAlertCleared = null;

    if (this.channel) {
      this.channel.onmessage = (e) => {
        if (this.mode !== 'local') return;
        const msg = e.data;
        if (!msg || msg.code !== this.groupCode) return;
        if (msg.type === 'alert_created') this.onAlertCreated?.(msg.alert, msg.group);
        if (msg.type === 'alert_cleared') this.onAlertCleared?.(msg.alert, msg.group);
        this.emit(msg.group, msg.type);
      };
    }
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(group, reason = 'update') {
    this.listeners.forEach((fn) => fn(group, reason));
  }

  async detectBackend() {
    if (location.protocol === 'file:') {
      this.mode = 'local';
      return false;
    }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1600);
      const res = await fetch('/api/health', { signal: ctrl.signal });
      clearTimeout(t);
      if (res.ok) {
        this.mode = 'server';
        return true;
      }
    } catch {
      // Fallback to local mode
    }
    this.mode = 'local';
    return false;
  }

  async fetchServerInfo() {
    if (this.mode !== 'server') return { lanUrls: [] };
    try {
      const res = await fetch('/api/info');
      if (res.ok) return await res.json();
    } catch {
      // Ignore
    }
    return { lanUrls: [] };
  }

  async loadOrCreateGroup(code, defaults = {}) {
    const clean = String(code || 'NAMUNE26').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'NAMUNE26';
    this.groupCode = clean;

    if (this.mode === 'server') {
      let res = await fetch(`/api/groups/${encodeURIComponent(clean)}`);
      if (res.status === 404) {
        res = await fetch('/api/groups', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: clean, ...defaults })
        });
      }
      if (!res.ok) throw new Error('Could not load group');
      const data = await res.json();
      this.connectSse(clean);
      return data.group;
    }

    const db = readLocalDb();
    if (!db.groups[clean]) {
      db.groups[clean] = createLocalSeed(clean, defaults.name || 'College Squad', defaults.collegeName || 'Apna Campus');
      writeLocalDb(db);
    }
    return db.groups[clean];
  }

  async createGroup(name, collegeName) {
    const words = ['CHILL', 'BUNK', 'CHAI', 'GANG', 'SQUAD', 'CAMP'];
    const code = `${words[Math.floor(Math.random() * words.length)]}${Math.floor(10 + Math.random() * 89)}`;
    if (this.mode === 'server') {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, name, collegeName })
      });
      if (!res.ok) throw new Error('Failed to create group');
      const data = await res.json();
      this.groupCode = data.group.code;
      this.connectSse(data.group.code);
      return data.group;
    }
    const db = readLocalDb();
    db.groups[code] = createLocalSeed(code, name, collegeName);
    writeLocalDb(db);
    this.groupCode = code;
    return db.groups[code];
  }

  connectSse(code) {
    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }
    if (this.mode !== 'server') return;
    this.cachedGroup = this.cachedGroup || null;
    const es = new EventSource(`/api/groups/${encodeURIComponent(code)}/events`);
    es.addEventListener('snapshot', (e) => {
      const data = JSON.parse(e.data);
      this.cachedGroup = data.group;
      this.emit(this.cachedGroup, 'snapshot');
    });
    es.addEventListener('group_update', (e) => {
      const data = JSON.parse(e.data);
      this.cachedGroup = data.group;
      this.emit(this.cachedGroup, data.reason || 'group_update');
    });
    // Lightweight delta events optimized for 500+ concurrent phones!
    es.addEventListener('member_delta', (e) => {
      if (!this.cachedGroup) return;
      const { member } = JSON.parse(e.data);
      if (!member) return;
      const idx = this.cachedGroup.members.findIndex((m) => m.id === member.id);
      if (idx >= 0) this.cachedGroup.members[idx] = member;
      else this.cachedGroup.members.push(member);
      this.emit(this.cachedGroup, 'member_delta');
    });
    es.addEventListener('message_delta', (e) => {
      if (!this.cachedGroup) return;
      const { message, replace } = JSON.parse(e.data);
      if (!message) return;
      const idx = this.cachedGroup.messages.findIndex((m) => m.id === message.id);
      if (replace && idx >= 0) this.cachedGroup.messages[idx] = message;
      else if (idx < 0) this.cachedGroup.messages.push(message);
      if (this.cachedGroup.messages.length > 120) this.cachedGroup.messages = this.cachedGroup.messages.slice(-120);
      this.emit(this.cachedGroup, 'message_delta');
    });
    es.addEventListener('announcement', (e) => {
      const data = JSON.parse(e.data);
      if (data.group) this.cachedGroup = data.group;
      else if (this.cachedGroup) this.cachedGroup.announcement = data.announcement;
      this.emit(this.cachedGroup, 'announcement');
    });
    es.addEventListener('alert_created', (e) => {
      const data = JSON.parse(e.data);
      if (data.group) {
        this.cachedGroup = data.group;
      } else if (this.cachedGroup && data.alert) {
        this.cachedGroup.alerts.forEach((a) => {
          if (a.status === 'active' && a.zoneId === data.alert.zoneId && a.spotterType === data.alert.spotterType) a.status = 'superseded';
        });
        this.cachedGroup.alerts.unshift(data.alert);
        if (data.reporter) {
          const i = this.cachedGroup.members.findIndex((m) => m.id === data.reporter.id);
          if (i >= 0) this.cachedGroup.members[i] = data.reporter;
        }
        if (data.message && !this.cachedGroup.messages.some((m) => m.id === data.message.id)) {
          this.cachedGroup.messages.push(data.message);
        }
      }
      this.emit(this.cachedGroup, 'alert_created');
      this.onAlertCreated?.(data.alert, this.cachedGroup);
    });
    es.addEventListener('alert_updated', (e) => {
      const data = JSON.parse(e.data);
      if (data.group) {
        this.cachedGroup = data.group;
      } else if (this.cachedGroup && data.alert) {
        const ai = this.cachedGroup.alerts.findIndex((a) => a.id === data.alert.id);
        if (ai >= 0) this.cachedGroup.alerts[ai] = data.alert;
        (data.updatedMembers || []).forEach((um) => {
          const mi = this.cachedGroup.members.findIndex((m) => m.id === um.id);
          if (mi >= 0) this.cachedGroup.members[mi] = um;
        });
      }
      this.emit(this.cachedGroup, 'alert_updated');
    });
    es.addEventListener('alert_cleared', (e) => {
      const data = JSON.parse(e.data);
      if (data.group) {
        this.cachedGroup = data.group;
      } else if (this.cachedGroup && data.alert) {
        const ai = this.cachedGroup.alerts.findIndex((a) => a.id === data.alert.id);
        if (ai >= 0) this.cachedGroup.alerts[ai] = data.alert;
        if (data.cleaner) {
          const mi = this.cachedGroup.members.findIndex((m) => m.id === data.cleaner.id);
          if (mi >= 0) this.cachedGroup.members[mi] = data.cleaner;
        }
        if (data.message && !this.cachedGroup.messages.some((m) => m.id === data.message.id)) {
          this.cachedGroup.messages.push(data.message);
        }
      }
      this.emit(this.cachedGroup, 'alert_cleared');
      this.onAlertCleared?.(data.alert, this.cachedGroup);
    });
    this.eventSource = es;
  }

  async joinMember(payload) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Join failed');
      const data = await res.json();
      return data;
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    let existing = group.members.find((m) => m.id === payload.memberId);
    const now = Date.now();
    if (existing) {
      Object.assign(existing, { name: payload.name, avatar: payload.avatar, zoneId: payload.zoneId, lastSeen: now, online: true });
      existing.alertsSent = existing.alertsSent || 0;
      existing.confirmsGiven = existing.confirmsGiven || 0;
      existing.clearsGiven = existing.clearsGiven || 0;
      existing.points = existing.points || 0;
    } else {
      existing = { id: payload.memberId, name: payload.name, avatar: payload.avatar, zoneId: payload.zoneId, lastSeen: now, online: true, alertsSent: 0, confirmsGiven: 0, clearsGiven: 0, points: 0 };
      group.members.push(existing);
      group.messages.push({
        id: 'msg-' + Math.random().toString(36).slice(2, 9),
        type: 'system',
        senderName: 'Namune Radar',
        avatar: payload.avatar,
        text: `${payload.name} squad mein join ho gaya! 👀`,
        timestamp: now
      });
    }
    writeLocalDb(db);
    this.broadcastLocal('group_update', { group });
    return { member: existing, group };
  }

  async updateMemberZone(memberId, zoneId, gps = null) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/member/${encodeURIComponent(memberId)}/zone`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zoneId, ...(gps || {}) })
      });
      if (!res.ok) throw new Error('Zone update failed');
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const m = group.members.find((x) => x.id === memberId);
    if (m) {
      m.zoneId = zoneId;
      m.lastSeen = Date.now();
      if (gps) m.gps = gps;
    }
    writeLocalDb(db);
    this.broadcastLocal('member_moved', { group });
    return { member: m, group };
  }

  async reportAlert(payload) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/alerts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Alert failed');
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const zone = group.zones.find((z) => z.id === payload.zoneId);
    const now = Date.now();
    const alert = {
      id: 'al-' + Math.random().toString(36).slice(2, 9),
      zoneId: zone.id,
      zoneName: zone.name,
      zoneNameHi: zone.nameHi,
      spotterType: payload.spotterType || 'dean',
      headingToZoneId: payload.headingToZoneId || null,
      note: payload.note || '',
      mood: payload.mood || 'angry',
      reporterId: payload.reporterId,
      reporterName: payload.reporterName,
      reporterAvatar: payload.reporterAvatar,
      status: 'active',
      createdAt: now,
      expiresAt: now + (group.alertTtlMinutes || 12) * 60000,
      confirmations: 1,
      confirmedBy: [payload.reporterId]
    };
    group.alerts.forEach((a) => {
      if (a.status === 'active' && a.zoneId === alert.zoneId && a.spotterType === alert.spotterType) a.status = 'superseded';
    });
    group.alerts.unshift(alert);
    const reporter = group.members.find((m) => m.id === payload.reporterId);
    if (reporter) {
      reporter.alertsSent = (reporter.alertsSent || 0) + 1;
      reporter.points = (reporter.points || 0) + 25;
    }
    group.messages.push({
      id: 'msg-' + Math.random().toString(36).slice(2, 9),
      type: 'alert',
      alertId: alert.id,
      senderName: alert.reporterName,
      avatar: alert.reporterAvatar,
      zoneId: alert.zoneId,
      spotterType: alert.spotterType,
      text: `🚨 ${alert.spotterType.toUpperCase()} SPOTTED at ${zone.name}! (+25 coins)${alert.note ? ` — "${alert.note}"` : ''}`,
      timestamp: now
    });
    writeLocalDb(db);
    this.broadcastLocal('alert_created', { alert, group });
    this.onAlertCreated?.(alert, group);
    return { alert, group };
  }

  async confirmAlert(alertId, memberId) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/alerts/${encodeURIComponent(alertId)}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberId })
      });
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const al = group.alerts.find((a) => a.id === alertId);
    if (al) {
      al.confirmedBy = al.confirmedBy || [];
      if (memberId && !al.confirmedBy.includes(memberId)) {
        al.confirmedBy.push(memberId);
        const confirmer = group.members.find((m) => m.id === memberId);
        if (confirmer) {
          confirmer.confirmsGiven = (confirmer.confirmsGiven || 0) + 1;
          confirmer.points = (confirmer.points || 0) + 10;
        }
        const orig = group.members.find((m) => m.id === al.reporterId);
        if (orig && orig.id !== memberId) orig.points = (orig.points || 0) + 5;
      }
      al.confirmations = (al.confirmations || 1) + 1;
      al.expiresAt = Math.max(al.expiresAt, Date.now() + 8 * 60000);
    }
    writeLocalDb(db);
    this.broadcastLocal('alert_updated', { alert: al, group });
    return { alert: al, group };
  }

  async clearAlert(alertId, memberName, avatar, memberId = null) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/alerts/${encodeURIComponent(alertId)}/clear`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberName, avatar, memberId })
      });
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const al = group.alerts.find((a) => a.id === alertId);
    if (al) {
      al.status = 'cleared';
      al.clearedAt = Date.now();
      al.clearedBy = memberName;
      if (memberId) {
        const cleaner = group.members.find((m) => m.id === memberId);
        if (cleaner) {
          cleaner.clearsGiven = (cleaner.clearsGiven || 0) + 1;
          cleaner.points = (cleaner.points || 0) + 10;
        }
      }
      group.messages.push({
        id: 'msg-' + Math.random().toString(36).slice(2, 9),
        type: 'safe',
        senderName: memberName,
        avatar,
        zoneId: al.zoneId,
        text: `✅ All Clear! ${al.zoneName} ab safe hai! (+10 coins)`,
        timestamp: Date.now()
      });
    }
    writeLocalDb(db);
    this.broadcastLocal('alert_cleared', { alert: al, group });
    this.onAlertCleared?.(al, group);
    return { alert: al, group };
  }

  async sendMessage(payload) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const message = {
      id: 'msg-' + Math.random().toString(36).slice(2, 9),
      type: 'chat',
      reactions: {},
      timestamp: Date.now(),
      ...payload
    };
    group.messages.push(message);
    writeLocalDb(db);
    this.broadcastLocal('message_created', { message, group });
    return { message, group };
  }

  async reactMessage(msgId, emoji) {
    if (this.mode === 'server') {
      await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/messages/${encodeURIComponent(msgId)}/react`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji })
      });
      return;
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    const m = group.messages.find((x) => x.id === msgId);
    if (m) {
      if (!m.reactions) m.reactions = {};
      m.reactions[emoji] = (m.reactions[emoji] || 0) + 1;
      writeLocalDb(db);
      this.broadcastLocal('group_update', { group });
    }
  }

  async saveZones(payload) {
    if (this.mode === 'server') {
      const res = await fetch(`/api/groups/${encodeURIComponent(this.groupCode)}/zones`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return await res.json();
    }
    const db = readLocalDb();
    const group = db.groups[this.groupCode];
    if (payload.collegeName) group.collegeName = payload.collegeName;
    if (payload.name) group.name = payload.name;
    if (payload.alertTtlMinutes) group.alertTtlMinutes = payload.alertTtlMinutes;
    if (payload.campusCenter) group.campusCenter = payload.campusCenter;
    if (payload.zones) group.zones = payload.zones;
    writeLocalDb(db);
    this.broadcastLocal('group_update', { group });
    return { group };
  }

  broadcastLocal(type, payload) {
    this.emit(payload.group, type);
    if (this.channel) {
      this.channel.postMessage({ type, code: this.groupCode, ...payload });
    }
  }
}

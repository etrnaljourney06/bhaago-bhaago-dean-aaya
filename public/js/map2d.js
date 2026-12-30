import { getSpotter, zoneLabel } from './data.js';
import { renderAvatarSvg, renderDeanSvg } from './avatars.js';

// Fixed Manhunt-style bright park campus coordinates (viewBox 0 0 800 580)
export const ZONE_LAYOUTS = {
  'hostel':    { x: 168, y: 120, w: 184, h: 112, rx: 32, cx: 168, cy: 120, adj: ['admin', 'canteen', 'ground'] },
  'admin':     { x: 405, y: 108, w: 196, h: 120, rx: 34, cx: 405, cy: 108, adj: ['hostel', 'library', 'ground', 'court'] },
  'library':   { x: 642, y: 158, w: 178, h: 122, rx: 34, cx: 642, cy: 158, adj: ['admin', 'court', 'parking'] },
  'canteen':   { x: 148, y: 298, w: 176, h: 120, rx: 32, cx: 148, cy: 298, adj: ['hostel', 'ground', 'main-gate'] },
  'ground':    { x: 374, y: 316, w: 204, h: 144, rx: 40, cx: 374, cy: 316, adj: ['hostel', 'admin', 'canteen', 'court', 'main-gate'] },
  'court':     { x: 582, y: 312, w: 158, h: 116, rx: 28, cx: 582, cy: 312, adj: ['admin', 'library', 'ground', 'parking'] },
  'main-gate': { x: 268, y: 486, w: 204, h: 98, rx: 30, cx: 268, cy: 486, adj: ['canteen', 'ground', 'parking'] },
  'parking':   { x: 618, y: 472, w: 188, h: 106, rx: 32, cx: 618, cy: 472, adj: ['court', 'library', 'main-gate'] }
};

export function areZonesAdjacent(zA, zB) {
  if (!zA || !zB) return false;
  if (zA === zB) return true;
  return Boolean(ZONE_LAYOUTS[zA]?.adj?.includes(zB));
}

function renderBonusCrate(x, y, label = '☕') {
  return `<g transform="translate(${x}, ${y})" class="crate-bob" pointer-events="none">
    <ellipse cx="0" cy="18" rx="16" ry="6" fill="#F59E0B" opacity="0.28"/>
    <circle cx="0" cy="0" r="20" fill="#FFE07D" opacity="0.32" class="crate-glow"/>
    <!-- 2D stylized orange bonus crate -->
    <polygon points="0,-16 15,-8 15,8 0,16 -15,8 -15,-8" fill="#F97316" stroke="#162044" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="0,-16 15,-8 0,0 -15,-8" fill="#FDBA74" stroke="#162044" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="-15,-8 0,0 0,16 -15,8" fill="#EA580C" stroke="#162044" stroke-width="2" stroke-linejoin="round"/>
    <text x="0" y="3" text-anchor="middle" font-size="11">${label}</text>
  </g>`;
}

function renderMemberRadarPin(member, x, y, isMe, rankNumber = null) {
  const shortDist = isMe ? 'YOU' : `${member.alertsSent || 0}🚨`;
  const pillBg = isMe ? '#162044' : '#0EA5E9';
  const ringColor = isMe ? '#22C55E' : '#38BDF8';
  const faceSvg = renderAvatarSvg(member.avatar || 'chai', 38)
    .replace('<svg ', `<svg x="-19" y="-19" `);

  return `<g transform="translate(${x}, ${y})" pointer-events="none">
    <!-- Signature Manhunt concentric blue radar ripple rings -->
    <circle cx="0" cy="0" r="39" fill="none" stroke="${ringColor}" stroke-width="2.5" opacity="0.38" class="radar-concentric-2"/>
    <circle cx="0" cy="0" r="29" fill="none" stroke="${ringColor}" stroke-width="3" opacity="0.62" class="radar-concentric-1"/>
    <circle cx="0" cy="0" r="22" fill="#FFFFFF" stroke="#162044" stroke-width="3.2"/>
    <!-- Embedded cute avatar -->
    ${faceSvg}
    <!-- Little rank / count badge on right edge (like screenshot!) -->
    ${rankNumber !== null ? `<g transform="translate(18, 4)">
      <circle cx="0" cy="0" r="9.5" fill="${rankNumber === 1 ? '#FACC15' : '#0EA5E9'}" stroke="#162044" stroke-width="2.1"/>
      <text x="0" y="3.5" text-anchor="middle" font-family="Fredoka, Arial" font-size="9.5" font-weight="700" fill="${rankNumber === 1 ? '#162044' : '#FFF'}">${rankNumber}</text>
    </g>` : ''}
    <!-- Crisp navy distance/time pill below avatar (like screenshot!) -->
    <g transform="translate(0, 26)">
      <rect x="-20" y="-8" width="40" height="16" rx="8" fill="${pillBg}" stroke="#162044" stroke-width="2"/>
      <text x="0" y="3.5" text-anchor="middle" font-family="Fredoka, Arial" font-size="8.5" font-weight="700" fill="#FFF">${shortDist}</text>
    </g>
  </g>`;
}

function renderDeanHunterPin(x, y, spotterType = 'dean', label = 'DEAN!') {
  const sp = getSpotter(spotterType);
  const deanSvg = renderDeanSvg(44, spotterType).replace('<svg ', `<svg x="-22" y="-22" `);

  return `<g transform="translate(${x}, ${y})" class="dean-bounce" pointer-events="none">
    <!-- Signature Manhunt red glowing radar wedge cone! -->
    <path d="M 0 0 L -46 -64 A 78 78 0 0 1 46 -64 Z" fill="${sp.color}" opacity="0.22" class="hunter-cone"/>
    <!-- Concentric red danger rings -->
    <circle cx="0" cy="0" r="44" fill="none" stroke="${sp.color}" stroke-width="3" opacity="0.45" class="radar-concentric-2"/>
    <circle cx="0" cy="0" r="32" fill="${sp.color}" opacity="0.18"/>
    <circle cx="0" cy="0" r="25" fill="#FFFFFF" stroke="#D90429" stroke-width="3.6"/>
    ${deanSvg}
    <!-- Red hunter mini badge -->
    <g transform="translate(18, 12)">
      <circle cx="0" cy="0" r="10" fill="${sp.color}" stroke="#162044" stroke-width="2.2"/>
      <text x="0" y="4" text-anchor="middle" font-family="Fredoka, Arial" font-size="11" font-weight="700" fill="#FFF">!</text>
    </g>
    <!-- Red tag pill -->
    <g transform="translate(0, -34)">
      <rect x="-26" y="-10" width="52" height="20" rx="10" fill="#D90429" stroke="#162044" stroke-width="2.2"/>
      <text x="0" y="3.5" text-anchor="middle" font-family="Fredoka, Arial" font-size="9" font-weight="700" fill="#FFF">${label}</text>
    </g>
  </g>`;
}

function getLayoutForZone(zone, index, total) {
  if (ZONE_LAYOUTS[zone.id]) return ZONE_LAYOUTS[zone.id];
  // Auto-position any custom zone added by Admin in a clean ellipse!
  const angle = (index / Math.max(1, total)) * Math.PI * 2 - Math.PI / 2;
  const cx = Math.round(400 + Math.cos(angle) * 235);
  const cy = Math.round(295 + Math.sin(angle) * 180);
  return { x: cx, y: cy, w: 170, h: 112, rx: 30, cx, cy, adj: [] };
}

export function renderCute2DMap(container, state) {
  const { group, currentMemberId, selectedZoneId, lang } = state;
  if (!group) return;

  const activeAlerts = (group.alerts || []).filter((a) => a.status === 'active');
  const alertByZone = new Map();
  for (const al of activeAlerts) {
    if (!alertByZone.has(al.zoneId)) alertByZone.set(al.zoneId, al);
  }

  // Rank members by alertsSent descending for cute map badges (#1, #2...)
  const sortedRanks = [...(group.members || [])].sort(
    (a, b) => (b.alertsSent || 0) - (a.alertsSent || 0) || (b.points || 0) - (a.points || 0)
  );
  const rankMap = new Map();
  sortedRanks.forEach((m, i) => rankMap.set(m.id, i + 1));

  const membersByZone = new Map();
  for (const m of group.members || []) {
    if (!membersByZone.has(m.zoneId)) membersByZone.set(m.zoneId, []);
    membersByZone.get(m.zoneId).push(m);
  }

  const directionArrows = activeAlerts
    .filter((al) => al.headingToZoneId && ZONE_LAYOUTS[al.zoneId] && ZONE_LAYOUTS[al.headingToZoneId])
    .map((al) => {
      const from = ZONE_LAYOUTS[al.zoneId];
      const to = ZONE_LAYOUTS[al.headingToZoneId];
      const sp = getSpotter(al.spotterType);
      const midX = (from.cx + to.cx) / 2;
      const midY = (from.cy + to.cy) / 2 - 22;
      return `<path d="M ${from.cx} ${from.cy} Q ${midX} ${midY} ${to.cx} ${to.cy}"
        fill="none" stroke="${sp.color}" stroke-width="5" stroke-dasharray="10 8"
        stroke-linecap="round" marker-end="url(#alert-arrow)" class="dash-march"/>`;
    })
    .join('');

  const allZones = group.zones || [];
  const zonesMarkup = allZones
    .map((zone, zIdx) => {
      const layout = getLayoutForZone(zone, zIdx, allZones.length);
      const alert = alertByZone.get(zone.id);
      const members = membersByZone.get(zone.id) || [];
      const isSelected = selectedZoneId === zone.id;
      const sp = alert ? getSpotter(alert.spotterType) : null;
      const x0 = layout.x - layout.w / 2;
      const y0 = layout.y - layout.h / 2;
      const labelText = zoneLabel(zone, lang);
      const badgeW = Math.max(108, Math.min(168, labelText.length * 8.4 + 34));

      // Position up to 2 radar pins cleanly per zone
      const pinOffsets = members.length === 1
        ? [{ dx: -6, dy: -6 }]
        : members.length === 2
        ? [{ dx: -36, dy: -4 }, { dx: 36, dy: -10 }]
        : [{ dx: -44, dy: -8 }, { dx: 2, dy: -22 }, { dx: 44, dy: -4 }];

      const pinsMarkup = alert
        ? ''
        : members
            .slice(0, 3)
            .map((m, idx) =>
              renderMemberRadarPin(
                m,
                layout.cx + (pinOffsets[idx]?.dx || 0),
                layout.cy + (pinOffsets[idx]?.dy || 0),
                m.id === currentMemberId,
                rankMap.get(m.id) || null
              )
            )
            .join('');

      const extraCount = members.length > 3 ? members.length - 3 : 0;

      return `<g class="map-zone" data-zone-id="${zone.id}" role="button" tabindex="0" aria-label="${labelText}">
        <!-- Subtle rounded park zone area -->
        <rect x="${x0}" y="${y0}" width="${layout.w}" height="${layout.h}" rx="${layout.rx}"
          fill="${alert ? sp.bg : zone.color}" fill-opacity="${alert ? '0.68' : '0.28'}"
          stroke="${alert ? sp.color : isSelected ? '#162044' : 'rgba(22, 32, 68, 0.25)'}"
          stroke-width="${alert ? 4 : isSelected ? 3.5 : 2}"
          ${alert ? '' : 'stroke-dasharray="7 6"'}/>
        ${alert ? `<rect x="${x0 - 8}" y="${y0 - 8}" width="${layout.w + 16}" height="${layout.h + 16}" rx="${layout.rx + 8}"
          fill="none" stroke="${sp.color}" stroke-width="4" opacity="0.7" class="zone-radar-pulse"/>` : ''}
        <!-- Zone label pill at bottom -->
        <g transform="translate(${layout.cx}, ${y0 + layout.h - 14})" pointer-events="none">
          <rect x="${-badgeW / 2}" y="-13" width="${badgeW}" height="24" rx="12"
            fill="${alert ? '#D90429' : '#FFFFFF'}" stroke="#162044" stroke-width="2.2"/>
          <text x="0" y="3" text-anchor="middle" font-family="Fredoka, 'Noto Sans Devanagari', Arial"
            font-size="11.2" font-weight="700" fill="${alert ? '#FFF' : '#162044'}">
            ${zone.emoji} ${labelText}${extraCount ? ` +${extraCount}` : ''}
          </text>
        </g>
        <!-- Student Radar Pins OR Active Dean Hunter Pin -->
        ${alert
          ? renderDeanHunterPin(layout.cx, layout.cy - 4, alert.spotterType, sp.label.toUpperCase() + '!')
          : pinsMarkup}
      </g>`;
    })
    .join('');

  const hasAnyAlert = activeAlerts.length > 0;
  const ringStroke = hasAnyAlert ? '#FF4D6D' : '#84CC16';

  container.innerHTML = `<svg class="campus-svg" viewBox="0 0 800 580" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="parkZoneGlow" cx="50%" cy="50%" r="55%">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.35"/>
        <stop offset="70%" stop-color="#D9F99D" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="${ringStroke}" stop-opacity="0.15"/>
      </radialGradient>
      <marker id="alert-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#D90429"/>
      </marker>
    </defs>

    <!-- Bright Manhunt-style pale park map background -->
    <rect x="0" y="0" width="800" height="580" rx="26" fill="#F2FBE9"/>

    <!-- Soft green park lawns / polygons -->
    <path d="M-10 40 L260 20 L310 210 L-10 260 Z" fill="#DCFCE7" opacity="0.9"/>
    <path d="M460 0 L820 0 L820 270 L520 240 Z" fill="#D9F9D8" opacity="0.9"/>
    <path d="M180 230 L640 200 L680 440 L160 460 Z" fill="#E3FBD0" opacity="0.9"/>
    <path d="M0 390 L240 380 L280 590 L0 590 Z" fill="#DCFCE7" opacity="0.8"/>

    <!-- Cute pond lake -->
    <ellipse cx="725" cy="390" rx="52" ry="30" fill="#BAE6FD" stroke="#7DD3FC" stroke-width="3"/>
    <ellipse cx="720" cy="386" rx="30" ry="13" fill="#E0F2FE" opacity="0.7"/>

    <!-- Clean street map roads (like reference Image 2!) -->
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M0 220 L800 190 M0 410 L800 380 M280 0 L240 580 M520 0 L500 580 M120 0 L150 580 M660 0 L680 580"
        stroke="#CBD5E1" stroke-width="19" opacity="0.55"/>
      <path d="M0 220 L800 190 M0 410 L800 380 M280 0 L240 580 M520 0 L500 580 M120 0 L150 580 M660 0 L680 580"
        stroke="#FFFFFF" stroke-width="14"/>
      <!-- Curved park trail connecting central zones -->
      <path d="M148 298 Q270 250 374 316 T582 312 Q610 235 642 158"
        stroke="#F1F5F9" stroke-width="10"/>
    </g>

    <!-- Subtle street label doodles -->
    <text x="58" y="214" font-family="Nunito, Arial" font-size="10" font-weight="800" fill="#94A3B8" transform="rotate(-2 58 214)">CHAI LANE RD</text>
    <text x="542" y="192" font-family="Nunito, Arial" font-size="10" font-weight="800" fill="#94A3B8" transform="rotate(-2 542 192)">LIBRARY AVE</text>
    <text x="292" y="454" font-family="Nunito, Arial" font-size="10" font-weight="800" fill="#94A3B8">MAIN GATE PATH</text>

    <!-- Signature Manhunt Shrinking / Safe Campus Circle Boundary! -->
    <circle cx="400" cy="295" r="258" fill="url(#parkZoneGlow)" stroke="${ringStroke}" stroke-width="5.5" opacity="0.72"/>
    <circle cx="400" cy="295" r="258" fill="none" stroke="#162044" stroke-width="1.5" opacity="0.2" stroke-dasharray="10 10"/>
    <circle cx="400" cy="295" r="145" fill="none" stroke="${ringStroke}" stroke-width="2" opacity="0.35" stroke-dasharray="6 8"/>

    <!-- Cute Bonus Crates (like the treasure crates in Image 1 & 2!) -->
    ${renderBonusCrate(298, 240, '☕')}
    ${renderBonusCrate(492, 412, '🥟')}
    ${renderBonusCrate(254, 388, '⚡')}

    <!-- Interactive Zone Shapes + Radar Pins -->
    ${zonesMarkup}

    <!-- Dean Moving Path Arrow -->
    <g pointer-events="none">${directionArrows}</g>
  </svg>`;

  container.querySelectorAll('.map-zone').forEach((el) => {
    const zoneId = el.getAttribute('data-zone-id');
    el.addEventListener('click', () => state.onZoneClick?.(zoneId));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        state.onZoneClick?.(zoneId);
      }
    });
  });
}

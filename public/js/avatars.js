import { getAvatarMeta } from './data.js';

export function renderDeanSvg(size = 48, type = 'dean') {
  const palette = {
    dean: { bg: '#FFE0E6', blazer: '#3A3455', tie: '#FF3B5C', hair: '#4A4458', badge: '!' },
    hod: { bg: '#FFEAD8', blazer: '#5C4033', tie: '#FF8A3D', hair: '#2D2A32', badge: 'H' },
    principal: { bg: '#FFD6DC', blazer: '#1E293B', tie: '#D90429', hair: '#94A3B8', badge: '★' },
    proctor: { bg: '#EAE2FF', blazer: '#4C1D95', tie: '#FACC15', hair: '#1F1B2E', badge: 'P' }
  }[type] || { bg: '#FFE0E6', blazer: '#3A3455', tie: '#FF3B5C', hair: '#4A4458', badge: '!' };

  return `<svg width="${size}" height="${size}" viewBox="0 0 80 80" class="mascot-svg" aria-hidden="true">
    <circle cx="40" cy="40" r="36" fill="${palette.bg}" stroke="#231F3B" stroke-width="3.5"/>
    <!-- Blazer shoulders -->
    <path d="M18 68c4-14 40-14 44 0" fill="${palette.blazer}" stroke="#231F3B" stroke-width="3"/>
    <path d="M35 58l5 12 5-12z" fill="#FFFFFF"/>
    <path d="M38 59l2 12 2-12z" fill="${palette.tie}"/>
    <!-- Head -->
    <ellipse cx="40" cy="39" rx="20" ry="20" fill="#FFD6BA" stroke="#231F3B" stroke-width="3.2"/>
    <!-- Side hair tufts -->
    <path d="M20 34c-2-7 3-11 6-8-2 4-3 8-3 11z" fill="${palette.hair}" stroke="#231F3B" stroke-width="2" stroke-linejoin="round"/>
    <path d="M60 34c2-7-3-11-6-8 2 4 3 8 3 11z" fill="${palette.hair}" stroke="#231F3B" stroke-width="2" stroke-linejoin="round"/>
    ${type === 'principal' ? `<path d="M22 25l18-7 18 7-18 6z" fill="#1E293B" stroke="#231F3B" stroke-width="2"/><line x1="56" y1="25" x2="59" y2="34" stroke="#FACC15" stroke-width="2.5"/>` : ''}
    <!-- Ears -->
    <circle cx="20" cy="40" r="4" fill="#FFD6BA" stroke="#231F3B" stroke-width="2.4"/>
    <circle cx="60" cy="40" r="4" fill="#FFD6BA" stroke="#231F3B" stroke-width="2.4"/>
    <!-- Glasses -->
    <rect x="24" y="32" width="14" height="11" rx="5" fill="#FFFFFF" stroke="#231F3B" stroke-width="2.8"/>
    <rect x="42" y="32" width="14" height="11" rx="5" fill="#FFFFFF" stroke="#231F3B" stroke-width="2.8"/>
    <line x1="38" y1="37" x2="42" y2="37" stroke="#231F3B" stroke-width="2.8"/>
    <circle cx="31" cy="38" r="2.6" fill="#231F3B"/>
    <circle cx="49" cy="38" r="2.6" fill="#231F3B"/>
    <!-- Angry eyebrows -->
    <path d="M24 27l13 4M56 27l-13 4" stroke="#231F3B" stroke-width="3" stroke-linecap="round"/>
    <!-- Blush cheeks (angry!) -->
    <ellipse cx="26" cy="46" rx="4" ry="2.2" fill="#FF7B89" opacity="0.65"/>
    <ellipse cx="54" cy="46" rx="4" ry="2.2" fill="#FF7B89" opacity="0.65"/>
    <!-- Big cute mustache -->
    <path d="M25 50c5-6 12-6 15-2 3-4 10-4 15 2-5 1-10-1-15 2-5-3-10-1-15-2z" fill="${palette.hair}" stroke="#231F3B" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Alert steam dot -->
    <circle cx="64" cy="18" r="10" fill="${palette.tie}" stroke="#231F3B" stroke-width="2.5"/>
    <text x="64" y="23" text-anchor="middle" font-family="Fredoka, Arial, sans-serif" font-weight="700" font-size="13" fill="#FFF">${palette.badge}</text>
  </svg>`;
}

export function renderAvatarSvg(avatarId = 'chai', size = 40) {
  const meta = getAvatarMeta(avatarId);

  const accessories = {
    chai: `
      <path d="M25 27c2-9 28-9 30 0z" fill="#3B324C" stroke="#231F3B" stroke-width="2.6"/>
      <rect x="49" y="45" width="14" height="12" rx="3" fill="#FFF9EF" stroke="#231F3B" stroke-width="2.4"/>
      <path d="M63 48c3 0 3 5 0 5" fill="none" stroke="#231F3B" stroke-width="2.2"/>
      <path d="M53 41q-2-3 0-5M58 41q2-3 0-5" fill="none" stroke="#E07A5F" stroke-width="2" stroke-linecap="round"/>
    `,
    cricket: `
      <path d="M22 28c1-12 35-12 36 0z" fill="#16A34A" stroke="#231F3B" stroke-width="2.6"/>
      <path d="M40 28h22c2 0 2 5-3 5H40z" fill="#15803D" stroke="#231F3B" stroke-width="2.2"/>
      <rect x="19" y="49" width="22" height="6" rx="2" transform="rotate(-35 19 49)" fill="#FDE68A" stroke="#231F3B" stroke-width="2.2"/>
    `,
    hoodie: `
      <path d="M18 62c0-25 4-44 22-44s22 19 22 44" fill="none" stroke="#6D28D9" stroke-width="7" stroke-linecap="round"/>
      <path d="M20 29c2-11 38-11 40 0" fill="#7C3AED" stroke="#231F3B" stroke-width="2.6"/>
      <line x1="33" y1="58" x2="33" y2="66" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>
      <line x1="47" y1="58" x2="47" y2="66" stroke="#FFF" stroke-width="2.5" stroke-linecap="round"/>
    `,
    specs: `
      <path d="M23 29c0-11 34-13 34 0-6-3-27-3-34 0z" fill="#231F3B"/>
      <circle cx="32" cy="40" r="6.8" fill="#E0F2FE" opacity="0.65" stroke="#231F3B" stroke-width="2.6"/>
      <circle cx="48" cy="40" r="6.8" fill="#E0F2FE" opacity="0.65" stroke="#231F3B" stroke-width="2.6"/>
      <line x1="38.8" y1="40" x2="41.2" y2="40" stroke="#231F3B" stroke-width="2.6"/>
    `,
    scooty: `
      <path d="M21 31c1-13 37-13 38 0z" fill="#EC4899" stroke="#231F3B" stroke-width="2.6"/>
      <rect x="27" y="21" width="26" height="8" rx="4" fill="#FDE68A" stroke="#231F3B" stroke-width="2.2"/>
      <circle cx="62" cy="24" r="5" fill="#FFF" stroke="#231F3B" stroke-width="2"/>
    `,
    guitar: `
      <path d="M22 27c5-12 29-14 36-2-8-3-25-2-36 2z" fill="#9A3412" stroke="#231F3B" stroke-width="2.4"/>
      <rect x="22" y="34" width="36" height="5" rx="2.5" fill="#F97316" stroke="#231F3B" stroke-width="2"/>
      <circle cx="58" cy="28" r="3" fill="#231F3B"/>
      <path d="M58 28v-9l6-2" fill="none" stroke="#231F3B" stroke-width="2.4" stroke-linecap="round"/>
    `,
    sleepy: `
      <path d="M22 30c3-13 32-12 36 0l8-6-10 10z" fill="#0891B2" stroke="#231F3B" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="67" cy="24" r="4.5" fill="#FFF" stroke="#231F3B" stroke-width="2"/>
      <text x="58" y="20" font-family="Fredoka, Arial" font-size="11" font-weight="700" fill="#0E7490">z</text>
    `,
    samosa: `
      <path d="M22 28c4-11 32-11 36 0z" fill="#B45309" stroke="#231F3B" stroke-width="2.4"/>
      <polygon points="56,57 65,42 74,57" fill="#F59E0B" stroke="#231F3B" stroke-width="2.3" stroke-linejoin="round"/>
      <circle cx="65" cy="52" r="1.5" fill="#78350F"/>
    `
  };

  return `<svg width="${size}" height="${size}" viewBox="0 0 80 80" class="avatar-svg" aria-hidden="true">
    <circle cx="40" cy="40" r="36" fill="${meta.bg}" stroke="#231F3B" stroke-width="3.5"/>
    <!-- Body -->
    <path d="M20 67c3-12 37-12 40 0" fill="${meta.accent}" stroke="#231F3B" stroke-width="2.8"/>
    <!-- Head -->
    <circle cx="40" cy="41" r="18" fill="#FFE0C8" stroke="#231F3B" stroke-width="2.8"/>
    <!-- Cute eyes -->
    ${avatarId === 'sleepy'
      ? `<path d="M30 41q3 3 6 0M44 41q3 3 6 0" fill="none" stroke="#231F3B" stroke-width="2.6" stroke-linecap="round"/>`
      : `<circle cx="33" cy="40" r="2.7" fill="#231F3B"/><circle cx="47" cy="40" r="2.7" fill="#231F3B"/>
         <circle cx="34" cy="39" r="0.9" fill="#FFF"/><circle cx="48" cy="39" r="0.9" fill="#FFF"/>`
    }
    <!-- Blush -->
    <ellipse cx="27" cy="45" rx="3.4" ry="1.9" fill="#FF9AA2" opacity="0.8"/>
    <ellipse cx="53" cy="45" rx="3.4" ry="1.9" fill="#FF9AA2" opacity="0.8"/>
    <!-- Cute smile -->
    <path d="M35 47q5 5 10 0" fill="none" stroke="#231F3B" stroke-width="2.5" stroke-linecap="round"/>
    ${accessories[avatarId] || accessories.chai}
  </svg>`;
}

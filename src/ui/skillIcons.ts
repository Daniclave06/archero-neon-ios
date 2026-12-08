import type { RogueliteSkillId, WeaponId } from '../data/types';

export const COIN_SVG = `
<svg viewBox="0 0 28 28" width="22" height="22" aria-hidden="true">
  <circle cx="14" cy="14" r="12" fill="#facc15" stroke="#1a1c2c" stroke-width="2.5"/>
  <circle cx="14" cy="14" r="8" fill="#fef08a" stroke="#ca8a04" stroke-width="1.5"/>
  <rect x="12.5" y="9" width="3" height="10" rx="1.2" fill="#ca8a04"/>
</svg>
`;

export function getWeaponSvg(id: WeaponId): string {
  switch (id) {
    case 'pulse_rifle':
      return `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="6" y="19" width="30" height="10" rx="3" fill="#334155" stroke="#1a1c2c" stroke-width="2.6"/><rect x="14" y="21" width="16" height="6" rx="2" fill="#38bdf8" stroke="#1a1c2c" stroke-width="2"/><rect x="35" y="20" width="7" height="8" rx="2" fill="#f59e0b" stroke="#1a1c2c" stroke-width="2.4"/><rect x="12" y="29" width="7" height="9" rx="2" fill="#475569" stroke="#1a1c2c" stroke-width="2.4"/></svg>`;
    case 'tactical_shotgun':
      return `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="6" y="20" width="13" height="9" rx="3" fill="#b45309" stroke="#1a1c2c" stroke-width="2.6"/><rect x="17" y="17" width="24" height="13" rx="3" fill="#475569" stroke="#1a1c2c" stroke-width="2.6"/><rect x="22" y="21" width="12" height="6" rx="2" fill="#f97316" stroke="#1a1c2c" stroke-width="2"/></svg>`;
    case 'railgun':
      return `<svg viewBox="0 0 48 48" width="38" height="38"><rect x="5" y="18" width="38" height="12" rx="4" fill="#4c1d95" stroke="#1a1c2c" stroke-width="2.6"/><rect x="16" y="21" width="22" height="6" rx="2" fill="#c084fc" stroke="#1a1c2c" stroke-width="2"/><rect x="21" y="17" width="4" height="14" fill="#facc15" stroke="#1a1c2c" stroke-width="1.6"/><rect x="29" y="17" width="4" height="14" fill="#facc15" stroke="#1a1c2c" stroke-width="1.6"/></svg>`;
    case 'plasma_disc':
      return `<svg viewBox="0 0 48 48" width="38" height="38"><circle cx="24" cy="24" r="16" fill="#10b981" stroke="#1a1c2c" stroke-width="2.8"/><circle cx="24" cy="24" r="9" fill="#6ee7b7" stroke="#1a1c2c" stroke-width="2"/><circle cx="24" cy="24" r="4" fill="#fef08a" stroke="#1a1c2c" stroke-width="2"/></svg>`;
  }
}

export function getSkillSvg(id: RogueliteSkillId): string {
  switch (id) {
    case 'front_arrow':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M17 38V14M17 14l-6 7M17 14l6 7" stroke="#1a1c2c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M17 38V14M17 14l-6 7M17 14l6 7" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 38V14M31 14l-6 7M31 14l6 7" stroke="#1a1c2c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 38V14M31 14l-6 7M31 14l6 7" stroke="#facc15" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'diagonal_arrows':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M24 38L10 12M10 12h9M10 12l-1 9" stroke="#1a1c2c" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 38L10 12M10 12h9M10 12l-1 9" stroke="#38bdf8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 38L38 12M38 12h-9M38 12l1 9" stroke="#1a1c2c" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M24 38L38 12M38 12h-9M38 12l1 9" stroke="#38bdf8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'wall_bounce':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><rect x="8" y="8" width="8" height="32" rx="2" fill="#94a3b8" stroke="#1a1c2c" stroke-width="2.5"/><path d="M38 36L19 24L38 12" fill="none" stroke="#1a1c2c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M38 36L19 24L38 12" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'piercing_shot':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><circle cx="20" cy="24" r="6" fill="#f87171" stroke="#1a1c2c" stroke-width="2.5"/><circle cx="33" cy="24" r="6" fill="#f87171" stroke="#1a1c2c" stroke-width="2.5"/><path d="M6 24h36M36 18l6 6-6 6" fill="none" stroke="#1a1c2c" stroke-width="5.5" stroke-linecap="round"/><path d="M6 24h36M36 18l6 6-6 6" fill="none" stroke="#f472b6" stroke-width="2.8" stroke-linecap="round"/></svg>`;
    case 'ricochet':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M10 34L22 14L30 28L40 12" fill="none" stroke="#1a1c2c" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 34L22 14L30 28L40 12" fill="none" stroke="#34d399" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="22" cy="14" r="4" fill="#facc15" stroke="#1a1c2c" stroke-width="2"/><circle cx="30" cy="28" r="4" fill="#facc15" stroke="#1a1c2c" stroke-width="2"/></svg>`;
    case 'attack_speed':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M12 14l10 10-10 10M24 14l10 10-10 10" fill="none" stroke="#1a1c2c" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 14l10 10-10 10M24 14l10 10-10 10" fill="none" stroke="#22d3ee" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'damage_boost':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M26 6L12 26h11l-3 16 16-22H25z" fill="#ef4444" stroke="#1a1c2c" stroke-width="2.8" stroke-linejoin="round"/></svg>`;
    case 'crit_boost':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="14" fill="#fef08a" stroke="#1a1c2c" stroke-width="2.8"/><circle cx="24" cy="24" r="7" fill="#ef4444" stroke="#1a1c2c" stroke-width="2.4"/><path d="M24 5v8M24 35v8M5 24h8M35 24h8" stroke="#1a1c2c" stroke-width="3" stroke-linecap="round"/></svg>`;
    case 'orbital_shield':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><circle cx="24" cy="24" r="14" fill="none" stroke="#93c5fd" stroke-width="3" stroke-dasharray="5 4"/><circle cx="24" cy="24" r="6" fill="#2563eb" stroke="#1a1c2c" stroke-width="2.5"/><circle cx="10" cy="24" r="5" fill="#38bdf8" stroke="#1a1c2c" stroke-width="2.4"/><circle cx="38" cy="24" r="5" fill="#38bdf8" stroke="#1a1c2c" stroke-width="2.4"/></svg>`;
    case 'lifesteal':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><path d="M24 40S9 30 9 18a8.5 8.5 0 0 1 15-5.4A8.5 8.5 0 0 1 39 18c0 12-15 22-15 22z" fill="#22c55e" stroke="#1a1c2c" stroke-width="2.8"/><path d="M24 17v12M18 23h12" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/></svg>`;
    case 'instant_heal':
      return `<svg viewBox="0 0 48 48" width="40" height="40"><rect x="17" y="9" width="14" height="6" rx="2" fill="#b45309" stroke="#1a1c2c" stroke-width="2.5"/><path d="M19 15h10l7 11v11a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4V26z" fill="#f43f5e" stroke="#1a1c2c" stroke-width="2.8"/><path d="M24 23v10M19 28h10" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round"/></svg>`;
  }
}

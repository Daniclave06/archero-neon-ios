import type { RogueliteSkillConfig, RogueliteSkillId } from './types';

export const ROGUELITE_SKILLS: Record<RogueliteSkillId, RogueliteSkillConfig> = {
  front_arrow: {
    id: 'front_arrow',
    name: 'Disparo Frontal',
    description: '+1 proyectil paralelo en cada disparo.',
    icon: '⇈',
    color: '#3b82f6',
    rarity: 'legendary',
    maxStacks: 3,
  },
  diagonal_arrows: {
    id: 'diagonal_arrows',
    name: 'Flechas Diagonales',
    description: '+2 proyectiles en ángulo lateral.',
    icon: '⑂',
    color: '#0ea5e9',
    rarity: 'epic',
    maxStacks: 2,
  },
  wall_bounce: {
    id: 'wall_bounce',
    name: 'Rebote en Muros',
    description: 'Tus disparos rebotan en muros y pilares.',
    icon: '⤾',
    color: '#8b5cf6',
    rarity: 'rare',
    maxStacks: 3,
  },
  piercing_shot: {
    id: 'piercing_shot',
    name: 'Disparo Perforante',
    description: 'Tus disparos atraviesan varios enemigos.',
    icon: '↣',
    color: '#ec4899',
    rarity: 'epic',
    maxStacks: 2,
  },
  ricochet: {
    id: 'ricochet',
    name: 'Ricochet',
    description: 'Los tiros rebotan al enemigo cercano (+2).',
    icon: '↯',
    color: '#10b981',
    rarity: 'legendary',
    maxStacks: 2,
  },
  attack_speed: {
    id: 'attack_speed',
    name: 'Furia Rápida',
    description: '+25% de Velocidad de Ataque en la partida.',
    icon: '≫',
    color: '#06b6d4',
    rarity: 'common',
    maxStacks: 5,
  },
  damage_boost: {
    id: 'damage_boost',
    name: 'Fuerza Bruta',
    description: '+25% de Daño en la partida.',
    icon: '✦',
    color: '#ef4444',
    rarity: 'common',
    maxStacks: 5,
  },
  crit_boost: {
    id: 'crit_boost',
    name: 'Ojo de Halcón',
    description: '+20% de probabilidad de Crítico.',
    icon: '⌖',
    color: '#eab308',
    rarity: 'rare',
    maxStacks: 4,
  },
  orbital_shield: {
    id: 'orbital_shield',
    name: 'Escudo Orbital',
    description: '2 orbes protectores giran y golpean enemigos.',
    icon: '❂',
    color: '#3b82f6',
    rarity: 'epic',
    maxStacks: 3,
  },
  lifesteal: {
    id: 'lifesteal',
    name: 'Vampirismo',
    description: 'Recuperas vida al derrotar cada enemigo.',
    icon: '✚',
    color: '#22c55e',
    rarity: 'rare',
    maxStacks: 3,
  },
  instant_heal: {
    id: 'instant_heal',
    name: 'Poción Curativa',
    description: 'Recupera +35% de tu Vida Máxima ahora.',
    icon: '♥',
    color: '#f43f5e',
    rarity: 'common',
    maxStacks: 99,
  },
};

export function rollRogueliteChoices(
  currentSkills: Partial<Record<RogueliteSkillId, number>>,
  hpRatio: number
): RogueliteSkillConfig[] {
  const pool = Object.values(ROGUELITE_SKILLS).filter((skill) => {
    const stacks = currentSkills[skill.id] ?? 0;
    if (stacks >= skill.maxStacks) return false;
    if (skill.id === 'instant_heal' && hpRatio > 0.92) return false;
    return true;
  });

  const source = pool.length >= 3 ? pool : Object.values(ROGUELITE_SKILLS);
  const shuffled = [...source];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 3);
}

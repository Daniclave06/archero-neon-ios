import type { RogueliteSkillConfig, RogueliteSkillId } from './types';

export const ROGUELITE_SKILLS: Record<RogueliteSkillId, RogueliteSkillConfig> = {
  front_arrow: {
    id: 'front_arrow',
    name: 'Disparo Frontal',
    description: '+1 proyectil paralelo en cada disparo.',
    icon: '⇈',
    color: '#00f0ff',
    maxStacks: 3,
  },
  diagonal_arrows: {
    id: 'diagonal_arrows',
    name: 'Flechas Diagonales',
    description: '+2 proyectiles en ángulo lateral.',
    icon: '⑂',
    color: '#38bdf8',
    maxStacks: 2,
  },
  wall_bounce: {
    id: 'wall_bounce',
    name: 'Rebote en Paredes',
    description: 'Tus disparos rebotan en muros y pilares (+1 rebote).',
    icon: '⤾',
    color: '#a78bfa',
    maxStacks: 3,
  },
  piercing_shot: {
    id: 'piercing_shot',
    name: 'Disparo Perforante',
    description: 'Los proyectiles atraviesan múltiples enemigos.',
    icon: '↣',
    color: '#e879f9',
    maxStacks: 2,
  },
  ricochet: {
    id: 'ricochet',
    name: 'Ricochet',
    description: 'Los disparos rebotan hacia el enemigo cercano (+2 saltos).',
    icon: '↯',
    color: '#39ff14',
    maxStacks: 2,
  },
  attack_speed: {
    id: 'attack_speed',
    name: 'Sobrecarga Rápida',
    description: '+25% de Velocidad de Ataque en esta partida.',
    icon: '≫',
    color: '#22d3ee',
    maxStacks: 5,
  },
  damage_boost: {
    id: 'damage_boost',
    name: 'Munición Pesada',
    description: '+25% de Daño en esta partida.',
    icon: '✦',
    color: '#fb7185',
    maxStacks: 5,
  },
  crit_boost: {
    id: 'crit_boost',
    name: 'Puntería Letal',
    description: '+20% de probabilidad de Crítico.',
    icon: '⌖',
    color: '#facc15',
    maxStacks: 4,
  },
  orbital_shield: {
    id: 'orbital_shield',
    name: 'Escudo Orbital',
    description: '2 esferas neón giran a tu alrededor dañando enemigos.',
    icon: '❂',
    color: '#60a5fa',
    maxStacks: 3,
  },
  lifesteal: {
    id: 'lifesteal',
    name: 'Robo de Vida',
    description: 'Recuperas salud al eliminar cada enemigo.',
    icon: '✚',
    color: '#4ade80',
    maxStacks: 3,
  },
  instant_heal: {
    id: 'instant_heal',
    name: 'Recarga Médica',
    description: 'Curación instantánea del +35% de tu Vida Máxima.',
    icon: '♥',
    color: '#f43f5e',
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

  // Fallback if everything maxed
  const source = pool.length >= 3 ? pool : Object.values(ROGUELITE_SKILLS);
  const shuffled = [...source];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 3);
}

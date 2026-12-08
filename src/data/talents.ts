import type { TalentConfig, TalentId } from './types';

export const TALENTS: Record<TalentId, TalentConfig> = {
  max_hp: {
    id: 'max_hp',
    name: 'Blindaje Vital',
    description: 'Aumenta tu Vida Máxima base al iniciar cualquier partida.',
    icon: '♥',
    maxLevel: 20,
    baseCost: 50,
    costStep: 45,
    effectPerLevel: 25,
    unit: 'HP',
    color: '#fb7185',
  },
  base_damage: {
    id: 'base_damage',
    name: 'Núcleo de Potencia',
    description: 'Incrementa el Daño Base de todas tus armas.',
    icon: '⚡',
    maxLevel: 20,
    baseCost: 65,
    costStep: 55,
    effectPerLevel: 6,
    unit: '%',
    color: '#38bdf8',
  },
  attack_speed: {
    id: 'attack_speed',
    name: 'Reflejos Cibernéticos',
    description: 'Aumenta permanentemente tu Velocidad de Ataque.',
    icon: '»',
    maxLevel: 15,
    baseCost: 75,
    costStep: 65,
    effectPerLevel: 5,
    unit: '%',
    color: '#22d3ee',
  },
  crit_chance: {
    id: 'crit_chance',
    name: 'Mira Láser',
    description: 'Probabilidad base de golpe Crítico (2x de daño).',
    icon: '◎',
    maxLevel: 15,
    baseCost: 80,
    costStep: 70,
    effectPerLevel: 2.5,
    unit: '%',
    color: '#facc15',
  },
  extra_gold: {
    id: 'extra_gold',
    name: 'Extractor de Datos',
    description: 'Bonificación permanente de monedas obtenidas en combate.',
    icon: '◈',
    maxLevel: 15,
    baseCost: 60,
    costStep: 60,
    effectPerLevel: 10,
    unit: '%',
    color: '#fbbf24',
  },
};

export const TALENT_LIST: TalentConfig[] = [
  TALENTS.max_hp,
  TALENTS.base_damage,
  TALENTS.attack_speed,
  TALENTS.crit_chance,
  TALENTS.extra_gold,
];

export function getTalentCost(id: TalentId, currentLevel: number): number {
  const t = TALENTS[id];
  return Math.round(t.baseCost + currentLevel * t.costStep * Math.pow(1.12, currentLevel));
}

import type { GadgetConfig, GadgetId } from './types';

export const GADGETS: Record<GadgetId, GadgetConfig> = {
  nitro: {
    id: 'nitro',
    name: 'Nitro Turbo',
    description: 'Impulso explosivo de velocidad y llamas para escapar de cualquier cerco.',
    unlockCost: 0,
    cooldown: 7.5,
    duration: 2.2,
    color: '#f97316',
  },
  oil_slick: {
    id: 'oil_slick',
    name: 'Mancha de Aceite',
    description: 'Suelta un charco resbaladizo detrás que hace trompear a los policías.',
    unlockCost: 900,
    cooldown: 8.5,
    duration: 6.0,
    color: '#334155',
  },
  emp_pulse: {
    id: 'emp_pulse',
    name: 'Pulso EMP',
    description: 'Onda electromagnética que apaga motores policiales cercanos 3 segundos.',
    unlockCost: 1600,
    cooldown: 11.0,
    duration: 3.0,
    color: '#38bdf8',
  },
};

export const GADGET_LIST: GadgetConfig[] = [
  GADGETS.nitro,
  GADGETS.oil_slick,
  GADGETS.emp_pulse,
];

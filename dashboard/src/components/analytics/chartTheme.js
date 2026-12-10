// Charts read the live theme variables, so they follow the cafe's chosen colours.
export const COLORS = {
  app: 'var(--color-brand-600)',
  walkin: 'var(--color-gold-500)',
  rating: 'var(--color-gold-600)',
  grid: 'var(--color-stone-200)',
  axis: 'var(--color-stone-600)',
  cursor: 'var(--color-stone-100)',
};

export const AXIS_TICK = { fill: COLORS.axis, fontSize: 12 };
export const AXIS_LINE = { stroke: COLORS.grid };

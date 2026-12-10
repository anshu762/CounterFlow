// Neutral colours on purpose: they read well on every theme.
export const labelClass = 'mb-1 block text-sm font-medium';

export const inputClass =
  'min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 aria-[invalid=true]:border-red-600';

const buttonBase =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';

export const primaryButton = `${buttonBase} bg-slate-900 text-white hover:bg-slate-800`;
export const secondaryButton = `${buttonBase} border border-slate-300 hover:bg-black/5`;
export const dangerButton = `${buttonBase} bg-red-700 text-white hover:bg-red-800`;

export const tile = 'block rounded-xl bg-black/5 p-3';
import { motion } from 'framer-motion';
import {
  ArrowDownRight,
  ArrowUpRight,
  Clock,
  IndianRupee,
  Minus,
  Receipt,
  ShoppingBag,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import { buildKpis, comparisonNote } from '../../lib/analytics';

const ICONS = {
  revenue: IndianRupee,
  tickets: Receipt,
  avgTicket: Wallet,
  items: ShoppingBag,
  peak: Clock,
  rating: Star,
};

const TONE = {
  up: 'bg-emerald-50 text-emerald-800',
  down: 'bg-red-50 text-red-800',
  new: 'bg-gold-50 text-gold-700',
  flat: 'bg-stone-100 text-stone-700',
};
const CHANGE_ICON = { up: ArrowUpRight, down: ArrowDownRight, new: Sparkles, flat: Minus };

function ChangeBadge({ change }) {
  if (!change || change.kind === 'none') return null;
  const Icon = CHANGE_ICON[change.kind];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${TONE[change.kind]}`}
    >
      <Icon size={14} aria-hidden="true" />
      {change.label}
      <span className="sr-only"> compared with the previous period</span>
    </span>
  );
}

export default function KpiGrid({ report }) {
  const kpis = buildKpis(report);
  const note = comparisonNote(report);
  return (
    <section aria-label="Key figures">
      <ul className="grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-3">
        {kpis.map((kpi, index) => {
          const Icon = ICONS[kpi.id];
          return (
            <motion.li
              key={kpi.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: index * 0.05 }}
              className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-stone-600">{kpi.label}</p>
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600"
                >
                  <Icon size={18} />
                </span>
              </div>
              <p className="mt-2 break-words font-display text-2xl font-bold tabular-nums text-stone-900 sm:text-3xl">
                {kpi.value}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <ChangeBadge change={kpi.change} />
                <span className="text-stone-600">{kpi.detail}</span>
              </div>
            </motion.li>
          );
        })}
      </ul>
      {note && <p className="mt-3 px-1 text-sm text-stone-600">{note}</p>}
    </section>
  );
}

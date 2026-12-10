import { chipBase, chipOff, chipOn } from '../history/styles';

// A row of toggle chips where exactly one is on.
export default function Segmented({ label, value, options, onChange }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`${chipBase} ${value === o.value ? chipOn : chipOff}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

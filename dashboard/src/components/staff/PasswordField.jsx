import Field from '../settings/Field';
import { checkboxClass, inputClass } from '../settings/styles';

export function ShowToggle({ checked, onChange }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input
        type="checkbox"
        className={checkboxClass}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      Show password
    </label>
  );
}

export default function PasswordField({
  label,
  value,
  onChange,
  error,
  hint,
  autoComplete,
  show,
  disabled,
  actions,
}) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(a11y) => (
        <>
          <input
            {...a11y}
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete={autoComplete}
            disabled={disabled}
            spellCheck={false}
            className={inputClass}
          />
          {actions ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">{actions}</div>
          ) : null}
        </>
      )}
    </Field>
  );
}
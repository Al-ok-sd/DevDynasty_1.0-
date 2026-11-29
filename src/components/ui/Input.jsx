import { forwardRef, useId } from 'react';

// `right`: node rendered inside the field's right edge (e.g. a toggle button).
// `hint`: helper text shown when there is no error.
const Input = forwardRef(function Input(
  { label, icon: Icon, error, hint, right, className = '', ...props },
  ref
) {
  const id = useId();
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="hud-label mb-2 block">
          {label}
        </label>
      )}
      <div className="relative">
        {Icon && (
          <Icon size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mute" />
        )}
        <input
          id={id}
          ref={ref}
          aria-invalid={!!error}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={`h-11 w-full rounded-md border bg-panel text-sm text-ink transition-colors placeholder:text-mute/60 focus:border-crimson focus:outline-none focus:ring-1 focus:ring-crimson ${
            Icon ? 'pl-10' : 'pl-3.5'
          } ${right ? 'pr-11' : 'pr-3.5'} ${error ? 'border-crimson' : 'border-line'}`}
          {...props}
        />
        {right && <div className="absolute right-2 top-1/2 -translate-y-1/2">{right}</div>}
      </div>
      {(error || hint) && (
        <p id={`${id}-msg`} className={`mt-1.5 text-xs ${error ? 'text-crimson' : 'text-mute'}`}>
          {error || hint}
        </p>
      )}
    </div>
  );
});

export default Input;

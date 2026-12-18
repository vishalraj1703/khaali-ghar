// An ON/OFF switch that says "ON" or "OFF" in words, not just by colour.

interface Props {
  on: boolean;
  onChange: (on: boolean) => void;
  label: string; // read out by screen readers, e.g. "Guard"
  disabled?: boolean;
}

export function Switch({ on, onChange, label, disabled }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className={`switch ${on ? "on" : "off"}`}
      onClick={() => onChange(!on)}
      disabled={disabled}
    >
      <span className="switch-text">{on ? "ON" : "OFF"}</span>
      <span className="switch-knob" />
    </button>
  );
}

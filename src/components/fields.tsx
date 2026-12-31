import { useId } from 'react';
import type { ReactNode } from 'react';
import ui from './ui.module.css';

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suffix?: string;
  error?: string;
  hint?: ReactNode;
  placeholder?: string;
  type?: 'number' | 'text' | 'date';
}

// 숫자도 text 입력으로 받는다: 천 단위 콤마를 허용하고 오류 안내를 직접 표시하기 위해서다.
export function Field({ label, value, onChange, suffix, error, hint, placeholder, type = 'number' }: FieldProps) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={ui.field}>
      <label className={ui.label} htmlFor={id}>{label}</label>
      <div className={`${ui.control} ${error ? ui.invalid : ''}`}>
        <input
          id={id}
          type={type === 'date' ? 'date' : 'text'}
          inputMode={type === 'number' ? 'decimal' : undefined}
          autoComplete="off"
          maxLength={type === 'number' ? 16 : 100}
          value={value}
          placeholder={placeholder}
          aria-invalid={!!error}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix && <span className={ui.suffix}>{suffix}</span>}
      </div>
      {note && <span id={`${id}-note`} className={error ? ui.error : ui.hint}>{note}</span>}
    </div>
  );
}

interface ChoiceProps<T extends string> { label: string; value: T; options: [T, string][]; onChange: (value: T) => void }

export function Segment<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div className={ui.segment} role="group" aria-label={label}>
      {options.map(([key, text]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>{text}</button>
      ))}
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  const id = useId();
  return (
    <div className={ui.field}>
      <label className={ui.label} htmlFor={id}>{label}</label>
      <select id={id} className={ui.select} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

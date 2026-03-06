import React from 'react';

import type { FieldDef } from '../types/acestep';

type FieldControlProps = {
  field: FieldDef;
  value: string;
  keepChecked: boolean;
  onValueChange: (key: string, value: string) => void;
  onKeepChange: (key: string, checked: boolean) => void;
};

export function FieldControl({
  field,
  value,
  keepChecked,
  onValueChange,
  onKeepChange
}: FieldControlProps): JSX.Element {
  const id = `field_${field.key}`;

  return (
    <div className={`field ${field.kind === 'textarea' ? 'wide' : ''} ${field.rowsClass || ''}`}>
      <div className="label-row">
        <label htmlFor={id} title={field.tooltip}>
          {field.tooltip ? `${field.label} [?]` : field.label}
        </label>
        {field.keepEnabled !== false && (
          <label
            className="keep-toggle"
            htmlFor={`${id}_keep`}
            title="Checked = keep your value on LLM fill. Unchecked = reset to default before each LLM fill."
          >
            <input
              id={`${id}_keep`}
              type="checkbox"
              checked={keepChecked}
              onChange={(e) => onKeepChange(field.key, e.target.checked)}
            />
            user input
          </label>
        )}
      </div>

      {field.kind === 'textarea' ? (
        <textarea id={id} title={field.tooltip} value={value} onChange={(e) => onValueChange(field.key, e.target.value)} />
      ) : field.kind === 'select' ? (
        <select id={id} title={field.tooltip} value={value} onChange={(e) => onValueChange(field.key, e.target.value)}>
          {(field.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt === '' ? '(unset)' : opt}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={field.kind === 'number' ? 'number' : 'text'}
          title={field.tooltip}
          value={value}
          onChange={(e) => onValueChange(field.key, e.target.value)}
        />
      )}
    </div>
  );
}

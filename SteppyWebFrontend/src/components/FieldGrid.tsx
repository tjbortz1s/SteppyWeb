import React from 'react';

import type { FieldDef } from '../types/acestep';
import { FieldControl } from './FieldControl';

type FieldGridProps = {
  fields: FieldDef[];
  editorRaw: Record<string, string>;
  keepRaw: Record<string, boolean>;
  onValueChange: (key: string, value: string) => void;
  onKeepChange: (key: string, checked: boolean) => void;
};

export function FieldGrid({ fields, editorRaw, keepRaw, onValueChange, onKeepChange }: FieldGridProps): JSX.Element {
  return (
    <div className="row">
      {fields.map((field) => (
        <FieldControl
          key={field.key}
          field={field}
          value={editorRaw[field.key] ?? String(field.defaultValue)}
          keepChecked={!!keepRaw[field.key]}
          onValueChange={onValueChange}
          onKeepChange={onKeepChange}
        />
      ))}
    </div>
  );
}

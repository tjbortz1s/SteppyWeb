import React from 'react';

import type { FieldDef } from '../types/acestep';
import { FieldGrid } from './FieldGrid';
import { SectionCard } from './SectionCard';

type SettingsCardProps = {
  title: string;
  fields: FieldDef[];
  editorRaw: Record<string, string>;
  keepRaw: Record<string, boolean>;
  onValueChange: (key: string, value: string) => void;
  onKeepChange: (key: string, checked: boolean) => void;
};

export function SettingsCard({
  title,
  fields,
  editorRaw,
  keepRaw,
  onValueChange,
  onKeepChange
}: SettingsCardProps): JSX.Element {
  return (
    <SectionCard title={title}>
      <FieldGrid
        fields={fields}
        editorRaw={editorRaw}
        keepRaw={keepRaw}
        onValueChange={onValueChange}
        onKeepChange={onKeepChange}
      />
    </SectionCard>
  );
}

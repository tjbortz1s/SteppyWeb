import React from 'react';

import type { FieldDef } from '../types/acestep';
import { FieldGrid } from './FieldGrid';
import { SectionCard } from './SectionCard';

type RequestEditorCardProps = {
  fields: FieldDef[];
  editorRaw: Record<string, string>;
  keepRaw: Record<string, boolean>;
  batchCount: string;
  busyFill: boolean;
  busyGen: boolean;
  canGenerate: boolean;
  onValueChange: (key: string, value: string) => void;
  onKeepChange: (key: string, checked: boolean) => void;
  onBatchCountChange: (value: string) => void;
  onFillWithLlm: () => void;
  onGenerateAndDownload: () => void;
};

export function RequestEditorCard({
  fields,
  editorRaw,
  keepRaw,
  batchCount,
  busyFill,
  busyGen,
  canGenerate,
  onValueChange,
  onKeepChange,
  onBatchCountChange,
  onFillWithLlm,
  onGenerateAndDownload
}: RequestEditorCardProps): JSX.Element {
  return (
    <SectionCard title="Request Editor">
      <FieldGrid
        fields={fields}
        editorRaw={editorRaw}
        keepRaw={keepRaw}
        onValueChange={onValueChange}
        onKeepChange={onKeepChange}
      />
      <div className="actions">
        <button id="fillWithLlmBtn" onClick={onFillWithLlm} disabled={busyFill}>
          Autofill Settings
        </button>
        <div className="field batch-field">
          <label
            htmlFor="batchCount"
            title="Number of audio files to generate in one run. Passed as --batch to the diffusion command."
          >
            Batch Count [?]
          </label>
          <input
            id="batchCount"
            type="number"
            min={1}
            max={100}
            step={1}
            value={batchCount}
            onChange={(e) => onBatchCountChange(e.target.value)}
            title="Number of audio files to generate in one run. Passed as --batch to the diffusion command."
          />
        </div>
        <button id="generateBtn" onClick={onGenerateAndDownload} disabled={busyGen || !canGenerate}>
          Generate
        </button>
      </div>
      {!canGenerate && !busyFill ? <div className="muted">Run Autofill Settings after changing Caption or Lyrics.</div> : null}
    </SectionCard>
  );
}

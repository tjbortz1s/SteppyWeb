import React from 'react';
import { SectionCard } from './SectionCard';

export type LoadChoiceKey =
  | 'music_fields'
  | 'llm_fields'
  | 'diffusion_fields'
  | 'models'
  ;

export type LoadChoices = Record<LoadChoiceKey, boolean>;

type LoadSettingsReviewCardProps = {
  runId: string;
  choices: LoadChoices;
  onChoiceChange: (key: LoadChoiceKey, checked: boolean) => void;
  onCancel: () => void;
  onSubmit: () => void;
};

export function LoadSettingsReviewCard({
  runId,
  choices,
  onChoiceChange,
  onCancel,
  onSubmit
}: LoadSettingsReviewCardProps): JSX.Element {
  return (
    <SectionCard title="Load Settings">
      <div className="muted">Select which fields to load from {runId}.</div>
      <div className="muted">Project Name is always loaded.</div>
      <div className="load-layout">
        <label className="load-choice load-choice-models">
          <input type="checkbox" checked={choices.models} onChange={(e) => onChoiceChange('models', e.target.checked)} />
          Selected Models
        </label>

        <div className="load-column">
          <label className="load-choice">
            <input
              type="checkbox"
              checked={choices.music_fields}
              onChange={(e) => onChoiceChange('music_fields', e.target.checked)}
            />
            Music Fields
          </label>
        </div>

        <div className="load-settings-group">
          <div className="load-settings-title">Generation Settings</div>
          <label className="load-choice">
            <input
              type="checkbox"
              checked={choices.llm_fields}
              onChange={(e) => onChoiceChange('llm_fields', e.target.checked)}
            />
            LLM Fields
          </label>
          <label className="load-choice">
            <input
              type="checkbox"
              checked={choices.diffusion_fields}
              onChange={(e) => onChoiceChange('diffusion_fields', e.target.checked)}
            />
            Diffusion Fields
          </label>
        </div>
      </div>
      <div className="actions">
        <button className="secondary" onClick={onCancel}>
          Cancel
        </button>
        <button onClick={onSubmit}>Submit</button>
      </div>
    </SectionCard>
  );
}

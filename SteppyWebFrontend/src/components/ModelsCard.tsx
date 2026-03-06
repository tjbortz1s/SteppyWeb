import React from 'react';

import type { ModelLists, SelectedModels } from '../types/acestep';
import { SectionCard } from './SectionCard';

type ModelKey = keyof SelectedModels;

type ModelRow = {
  id: string;
  label: string;
  keyName: ModelKey;
  options: string[];
};

type ModelsCardProps = {
  models: ModelLists;
  selectedModels: SelectedModels;
  onModelChange: (modelKey: ModelKey, value: string) => void;
};

export function ModelsCard({ models, selectedModels, onModelChange }: ModelsCardProps): JSX.Element {
  const rows: ModelRow[] = [
    { id: 'llmModel', label: 'LLM model', keyName: 'llm', options: models.llm },
    {
      id: 'textEncoderModel',
      label: 'Text encoder model',
      keyName: 'text_encoder',
      options: models.text_encoder
    },
    { id: 'diffusionModel', label: 'Diffusion model', keyName: 'diffusion', options: models.diffusion },
    {
      id: 'autoencoderModel',
      label: 'Autoencoder model',
      keyName: 'autoencoder',
      options: models.autoencoder
    }
  ];

  return (
    <SectionCard title="Models">
      <div className="row">
        {rows.map((row) => (
          <div className="field" key={row.id}>
            <label htmlFor={row.id}>{row.label}</label>
            <select id={row.id} value={selectedModels[row.keyName]} onChange={(e) => onModelChange(row.keyName, e.target.value)}>
              {row.options.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

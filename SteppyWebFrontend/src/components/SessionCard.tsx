import React from 'react';

import { SectionCard } from './SectionCard';

type SessionCardProps = {
  onApplyTurboBaseline: () => void;
  onApplyHighStepRecipe: () => void;
  onReset: () => void;
};

export function SessionCard({
  onApplyTurboBaseline,
  onApplyHighStepRecipe,
  onReset
}: SessionCardProps): JSX.Element {
  return (
    <SectionCard title="Session">
      <div className="session-actions">
        <div className="session-group">
          <button id="applyTurboProfileBtn" onClick={onApplyTurboBaseline}>
            Apply Turbo Baseline
          </button>
          <button id="applyHighStepProfileBtn" className="secondary" onClick={onApplyHighStepRecipe}>
            Apply High-Step Recipe
          </button>
        </div>
        <div className="session-group session-group-reset">
          <button id="resetBtn" className="danger" onClick={onReset}>
            Reset
          </button>
        </div>
      </div>
    </SectionCard>
  );
}

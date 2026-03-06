import React from 'react';
import type { GenerationHistoryItem } from '../types/acestep';
import { SectionCard } from './SectionCard';

type LatestGenerationCardProps = {
  item: GenerationHistoryItem;
  onDismiss: () => void;
  onLoadSettings: () => void;
};

function formatDate(raw: string): string {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString();
}

export function LatestGenerationCard({ item, onDismiss, onLoadSettings }: LatestGenerationCardProps): JSX.Element {
  return (
    <SectionCard title="Latest Generation">
      <div className="latest-gen-head">
        <div>
          <strong>
            {item.project_name
              ? `${item.project_name}${item.project_generation_index ? ` #${item.project_generation_index}` : ''}`
              : item.run_id}
          </strong>
          <div className="latest-gen-meta">
            {formatDate(item.created_at)} | {item.run_id}
          </div>
        </div>
        <div className="latest-gen-actions">
          <button className="secondary history-load-btn" onClick={onLoadSettings}>
            Load Settings
          </button>
          <button className="secondary" onClick={onDismiss}>
            Dismiss
          </button>
        </div>
      </div>
      <div className="history-list">
        {item.files.map((file, idx) => (
          <div className="history-file" key={`${item.run_id}:${file.filename}`}>
            <div className="history-track-name" title={file.filename}>
              Track {idx + 1}
            </div>
            <audio controls preload="none" src={file.url} />
            <a className="history-download-btn" href={file.url} download={file.filename}>
              Download
            </a>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}

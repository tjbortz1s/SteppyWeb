import React from 'react';
import type { GenerationHistoryItem } from '../types/acestep';
import { SectionCard } from './SectionCard';

type GenerationHistoryCardProps = {
  searchText: string;
  onSearchTextChange: (value: string) => void;
  onRefresh: () => void;
  onLoadItem: (item: GenerationHistoryItem) => void;
  loading: boolean;
  items: GenerationHistoryItem[];
  totalMatches: number;
};

function formatDate(raw: string): string {
  if (!raw) return 'Unknown time';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString();
}

function shortRunName(runId: string): string {
  const parts = runId.split('_');
  if (parts.length > 1 && parts[1]) return `Run ${parts[1]}`;
  return `Run ${runId.slice(0, 8)}`;
}

function ordinalSuffix(day: number): string {
  if (day >= 11 && day <= 13) return 'th';
  if (day % 10 === 1) return 'st';
  if (day % 10 === 2) return 'nd';
  if (day % 10 === 3) return 'rd';
  return 'th';
}

function spokenDate(raw: string): string | null {
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  const month = d.toLocaleString('en-US', { month: 'short' });
  const day = d.getDate();
  return `${month} ${day}${ordinalSuffix(day)} ${d.getFullYear()}`;
}

export function GenerationHistoryCard({
  searchText,
  onSearchTextChange,
  onRefresh,
  onLoadItem,
  loading,
  items,
  totalMatches
}: GenerationHistoryCardProps): JSX.Element {
  return (
    <SectionCard title="Generation History">
      <div className="history-controls">
        <div className="field history-search">
          <label htmlFor="historySearch">Search</label>
          <input
            id="historySearch"
            type="text"
            value={searchText}
            onChange={(e) => onSearchTextChange(e.target.value)}
            placeholder="Project, run ID, or filename"
          />
        </div>
        <button className="secondary" onClick={onRefresh} disabled={loading}>
          Refresh
        </button>
      </div>
      <div className="muted">
        Showing {items.length} item(s), {totalMatches} match(es) total. Default query limit is 50.
      </div>
      <div className="history-list">
        {items.length === 0 ? (
          <div className="status">No saved generations found.</div>
        ) : (
          items.map((item) => (
            <div className="history-item" key={item.run_id}>
              <div className="history-head">
                <strong>
                  {item.project_name
                    ? `${item.project_name}${item.project_generation_index ? ` #${item.project_generation_index}` : ''}`
                    : spokenDate(item.created_at) || shortRunName(item.run_id)}
                </strong>
                <div className="history-head-actions">
                  <span className="muted">{formatDate(item.created_at)}</span>
                  <button className="secondary history-load-btn" onClick={() => onLoadItem(item)}>
                    Load Settings
                  </button>
                </div>
              </div>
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
          ))
        )}
      </div>
    </SectionCard>
  );
}

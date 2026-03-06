import React from 'react';

import { SectionCard } from './SectionCard';

type StatusCardProps = {
  status: string;
  result: string;
};

export function StatusCard({ status, result }: StatusCardProps): JSX.Element {
  return (
    <SectionCard title="Status">
      <div className="status" id="statusBox">
        {status}
      </div>
      <div className="status" id="resultBox" style={{ marginTop: 10 }}>
        {result}
      </div>
    </SectionCard>
  );
}

import React from 'react';

type SectionCardProps = {
  title: string;
  children: React.ReactNode;
};

export function SectionCard({ title, children }: SectionCardProps): JSX.Element {
  return (
    <div className="card">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

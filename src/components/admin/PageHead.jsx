import { SectionHeading } from '../ui/index.js';

export default function PageHead({ title, subtitle, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <SectionHeading as="h1" title={title} subtitle={subtitle} className="[&_h1]:text-3xl sm:[&_h1]:text-4xl" />
      {children && <div className="flex flex-wrap gap-3">{children}</div>}
    </div>
  );
}

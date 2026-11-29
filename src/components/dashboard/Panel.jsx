import { Card } from '../ui/index.js';

export default function Panel({ title, icon: Icon, action, className = '', children }) {
  return (
    <Card className={className}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 font-display text-sm tracking-[0.16em] text-ink">
          {Icon && <Icon size={17} className="text-crimson" />}
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

import { ShieldAlert } from 'lucide-react';

export default function FormAlert({ children }) {
  if (!children) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-md border border-crimson/50 bg-crimson/10 p-3 text-sm text-ink">
      <ShieldAlert size={18} className="mt-0.5 shrink-0 text-crimson" />
      <span>{children}</span>
    </div>
  );
}

import { Loader2 } from 'lucide-react';

// Fallback shown while a lazily loaded module streams in.
export default function RouteLoader() {
  return (
    <div role="status" className="flex min-h-screen flex-col items-center justify-center gap-4 bg-void">
      <Loader2 size={34} className="animate-spin text-crimson" />
      <p className="font-display text-xs tracking-[0.3em] text-mute">LOADING MODULE...</p>
    </div>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function Pager({ page, total, pageSize, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 text-xs">
      <span>{total ? `Showing ${from}-${to} of ${total}` : 'No results'}</span>
      {pages > 1 && (
        <div className="flex items-center gap-2">
          <button onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page"
            className="rounded border border-line p-1.5 text-mute hover:text-ink disabled:opacity-30"><ChevronLeft size={15} /></button>
          <span className="font-display tabular-nums text-ink">{page} / {pages}</span>
          <button onClick={() => onChange(page + 1)} disabled={page === pages} aria-label="Next page"
            className="rounded border border-line p-1.5 text-mute hover:text-ink disabled:opacity-30"><ChevronRight size={15} /></button>
        </div>
      )}
    </div>
  );
}

export default function ChartTooltip({ active, payload, label, unit = '' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass px-3 py-2 text-xs">
      <p className="font-display text-ink">{label ?? payload[0].name}</p>
      {payload.map((p) => (
        <p key={p.dataKey ?? p.name} className="mt-0.5 text-mute">
          <span style={{ color: p.color ?? p.payload?.fill }}>●</span> {p.name}:{' '}
          <span className="text-ink">{p.value}{unit}</span>
        </p>
      ))}
    </div>
  );
}

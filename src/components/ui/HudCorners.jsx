// Corner brackets that give a panel its HUD feel. Parent must be `relative`.
export default function HudCorners({ color = 'border-crimson', size = 12 }) {
  const base = `absolute ${color} pointer-events-none`;
  const s = { width: size, height: size };
  return (
    <>
      <span className={`${base} left-0 top-0 border-l-2 border-t-2`} style={s} />
      <span className={`${base} right-0 top-0 border-r-2 border-t-2`} style={s} />
      <span className={`${base} bottom-0 left-0 border-b-2 border-l-2`} style={s} />
      <span className={`${base} bottom-0 right-0 border-b-2 border-r-2`} style={s} />
    </>
  );
}

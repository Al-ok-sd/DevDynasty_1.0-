export default function SectionHeading({ title, subtitle, align = 'left', as: Tag = 'h2', className = '' }) {
  const center = align === 'center';
  return (
    <div className={`${center ? 'mx-auto text-center' : ''} max-w-2xl ${className}`}>
      <Tag>{title}</Tag>
      <div className={`divider-hud my-4 w-24 ${center ? 'mx-auto' : ''}`} />
      {subtitle && <p className="text-base sm:text-lg">{subtitle}</p>}
    </div>
  );
}

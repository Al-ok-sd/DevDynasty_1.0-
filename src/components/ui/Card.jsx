import { motion } from 'framer-motion';
import HudCorners from './HudCorners.jsx';

// variant: 'surface' (metal) | 'glass'
export default function Card({
  variant = 'surface',
  glow = false,
  hud = false,
  hover = false,
  className = '',
  children,
  ...props
}) {
  const base = variant === 'glass' ? 'glass' : 'surface';
  return (
    <motion.div
      whileHover={hover ? { y: -3 } : undefined}
      transition={{ type: 'spring', stiffness: 300, damping: 22 }}
      className={`${base} p-5 sm:p-6 ${glow ? 'glow-border' : ''} ${hover ? 'hover:shadow-glow' : ''} ${className}`}
      {...props}
    >
      {hud && <HudCorners />}
      {children}
    </motion.div>
  );
}

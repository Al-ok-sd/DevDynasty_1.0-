import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

const variants = {
  primary: 'bg-crimson text-white border-crimson hover:bg-[#f0505c] hover:shadow-glow-lg',
  secondary: 'bg-transparent text-ink border-crimson/60 hover:bg-crimson-soft hover:shadow-glow',
  ghost: 'bg-transparent text-mute border-transparent hover:text-ink hover:bg-white/5',
  ember: 'bg-ember text-[#1a0c05] border-ember hover:brightness-110',
};
const sizes = {
  sm: 'h-9 px-3.5 text-sm gap-1.5',
  md: 'h-11 px-5 text-sm gap-2',
  lg: 'h-12 px-7 text-base gap-2.5',
};

export default function Button({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconRight = false,
  to,
  className = '',
  children,
  ...props
}) {
  const cls = `inline-flex items-center justify-center rounded-md border font-display font-semibold tracking-wide transition-all duration-200 disabled:pointer-events-none disabled:opacity-40 ${variants[variant]} ${sizes[size]} ${className}`;
  const iconSize = size === 'sm' ? 15 : 18;
  const content = (
    <>
      {Icon && !iconRight && <Icon size={iconSize} />}
      {children}
      {Icon && iconRight && <Icon size={iconSize} />}
    </>
  );

  if (to) {
    return (
      <motion.span whileTap={{ scale: 0.97 }} className="inline-flex">
        <Link to={to} className={cls} {...props}>{content}</Link>
      </motion.span>
    );
  }
  return (
    <motion.button whileTap={{ scale: 0.97 }} className={cls} {...props}>
      {content}
    </motion.button>
  );
}

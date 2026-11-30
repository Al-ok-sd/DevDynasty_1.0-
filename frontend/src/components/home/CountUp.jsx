import { useEffect, useRef } from 'react';
import { animate, useInView } from 'framer-motion';

export default function CountUp({ to, duration = 1.8, suffix = '' }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: '-40px' });

  useEffect(() => {
    if (!inView) return undefined;
    const controls = animate(0, to, {
      duration,
      ease: 'easeOut',
      onUpdate: (v) => {
        if (ref.current) ref.current.textContent = `${Math.round(v).toLocaleString('en-US')}${suffix}`;
      },
    });
    return () => controls.stop();
  }, [inView, to, duration, suffix]);

  return <span ref={ref}>0{suffix}</span>;
}

import React, { useEffect, useState } from 'react';
import { useReducedMotion, useSpring } from 'motion/react';
import { formatInr, formatInrFromPaise } from '../utils/format';

interface AnimatedRupeeProps {
  value: number;
  fromPaise?: boolean;
  showSign?: boolean;
  className?: string;
}

export function AnimatedRupee({
  value,
  fromPaise = false,
  showSign = false,
  className,
}: AnimatedRupeeProps) {
  const prefersReducedMotion = useReducedMotion();
  const spring = useSpring(value, {
    stiffness: 140,
    damping: 22,
    mass: 0.7,
  });

  const [displayValue, setDisplayValue] = useState(value);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(value);
      return;
    }
    spring.set(value);
  }, [value, prefersReducedMotion, spring]);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const unsubscribe = spring.on('change', (latest) => {
      // Count in whole rupees while moving, then land on the exact value (no flickering paise)
      const step = fromPaise ? 100 : 1;
      const settled = Math.abs(latest - value) < step;
      setDisplayValue(settled ? value : Math.round(latest / step) * step);
    });
    return unsubscribe;
  }, [spring, prefersReducedMotion, value, fromPaise]);

  const formatted = fromPaise
    ? formatInrFromPaise(displayValue, showSign)
    : showSign && displayValue > 0
      ? `+${formatInr(displayValue)}`
      : formatInr(displayValue);

  return <span className={className}>{formatted}</span>;
}

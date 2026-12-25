import React, { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export function CursorAura() {
  const prefersReduced = useReducedMotion();
  const [pos, setPos] = useState<{ x: number; y: number; visible: boolean }>({
    x: -500,
    y: -500,
    visible: false,
  });

  useEffect(() => {
    if (prefersReduced) return;
    const isFinePointer = window.matchMedia?.('(pointer: fine)').matches;
    if (!isFinePointer) return;

    const onMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY, visible: true });
    };
    const onLeave = () => setPos((p) => ({ ...p, visible: false }));

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [prefersReduced]);

  if (!pos.visible || prefersReduced) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-30 transition-opacity duration-300"
      style={{
        background: `radial-gradient(520px circle at ${pos.x}px ${pos.y}px, rgba(129, 140, 248, 0.07), transparent 65%)`,
      }}
    />
  );
}

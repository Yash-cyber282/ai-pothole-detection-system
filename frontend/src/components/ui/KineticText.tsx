import React from 'react';
import { motion } from 'motion/react';

interface KineticTextProps {
  text: string;
  className?: string;
}

export function KineticText({ text, className = '' }: KineticTextProps) {
  const words = text.split(' ');
  return (
    <span className={className}>
      {words.map((word, i) => (
        <motion.span
          key={`${word}-${i}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.045, ease: [0.22, 1, 0.36, 1] }}
          className="inline-block mr-[0.26em]"
        >
          {word}
        </motion.span>
      ))}
    </span>
  );
}

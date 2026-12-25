import React, { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';

export type SwarmPreset = 'gather' | 'scanner' | 'blueprint';

interface Particle {
  x: number;
  y: number;
  z: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  size: number;
  isAnomaly: boolean;
}

const PRESET_CONFIG: Record<
  SwarmPreset,
  { color: string; anomalyColor: string; links: boolean; scan: boolean; label: string }
> = {
  gather: {
    color: 'rgba(129, 140, 248, 0.78)',
    anomalyColor: 'rgba(244, 63, 94, 0.94)',
    links: false,
    scan: true,
    label: 'GATHER // DEPTH SWARM',
  },
  scanner: {
    color: 'rgba(56, 189, 248, 0.80)',
    anomalyColor: 'rgba(251, 191, 36, 0.95)',
    links: true,
    scan: true,
    label: 'SCANNER // TELEMETRY',
  },
  blueprint: {
    color: 'rgba(167, 139, 250, 0.72)',
    anomalyColor: 'rgba(56, 189, 248, 0.95)',
    links: true,
    scan: false,
    label: 'BLUEPRINT // MESH',
  },
};

export function DepthSwarmCanvas({ preset = 'gather' }: { preset?: SwarmPreset }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const prefersReduced = useReducedMotion();
  const [fpsReady] = useState(true);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = canvas.clientWidth || 420;
    let height = canvas.clientHeight || 220;

    const resize = () => {
      width = canvas.clientWidth || 420;
      height = canvas.clientHeight || 220;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Generate road surface relief + central pothole depression point cloud
    const cols = 28;
    const rows = 15;
    const particles: Particle[] = [];
    const cx = width * 0.5;
    const cy = height * 0.54;
    const rx = width * 0.17;
    const ry = height * 0.21;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = ((c + 0.5) / cols) * width;
        const py = ((r + 0.5) / rows) * height;
        const normDist = Math.hypot((px - cx) / rx, (py - cy) / ry);
        const isAnomaly = normDist < 1.0;
        const depth = isAnomaly ? 1.0 - normDist * 0.65 : 0.15 + Math.sin(c * 0.5 + r * 0.3) * 0.08;
        particles.push({
          x: px,
          y: py,
          z: depth,
          ox: px,
          oy: py,
          vx: 0,
          vy: 0,
          size: isAnomaly ? 2.1 : 1.35,
          isAnomaly,
        });
      }
    }

    const cfg = PRESET_CONFIG[preset];
    let rafId = 0;
    let t = 0;

    const renderFrame = () => {
      t += 0.025;
      ctx.clearRect(0, 0, width, height);

      // Update particle physics (splash away from cursor, gather back to origin)
      for (const p of particles) {
        const driftX = prefersReduced ? 0 : Math.sin(t + p.ox * 0.03) * (1.2 + p.z * 1.4);
        const driftY = prefersReduced ? 0 : Math.cos(t * 0.9 + p.oy * 0.03) * (1.0 + p.z * 1.2);
        const targetX = p.ox + driftX;
        const targetY = p.oy + driftY;

        if (!prefersReduced && pointerRef.current.active) {
          const dx = p.x - pointerRef.current.x;
          const dy = p.y - pointerRef.current.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.1 && dist < 76) {
            const force = (1 - dist / 76) * 2.6;
            p.vx += (dx / dist) * force;
            p.vy += (dy / dist) * force;
          }
        }

        p.vx += (targetX - p.x) * 0.08;
        p.vy += (targetY - p.y) * 0.08;
        p.vx *= 0.82;
        p.vy *= 0.82;
        p.x += p.vx;
        p.y += p.vy;
      }

      // Optional mesh links
      if (cfg.links) {
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.18)';
        ctx.lineWidth = 0.7;
        for (let i = 0; i < particles.length; i++) {
          const a = particles[i];
          if (i + 1 < particles.length && (i + 1) % cols !== 0) {
            const b = particles[i + 1];
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
          if (i + cols < particles.length) {
            const d = particles[i + cols];
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(d.x, d.y);
            ctx.stroke();
          }
        }
      }

      // Draw points
      for (const p of particles) {
        ctx.fillStyle = p.isAnomaly ? cfg.anomalyColor : cfg.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Anomaly tracking box (HUD reticle)
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.8)';
      ctx.lineWidth = 1.25;
      const bx = cx - rx;
      const by = cy - ry;
      ctx.strokeRect(bx, by, rx * 2, ry * 2);

      // Scan beam
      if (cfg.scan && !prefersReduced) {
        const scanY = ((t * 36) % (height + 40)) - 20;
        const grad = ctx.createLinearGradient(0, scanY - 14, 0, scanY + 14);
        grad.addColorStop(0, 'rgba(129, 140, 248, 0)');
        grad.addColorStop(0.5, 'rgba(129, 140, 248, 0.28)');
        grad.addColorStop(1, 'rgba(129, 140, 248, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, scanY - 14, width, 28);
      }

      if (!prefersReduced) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [preset, prefersReduced]);

  return (
    <div className="relative h-48 w-full overflow-hidden rounded-lg border border-white/[0.08] bg-[#09090b]">
      <canvas
        ref={canvasRef}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          pointerRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top, active: true };
        }}
        onMouseLeave={() => {
          pointerRef.current.active = false;
        }}
        className="h-full w-full block cursor-crosshair"
        aria-label="Interactive 3D depth-swarm road relief visualization"
      />
      <div className="pointer-events-none absolute top-2 left-2.5 flex items-center gap-2">
        <span className="rounded bg-[#111115]/90 border border-white/[0.1] px-2 py-0.5 font-mono text-[10px] text-indigo-300">
          {PRESET_CONFIG[preset].label}
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 font-mono text-[10px] text-slate-500">
        {fpsReady ? 'Interactive · Hover to splash points' : ''}
      </div>
    </div>
  );
}

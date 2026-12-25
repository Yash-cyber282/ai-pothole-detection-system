import React, { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  BarChart3,
  Camera,
  Film,
  History,
  Home,
  Image as ImageIcon,
  LayoutDashboard,
  Map,
  Menu,
  ScanLine,
  Settings,
  X,
} from 'lucide-react';
import { useHealth } from '../hooks/useHealth';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/live', label: 'Live Detection', icon: Camera },
  { to: '/analyze/image', label: 'Image Analysis', icon: ImageIcon },
  { to: '/analyze/video', label: 'Video Analysis', icon: Film },
  { to: '/map', label: 'Road Damage Map', icon: Map },
  { to: '/history', label: 'Detection History', icon: History },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function DashboardLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { health, offline } = useHealth(25000);
  const location = useLocation();

  const currentItem = NAV_ITEMS.find((i) =>
    i.end ? location.pathname === i.to : location.pathname.startsWith(i.to),
  );

  const modelReady = !offline && health?.model_loaded;

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-[#0d0d11]/95 backdrop-blur-xl border-r border-white/[0.08] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 border-b border-white/[0.08] flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-600/35 to-violet-500/20 border border-indigo-400/40 flex items-center justify-center group-hover:border-indigo-300 transition-colors">
              <ScanLine className="w-5 h-5 text-indigo-300" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-wide text-white leading-none">
                RoadGuard <span className="text-indigo-400">AI</span>
              </p>
              <p className="text-[10px] tracking-[0.14em] uppercase text-zinc-400 mt-1">
                Safety Monitor
              </p>
            </div>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-gradient-to-r from-indigo-500/20 via-violet-500/10 to-transparent border border-indigo-400/35 shadow-sm shadow-indigo-500/10"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0 relative z-10" />
                  <span className="relative z-10">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-white/[0.08] space-y-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-zinc-400 hover:text-indigo-300 hover:bg-white/[0.04] border border-white/[0.08] transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Back to Landing Page
          </Link>
          <div className="p-3 rounded-lg bg-[#14141a] border border-white/[0.08]">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">YOLO Engine</span>
              <span className={`inline-flex items-center gap-1.5 font-medium ${modelReady ? 'text-emerald-400' : 'text-rose-400'}`}>
                <span className={`w-2 h-2 rounded-full ${modelReady ? 'bg-emerald-400 animate-pulse' : 'bg-rose-400'}`} />
                {offline ? 'Offline' : modelReady ? 'Ready' : 'Degraded'}
              </span>
            </div>
            <p className="text-[11px] font-mono text-slate-500 mt-1.5 truncate">
              {health?.model_filename || 'best.pt'} · {health?.device?.toUpperCase() || '—'}
            </p>
          </div>
          <p className="text-[10px] text-slate-500 px-1 leading-relaxed">
            RoadGuard AI · v2.0
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col grid-overlay">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-[#09090b]/85 backdrop-blur-xl border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-white/[0.1] text-zinc-300 hover:text-indigo-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                {currentItem?.label || 'Road Safety Monitoring'}
              </h1>
              <p className="text-[11px] text-zinc-400 hidden sm:block truncate">
                AI-Based Pothole Detection &amp; Road Safety Monitoring System
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-full border border-white/[0.1] bg-[#14141a] text-[11px] text-zinc-300">
              <span className={`w-1.5 h-1.5 rounded-full ${health?.database_ok && !offline ? 'bg-indigo-400' : 'bg-amber-400'}`} />
              DB: {offline ? 'unreachable' : health?.database_dialect || 'sqlite'}
            </div>
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full border border-white/[0.1] bg-[#14141a] text-[11px] text-zinc-300">
              <span className={`w-1.5 h-1.5 rounded-full ${modelReady ? 'bg-emerald-400' : 'bg-rose-400'}`} />
              {offline ? 'API Offline' : modelReady ? 'Model Online' : 'Model Error'}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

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
    <div className="min-h-screen bg-[#04090b] text-[#eef6f8] flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/70 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-[#060d11]/95 backdrop-blur-xl border-r border-[#1a323b] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-4 border-b border-[#1a323b] flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-teal-700/60 to-cyan-500/20 border border-cyan-400/40 flex items-center justify-center group-hover:border-cyan-300 transition-colors">
              <ScanLine className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-wide text-white leading-none">
                RoadGuard <span className="text-cyan-400">AI</span>
              </p>
              <p className="text-[10px] tracking-[0.14em] uppercase text-slate-400 mt-1">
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
                `relative flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                  isActive ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-100 hover:bg-[#0b161b]/70'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="sidebar-active-pill"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                      className="absolute inset-0 rounded-md bg-gradient-to-r from-cyan-500/15 to-teal-500/5 border border-cyan-500/35 shadow-sm shadow-cyan-500/10"
                    />
                  )}
                  <Icon className="w-4 h-4 shrink-0 relative z-10" />
                  <span className="relative z-10">{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="p-3 border-t border-[#1a323b] space-y-2.5">
          <Link
            to="/"
            className="flex items-center gap-2 px-3 py-2 rounded-md text-xs text-slate-400 hover:text-cyan-300 hover:bg-[#0b161b] border border-[#1a323b]/70 transition-colors"
          >
            <Home className="w-3.5 h-3.5" />
            Back to Landing Page
          </Link>
          <div className="p-3 rounded-lg bg-[#0b161b] border border-[#1a323b]">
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
            NIT Jalandhar · CSE Group 6<br />
            Yash (24117041) · Sachin (24117031)
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col grid-overlay">
        <header className="sticky top-0 z-20 h-16 px-4 sm:px-6 bg-[#060d11]/90 backdrop-blur-md border-b border-[#1a323b] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md border border-[#1a323b] text-slate-300 hover:text-cyan-300"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold text-white truncate">
                {currentItem?.label || 'Road Safety Monitoring'}
              </h1>
              <p className="text-[11px] text-slate-400 hidden sm:block truncate">
                AI-Based Pothole Detection &amp; Road Safety Monitoring System
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-2.5 py-1 rounded-full border border-[#1a323b] bg-[#0b161b] text-[11px] text-slate-300">
              <span className={`w-1.5 h-1.5 rounded-full ${health?.database_ok && !offline ? 'bg-cyan-400' : 'bg-amber-400'}`} />
              DB: {offline ? 'unreachable' : health?.database_dialect || 'sqlite'}
            </div>
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-full border border-[#1a323b] bg-[#0b161b] text-[11px] text-slate-300">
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

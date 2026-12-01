import React, { useEffect, useState } from 'react';
import { Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import {
  LayoutDashboard,
  Film,
  Settings,
  Plus,
  Search,
  Share2,
  ArrowRight,
  Calendar,
  Sparkles,
  Moon,
  Sun,
} from 'lucide-react';
import { Toaster } from 'sonner';
import { api } from '../lib/api.js';
import { HamburgerDrawer } from '../components/HamburgerDrawer.js';

export const RootLayout: React.FC = () => {
  const routerState = useRouterState();
  const navigate = useNavigate();
  const pathname = routerState.location.pathname;

  const [isHamburgerOpen, setIsHamburgerOpen] = useState(false);
  // Default to Dark Mode enabled as requested
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('clipbatch_theme');
      return saved ? saved === 'dark' : true;
    }
    return true;
  });

  useEffect(() => {
    const rootEl = document.documentElement;
    if (isDarkMode) {
      rootEl.classList.add('dark');
      window.localStorage.setItem('clipbatch_theme', 'dark');
    } else {
      rootEl.classList.remove('dark');
      window.localStorage.setItem('clipbatch_theme', 'light');
    }
  }, [isDarkMode]);

  const { data: health } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
    refetchInterval: 15000,
  });

  const { data: recentVideos = [] } = useQuery({
    queryKey: ['videos'],
    queryFn: api.getVideos,
  });

  const navItems = [
    {
      to: '/',
      label: '1. Paste URL (Dashboard)',
      icon: LayoutDashboard,
      active: pathname === '/',
    },
    {
      to: '/shorts',
      label: '2. All Generated Shorts & Progress',
      icon: Film,
      active: pathname.startsWith('/shorts') || pathname.startsWith('/videos'),
    },
    {
      to: '/settings',
      label: '3. PC Storage & Settings',
      icon: Settings,
      active: pathname.startsWith('/settings'),
    },
  ];

  const isSystemHealthy =
    health?.ok &&
    health?.binaries.ffmpeg &&
    health?.binaries.ffprobe &&
    health?.binaries.ytdlp;

  const now = new Date();
  const dayNumber = now.getDate();
  const weekdayShort = now.toLocaleDateString('en-US', { weekday: 'short' });
  const monthFull = now.toLocaleDateString('en-US', { month: 'long' });

  // Today's Generation Count / Capacity
  const todayClipsCount = recentVideos
    .filter((v) => new Date(v.createdAt).toDateString() === now.toDateString())
    .reduce((acc, v) => acc + v.readyClips, 0);
  const todayLimitTarget = 50; // Daily production capacity guideline

  return (
    /* Single unified seamless canvas — NO separated header/body background blocks or divider lines */
    <div className="min-h-screen w-full bg-[#FAF9F6] text-[#141414] flex flex-col">
      {/* Slide-out Working Hamburger Menu Drawer */}
      <HamburgerDrawer
        isOpen={isHamburgerOpen}
        onClose={() => setIsHamburgerOpen(false)}
        currentPath={pathname}
        health={health}
        recentVideos={recentVideos}
        onSelectVideo={(videoId) =>
          void navigate({ to: '/videos/$videoId', params: { videoId } })
        }
      />

      {/* Clean & Attractive Top Header Bar (Navigation moved to Left Rail as requested) */}
      <header className="w-full px-5 sm:px-8 lg:px-12 pt-6 pb-3 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Working Hamburger Toggle Pill + N° Circle + Brand Title */}
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => setIsHamburgerOpen((prev) => !prev)}
            className="w-11 h-11 rounded-full bg-white border border-[#ECEBE6] text-[#141414] shadow-2xs flex flex-col items-center justify-center gap-1.5 hover:border-[#E06348] transition-all cursor-pointer"
            title="Open Navigation & Quick Guide Menu"
            aria-label="Open menu"
          >
            <span className="w-4 h-[1.5px] bg-current rounded-full transition-colors" />
            <span className="w-3 h-[1.5px] bg-current rounded-full transition-colors" />
          </button>

          <Link
            to="/"
            className="w-11 h-11 rounded-full bg-[#E06348] text-white flex items-center justify-center font-bold text-sm tracking-tight shadow-xs hover:scale-105 transition-transform"
          >
            N°
          </Link>

          <div className="pl-0.5">
            <div className="text-[15px] font-bold text-[#141414] leading-tight">
              ClipBatch
            </div>
            <div className="text-[13px] font-normal text-[#8E8E8E] leading-tight">
              Shorts Studio
            </div>
          </div>
        </div>

        {/* Center: Clean & Attractive Today's Clips Counter (Steady dot, no blinking) */}
        <div className="flex items-center gap-2.5 px-4 py-2 rounded-full bg-white border border-[#ECEBE6] shadow-2xs">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <div className="flex items-center gap-2 text-xs font-bold text-[#141414]">
            <span className="text-[#8E8E8E] uppercase tracking-wider text-[11px]">Today's Clips:</span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E06348]/12 text-[#E06348] font-extrabold text-xs">
              {todayClipsCount} Ready
            </span>
          </div>
        </div>

        {/* Right: Dark/Light Mode Toggle + Plus button + PC Storage Pill */}
        <div className="flex items-center gap-3">
          {/* Dark / Light Mode Toggle Button */}
          <button
            type="button"
            onClick={() => setIsDarkMode((prev) => !prev)}
            title={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="btn-tactile px-3.5 py-2.5 rounded-full bg-white border border-[#ECEBE6] shadow-2xs flex items-center gap-2 text-xs font-bold text-[#141414] hover:border-[#E06348] cursor-pointer"
          >
            {isDarkMode ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[#E06348]" />
                <span>Dark Mode</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[#E06348]" />
                <span>Light Mode</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void navigate({ to: '/' })}
            title="Create New Shorts Batch"
            className="w-10 h-10 rounded-full bg-white border border-[#ECEBE6] shadow-2xs flex items-center justify-center text-[#141414] hover:bg-[#E06348] hover:text-white hover:border-[#E06348] transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>

          <Link to="/settings" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-full bg-[#E06348]/15 border-2 border-white shadow-xs flex items-center justify-center text-[#E06348] font-bold text-xs">
              CB
            </div>
            <div className="hidden sm:block">
              <div className="text-[12px] font-bold text-[#141414] leading-tight group-hover:text-[#E06348] transition-colors">
                {health?.storage
                  ? `Storage: ${health.storage.freeGb} GB Free`
                  : 'Creator Studio'}
              </div>
              <div className="text-[11px] text-[#8E8E8E] leading-tight flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSystemHealthy ? 'bg-emerald-500' : 'bg-[#E06348]'
                  }`}
                />
                {health?.storage
                  ? `Drive ${health.storage.driveLabel} (${100 - health.storage.usedPercent}% free)`
                  : 'Pipeline Active'}
              </div>
            </div>
          </Link>
        </div>
      </header>

      {/* Secondary Hero Greeting & Date Strip (Unified on the exact same canvas — no dividing border) */}
      <div className="w-full px-5 sm:px-8 lg:px-12 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        {/* Left Date Circle + Terracotta Action Pill */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-white border border-[#EAE8E3] shadow-2xs flex items-center justify-center text-xl font-bold text-[#141414]">
            {dayNumber}
          </div>

          <div className="pr-3">
            <div className="text-xs font-semibold text-[#141414]">{weekdayShort},</div>
            <div className="text-xs font-semibold text-[#141414]">{monthFull}</div>
          </div>

          <div className="h-7 w-[1px] bg-[#E5E3DD]/30 hidden sm:block" />

          <Link
            to="/shorts"
            className="px-5 py-3 rounded-full bg-[#E06348] hover:bg-[#d1563b] text-white text-xs font-semibold inline-flex items-center gap-3 shadow-[0_8px_20px_rgba(224,99,72,0.28)] transition-all hover:scale-[1.02]"
          >
            <span>
              Show All Generated Shorts (
              {recentVideos.reduce((acc, v) => acc + v.readyClips, 0)})
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>

          <Link
            to="/presets"
            title="Layout & Caption Presets"
            className="relative w-11 h-11 rounded-full bg-white border border-[#EAE8E3] shadow-2xs flex items-center justify-center text-[#141414] hover:border-[#E06348] transition-colors"
          >
            <Calendar className="w-4 h-4" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#E06348] absolute top-2 right-2.5" />
          </Link>
        </div>

        {/* Right Editorial Greeting + Circular Icon Button */}
        <div className="flex items-center justify-between lg:justify-end gap-6 flex-1">
          <div>
            <h1 className="text-2xl sm:text-[32px] font-semibold text-[#141414] tracking-tight leading-tight flex items-center gap-2">
              <span>Hey, Need viral Shorts?</span>
              <span role="img" aria-label="wave" className="animate-float-slow">
                👋
              </span>
            </h1>
            <p className="text-lg sm:text-[22px] font-light text-[#9E9D99] tracking-tight mt-0.5">
              <span className="text-[#E06348] font-normal">|</span>Just paste any YouTube URL below!
            </p>
          </div>

          <Link
            to="/settings"
            title="Pipeline Health & Settings"
            className="w-14 h-14 rounded-full bg-white border border-[#EAE8E3] shadow-sm flex items-center justify-center text-[#141414] hover:border-[#E06348] hover:text-[#E06348] transition-colors shrink-0"
          >
            <Sparkles className="w-5 h-5" />
          </Link>
        </div>
      </div>

      {/* Unified Workspace Body: Left Vertical Pill Rail + Full-Width Bento Grid on the EXACT same background */}
      <div className="w-full flex-1 px-5 sm:px-8 lg:px-12 pt-3 pb-8 flex gap-6">
        {/* Left Floating Vertical Pill Rail */}
        <aside className="hidden md:flex flex-col items-center gap-3 pt-1 shrink-0">
          <div className="w-11 py-3 rounded-full bg-[#F4F3EF] border border-[#EAE8E3] flex flex-col items-center justify-between gap-6">
            <div className="flex flex-col items-center gap-2">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    title={item.label}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                      item.active
                        ? 'bg-[#E06348] text-white shadow-xs'
                        : 'text-[#7A7A7A] hover:text-[#141414] hover:bg-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setIsHamburgerOpen(true)}
              title="Open Quick Menu"
              className="w-8 h-8 rounded-full bg-white border border-[#E5E4DF] flex items-center justify-center text-[#141414] hover:bg-[#E06348] hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <Link
            to="/settings"
            title="System Settings"
            className="w-11 h-11 rounded-full bg-[#F4F3EF] border border-[#EAE8E3] flex items-center justify-center text-[#141414] hover:bg-[#E06348] hover:text-white transition-colors"
          >
            <Share2 className="w-4 h-4" />
          </Link>
        </aside>

        {/* Full-Width Main Content */}
        <main className="flex-1 min-w-0 w-full space-y-6">
          <Outlet />
        </main>
      </div>

      <Toaster
        theme={isDarkMode ? 'dark' : 'light'}
        position="bottom-right"
        toastOptions={{
          style: {
            background: isDarkMode ? '#1D1D22' : '#FFFFFF',
            border: isDarkMode ? '1px solid #2C2C35' : '1px solid #EAE8E3',
            color: isDarkMode ? '#F4F4F6' : '#141414',
            borderRadius: '18px',
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            boxShadow: '0 12px 32px rgba(0,0,0,0.22)',
          },
        }}
      />
    </div>
  );
};

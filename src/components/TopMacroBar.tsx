import React, { useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Download,
  Home,
  LogIn,
  LogOut,
  Moon,
  Sun,
  SunMoon,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatShortRp } from '../engine/gameEngine';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { EconomyState, ThemeMode } from '../types/game';

interface TopMacroBarProps {
  round: number;
  maxRounds: number;
  turnCount: number;
  economy: EconomyState;
  themeMode: ThemeMode;
  onCycleTheme: () => void;
  audioMuted: boolean;
  onToggleAudio: () => void;
  user: User | null;
  cloudSyncing: boolean;
  onGoogleLogin: () => void;
  onLogout: () => void;
  onOpenLobby: () => void;
}

export const TopMacroBar: React.FC<TopMacroBarProps> = ({
  round,
  maxRounds,
  turnCount,
  economy,
  themeMode,
  onCycleTheme,
  audioMuted,
  onToggleAudio,
  user,
  cloudSyncing,
  onGoogleLogin,
  onLogout,
  onOpenLobby,
}) => {
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  const turnsToShock = 10 - (turnCount % 10);

  return (
    <>
      <header className="fixed top-0 left-0 right-0 z-20 safe-top px-2.5 sm:px-4 pointer-events-none">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 bg-white/95 dark:bg-[#151C28]/95 border border-slate-200 dark:border-slate-800 rounded-2xl px-3 py-1.5 shadow-sm pointer-events-auto">
          {/* Brand & Home */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={onOpenLobby}
              title="Menu Utama"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              <Home className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="font-display font-bold text-sm sm:text-base tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
                Monopoli Rakyat
              </div>
              <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 font-mono-num whitespace-nowrap">
                <span>
                  Putaran {round}
                  {maxRounds > 0 ? `/${maxRounds}` : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span className={economy.inflationRate >= 10 ? 'text-[#DC2626] dark:text-red-400 font-semibold' : ''}>
                  Inflasi {economy.inflationRate}%
                </span>
                <span className="hidden md:inline" aria-hidden="true">·</span>
                <span className="hidden md:inline">BBM {formatShortRp(economy.fuelPrice)}</span>
                <span className="hidden lg:inline" aria-hidden="true">·</span>
                <span className="hidden lg:inline">Pangan {formatShortRp(economy.foodPrice)}</span>
                <span className="hidden xl:inline" aria-hidden="true">·</span>
                <span className="hidden xl:inline text-amber-600 dark:text-amber-400">
                  Gejolak {turnsToShock} giliran
                </span>
              </div>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {/* PWA Install Button */}
            {!isInstalled && (isInstallable || isIOS) && (
              <button
                onClick={() => (isInstallable ? install() : setShowIOSGuide(true))}
                className="min-h-[40px] px-2.5 rounded-xl bg-[#D93829] text-white text-xs font-semibold flex items-center gap-1.5 hover:bg-[#b92d20] transition-colors whitespace-nowrap shrink-0"
                title="Pasang Aplikasi ke Layar Utama"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pasang App</span>
              </button>
            )}

            {/* Theme Mode Button */}
            <button
              onClick={onCycleTheme}
              title={`Tema: ${themeMode === 'auto' ? 'Otomatis' : themeMode === 'dark' ? 'Gelap' : 'Terang'}`}
              className="min-h-[40px] min-w-[40px] px-2 rounded-xl flex items-center justify-center gap-1 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {themeMode === 'auto' ? (
                <SunMoon className="w-4 h-4" />
              ) : themeMode === 'dark' ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
              <span className="hidden md:inline text-xs font-medium">
                {themeMode === 'auto' ? 'Auto' : themeMode === 'dark' ? 'Malam' : 'Siang'}
              </span>
            </button>

            {/* Audio Toggle */}
            <button
              onClick={onToggleAudio}
              title={audioMuted ? 'Nyalakan Audio & Suara' : 'Bisukan Audio'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {audioMuted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-[#15803D] dark:text-emerald-400" />}
            </button>

            {/* Cloud / Auth Button */}
            {user ? (
              <button
                onClick={onLogout}
                title={`Masuk sebagai ${user.displayName || 'Pemain'} — Klik untuk keluar`}
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                {isOnline ? (
                  <Cloud className={`w-3.5 h-3.5 ${cloudSyncing ? 'text-amber-500' : 'text-[#15803D] dark:text-emerald-400'}`} />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span className="hidden sm:inline max-w-[90px] truncate">{user.displayName || 'Cloud'}</span>
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ) : (
              <button
                onClick={onGoogleLogin}
                disabled={!isOnline}
                title="Masuk Google untuk Sinkronisasi Cloud & Papan Peringkat"
                className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogIn className="w-3.5 h-3.5 text-[#D93829]" />
                <span className="hidden sm:inline">Masuk Google</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* iOS Safari Install Guide Modal */}
      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 p-5 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              Pasang di iPhone / iPad
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Ketuk tombol <strong>Bagikan (Share)</strong> di bilah Safari.<br />
              2. Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>.
            </p>
            <button
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-sm"
            >
              Tutup
            </button>
          </div>
        </div>
      )}
    </>
  );
};

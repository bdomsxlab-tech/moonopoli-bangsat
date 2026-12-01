import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Dices,
  Eye,
  Landmark,
  SkipForward,
  Trophy,
  Video,
} from 'lucide-react';
import { getCharacterById } from '../data/characters';
import { calculateCompositeScore, formatShortRp } from '../engine/gameEngine';
import { CameraPresetMode } from '../three/BoardScene3D';
import { GameState } from '../types/game';

interface BottomControlDockProps {
  gameState: GameState;
  cameraMode: CameraPresetMode;
  onToggleCameraMode: () => void;
  onRollDice: () => void;
  onEndTurn: () => void;
  onOpenBank: () => void;
  onOpenCharts: () => void;
  onOpenLeaderboard: () => void;
  onOpenTutorial: () => void;
}

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  gameState,
  cameraMode,
  onToggleCameraMode,
  onRollDice,
  onEndTurn,
  onOpenBank,
  onOpenCharts,
  onOpenLeaderboard,
  onOpenTutorial,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const activePlayer = gameState.players[gameState.activePlayerIndex];
  if (!activePlayer) return null;

  const charDef = getCharacterById(activePlayer.characterId);
  const ownedCount = gameState.tilesOwnership.filter((o) => o.ownerId === activePlayer.id).length;
  const score = calculateCompositeScore(activePlayer, gameState.tilesOwnership, gameState.economy);

  const canRoll = !activePlayer.isAI && gameState.phase === 'ready_roll';
  const canEndTurn =
    !activePlayer.isAI &&
    gameState.phase === 'tile_action' &&
    (!gameState.pendingAction || gameState.pendingAction.resolved);

  const latestLog = gameState.logs[0];

  return (
    <div className="fixed bottom-0 left-0 right-0 z-20 px-2.5 sm:px-4 safe-bottom pointer-events-none">
      <div className="max-w-4xl mx-auto flex flex-col items-center">
        {/* Collapse / Expand Zen Mode Handle */}
        <button
          onClick={() => setCollapsed((c) => !c)}
          className="mb-1 px-3 py-1 rounded-t-xl bg-white/95 dark:bg-[#151C28]/95 border border-b-0 border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 pointer-events-auto hover:text-slate-900 dark:hover:text-white transition-colors"
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" /> Tampilkan Kontrol
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" /> Mode Sinema
            </>
          )}
        </button>

        {!collapsed && (
          <div className="w-full bg-white/95 dark:bg-[#151C28]/95 border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 sm:p-3 shadow-lg pointer-events-auto">
            {/* Compact Ticker Line (Latest Game Event) */}
            {latestLog && (
              <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 truncate pb-2 mb-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <span className="truncate">{latestLog.text}</span>
                {activePlayer.subsidyEligible && (
                  <span className="text-[#15803D] dark:text-emerald-400 font-semibold whitespace-nowrap shrink-0">
                    Prioritas Subsidi
                  </span>
                )}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              {/* Active Player Vital Metrics */}
              <div className="flex items-center justify-between sm:justify-start gap-3 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-3.5 h-3.5 rounded-md shrink-0"
                    style={{ backgroundColor: activePlayer.color }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {activePlayer.name}
                      <span className="font-normal text-slate-500 dark:text-slate-400 ml-1">
                        · {charDef.title}
                        {activePlayer.isAI ? ' (AI)' : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-num text-slate-600 dark:text-slate-300">
                      <span className={activePlayer.cash < 150000 ? 'text-[#DC2626] dark:text-red-400 font-bold' : 'font-semibold text-slate-900 dark:text-white'}>
                        {formatShortRp(activePlayer.cash)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Aset {ownedCount}</span>
                      <span aria-hidden="true">·</span>
                      <span className={activePlayer.welfare < 35 ? 'text-[#DC2626] dark:text-red-400 font-bold' : ''}>
                        Sejahtera {activePlayer.welfare}%
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Rep {activePlayer.reputation}</span>
                      {activePlayer.debt > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-600 dark:text-amber-400">
                            Utang {formatShortRp(activePlayer.debt)}
                          </span>
                        </>
                      )}
                      <span className="hidden md:inline" aria-hidden="true">·</span>
                      <span className="hidden md:inline text-slate-500 dark:text-slate-400">
                        Skor {score}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Buttons & Quick Tabs */}
              <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2">
                {/* Utility Tabs */}
                <div className="flex items-center gap-1">
                  <button
                    onClick={onToggleCameraMode}
                    title={cameraMode === 'cinematic' ? 'Kamera Sinematik Otomatis' : 'Kamera Papan Penuh'}
                    className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1 text-xs font-medium transition-colors"
                  >
                    {cameraMode === 'cinematic' ? <Video className="w-4 h-4 text-[#D93829]" /> : <Eye className="w-4 h-4" />}
                    <span className="hidden lg:inline">{cameraMode === 'cinematic' ? 'Sinematik' : 'Penuh'}</span>
                  </button>

                  <button
                    onClick={onOpenBank}
                    title="Portofolio Aset & Utang Bank"
                    className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1 text-xs font-medium transition-colors"
                  >
                    <Landmark className="w-4 h-4" />
                    <span className="hidden md:inline">Bank</span>
                  </button>

                  <button
                    onClick={onOpenCharts}
                    title="Grafik Fluktuasi Ekonomi & Analitik"
                    className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center gap-1 text-xs font-medium transition-colors"
                  >
                    <BarChart3 className="w-4 h-4" />
                    <span className="hidden md:inline">Grafik</span>
                  </button>

                  <button
                    onClick={onOpenLeaderboard}
                    title="Papan Peringkat Global"
                    className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                  >
                    <Trophy className="w-4 h-4" />
                  </button>

                  <button
                    onClick={onOpenTutorial}
                    title="Tutorial Pemula"
                    className="min-h-[44px] min-w-[44px] px-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center transition-colors"
                  >
                    <BookOpen className="w-4 h-4" />
                  </button>
                </div>

                {/* Primary Turn CTA */}
                {canRoll ? (
                  <button
                    onClick={onRollDice}
                    className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-[#D93829] hover:bg-[#b92d20] active:scale-[0.98] text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-sm transition-all whitespace-nowrap shrink-0"
                  >
                    <Dices className="w-4 h-4" />
                    Lempar Dadu
                  </button>
                ) : canEndTurn ? (
                  <button
                    onClick={onEndTurn}
                    className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 active:scale-[0.98] font-bold text-xs sm:text-sm flex items-center gap-2 transition-all whitespace-nowrap shrink-0"
                  >
                    <SkipForward className="w-4 h-4" />
                    Akhiri Giliran
                  </button>
                ) : (
                  <div className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center whitespace-nowrap shrink-0">
                    {activePlayer.isAI
                      ? 'Giliran AI...'
                      : gameState.phase === 'rolling'
                      ? 'Dadu bergulir...'
                      : gameState.phase === 'moving'
                      ? 'Melangkah...'
                      : 'Pilih Aksi'}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

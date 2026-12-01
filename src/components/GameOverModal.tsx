import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { Award, Check, LogIn, RotateCcw, Trophy } from 'lucide-react';
import { getCharacterById } from '../data/characters';
import {
  calculateCompositeScore,
  calculatePlayerAssetValue,
  formatShortRp,
} from '../engine/gameEngine';
import { submitLeaderboardScore } from '../services/cloudService';
import { GameState } from '../types/game';

interface GameOverModalProps {
  gameState: GameState;
  user: User | null;
  onGoogleLogin: () => void;
  onRestart: () => void;
  onBackToLobby: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  gameState,
  user,
  onGoogleLogin,
  onRestart,
  onBackToLobby,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const ranked = [...gameState.players].sort(
    (a, b) =>
      calculateCompositeScore(b, gameState.tilesOwnership, gameState.economy) -
      calculateCompositeScore(a, gameState.tilesOwnership, gameState.economy)
  );
  const winner = ranked[0];
  const primaryHuman = gameState.players.find((p) => !p.isAI) || winner;
  const primaryScore = calculateCompositeScore(primaryHuman, gameState.tilesOwnership, gameState.economy);

  const handleSubmitGlobal = async () => {
    if (!user) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const charDef = getCharacterById(primaryHuman.characterId);
      await submitLeaderboardScore(user, {
        displayName: user.displayName || primaryHuman.name,
        characterName: charDef.title,
        mode: gameState.mode,
        difficulty: gameState.difficulty,
        finalScore: primaryScore,
        cash: primaryHuman.cash,
        welfare: primaryHuman.welfare,
        reputation: primaryHuman.reputation,
        roundsSurvived: gameState.round,
      });
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Gagal mengirim skor ke papan peringkat.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 overflow-y-auto">
      <div className="w-full max-w-xl my-auto rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 bg-[#D93829] text-white">
          <div className="flex items-center gap-2 text-xs font-semibold opacity-90">
            <Award className="w-4 h-4" />
            <span>LAPORAN AKHIR EKONOMI · PUTARAN {gameState.round}</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            {winner.name} Menang!
          </h2>
          <p className="text-xs sm:text-sm opacity-90 mt-1">
            Bertahan dari inflasi {gameState.economy.inflationRate}% dengan Skor Multi-Faktor{' '}
            <strong className="font-mono-num">
              {calculateCompositeScore(winner, gameState.tilesOwnership, gameState.economy).toLocaleString('id-ID')}
            </strong>
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {/* Standings */}
          <div className="space-y-2">
            {ranked.map((pl, idx) => {
              const score = calculateCompositeScore(pl, gameState.tilesOwnership, gameState.economy);
              const assetVal = calculatePlayerAssetValue(pl.id, gameState.tilesOwnership, gameState.economy);
              const charDef = getCharacterById(pl.characterId);
              return (
                <div
                  key={pl.id}
                  className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num font-bold text-sm text-slate-400">#{idx + 1}</span>
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: pl.color }} />
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {pl.name} {pl.isBankrupt ? '(Bangkrut)' : ''}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        {charDef.title} · Kas {formatShortRp(pl.cash)} · Aset {formatShortRp(assetVal)} · Sejahtera {pl.welfare}% · Rep {pl.reputation}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono-num font-extrabold text-sm text-slate-900 dark:text-white shrink-0">
                    {score} pts
                  </div>
                </div>
              );
            })}
          </div>

          {/* Global Leaderboard Submission */}
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <div className="font-bold text-slate-900 dark:text-white">Papan Peringkat Global</div>
              <div>Skor Anda ({primaryHuman.name}): {primaryScore.toLocaleString('id-ID')} pts</div>
              {submitError && <div className="text-red-600 mt-1">{submitError}</div>}
            </div>
            {submitted ? (
              <div className="min-h-[42px] px-4 rounded-xl bg-[#15803D] text-white text-xs font-bold flex items-center gap-1.5">
                <Check className="w-4 h-4" /> Terkirim!
              </div>
            ) : user ? (
              <button
                onClick={handleSubmitGlobal}
                disabled={submitting}
                className="min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Trophy className="w-4 h-4" /> {submitting ? 'Mengirim...' : 'Kirim ke Peringkat Global'}
              </button>
            ) : (
              <button
                onClick={onGoogleLogin}
                className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <LogIn className="w-4 h-4 text-[#D93829]" /> Masuk Google untuk Kirim Skor
              </button>
            )}
          </div>

          {/* Action Footer */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={onRestart}
              className="min-h-[46px] rounded-xl bg-[#D93829] hover:bg-[#b92d20] text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Main Lagi
            </button>
            <button
              onClick={onBackToLobby}
              className="min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Ubah Pengaturan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { BookOpen, Cloud, LogIn, Play, RotateCcw, Trophy } from 'lucide-react';
import { AI_PERSONALITIES, CHARACTERS } from '../data/characters';
import {
  formatShortRp,
  getDefaultSetupPlayers,
  MatchSetupConfig,
  MatchSetupPlayer,
} from '../engine/gameEngine';
import { AIPersonality, DifficultyLevel, GameMode, ProfessionId } from '../types/game';

interface SetupLobbyModalProps {
  hasSavedGame: boolean;
  savedRound?: number;
  user: User | null;
  onResumeSaved: () => void;
  onStartMatch: (config: MatchSetupConfig) => void;
  onOpenTutorial: () => void;
  onOpenLeaderboard: () => void;
  onGoogleLogin: () => void;
  onSyncFromCloud: () => void;
  cloudLoading: boolean;
}

const MODES: { id: GameMode; label: string; desc: string }[] = [
  { id: 'ai', label: 'Solo vs AI', desc: '1 Pemain melawan 3 AI berstrategi unik (30 putaran)' },
  { id: 'local', label: 'Multiplayer Lokal', desc: '4 Pemain bergantian di 1 perangkat (Pass & Play)' },
  { id: 'quick', label: 'Quick Game', desc: 'Pertandingan cepat 15 putaran penuh ketegangan' },
  { id: 'endless', label: 'Endless Economy', desc: 'Tanpa batas putaran — bertahan dari inflasi selama mungkin' },
];

const DIFFICULTIES: { id: DifficultyLevel; label: string; desc: string }[] = [
  { id: 'santai', label: 'Santai', desc: 'Inflasi melandai, bunga ringan' },
  { id: 'realistis', label: 'Realistis', desc: 'Harga serba naik secara dinamis' },
  { id: 'krisis', label: 'Krisis Moneter', desc: 'Inflasi ganas, pajak tinggi, rawan krisis' },
];

export const SetupLobbyModal: React.FC<SetupLobbyModalProps> = ({
  hasSavedGame,
  savedRound,
  user,
  onResumeSaved,
  onStartMatch,
  onOpenTutorial,
  onOpenLeaderboard,
  onGoogleLogin,
  onSyncFromCloud,
  cloudLoading,
}) => {
  const [mode, setMode] = useState<GameMode>('ai');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('realistis');
  const [players, setPlayers] = useState<MatchSetupPlayer[]>(() => getDefaultSetupPlayers('ai'));
  const [editingIdx, setEditingIdx] = useState(0);

  const handleModeChange = (nextMode: GameMode) => {
    setMode(nextMode);
    setPlayers((prev) =>
      prev.map((p, idx) => ({
        ...p,
        isAI: nextMode === 'local' ? false : idx !== 0,
        name:
          idx === 0
            ? user?.displayName?.split(' ')[0] || p.name
            : nextMode === 'local'
            ? `Pemain ${idx + 1}`
            : CHARACTERS.find((c) => c.id === p.characterId)?.fictionalName || `AI ${idx}`,
      }))
    );
  };

  const updatePlayer = (idx: number, patch: Partial<MatchSetupPlayer>) => {
    setPlayers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const activePlayerConfig = players[editingIdx];
  const selectedChar = CHARACTERS.find((c) => c.id === activePlayerConfig.characterId) || CHARACTERS[0];

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 overflow-y-auto">
      <div className="w-full max-w-4xl my-auto rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-5 sm:px-7 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight">
              MONOPOLI RAKYAT: <span className="text-[#D93829]">NEGERI SERBA NAIK</span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              Board game 3D satire ekonomi Indonesia · Kelola uang, aset, utang, reputasi, dan kesejahteraan.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onOpenTutorial}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <BookOpen className="w-4 h-4" /> Tutorial
            </button>
            <button
              onClick={onOpenLeaderboard}
              className="min-h-[42px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <Trophy className="w-4 h-4 text-amber-500" /> Peringkat
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-7 overflow-y-auto space-y-5">
          {/* Resume & Cloud Account Strip */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              {user ? (
                <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">{user.displayName || 'Akun Google'}</span>
                  <span className="text-slate-500 dark:text-slate-400"> · Cloud Sync Aktif</span>
                </div>
              ) : (
                <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Mode Tamu Offline aktif (auto-save lokal). Masuk Google untuk simpan cloud & papan peringkat global.
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {hasSavedGame && (
                <button
                  onClick={onResumeSaved}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Lanjutkan (Putaran {savedRound || 1})
                </button>
              )}
              {user ? (
                <button
                  onClick={onSyncFromCloud}
                  disabled={cloudLoading}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Cloud className="w-3.5 h-3.5 text-[#15803D]" /> {cloudLoading ? 'Memuat...' : 'Muat dari Cloud'}
                </button>
              ) : (
                <button
                  onClick={onGoogleLogin}
                  className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center gap-1.5"
                >
                  <LogIn className="w-3.5 h-3.5 text-[#D93829]" /> Masuk Google
                </button>
              )}
            </div>
          </div>

          {/* Mode & Difficulty */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div>
              <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                Mode Permainan
              </h2>
              <div className="grid grid-cols-2 gap-2">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => handleModeChange(m.id)}
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      mode === m.id
                        ? 'border-[#D93829] bg-[#D93829]/8 dark:bg-[#D93829]/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {m.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {m.desc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-2">
                Tingkat Kesulitan Ekonomi
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTIES.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setDifficulty(d.id)}
                    className={`p-3 rounded-xl text-left border transition-colors ${
                      difficulty === d.id
                        ? 'border-[#D93829] bg-[#D93829]/8 dark:bg-[#D93829]/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="font-semibold text-xs sm:text-sm text-slate-900 dark:text-white">
                      {d.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {d.desc}
                    </div>
                  </button>
                ))}
              </div>

              {/* 4 Player Slot Tabs */}
              <h2 className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-4 mb-2">
                Konfigurasi 4 Pemain (Klik untuk Ubah Profesi & AI)
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {players.map((p, idx) => {
                  const c = CHARACTERS.find((ch) => ch.id === p.characterId) || CHARACTERS[0];
                  return (
                    <button
                      key={idx}
                      onClick={() => setEditingIdx(idx)}
                      className={`p-2 rounded-xl border text-left transition-colors ${
                        editingIdx === idx
                          ? 'border-[#D93829] bg-slate-100 dark:bg-slate-800'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {p.name}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {c.title} · {p.isAI ? `AI ${p.aiPersonality}` : 'Manusia'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Selected Player Editor & 8 Characters Selector */}
          <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                  Nama Pemain {editingIdx + 1}
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={activePlayerConfig.name}
                  onChange={(e) => updatePlayer(editingIdx, { name: e.target.value })}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151C28] text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#D93829]"
                />
              </div>

              {mode !== 'local' && editingIdx > 0 && (
                <div className="sm:w-52">
                  <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                    Strategi Kepribadian AI
                  </label>
                  <select
                    value={activePlayerConfig.aiPersonality}
                    onChange={(e) =>
                      updatePlayer(editingIdx, { aiPersonality: e.target.value as AIPersonality })
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#151C28] text-sm text-slate-900 dark:text-white"
                  >
                    {AI_PERSONALITIES.map((ai) => (
                      <option key={ai.id} value={ai.id}>
                        {ai.label} — {ai.desc.slice(0, 28)}...
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* 8 Fictional Characters Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CHARACTERS.map((char) => {
                const isSelected = activePlayerConfig.characterId === char.id;
                return (
                  <button
                    key={char.id}
                    onClick={() => updatePlayer(editingIdx, { characterId: char.id as ProfessionId })}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      isSelected
                        ? 'border-[#D93829] bg-white dark:bg-[#1C2536] shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-[#151C28]/60 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{char.title}</span>
                      <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: char.color }} />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{char.fictionalName}</div>
                    <div className="text-[10px] font-mono-num text-slate-600 dark:text-slate-300 mt-1">
                      Gaji {formatShortRp(char.baseSalary)} · Hidup {formatShortRp(char.baseLivingCost)}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Character Detail */}
            <div className="text-xs text-slate-600 dark:text-slate-300 pt-1">
              <span className="font-semibold text-slate-900 dark:text-white">
                {selectedChar.title} ({selectedChar.fictionalName})
              </span>{' '}
              — &ldquo;{selectedChar.tagline}&rdquo; ·{' '}
              <span className="text-[#15803D] dark:text-emerald-400 font-medium">
                {selectedChar.passiveName}: {selectedChar.passiveDesc}
              </span>
            </div>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="px-5 sm:px-7 py-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/30">
          <div className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 hidden sm:block">
            Seluruh tokoh, instansi, dan peristiwa dalam permainan ini 100% fiktif untuk hiburan satire sosial.
          </div>
          <button
            onClick={() => onStartMatch({ mode, difficulty, players })}
            className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl bg-[#D93829] hover:bg-[#b92d20] active:scale-[0.98] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-md transition-all"
          >
            <Play className="w-4 h-4 fill-current" /> Mulai Permainan
          </button>
        </div>
      </div>
    </div>
  );
};

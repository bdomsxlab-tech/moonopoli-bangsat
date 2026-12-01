import React, { useEffect, useState } from 'react';
import { Trophy, X } from 'lucide-react';
import { formatShortRp } from '../engine/gameEngine';
import { subscribeGlobalLeaderboard } from '../services/cloudService';
import { DifficultyLevel, GameMode, LeaderboardEntry } from '../types/game';

interface LeaderboardSheetProps {
  currentUserId?: string;
  onClose: () => void;
}

export const LeaderboardSheet: React.FC<LeaderboardSheetProps> = ({
  currentUserId,
  onClose,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [modeFilter, setModeFilter] = useState<'all' | GameMode>('all');
  const [diffFilter, setDiffFilter] = useState<'all' | DifficultyLevel>('all');

  useEffect(() => {
    setLoading(true);
    const unsubscribe = subscribeGlobalLeaderboard(
      (list) => {
        setEntries(list);
        setLoading(false);
        setErrorMsg(null);
      },
      (err) => {
        setErrorMsg(err.message);
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const filtered = entries.filter(
    (e) =>
      (modeFilter === 'all' || e.mode === modeFilter) &&
      (diffFilter === 'all' || e.difficulty === diffFilter)
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[86vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-500" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Papan Peringkat Global Real-Time
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pembaruan langsung lintas perangkat berdasarkan Skor Multi-Faktor.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-5 pt-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs">
            {(['all', 'ai', 'quick', 'endless', 'local'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setModeFilter(m)}
                className={`px-2.5 py-1.5 rounded-lg font-semibold transition-colors whitespace-nowrap ${
                  modeFilter === m
                    ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {m === 'all' ? 'Semua Mode' : m.toUpperCase()}
              </button>
            ))}
          </div>

          <select
            value={diffFilter}
            onChange={(e) => setDiffFilter(e.target.value as 'all' | DifficultyLevel)}
            className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <option value="all">Semua Kesulitan</option>
            <option value="santai">Santai</option>
            <option value="realistis">Realistis</option>
            <option value="krisis">Krisis Moneter</option>
          </select>
        </div>

        <div className="p-5 overflow-y-auto">
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Menyambungkan ke papan peringkat global...
            </div>
          ) : errorMsg ? (
            <div className="py-8 text-center text-xs text-red-600 dark:text-red-400">
              Papan peringkat offline sementara. Pastikan perangkat tersambung internet.
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              Belum ada skor tercatat untuk filter ini. Jadilah juara pertama yang mengirim skor!
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.map((item, idx) => {
                const isMe = currentUserId && item.uid === currentUserId;
                return (
                  <div
                    key={item.id}
                    className={`py-3 px-2.5 rounded-xl flex items-center justify-between gap-3 ${
                      isMe ? 'bg-[#D93829]/8 dark:bg-[#D93829]/15' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-mono-num font-bold text-sm ${
                          idx === 0
                            ? 'text-amber-500'
                            : idx === 1
                            ? 'text-slate-400'
                            : idx === 2
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                          {item.displayName} {isMe ? '(Anda)' : ''}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          {item.characterName} · {item.mode.toUpperCase()} · {item.difficulty} · {item.roundsSurvived} putaran
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono-num shrink-0">
                      <div className="text-sm font-extrabold text-[#D93829] dark:text-red-400">
                        {item.finalScore.toLocaleString('id-ID')} pts
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        Kas {formatShortRp(item.cash)} · Sejahtera {item.welfare}%
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

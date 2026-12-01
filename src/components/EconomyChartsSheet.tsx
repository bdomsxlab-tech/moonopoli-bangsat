import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, TrendingUp, X } from 'lucide-react';
import { formatRupiah, getEffectiveTaxRate } from '../engine/gameEngine';
import { getLocalAnalyticsSummary } from '../services/cloudService';
import { GameState } from '../types/game';

interface EconomyChartsSheetProps {
  gameState: GameState;
  onClose: () => void;
}

export const EconomyChartsSheet: React.FC<EconomyChartsSheetProps> = ({ gameState, onClose }) => {
  const [tab, setTab] = useState<'economy' | 'analytics'>('economy');
  const analytics = getLocalAnalyticsSummary();
  const history = gameState.economy.history;
  const effTax = getEffectiveTaxRate(gameState.economy);

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4">
      <div className="w-full sm:max-w-3xl rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Grafik Ekonomi & Analitik Pemain
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pantau fluktuasi inflasi, BBM, pangan, serta rekam jejak keputusan strategi Anda.
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Control */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            <button
              onClick={() => setTab('economy')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'economy'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" /> Fluktuasi Ekonomi
            </button>
            <button
              onClick={() => setTab('analytics')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'analytics'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Activity className="w-3.5 h-3.5" /> Analitik Perilaku
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {tab === 'economy' ? (
            <>
              {/* Macro Snapshot */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Inflasi</div>
                  <div className="text-lg font-bold text-[#DC2626] dark:text-red-400">
                    {gameState.economy.inflationRate}%
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Harga BBM</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatRupiah(gameState.economy.fuelPrice)}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Harga Pangan</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatRupiah(gameState.economy.foodPrice)}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Pajak Efektif</div>
                  <div className="text-lg font-bold text-amber-600 dark:text-amber-400">{effTax}%</div>
                </div>
              </div>

              {/* Chart 1: Inflasi & Rata-Rata Kesejahteraan */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-3">
                  Tren Inflasi (%) vs Kesejahteraan Warga (%) per Putaran
                </h3>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                      <XAxis dataKey="round" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="inflationRate"
                        name="Inflasi (%)"
                        stroke="#DC2626"
                        fill="#DC262622"
                        strokeWidth={2}
                      />
                      <Area
                        type="monotone"
                        dataKey="avgWelfare"
                        name="Kesejahteraan (%)"
                        stroke="#15803D"
                        fill="#15803D22"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Chart 2: Harga BBM & Pangan */}
              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-3">
                  Fluktuasi Harga BBM (Rp/L) & Harga Pangan (Rp)
                </h3>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={history}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#94a3b825" />
                      <XAxis dataKey="round" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="fuelPrice"
                        name="BBM (Rp)"
                        stroke="#EA580C"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                      <Line
                        type="monotone"
                        dataKey="foodPrice"
                        name="Pangan (Rp)"
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 3 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Active Economic Modifiers */}
              {gameState.economy.activeModifiers.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/40">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300 mb-1">
                    Kebijakan / Efek Ekonomi Aktif:
                  </div>
                  <ul className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    {gameState.economy.activeModifiers.map((m) => (
                      <li key={m.id}>
                        {m.name} — sisa {m.turnsRemaining} putaran
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            /* User Behavior Analytics Tab */
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono-num">
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Sesi</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {analytics.totalSessions}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Lempar Dadu</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {analytics.totalDiceRolls}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Jalur Resmi / Cepat</div>
                  <div className="text-lg font-bold text-slate-900 dark:text-white">
                    {analytics.totalJalurResmi} / {analytics.totalJalurCepat}
                  </div>
                </div>
                <div className="p-3 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Kena OTT / Pinjam</div>
                  <div className="text-lg font-bold text-[#DC2626] dark:text-red-400">
                    {analytics.totalOttCaught} / {analytics.totalLoansTaken}
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200 mb-2">
                  Riwayat Aktivitas & Perilaku Pemain (Tersinkronisasi Cloud bila Login)
                </h3>
                {analytics.recentEvents.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    Belum ada aktivitas tercatat. Mulai bermain untuk melihat analitik strategi Anda.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {analytics.recentEvents.map((ev, i) => (
                      <div key={i} className="py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 dark:text-slate-200 truncate">{ev.label}</span>
                        <span className="font-mono-num text-slate-400 shrink-0">{ev.time}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

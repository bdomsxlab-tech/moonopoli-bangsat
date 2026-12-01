import React, { useState } from 'react';
import { ArrowUpCircle, Landmark, ShieldAlert, Trash2, Users, X } from 'lucide-react';
import { getCharacterById } from '../data/characters';
import { BOARD_TILES } from '../data/tiles';
import {
  calculateCompositeScore,
  calculatePlayerAssetValue,
  formatRupiah,
  formatShortRp,
  getEffectiveTileRent,
} from '../engine/gameEngine';
import { GameState } from '../types/game';

interface BankPortfolioSheetProps {
  gameState: GameState;
  onClose: () => void;
  onTakeLoan: (amount: number) => void;
  onRepayLoan: (amount: number) => void;
  onUpgradeTile: (tileId: number) => void;
  onSellTile: (tileId: number) => void;
}

export const BankPortfolioSheet: React.FC<BankPortfolioSheetProps> = ({
  gameState,
  onClose,
  onTakeLoan,
  onRepayLoan,
  onUpgradeTile,
  onSellTile,
}) => {
  const [tab, setTab] = useState<'bank' | 'assets' | 'players'>('players');
  const activePlayer = gameState.players[gameState.activePlayerIndex];
  const isHumanTurn = activePlayer && !activePlayer.isAI && gameState.phase !== 'setup' && gameState.phase !== 'game_over';

  const ownedTiles = gameState.tilesOwnership.filter((o) => o.ownerId === activePlayer?.id);
  const estRate = Math.round(
    (gameState.difficulty === 'krisis' ? 16 : gameState.difficulty === 'santai' ? 8 : 12) +
      gameState.economy.inflationRate * 0.4
  );

  const rankedPlayers = [...gameState.players].sort(
    (a, b) =>
      calculateCompositeScore(b, gameState.tilesOwnership, gameState.economy) -
      calculateCompositeScore(a, gameState.tilesOwnership, gameState.economy)
  );

  return (
    <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/55 sm:p-4">
      <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[86vh] flex flex-col overflow-hidden">
        {/* Sheet Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Bank, Aset & Klasemen Pemain
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Giliran aktif: {activePlayer?.name} · Kas {formatRupiah(activePlayer?.cash || 0)}
            </p>
          </div>
          <button
            onClick={onClose}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-3">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
            <button
              onClick={() => setTab('players')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'players'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> 4 Pemain
            </button>
            <button
              onClick={() => setTab('bank')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'bank'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Landmark className="w-3.5 h-3.5" /> Bank & Utang
            </button>
            <button
              onClick={() => setTab('assets')}
              className={`min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                tab === 'assets'
                  ? 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" /> Aset ({ownedTiles.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-3">
          {tab === 'players' && (
            <div className="space-y-2.5">
              {rankedPlayers.map((pl, idx) => {
                const c = getCharacterById(pl.characterId);
                const assetVal = calculatePlayerAssetValue(pl.id, gameState.tilesOwnership, gameState.economy);
                const score = calculateCompositeScore(pl, gameState.tilesOwnership, gameState.economy);
                return (
                  <div
                    key={pl.id}
                    className={`p-3.5 rounded-2xl border ${
                      pl.id === activePlayer?.id
                        ? 'border-[#D93829] bg-[#D93829]/5 dark:bg-[#D93829]/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono-num text-xs font-bold text-slate-400">#{idx + 1}</span>
                        <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: pl.color }} />
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-slate-900 dark:text-white truncate">
                            {pl.name} {pl.isBankrupt ? '(BANGKRUT)' : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {c.title} · {pl.isAI ? `AI ${pl.aiPersonality}` : 'Pemain'}
                            {pl.subsidyEligible ? ' · Penerima Sistem Rakyat' : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num shrink-0">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">Skor {score}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          Hidup {formatShortRp(pl.livingCost)}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono-num">
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">Kas</div>
                        <div className="font-semibold text-slate-900 dark:text-white">{formatShortRp(pl.cash)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">Aset</div>
                        <div className="font-semibold text-slate-900 dark:text-white">{formatShortRp(assetVal)}</div>
                      </div>
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">Sejahtera</div>
                        <div className="font-semibold text-[#15803D] dark:text-emerald-400">{pl.welfare}%</div>
                      </div>
                      <div>
                        <div className="text-slate-500 dark:text-slate-400">Rep / Utang</div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {pl.reputation} / {formatShortRp(pl.debt)}
                        </div>
                      </div>
                    </div>

                    {pl.corruptionRisk > 0 && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>
                          Risiko Investigasi OTT: {pl.corruptionRisk}%
                          {pl.corruptStatus ? ' (Status Korup Aktif!)' : ''}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'bank' && activePlayer && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-600 dark:text-slate-300">Total Utang Bank Aktif</span>
                  <span className="font-mono-num font-bold text-[#DC2626] dark:text-red-400">
                    {formatRupiah(activePlayer.debt)}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                  <span>Estimasi Bunga per Siklus (Mengikuti Inflasi)</span>
                  <span>~{estRate}%</span>
                </div>
                <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                  <span>Plafon Pinjaman Maksimal</span>
                  <span>{formatRupiah(1500000)}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200 dark:border-slate-800">
                  Peringatan: Jika gagal membayar bunga utang saat melintasi Lapangan Kerja, bunga akan melonjak 1.35x, kesejahteraan turun, dan aset Anda akan disita paksa bila menunggak 3 kali.
                </p>
              </div>

              {!isHumanTurn ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-3">
                  Transaksi bank hanya dapat dilakukan pada giliran pemain manusia.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">Ambil Pinjaman</div>
                    <button
                      onClick={() => onTakeLoan(250000)}
                      disabled={activePlayer.debt + 250000 > 1500000}
                      className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-40 text-slate-950 font-bold text-xs sm:text-sm"
                    >
                      Pinjam Rp250.000
                    </button>
                    <button
                      onClick={() => onTakeLoan(500000)}
                      disabled={activePlayer.debt + 500000 > 1500000}
                      className="w-full min-h-[44px] rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white font-bold text-xs sm:text-sm"
                    >
                      Pinjam Rp500.000
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 dark:text-slate-200">Lunasi Utang</div>
                    <button
                      onClick={() => onRepayLoan(250000)}
                      disabled={activePlayer.debt <= 0 || activePlayer.cash < 10000}
                      className="w-full min-h-[44px] rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-40 text-white font-bold text-xs sm:text-sm"
                    >
                      Bayar Cicilan Rp250.000
                    </button>
                    <button
                      onClick={() => onRepayLoan(activePlayer.debt)}
                      disabled={activePlayer.debt <= 0 || activePlayer.cash < activePlayer.debt}
                      className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 disabled:opacity-40 font-bold text-xs sm:text-sm"
                    >
                      Lunasi Semua ({formatShortRp(activePlayer.debt)})
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'assets' && activePlayer && (
            <div className="space-y-2.5">
              {ownedTiles.length === 0 ? (
                <div className="text-center py-8 text-sm text-slate-500 dark:text-slate-400">
                  {activePlayer.name} belum memiliki aset properti. Beli petak untuk mendapatkan arus kas sewa!
                </div>
              ) : (
                ownedTiles.map((own) => {
                  const tile = BOARD_TILES[own.tileId];
                  const upCost = Math.round(tile.upgradeCost * gameState.economy.propertyMultiplier);
                  const rent = getEffectiveTileRent(tile, own.level, gameState.economy, activePlayer.characterId);
                  const sellVal = Math.round(
                    (tile.basePrice * gameState.economy.propertyMultiplier + own.level * tile.upgradeCost) * 0.75
                  );
                  return (
                    <div
                      key={own.tileId}
                      className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: tile.color }} />
                          <span className="font-bold text-sm text-slate-900 dark:text-white">{tile.name}</span>
                          <span className="text-xs font-mono-num text-amber-600 dark:text-amber-400">
                            Lv.{own.level}/3
                          </span>
                        </div>
                        <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 mt-1">
                          Sewa {formatRupiah(rent)} · Nilai Jual {formatRupiah(sellVal)}
                        </div>
                      </div>
                      {isHumanTurn && (
                        <div className="flex items-center gap-2 shrink-0">
                          {own.level < 3 && (
                            <button
                              onClick={() => onUpgradeTile(own.tileId)}
                              disabled={activePlayer.cash < upCost}
                              className="min-h-[40px] px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-40 text-white text-xs font-semibold"
                            >
                              Upgrade ({formatShortRp(upCost)})
                            </button>
                          )}
                          <button
                            onClick={() => onSellTile(own.tileId)}
                            className="min-h-[40px] px-3 rounded-xl border border-red-300 dark:border-red-900/60 text-[#DC2626] dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Jual
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

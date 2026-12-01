import React from 'react';
import { AlertTriangle, Building2, CheckCircle2, Scale, ShieldAlert, X } from 'lucide-react';
import { BOARD_TILES } from '../data/tiles';
import { formatRupiah, getEffectiveTilePrice, getEffectiveTileRent } from '../engine/gameEngine';
import { GameState } from '../types/game';

interface TileActionModalProps {
  gameState: GameState;
  inspectedTileId: number | null;
  onCloseInspect: () => void;
  onBuyTile: (useJalurCepat: boolean) => void;
  onUpgradeTile: (tileId: number) => void;
  onChooseJalurKhusus: (choice: 'resmi' | 'cepat') => void;
  onPayBail: () => void;
  onApplyEvent: () => void;
  onDismissAction: () => void;
}

export const TileActionModal: React.FC<TileActionModalProps> = ({
  gameState,
  inspectedTileId,
  onCloseInspect,
  onBuyTile,
  onUpgradeTile,
  onChooseJalurKhusus,
  onPayBail,
  onApplyEvent,
  onDismissAction,
}) => {
  const activePlayer = gameState.players[gameState.activePlayerIndex];

  // 1. EVENT CARD MODAL (44 Kartu Event & Gejolak 10 Giliran)
  if (gameState.phase === 'event_modal' && gameState.activeEvent) {
    const ev = gameState.activeEvent;
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div
            className={`px-5 py-4 ${
              ev.isMacroShock || ev.category === 'corruption'
                ? 'bg-[#D93829] text-white'
                : ev.category === 'subsidy'
                ? 'bg-[#15803D] text-white'
                : 'bg-slate-900 text-white'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold opacity-90">
              <AlertTriangle className="w-4 h-4" />
              <span>{ev.isMacroShock ? 'BERITA EKONOMI NASIONAL' : 'KARTU EVENT SATIRE'}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold mt-1 leading-tight">
              {ev.title}
            </h2>
            <p className="text-xs opacity-90 mt-0.5">{ev.subtitle}</p>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {ev.description}
            </p>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {ev.satireSpeaker} (Tokoh Fiktif)
              </div>
              <p className="text-xs italic text-slate-600 dark:text-slate-300 mt-1">
                &ldquo;{ev.satireQuote}&rdquo;
              </p>
            </div>

            <button
              onClick={onApplyEvent}
              className="w-full min-h-[46px] rounded-xl bg-[#D93829] hover:bg-[#b92d20] text-white font-bold text-sm transition-colors"
            >
              Terapkan Dampak Event
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. JALUR KHUSUS (SATIRE KORUPSI: JALUR RESMI VS JALUR CEPAT)
  if (
    gameState.phase === 'jalur_khusus' &&
    gameState.pendingAction &&
    activePlayer &&
    !activePlayer.isAI
  ) {
    const act = gameState.pendingAction;
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
          <div className="px-5 py-4 bg-slate-900 text-white">
            <div className="flex items-center gap-2 text-xs text-amber-400 font-semibold">
              <Scale className="w-4 h-4" />
              <span>JALUR KHUSUS · PILIHAN SATIRE</span>
            </div>
            <h2 className="font-display text-xl font-bold mt-1">{act.title}</h2>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {act.description}
            </p>

            <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Kas Anda: {formatRupiah(activePlayer.cash)}</span>
              <span>Risiko OTT Saat Ini: {activePlayer.corruptionRisk}%</span>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => onChooseJalurKhusus('resmi')}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold text-sm text-left flex items-center justify-between gap-2 transition-colors"
              >
                <span>{act.officialLabel || 'Gunakan Jalur Resmi (Aman)'}</span>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              </button>

              <button
                onClick={() => onChooseJalurKhusus('cepat')}
                className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm text-left flex items-center justify-between gap-2 transition-colors"
              >
                <span>{act.shortcutLabel || 'Gunakan Jalur Cepat (Berisiko OTT)'}</span>
                <ShieldAlert className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. TILE ACTION MODAL (BELI / UPGRADE / PEMERIKSAAN / INFO PETAK)
  if (
    gameState.phase === 'tile_action' &&
    gameState.pendingAction &&
    activePlayer &&
    !activePlayer.isAI
  ) {
    const act = gameState.pendingAction;
    const tile = BOARD_TILES[act.tileId];
    const canAffordFull = activePlayer.cash >= (act.amount || 0);
    const fastPrice = act.amount ? Math.round(act.amount * 0.75) : 0;
    const canAffordFast = activePlayer.cash >= fastPrice;

    return (
      <div className="fixed inset-x-0 bottom-36 sm:bottom-32 z-30 flex justify-center px-3 pointer-events-none">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden pointer-events-auto">
          <div className="h-2 w-full" style={{ backgroundColor: tile?.color || '#D93829' }} />
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {tile?.district} · Petak #{tile?.id}
                </div>
                <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {act.title}
                </h3>
              </div>
              {act.amount ? (
                <div className="font-mono-num text-sm font-bold text-[#D93829] dark:text-red-400">
                  {formatRupiah(act.amount)}
                </div>
              ) : null}
            </div>

            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {act.description}
            </p>

            {/* Buttons per action type */}
            {act.type === 'buy_or_skip' && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onBuyTile(false)}
                    disabled={!canAffordFull}
                    className="min-h-[44px] px-3 rounded-xl bg-[#D93829] hover:bg-[#b92d20] disabled:opacity-45 text-white font-semibold text-xs sm:text-sm transition-colors"
                  >
                    Beli Resmi
                  </button>
                  <button
                    onClick={onDismissAction}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    Lewati
                  </button>
                </div>
                {tile?.allowsShortcut && (
                  <button
                    onClick={() => onBuyTile(true)}
                    disabled={!canAffordFast}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 disabled:opacity-45 text-slate-950 font-bold text-xs sm:text-sm transition-colors"
                  >
                    Beli lewat Jalur Cepat ({formatRupiah(fastPrice)} · Risiko OTT +28%)
                  </button>
                )}
              </div>
            )}

            {act.type === 'upgrade' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => onUpgradeTile(act.tileId)}
                  disabled={!canAffordFull}
                  className="min-h-[44px] px-3 rounded-xl bg-[#15803D] hover:bg-[#166534] disabled:opacity-45 text-white font-semibold text-xs sm:text-sm"
                >
                  Upgrade Aset
                </button>
                <button
                  onClick={onDismissAction}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm"
                >
                  Nanti Saja
                </button>
              </div>
            )}

            {act.type === 'inspection' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={onPayBail}
                  disabled={!canAffordFull}
                  className="min-h-[44px] px-3 rounded-xl bg-[#D93829] hover:bg-[#b92d20] disabled:opacity-45 text-white font-semibold text-xs sm:text-sm"
                >
                  Bayar Jaminan
                </button>
                <button
                  onClick={onDismissAction}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm"
                >
                  Tunggu Giliran
                </button>
              </div>
            )}

            {(act.type === 'special_info' || act.type === 'pay_rent') && (
              <button
                onClick={onDismissAction}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold text-sm"
              >
                Lanjutkan
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. INSPECTED 3D TILE TOOLTIP (Saat pemain klik/tap salah satu dari 36 petak di papan 3D)
  if (inspectedTileId !== null) {
    const tile = BOARD_TILES[inspectedTileId];
    if (!tile) return null;
    const own = gameState.tilesOwnership.find((o) => o.tileId === tile.id);
    const owner = own?.ownerId ? gameState.players.find((p) => p.id === own.ownerId) : null;
    const curPrice = getEffectiveTilePrice(tile, gameState.economy);
    const curRent = getEffectiveTileRent(tile, own?.level || 0, gameState.economy, owner?.characterId);

    return (
      <div className="fixed top-20 right-3 sm:right-5 z-30 w-72 rounded-2xl bg-white dark:bg-[#151C28] border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
        <div className="px-4 py-2.5 text-white flex items-center justify-between" style={{ backgroundColor: tile.color }}>
          <div className="flex items-center gap-1.5 min-w-0">
            <Building2 className="w-4 h-4 shrink-0" />
            <span className="font-display font-bold text-sm truncate">{tile.name}</span>
          </div>
          <button
            onClick={onCloseInspect}
            className="p-1 rounded-lg hover:bg-black/20 transition-colors"
            aria-label="Tutup detail petak"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3.5 space-y-2 text-xs">
          <div className="text-slate-500 dark:text-slate-400">
            {tile.district} · Petak #{tile.id}
            {tile.allowsShortcut ? ' · Mendukung Jalur Khusus' : ''}
          </div>
          <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{tile.description}</p>
          {tile.basePrice > 0 && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1 font-mono-num">
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Harga Pasar</span>
                <span className="font-semibold text-slate-900 dark:text-white">{formatRupiah(curPrice)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Sewa Saat Ini</span>
                <span className="font-semibold text-slate-900 dark:text-white">{formatRupiah(curRent)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">Pemilik</span>
                <span className="font-semibold" style={{ color: owner ? owner.color : undefined }}>
                  {owner ? `${owner.name} (Lv.${own?.level})` : 'Belum Dimiliki'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};

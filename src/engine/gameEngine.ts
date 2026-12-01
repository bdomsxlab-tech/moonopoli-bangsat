import { CHARACTERS, getCharacterById } from '../data/characters';
import { EVENT_CARDS } from '../data/events';
import { BOARD_TILES } from '../data/tiles';
import {
  AIPersonality,
  DifficultyLevel,
  EconomyState,
  EventCard,
  GameLogEntry,
  GameMode,
  GameState,
  PlayerState,
  ProfessionId,
  TileData,
  TileOwnership,
  VisualPulseEvent,
} from '../types/game';

export const BASE_STARTING_CASH = 1500000;

export interface MatchSetupPlayer {
  name: string;
  isAI: boolean;
  aiPersonality: AIPersonality;
  characterId: ProfessionId;
}

export interface MatchSetupConfig {
  mode: GameMode;
  difficulty: DifficultyLevel;
  players: MatchSetupPlayer[];
}

export function formatRupiah(amount: number): string {
  const neg = amount < 0;
  const abs = Math.round(Math.abs(amount));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg ? '-Rp' : 'Rp'}${formatted}`;
}

export function formatShortRp(amount: number): string {
  const neg = amount < 0;
  const abs = Math.abs(amount);
  const prefix = neg ? '-Rp' : 'Rp';
  if (abs >= 1_000_000) return `${prefix}${(abs / 1_000_000).toFixed(2)}jt`;
  if (abs >= 1_000) return `${prefix}${Math.round(abs / 1_000)}rb`;
  return `${prefix}${Math.round(abs)}`;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function makeLog(round: number, text: string, tone: GameLogEntry['tone'] = 'neutral'): GameLogEntry {
  return {
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    round,
    text,
    tone,
  };
}

function pushLog(logs: GameLogEntry[], entry: GameLogEntry): GameLogEntry[] {
  return [entry, ...logs].slice(0, 60);
}

function getDifficultyParams(diff: DifficultyLevel) {
  switch (diff) {
    case 'santai':
      return { inflationStep: 0.45, shockChance: 0.25, interestBase: 0.08, livingMult: 0.85 };
    case 'krisis':
      return { inflationStep: 1.4, shockChance: 0.6, interestBase: 0.16, livingMult: 1.2 };
    case 'realistis':
    default:
      return { inflationStep: 0.85, shockChance: 0.4, interestBase: 0.12, livingMult: 1.0 };
  }
}

export function getEffectivePriceMultiplier(economy: EconomyState): number {
  const modMult = economy.activeModifiers.reduce((acc, m) => acc * m.priceMultiplier, 1);
  return (1 + economy.inflationRate / 100) * modMult;
}

export function getEffectiveTaxRate(economy: EconomyState): number {
  const delta = economy.activeModifiers.reduce((acc, m) => acc + m.taxDelta, 0);
  return clamp(economy.taxRate + delta, 2, 35);
}

export function getEffectiveTilePrice(
  tile: TileData,
  economy: EconomyState,
  characterId?: ProfessionId
): number {
  if (tile.basePrice <= 0) return 0;
  let price = tile.basePrice * economy.propertyMultiplier * (1 + economy.inflationRate / 160);
  if (characterId === 'pengusaha') price *= 0.9; // Diskon negosiator pengusaha
  return Math.round(price / 5000) * 5000;
}

export function getEffectiveTileRent(
  tile: TileData,
  level: number,
  economy: EconomyState,
  ownerCharacterId?: ProfessionId
): number {
  if (tile.baseRent <= 0) return 0;
  const levelMult = 1 + level * 0.65;
  let rent = tile.baseRent * levelMult * getEffectivePriceMultiplier(economy);
  if (ownerCharacterId === 'pedagang' && (tile.buildingType === 'warung' || tile.buildingType === 'pasar')) {
    rent *= 1.15;
  }
  return Math.round(rent / 1000) * 1000;
}

export function calculatePlayerAssetValue(
  playerId: string,
  tilesOwnership: TileOwnership[],
  economy: EconomyState
): number {
  let total = 0;
  for (const own of tilesOwnership) {
    if (own.ownerId !== playerId) continue;
    const tile = BOARD_TILES[own.tileId];
    if (!tile) continue;
    const baseVal = tile.basePrice * economy.propertyMultiplier + own.level * tile.upgradeCost;
    total += Math.round(baseVal);
  }
  return total;
}

export function calculateNetWorth(
  player: PlayerState,
  tilesOwnership: TileOwnership[],
  economy: EconomyState
): number {
  return player.cash + calculatePlayerAssetValue(player.id, tilesOwnership, economy) - player.debt;
}

/**
 * Skor Kemenangan Multi-Faktor:
 * Menggabungkan uang tunai, aset, kesejahteraan, reputasi, penalti utang, dan efisiensi biaya hidup.
 */
export function calculateCompositeScore(
  player: PlayerState,
  tilesOwnership: TileOwnership[],
  economy: EconomyState
): number {
  if (player.isBankrupt) return 0;
  const assetValue = calculatePlayerAssetValue(player.id, tilesOwnership, economy);
  const financialPart = (player.cash + assetValue - player.debt * 1.5) / 1000;
  const welfarePart = player.welfare * 14;
  const reputationPart = player.reputation * 9;
  const livingEfficiencyPenalty = Math.round(player.livingCost / 8000);
  return Math.max(0, Math.round(financialPart + welfarePart + reputationPart - livingEfficiencyPenalty));
}

function updateSubsidyEligibility(players: PlayerState[], tilesOwnership: TileOwnership[], economy: EconomyState): PlayerState[] {
  const active = players.filter((p) => !p.isBankrupt);
  if (active.length === 0) return players;
  let worstId = active[0].id;
  let worstMetric = Infinity;
  for (const p of active) {
    const metric = calculateNetWorth(p, tilesOwnership, economy) + p.welfare * 5000;
    if (metric < worstMetric) {
      worstMetric = metric;
      worstId = p.id;
    }
  }
  return players.map((p) => ({
    ...p,
    subsidyEligible: !p.isBankrupt && p.id === worstId,
  }));
}

export function createInitialGameState(config: MatchSetupConfig): GameState {
  const diffParams = getDifficultyParams(config.difficulty);
  const maxRounds = config.mode === 'quick' ? 15 : config.mode === 'endless' ? 0 : 30;

  const initialEconomy: EconomyState = {
    inflationRate: config.difficulty === 'krisis' ? 8.5 : config.difficulty === 'santai' ? 3.0 : 5.0,
    fuelPrice: 10000,
    foodPrice: 45000,
    transportCost: 25000,
    taxRate: config.difficulty === 'krisis' ? 13 : 10,
    propertyMultiplier: 1.0,
    salaryMultiplier: 1.0,
    subsidyPoolActive: true,
    activeModifiers: [],
    history: [
      {
        round: 1,
        inflationRate: config.difficulty === 'krisis' ? 8.5 : config.difficulty === 'santai' ? 3.0 : 5.0,
        fuelPrice: 10000,
        foodPrice: 45000,
        avgNetWorth: BASE_STARTING_CASH,
        avgWelfare: 72,
      },
    ],
  };

  const players: PlayerState[] = config.players.slice(0, 4).map((p, idx) => {
    const charDef = getCharacterById(p.characterId);
    return {
      id: `p${idx + 1}`,
      name: p.name.trim() || charDef.fictionalName,
      isAI: p.isAI,
      aiPersonality: p.aiPersonality,
      characterId: charDef.id,
      color: charDef.color,
      position: 0,
      cash: BASE_STARTING_CASH,
      debt: 0,
      debtTurnsOverdue: 0,
      welfare: charDef.startingWelfare,
      reputation: charDef.startingReputation,
      corruptionRisk: 0,
      corruptStatus: false,
      inspectionTurnsLeft: 0,
      salaryLostTurns: 0,
      livingCost: Math.round(charDef.baseLivingCost * diffParams.livingMult),
      isBankrupt: false,
      subsidyEligible: false,
      stats: {
        propertiesBought: 0,
        jalurCepatUsed: 0,
        jalurResmiUsed: 0,
        ottCaughtCount: 0,
        subsidiesReceived: 0,
        loansTaken: 0,
        assetsSeized: 0,
        eventsSurvived: 0,
      },
    };
  });

  const tilesOwnership: TileOwnership[] = BOARD_TILES.filter(
    (t) => t.category !== 'special'
  ).map((t) => ({
    tileId: t.id,
    ownerId: null,
    level: 0,
  }));

  return {
    version: 1,
    mode: config.mode,
    difficulty: config.difficulty,
    maxRounds,
    round: 1,
    turnCount: 0,
    activePlayerIndex: 0,
    phase: 'ready_roll',
    dice: [1, 1],
    players: updateSubsidyEligibility(players, tilesOwnership, initialEconomy),
    tilesOwnership,
    economy: initialEconomy,
    pendingAction: null,
    activeEvent: null,
    lastEventResult: null,
    logs: [
      makeLog(
        1,
        `Selamat datang di MONOPOLI RAKYAT: NEGERI SERBA NAIK! Modal awal tiap pemain ${formatRupiah(BASE_STARTING_CASH)}.`,
        'satire'
      ),
    ],
    winnerId: null,
    visualPulse: null,
    updatedAtMs: Date.now(),
  };
}

function makePulse(
  type: VisualPulseEvent['type'],
  label: string,
  tileId?: number,
  playerId?: string
): VisualPulseEvent {
  return {
    id: Date.now() + Math.floor(Math.random() * 1000),
    type,
    tileId,
    playerId,
    label,
  };
}

/**
 * Menangani keterlambatan utang & penyitaan aset otomatis jika kas negatif kritis.
 */
function evaluateDebtAndBankruptcy(
  player: PlayerState,
  tilesOwnership: TileOwnership[],
  economy: EconomyState,
  logs: GameLogEntry[],
  round: number
): { player: PlayerState; tilesOwnership: TileOwnership[]; logs: GameLogEntry[]; pulse?: VisualPulseEvent } {
  let p = { ...player, stats: { ...player.stats } };
  let ownership = [...tilesOwnership];
  let nextLogs = logs;
  let pulse: VisualPulseEvent | undefined;

  // Jika kas negatif atau utang menunggak >= 3 putaran, sita aset termurah sampai aman
  while ((p.cash < -200000 || (p.debt > 0 && p.debtTurnsOverdue >= 3)) && !p.isBankrupt) {
    const ownedIdx = ownership.findIndex((o) => o.ownerId === p.id);
    if (ownedIdx === -1) break;
    const tile = BOARD_TILES[ownership[ownedIdx].tileId];
    const saleVal = Math.round(
      (tile.basePrice * economy.propertyMultiplier + ownership[ownedIdx].level * tile.upgradeCost) * 0.7
    );
    ownership[ownedIdx] = { ...ownership[ownedIdx], ownerId: null, level: 0 };
    if (p.debt > 0) {
      const paidDebt = Math.min(p.debt, saleVal);
      p.debt -= paidDebt;
      p.cash += saleVal - paidDebt;
      p.debtTurnsOverdue = 0;
    } else {
      p.cash += saleVal;
    }
    p.welfare = clamp(p.welfare - 8, 0, 100);
    p.reputation = clamp(p.reputation - 5, 0, 100);
    p.stats.assetsSeized += 1;
    nextLogs = pushLog(
      nextLogs,
      makeLog(round, `Aset ${tile.name} milik ${p.name} disita bank (${formatRupiah(saleVal)}) untuk menutup gagal bayar!`, 'bad')
    );
  }

  // Kondisi bangkrut: tidak punya aset lagi & kas sangat negatif, atau kesejahteraan habis 0
  const hasAnyAssets = ownership.some((o) => o.ownerId === p.id);
  if ((!hasAnyAssets && p.cash < -350000) || p.welfare <= 0) {
    p.isBankrupt = true;
    p.welfare = 0;
    ownership = ownership.map((o) => (o.ownerId === p.id ? { ...o, ownerId: null, level: 0 } : o));
    nextLogs = pushLog(
      nextLogs,
      makeLog(round, `${p.name} dinyatakan BANGKRUT di Negeri Serba Naik!`, 'bad')
    );
    pulse = makePulse('bankrupt', `${p.name} BANGKRUT!`, p.position, p.id);
  }

  return { player: p, tilesOwnership: ownership, logs: nextLogs, pulse };
}

/**
 * Melempar dadu dan memindahkan pemain (termasuk gaji melintasi MULAI, biaya hidup, dan cek Pemeriksaan).
 */
export function executeDiceRoll(state: GameState): {
  nextState: GameState;
  dice: [number, number];
  steps: number;
  voiceText?: string;
} {
  const player = state.players[state.activePlayerIndex];
  if (!player || player.isBankrupt) {
    return { nextState: advanceToNextTurn(state), dice: [1, 1], steps: 0 };
  }

  const d1 = Math.floor(Math.random() * 6) + 1;
  const d2 = Math.floor(Math.random() * 6) + 1;
  const steps = d1 + d2;
  let logs = [...state.logs];
  let players = [...state.players];
  let ownership = [...state.tilesOwnership];
  let p = { ...player, stats: { ...player.stats } };
  let voiceText: string | undefined;

  // Cek apakah sedang ditahan di petak PEMERIKSAAN
  if (p.inspectionTurnsLeft > 0) {
    if (d1 === d2) {
      p.inspectionTurnsLeft = 0;
      logs = pushLog(
        logs,
        makeLog(state.round, `${p.name} melempar dadu kembar (${d1}+${d2}) dan bebas dari Pemeriksaan!`, 'good')
      );
    } else {
      p.inspectionTurnsLeft -= 1;
      p.welfare = clamp(p.welfare - 3, 0, 100);
      players[state.activePlayerIndex] = p;
      logs = pushLog(
        logs,
        makeLog(
          state.round,
          `${p.name} masih menjalani Pemeriksaan (sisa ${p.inspectionTurnsLeft} giliran).`,
          'warning'
        )
      );
      return {
        nextState: {
          ...state,
          dice: [d1, d2],
          players,
          logs,
          phase: 'tile_action',
          pendingAction: {
            tileId: 9,
            type: 'inspection',
            title: 'Masa Pemeriksaan Investigasi',
            description:
              p.inspectionTurnsLeft > 0
                ? `Anda masih menjalani audit selama ${p.inspectionTurnsLeft} giliran lagi. Anda bisa membayar tebusan resmi Rp120.000 atau menunggu giliran berikutnya.`
                : 'Audit selesai! Giliran depan Anda dapat melangkah kembali.',
            amount: 120000,
          },
          updatedAtMs: Date.now(),
        },
        dice: [d1, d2],
        steps: 0,
      };
    }
  }

  const prevPos = p.position;
  const nextPos = (prevPos + steps) % 36;
  const passedStart = prevPos + steps >= 36;
  const charDef = getCharacterById(p.characterId);
  const diffParams = getDifficultyParams(state.difficulty);

  // Bonus Ojek Online melintasi Terminal (8), Stasiun (15), atau SPBU (5)
  if (p.characterId === 'ojol') {
    for (let s = 1; s <= steps; s++) {
      const idx = (prevPos + s) % 36;
      if (idx === 5 || idx === 8 || idx === 15) {
        p.cash += 45000;
        logs = pushLog(logs, makeLog(state.round, `${p.name} (Ojek Online) dapat bonus narik Rp45.000!`, 'good'));
        break;
      }
    }
  }

  // Melintasi START (Lapangan Kerja / Gajian)
  if (passedStart) {
    let salary = Math.round(charDef.baseSalary * state.economy.salaryMultiplier);
    if (p.characterId === 'karyawan') salary = Math.round(salary * 1.15);

    if (p.salaryLostTurns > 0) {
      p.salaryLostTurns -= 1;
      salary = Math.round(salary * 0.25);
      logs = pushLog(logs, makeLog(state.round, `${p.name} terdampak PHK, hanya menerima pesangon kecil ${formatRupiah(salary)}.`, 'bad'));
    } else {
      logs = pushLog(logs, makeLog(state.round, `${p.name} melewati Lapangan Kerja dan menerima gaji ${formatRupiah(salary)}.`, 'good'));
    }

    // Biaya hidup dinamis dipotong saat siklus gaji
    const effMult = getEffectivePriceMultiplier(state.economy);
    const livingDiscount = 1 - charDef.inflationResistance;
    const cycleLiving = Math.round(p.livingCost * (1 + (effMult - 1) * livingDiscount));
    const transportShare =
      p.characterId === 'freelancer'
        ? Math.round(state.economy.transportCost * 0.5)
        : state.economy.transportCost;
    const totalCycleExpense = cycleLiving + transportShare;

    p.cash += salary - totalCycleExpense;
    logs = pushLog(
      logs,
      makeLog(state.round, `Biaya hidup & transport ${p.name} terpotong ${formatRupiah(totalCycleExpense)}.`, 'neutral')
    );

    // Pasif Guru +4 kesejahteraan tiap siklus
    if (p.characterId === 'guru') {
      p.welfare = clamp(p.welfare + 4, 0, 100);
    }

    // Bonus pemilik Sekolah (10) atau Rumah Sakit (13)
    const ownsSchoolOrHospital = ownership.some(
      (o) => o.ownerId === p.id && (o.tileId === 10 || o.tileId === 13)
    );
    if (ownsSchoolOrHospital) {
      p.welfare = clamp(p.welfare + 4, 0, 100);
    }

    // Bunga utang bank otomatis
    if (p.debt > 0) {
      const rateBase = diffParams.interestBase + state.economy.inflationRate / 250;
      const rate = p.characterId === 'karyawan' ? rateBase * 0.8 : rateBase;
      const interest = Math.round((p.debt * rate) / 1000) * 1000;
      if (p.cash >= interest) {
        p.cash -= interest;
        p.debtTurnsOverdue = Math.max(0, p.debtTurnsOverdue - 1);
        logs = pushLog(logs, makeLog(state.round, `${p.name} membayar bunga utang bank ${formatRupiah(interest)}.`, 'warning'));
      } else {
        p.debt += Math.round(interest * 1.35);
        p.debtTurnsOverdue += 1;
        p.welfare = clamp(p.welfare - 7, 0, 100);
        logs = pushLog(
          logs,
          makeLog(state.round, `${p.name} gagal bayar bunga bank! Utang membengkak & kesejahteraan turun.`, 'bad')
        );
        voiceText = 'Dompet menipis! Bunga utang bank meningkat.';
      }
    }

    // Sistem Rakyat: peluang bantuan otomatis bagi pemain berekonomi terburuk
    if (p.subsidyEligible && state.economy.subsidyPoolActive && Math.random() < 0.7) {
      const aid = 110000;
      p.cash += aid;
      p.welfare = clamp(p.welfare + 7, 0, 100);
      p.stats.subsidiesReceived += 1;
      logs = pushLog(
        logs,
        makeLog(state.round, `Sistem Rakyat: ${p.name} menerima bantuan subsidi pangan & transport ${formatRupiah(aid)}!`, 'good')
      );
      voiceText = 'Selamat! Anda mendapat subsidi!';
    }
  }

  p.position = nextPos;
  if (p.cash < 150000 && !voiceText) {
    voiceText = 'Dompet menipis!';
  }

  const debtCheck = evaluateDebtAndBankruptcy(p, ownership, state.economy, logs, state.round);
  p = debtCheck.player;
  ownership = debtCheck.tilesOwnership;
  logs = debtCheck.logs;

  players[state.activePlayerIndex] = p;
  players = updateSubsidyEligibility(players, ownership, state.economy);

  return {
    nextState: {
      ...state,
      dice: [d1, d2],
      players,
      tilesOwnership: ownership,
      logs,
      phase: p.isBankrupt ? 'tile_action' : 'moving',
      visualPulse: debtCheck.pulse ?? state.visualPulse,
      updatedAtMs: Date.now(),
    },
    dice: [d1, d2],
    steps,
    voiceText,
  };
}

/**
 * Dipanggil tepat setelah animasi lompatan bidak selesai di petak tujuan.
 */
export function resolveLandingTile(state: GameState): {
  nextState: GameState;
  voiceText?: string;
} {
  const player = state.players[state.activePlayerIndex];
  if (!player || player.isBankrupt) {
    return { nextState: advanceToNextTurn(state) };
  }

  const tile = BOARD_TILES[player.position];
  let players = [...state.players];
  let ownership = [...state.tilesOwnership];
  let economy = { ...state.economy, activeModifiers: [...state.economy.activeModifiers] };
  let logs = [...state.logs];
  let p = { ...player, stats: { ...player.stats } };
  let pulse: VisualPulseEvent | null = null;
  let voiceText: string | undefined;

  // --- PETAK KHUSUS ---
  if (tile.category === 'special') {
    switch (tile.specialType) {
      case 'START': {
        p.cash += 80000;
        p.welfare = clamp(p.welfare + 4, 0, 100);
        players[state.activePlayerIndex] = p;
        logs = pushLog(logs, makeLog(state.round, `${p.name} berhenti tepat di Lapangan Kerja! Bonus lembur Rp80.000.`, 'good'));
        return {
          nextState: {
            ...state,
            players,
            logs,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Bonus Lembur Lapangan Kerja',
              description: 'Berhenti tepat di petak Mulai memberi bonus insentif Rp80.000 dan Kesejahteraan +4.',
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'LIBUR': {
        p.welfare = clamp(p.welfare + 10, 0, 100);
        players[state.activePlayerIndex] = p;
        logs = pushLog(logs, makeLog(state.round, `${p.name} menikmati LIBUR NASIONAL! Kesejahteraan +10.`, 'good'));
        return {
          nextState: {
            ...state,
            players,
            logs,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Libur Nasional!',
              description: 'Waktunya rehat dari hiruk pikuk harga naik. Kesejahteraan pulih +10.',
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'BBM_NAIK': {
        economy.fuelPrice += 1500;
        economy.transportCost += 12000;
        economy.inflationRate = Number((economy.inflationRate + 1.5).toFixed(1));
        const fee = p.characterId === 'freelancer' ? 35000 : 70000;
        p.cash -= fee;
        p.welfare = clamp(p.welfare - 5, 0, 100);
        players[state.activePlayerIndex] = p;
        logs = pushLog(
          logs,
          makeLog(state.round, `BBM NAIK! Harga BBM menjadi ${formatRupiah(economy.fuelPrice)}/L. ${p.name} bayar ${formatRupiah(fee)}.`, 'bad')
        );
        pulse = makePulse('price_hike', 'BBM NAIK!', tile.id, p.id);
        voiceText = 'BBM naik! Biaya transportasi meningkat!';
        return {
          nextState: {
            ...state,
            players: updateSubsidyEligibility(players, ownership, economy),
            economy,
            logs,
            visualPulse: pulse,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'BBM NAIK TENGAH MALAM!',
              description: `Harga BBM naik menjadi ${formatRupiah(economy.fuelPrice)}/L, ongkos transport naik, dan Anda mengeluarkan ${formatRupiah(fee)} di SPBU.`,
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
          voiceText,
        };
      }

      case 'INFLASI': {
        economy.inflationRate = Number((economy.inflationRate + 2.5).toFixed(1));
        economy.foodPrice += 8000;
        economy.activeModifiers.push({
          id: `inf_${Date.now()}`,
          name: 'Gelombang Inflasi (+18%)',
          turnsRemaining: 2,
          priceMultiplier: 1.18,
          taxDelta: 0,
        });
        logs = pushLog(
          logs,
          makeLog(state.round, `PETAK INFLASI! Inflasi melonjak ke ${economy.inflationRate}% selama 2 putaran!`, 'bad')
        );
        pulse = makePulse('price_hike', 'INFLASI MENINGKAT!', tile.id, p.id);
        voiceText = 'Inflasi meningkat! Semua harga ikut naik!';
        return {
          nextState: {
            ...state,
            economy,
            logs,
            visualPulse: pulse,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Gelombang Inflasi!',
              description: `Inflasi nasional melonjak menjadi ${economy.inflationRate}% dan harga pangan naik ke ${formatRupiah(economy.foodPrice)}.`,
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
          voiceText,
        };
      }

      case 'DEMO_RAKYAT': {
        economy.activeModifiers.push({
          id: `demo_${Date.now()}`,
          name: 'Demo Rakyat (Pajak -5%)',
          turnsRemaining: 2,
          priceMultiplier: 1.0,
          taxDelta: -5,
        });
        players = players.map((pl) =>
          pl.isBankrupt
            ? pl
            : {
                ...pl,
                welfare: clamp(pl.welfare + (pl.characterId === 'buruh' ? 9 : 4), 0, 100),
              }
        );
        logs = pushLog(
          logs,
          makeLog(state.round, `DEMO RAKYAT! Pajak sementara turun 5% selama 2 putaran dan kesejahteraan warga naik.`, 'satire')
        );
        return {
          nextState: {
            ...state,
            players,
            economy,
            logs,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Demo Rakyat Berhasil!',
              description: 'Aspirasi rakyat didengar! Pajak sementara berkurang 5% selama 2 putaran dan kesejahteraan seluruh warga naik.',
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'BANSOS':
      case 'ZONA_SUBSIDI': {
        const isSubsidyAllowed = economy.subsidyPoolActive && !economy.activeModifiers.some((m) => m.subsidyBlocked);
        if (!isSubsidyAllowed) {
          logs = pushLog(logs, makeLog(state.round, `Dana Bansos sedang tertunda karena kebijakan anggaran!`, 'warning'));
          return {
            nextState: {
              ...state,
              logs,
              phase: 'tile_action',
              pendingAction: {
                tileId: tile.id,
                type: 'special_info',
                title: 'Antrean Bansos Tertunda',
                description: 'Bu Birokrat mengabarkan anggaran bantuan sedang dikaji ulang. Coba lagi di putaran depan.',
                resolved: true,
              },
              updatedAtMs: Date.now(),
            },
          };
        }
        // Tawarkan Jalur Khusus: Jalur Resmi (antre normal) vs Jalur Cepat (cair dobel tapi risiko korup)
        return {
          nextState: {
            ...state,
            phase: 'jalur_khusus',
            pendingAction: {
              tileId: tile.id,
              type: 'jalur_khusus',
              title: tile.specialType === 'BANSOS' ? 'Loket Pencairan BANSOS' : 'Loket Zona Subsidi',
              description: p.subsidyEligible
                ? 'Anda masuk prioritas Sistem Rakyat! Pilih jalur pencairan bantuan Anda.'
                : 'Antrean loket sangat panjang. Bu Birokrat menawarkan dua pilihan loket.',
              amount: p.subsidyEligible ? 140000 : 75000,
              officialLabel: `Jalur Resmi (+${formatShortRp(p.subsidyEligible ? 140000 : 75000)}, Reputasi +4)`,
              shortcutLabel: `Jalur Cepat (+${formatShortRp(220000)}, Risiko OTT +32%)`,
              shortcutSaving: 220000,
              shortcutRiskAdd: 32,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'ZONA_PAJAK': {
        const effTax = getEffectiveTaxRate(economy);
        const assetVal = calculatePlayerAssetValue(p.id, ownership, economy);
        const taxDue = Math.max(55000, Math.round(((p.cash * 0.08 + assetVal * 0.04) * (effTax / 10)) / 5000) * 5000);
        return {
          nextState: {
            ...state,
            phase: 'jalur_khusus',
            pendingAction: {
              tileId: tile.id,
              type: 'jalur_khusus',
              title: tile.name,
              description: `Tagihan pajak progresif (${effTax}%) sebesar ${formatRupiah(taxDue)}. Pilih Jalur Resmi atau negosiasi Jalur Cepat.`,
              amount: taxDue,
              officialLabel: `Jalur Resmi (Bayar ${formatShortRp(taxDue)}, Reputasi +4)`,
              shortcutLabel: `Jalur Cepat (Bayar ${formatShortRp(Math.round(taxDue * 0.35))}, Risiko OTT +35%)`,
              shortcutSaving: Math.round(taxDue * 0.65),
              shortcutRiskAdd: 35,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'PEMERIKSAAN':
      case 'PENGADILAN': {
        if (p.corruptStatus || p.corruptionRisk >= 45) {
          // Langsung kena investigasi / sidang!
          const fine = Math.round(220000 * (1 + economy.inflationRate / 100));
          p.cash -= fine;
          p.reputation = clamp(p.reputation - 20, 0, 100);
          p.welfare = clamp(p.welfare - 10, 0, 100);
          p.corruptStatus = false;
          p.corruptionRisk = Math.max(0, p.corruptionRisk - 50);
          p.inspectionTurnsLeft = 2;
          p.position = 9;
          p.stats.ottCaughtCount += 1;
          // Sita 1 aset jika punya
          const ownIdx = ownership.findIndex((o) => o.ownerId === p.id);
          let seizedMsg = '';
          if (ownIdx !== -1) {
            seizedMsg = ` Aset ${BOARD_TILES[ownership[ownIdx].tileId].name} turut disita negara!`;
            ownership[ownIdx] = { ...ownership[ownIdx], ownerId: null, level: 0 };
            p.stats.assetsSeized += 1;
          }
          const debtCheck = evaluateDebtAndBankruptcy(p, ownership, economy, logs, state.round);
          p = debtCheck.player;
          ownership = debtCheck.tilesOwnership;
          logs = pushLog(
            debtCheck.logs,
            makeLog(state.round, `INVESTIGASI! ${p.name} terbukti memakai Jalur Cepat! Denda ${formatRupiah(fine)}, reputasi -20.${seizedMsg}`, 'bad')
          );
          players[state.activePlayerIndex] = p;
          return {
            nextState: {
              ...state,
              players: updateSubsidyEligibility(players, ownership, economy),
              tilesOwnership: ownership,
              logs,
              visualPulse: makePulse('ott', 'TERTANGKAP INVESTIGASI!', 9, p.id),
              phase: 'tile_action',
              pendingAction: {
                tileId: 9,
                type: 'special_info',
                title: 'TERJARING PEMERIKSAAN!',
                description: `Catatan Jalur Cepat Anda terbongkar! Denda ${formatRupiah(fine)}, Reputasi -20, ditahan 2 giliran.${seizedMsg}`,
                resolved: true,
              },
              updatedAtMs: Date.now(),
            },
            voiceText: 'Operasi Tangkap Tangan! Anda masuk ruang pemeriksaan!',
          };
        }
        p.reputation = clamp(p.reputation + 5, 0, 100);
        players[state.activePlayerIndex] = p;
        logs = pushLog(logs, makeLog(state.round, `${p.name} lolos pemeriksaan dengan catatan bersih! Reputasi +5.`, 'good'));
        return {
          nextState: {
            ...state,
            players,
            logs,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Catatan Bersih!',
              description: 'Tidak ditemukan indikasi pungli atau Jalur Cepat. Anda bebas melenggang dan Reputasi +5.',
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'BANK': {
        return {
          nextState: {
            ...state,
            phase: 'tile_action',
            pendingAction: {
              tileId: tile.id,
              type: 'special_info',
              title: 'Bank Nasional',
              description: 'Gunakan tab Bank & Aset di dock bawah untuk mengambil pinjaman modal atau melunasi utang sebelum bunga naik.',
              resolved: true,
            },
            updatedAtMs: Date.now(),
          },
        };
      }

      case 'EVENT':
      default: {
        const card = drawRandomEventCard(false);
        return {
          nextState: {
            ...state,
            phase: 'event_modal',
            activeEvent: card,
            lastEventResult: null,
            visualPulse: makePulse('event', card.title, tile.id, p.id),
            updatedAtMs: Date.now(),
          },
          voiceText: card.voiceAnnouncement,
        };
      }
    }
  }

  // --- PETAK PROPERTI / UTILITAS / PUBLIK ---
  const ownRecord = ownership.find((o) => o.tileId === tile.id);
  const price = getEffectiveTilePrice(tile, economy, p.characterId);

  if (!ownRecord || ownRecord.ownerId === null) {
    // Belum dimiliki — tawarkan beli (dan jika allowsShortcut, beri opsi Jalur Cepat diskon 25%!)
    return {
      nextState: {
        ...state,
        phase: 'tile_action',
        pendingAction: {
          tileId: tile.id,
          type: 'buy_or_skip',
          title: `Beli ${tile.name}?`,
          description: tile.description,
          amount: price,
          shortcutSaving: tile.allowsShortcut ? Math.round(price * 0.25) : undefined,
          shortcutRiskAdd: tile.allowsShortcut ? 28 : undefined,
        },
        updatedAtMs: Date.now(),
      },
    };
  }

  if (ownRecord.ownerId === p.id) {
    // Milik sendiri — tawarkan upgrade jika level < 3
    if (ownRecord.level < 3) {
      const upCost = Math.round(tile.upgradeCost * economy.propertyMultiplier);
      return {
        nextState: {
          ...state,
          phase: 'tile_action',
          pendingAction: {
            tileId: tile.id,
            type: 'upgrade',
            title: `Tingkatkan ${tile.name} (Level ${ownRecord.level + 1})`,
            description: `Tingkatkan bangunan Anda untuk menaikkan tarif sewa sebesar +65% dan menambah nilai aset.`,
            amount: upCost,
          },
          updatedAtMs: Date.now(),
        },
      };
    }
    return {
      nextState: {
        ...state,
        phase: 'tile_action',
        pendingAction: {
          tileId: tile.id,
          type: 'special_info',
          title: `${tile.name} (Level Maksimal)`,
          description: 'Aset Anda sudah mencapai puncak kejayaan di distrik ini!',
          resolved: true,
        },
        updatedAtMs: Date.now(),
      },
    };
  }

  // Milik pemain lain — bayar sewa!
  const owner = players.find((pl) => pl.id === ownRecord.ownerId);
  if (!owner || owner.isBankrupt) {
    return {
      nextState: {
        ...state,
        phase: 'tile_action',
        pendingAction: {
          tileId: tile.id,
          type: 'special_info',
          title: tile.name,
          description: 'Properti ini sedang kosong tanpa pengelola.',
          resolved: true,
        },
        updatedAtMs: Date.now(),
      },
    };
  }

  const rent = getEffectiveTileRent(tile, ownRecord.level, economy, owner.characterId);
  p.cash -= rent;
  p.welfare = clamp(p.welfare - 2, 0, 100);
  const ownerIdx = players.findIndex((pl) => pl.id === owner.id);
  players[ownerIdx] = { ...owner, cash: owner.cash + rent };

  const debtCheck = evaluateDebtAndBankruptcy(p, ownership, economy, logs, state.round);
  p = debtCheck.player;
  ownership = debtCheck.tilesOwnership;
  logs = pushLog(
    debtCheck.logs,
    makeLog(state.round, `${p.name} membayar sewa ${formatRupiah(rent)} kepada ${owner.name} di ${tile.name}.`, 'warning')
  );
  players[state.activePlayerIndex] = p;

  return {
    nextState: {
      ...state,
      players: updateSubsidyEligibility(players, ownership, economy),
      tilesOwnership: ownership,
      logs,
      visualPulse: debtCheck.pulse ?? null,
      phase: 'tile_action',
      pendingAction: {
        tileId: tile.id,
        type: 'pay_rent',
        title: `Bayar Sewa di ${tile.name}`,
        description: `Properti ini milik ${owner.name} (Level ${ownRecord.level}). Sewa sebesar ${formatRupiah(rent)} telah dibayarkan.`,
        amount: rent,
        ownerId: owner.id,
        resolved: true,
      },
      updatedAtMs: Date.now(),
    },
    voiceText: p.cash < 120000 ? 'Dompet menipis!' : undefined,
  };
}

export function buyTileAction(state: GameState, useJalurCepat: boolean): {
  nextState: GameState;
  voiceText?: string;
  analyticsType?: 'property_buy' | 'jalur_cepat' | 'ott_caught';
} {
  const pending = state.pendingAction;
  if (!pending) return { nextState: state };
  const tile = BOARD_TILES[pending.tileId];
  const players = [...state.players];
  let ownership = [...state.tilesOwnership];
  let logs = [...state.logs];
  let p = { ...players[state.activePlayerIndex], stats: { ...players[state.activePlayerIndex].stats } };

  const fullPrice = pending.amount ?? getEffectiveTilePrice(tile, state.economy, p.characterId);
  const finalPrice = useJalurCepat && tile.allowsShortcut ? Math.round(fullPrice * 0.75) : fullPrice;

  if (p.cash < finalPrice) {
    return {
      nextState: {
        ...state,
        logs: pushLog(logs, makeLog(state.round, `Kas ${p.name} tidak cukup untuk membeli ${tile.name}.`, 'warning')),
      },
    };
  }

  p.cash -= finalPrice;
  p.stats.propertiesBought += 1;
  ownership = ownership.map((o) =>
    o.tileId === tile.id ? { ...o, ownerId: p.id, level: 1 } : o
  );

  let pulse = makePulse('buy', `Beli ${tile.shortName}`, tile.id, p.id);
  let voiceText: string | undefined;
  let analyticsType: 'property_buy' | 'jalur_cepat' | 'ott_caught' = 'property_buy';

  if (useJalurCepat && tile.allowsShortcut) {
    p.stats.jalurCepatUsed += 1;
    p.corruptStatus = true;
    p.corruptionRisk = clamp(p.corruptionRisk + 28, 0, 100);
    p.reputation = clamp(p.reputation - 8, 0, 100);
    analyticsType = 'jalur_cepat';
    logs = pushLog(
      logs,
      makeLog(state.round, `${p.name} membeli ${tile.name} lewat JALUR CEPAT (${formatRupiah(finalPrice)})! Risiko OTT kini ${p.corruptionRisk}%.`, 'satire')
    );

    // Risiko langsung tertangkap investigasi jika risiko tinggi
    if (Math.random() * 100 < p.corruptionRisk * 0.45) {
      const fine = 180000;
      p.cash -= fine;
      p.reputation = clamp(p.reputation - 18, 0, 100);
      p.welfare = clamp(p.welfare - 8, 0, 100);
      p.position = 9;
      p.inspectionTurnsLeft = 2;
      p.corruptStatus = false;
      p.corruptionRisk = Math.max(0, p.corruptionRisk - 40);
      p.stats.ottCaughtCount += 1;
      ownership = ownership.map((o) => (o.tileId === tile.id ? { ...o, ownerId: null, level: 0 } : o));
      logs = pushLog(
        logs,
        makeLog(state.round, `OTT! ${p.name} tertangkap saat transaksi Jalur Cepat! Aset disita, denda ${formatRupiah(fine)}, masuk Pemeriksaan!`, 'bad')
      );
      pulse = makePulse('ott', 'OTT JALUR CEPAT!', 9, p.id);
      voiceText = 'Operasi Tangkap Tangan! Jalur cepat Anda ketahuan!';
      analyticsType = 'ott_caught';
    }
  } else {
    p.stats.jalurResmiUsed += 1;
    p.reputation = clamp(p.reputation + 2, 0, 100);
    p.welfare = clamp(p.welfare + 2, 0, 100);
    logs = pushLog(
      logs,
      makeLog(state.round, `${p.name} resmi membeli ${tile.name} seharga ${formatRupiah(finalPrice)}.`, 'good')
    );
  }

  players[state.activePlayerIndex] = p;
  return {
    nextState: {
      ...state,
      players: updateSubsidyEligibility(players, ownership, state.economy),
      tilesOwnership: ownership,
      logs,
      pendingAction: null,
      visualPulse: pulse,
      updatedAtMs: Date.now(),
    },
    voiceText,
    analyticsType,
  };
}

export function resolveJalurKhususChoice(
  state: GameState,
  choice: 'resmi' | 'cepat'
): { nextState: GameState; voiceText?: string; analyticsType: 'jalur_resmi' | 'jalur_cepat' | 'ott_caught' } {
  const pending = state.pendingAction;
  if (!pending) return { nextState: state, analyticsType: 'jalur_resmi' };
  const tile = BOARD_TILES[pending.tileId];
  const players = [...state.players];
  let ownership = [...state.tilesOwnership];
  let logs = [...state.logs];
  let p = { ...players[state.activePlayerIndex], stats: { ...players[state.activePlayerIndex].stats } };
  let pulse: VisualPulseEvent | null = null;
  let voiceText: string | undefined;
  let analyticsType: 'jalur_resmi' | 'jalur_cepat' | 'ott_caught' = choice === 'resmi' ? 'jalur_resmi' : 'jalur_cepat';

  const isAidTile = tile.specialType === 'BANSOS' || tile.specialType === 'ZONA_SUBSIDI';

  if (choice === 'resmi') {
    p.stats.jalurResmiUsed += 1;
    p.reputation = clamp(p.reputation + 4, 0, 100);
    if (isAidTile) {
      const aid = pending.amount ?? 100000;
      p.cash += aid;
      p.welfare = clamp(p.welfare + 6, 0, 100);
      p.stats.subsidiesReceived += 1;
      logs = pushLog(logs, makeLog(state.round, `${p.name} antre Jalur Resmi dan menerima subsidi ${formatRupiah(aid)}.`, 'good'));
      pulse = makePulse('subsidy', `Subsidi +${formatShortRp(aid)}`, tile.id, p.id);
      voiceText = 'Selamat! Anda mendapat subsidi!';
    } else {
      const tax = pending.amount ?? 80000;
      p.cash -= tax;
      logs = pushLog(logs, makeLog(state.round, `${p.name} membayar pajak resmi ${formatRupiah(tax)}. Reputasi +4.`, 'neutral'));
    }
  } else {
    p.stats.jalurCepatUsed += 1;
    p.corruptStatus = true;
    const riskAdd = pending.shortcutRiskAdd ?? 32;
    p.corruptionRisk = clamp(p.corruptionRisk + riskAdd, 0, 100);
    p.reputation = clamp(p.reputation - 10, 0, 100);

    if (isAidTile) {
      const fastAid = pending.shortcutSaving ?? 220000;
      p.cash += fastAid;
      logs = pushLog(logs, makeLog(state.round, `${p.name} memakai JALUR CEPAT di loket bantuan (+${formatRupiah(fastAid)}). Risiko OTT: ${p.corruptionRisk}%!`, 'satire'));
    } else {
      const reducedTax = Math.round((pending.amount ?? 80000) * 0.35);
      p.cash -= reducedTax;
      logs = pushLog(logs, makeLog(state.round, `${p.name} nego JALUR CEPAT pajak (bayar ${formatRupiah(reducedTax)}). Risiko OTT: ${p.corruptionRisk}%!`, 'satire'));
    }

    // Cek langsung apakah kena OTT!
    if (Math.random() * 100 < p.corruptionRisk * 0.55) {
      const fine = 240000;
      p.cash -= fine;
      p.reputation = clamp(p.reputation - 20, 0, 100);
      p.welfare = clamp(p.welfare - 10, 0, 100);
      p.position = 9;
      p.inspectionTurnsLeft = 2;
      p.corruptStatus = false;
      p.corruptionRisk = Math.max(0, p.corruptionRisk - 45);
      p.stats.ottCaughtCount += 1;
      analyticsType = 'ott_caught';

      const ownIdx = ownership.findIndex((o) => o.ownerId === p.id);
      if (ownIdx !== -1) {
        const seizedTile = BOARD_TILES[ownership[ownIdx].tileId];
        ownership[ownIdx] = { ...ownership[ownIdx], ownerId: null, level: 0 };
        p.stats.assetsSeized += 1;
        logs = pushLog(logs, makeLog(state.round, `OTT! ${p.name} tertangkap basah! Denda ${formatRupiah(fine)}, aset ${seizedTile.name} disita, masuk Pemeriksaan!`, 'bad'));
      } else {
        logs = pushLog(logs, makeLog(state.round, `OTT! ${p.name} tertangkap basah! Denda ${formatRupiah(fine)} dan masuk ruang Pemeriksaan!`, 'bad'));
      }
      pulse = makePulse('ott', 'OPERASI TANGKAP TANGAN!', 9, p.id);
      voiceText = 'Operasi Tangkap Tangan! Anda masuk pemeriksaan!';
    }
  }

  const debtCheck = evaluateDebtAndBankruptcy(p, ownership, state.economy, logs, state.round);
  p = debtCheck.player;
  ownership = debtCheck.tilesOwnership;
  logs = debtCheck.logs;
  players[state.activePlayerIndex] = p;

  return {
    nextState: {
      ...state,
      players: updateSubsidyEligibility(players, ownership, state.economy),
      tilesOwnership: ownership,
      logs,
      phase: 'tile_action',
      pendingAction: null,
      visualPulse: debtCheck.pulse ?? pulse,
      updatedAtMs: Date.now(),
    },
    voiceText,
    analyticsType,
  };
}

export function payInspectionBail(state: GameState): GameState {
  const players = [...state.players];
  const p = { ...players[state.activePlayerIndex] };
  const bail = 120000;
  if (p.cash < bail) return state;
  p.cash -= bail;
  p.inspectionTurnsLeft = 0;
  players[state.activePlayerIndex] = p;
  return {
    ...state,
    players,
    pendingAction: null,
    logs: pushLog(state.logs, makeLog(state.round, `${p.name} membayar jaminan resmi ${formatRupiah(bail)} dan bebas dari Pemeriksaan.`, 'neutral')),
    updatedAtMs: Date.now(),
  };
}

export function upgradeTileAction(state: GameState, tileId: number): GameState {
  const ownIdx = state.tilesOwnership.findIndex((o) => o.tileId === tileId);
  if (ownIdx === -1) return state;
  const own = state.tilesOwnership[ownIdx];
  const players = [...state.players];
  const p = { ...players[state.activePlayerIndex] };
  if (own.ownerId !== p.id || own.level >= 3) return state;

  const tile = BOARD_TILES[tileId];
  const cost = Math.round(tile.upgradeCost * state.economy.propertyMultiplier);
  if (p.cash < cost) return state;

  p.cash -= cost;
  p.welfare = clamp(p.welfare + 2, 0, 100);
  players[state.activePlayerIndex] = p;

  const ownership = [...state.tilesOwnership];
  ownership[ownIdx] = { ...own, level: own.level + 1 };

  return {
    ...state,
    players: updateSubsidyEligibility(players, ownership, state.economy),
    tilesOwnership: ownership,
    pendingAction: state.pendingAction?.tileId === tileId ? null : state.pendingAction,
    visualPulse: makePulse('upgrade', `Upgrade Lv.${own.level + 1}`, tileId, p.id),
    logs: pushLog(state.logs, makeLog(state.round, `${p.name} menaikkan ${tile.name} ke Level ${own.level + 1} (${formatRupiah(cost)}).`, 'good')),
    updatedAtMs: Date.now(),
  };
}

export function sellTileAction(state: GameState, tileId: number): GameState {
  const ownIdx = state.tilesOwnership.findIndex((o) => o.tileId === tileId);
  if (ownIdx === -1) return state;
  const own = state.tilesOwnership[ownIdx];
  const players = [...state.players];
  const p = { ...players[state.activePlayerIndex] };
  if (own.ownerId !== p.id) return state;

  const tile = BOARD_TILES[tileId];
  const refund = Math.round(
    (tile.basePrice * state.economy.propertyMultiplier + own.level * tile.upgradeCost) * 0.75
  );
  p.cash += refund;
  players[state.activePlayerIndex] = p;

  const ownership = [...state.tilesOwnership];
  ownership[ownIdx] = { ...own, ownerId: null, level: 0 };

  return {
    ...state,
    players: updateSubsidyEligibility(players, ownership, state.economy),
    tilesOwnership: ownership,
    logs: pushLog(state.logs, makeLog(state.round, `${p.name} menjual ${tile.name} seharga ${formatRupiah(refund)}.`, 'warning')),
    updatedAtMs: Date.now(),
  };
}

export function takeBankLoanAction(state: GameState, amount: number): GameState {
  const players = [...state.players];
  const p = { ...players[state.activePlayerIndex], stats: { ...players[state.activePlayerIndex].stats } };
  const maxLoan = 1500000;
  if (p.debt + amount > maxLoan || amount <= 0) return state;

  p.cash += amount;
  p.debt += amount;
  p.welfare = clamp(p.welfare - 2, 0, 100);
  p.stats.loansTaken += 1;
  players[state.activePlayerIndex] = p;

  return {
    ...state,
    players: updateSubsidyEligibility(players, state.tilesOwnership, state.economy),
    logs: pushLog(state.logs, makeLog(state.round, `${p.name} mengambil pinjaman Bank ${formatRupiah(amount)}. Total utang: ${formatRupiah(p.debt)}.`, 'warning')),
    updatedAtMs: Date.now(),
  };
}

export function repayBankLoanAction(state: GameState, amount: number): GameState {
  const players = [...state.players];
  const p = { ...players[state.activePlayerIndex] };
  const pay = Math.min(amount, p.debt, p.cash);
  if (pay <= 0) return state;

  p.cash -= pay;
  p.debt -= pay;
  if (p.debt === 0) {
    p.debtTurnsOverdue = 0;
    p.welfare = clamp(p.welfare + 5, 0, 100);
    p.reputation = clamp(p.reputation + 4, 0, 100);
  }
  players[state.activePlayerIndex] = p;

  return {
    ...state,
    players: updateSubsidyEligibility(players, state.tilesOwnership, state.economy),
    logs: pushLog(state.logs, makeLog(state.round, `${p.name} melunasi utang bank sebesar ${formatRupiah(pay)}.`, 'good')),
    updatedAtMs: Date.now(),
  };
}

export function drawRandomEventCard(macroOnly: boolean): EventCard {
  const pool = macroOnly ? EVENT_CARDS.filter((c) => c.isMacroShock) : EVENT_CARDS;
  return pool[Math.floor(Math.random() * pool.length)] || EVENT_CARDS[0];
}

/**
 * Menerapkan efek salah satu dari 44 Kartu Event Satire ke GameState.
 */
export function applyActiveEventCard(state: GameState): GameState {
  const card = state.activeEvent;
  if (!card) return state;

  let players = state.players.map((pl) => ({ ...pl, stats: { ...pl.stats } }));
  let ownership = [...state.tilesOwnership];
  let economy: EconomyState = {
    ...state.economy,
    activeModifiers: [...state.economy.activeModifiers],
  };
  let logs = [...state.logs];
  const activeIdx = state.activePlayerIndex;
  let resultSummary = card.description;
  let pulse: VisualPulseEvent | null = makePulse('event', card.title);

  const activePlayers = () => players.filter((pl) => !pl.isBankrupt);
  const poorestPlayer = () =>
    [...activePlayers()].sort((a, b) => a.cash - b.cash)[0];
  const richestPlayer = () =>
    [...activePlayers()].sort(
      (a, b) => calculateNetWorth(b, ownership, economy) - calculateNetWorth(a, ownership, economy)
    )[0];

  switch (card.effectKey) {
    case 'BBM_NAIK_LAGI':
      economy.fuelPrice += 1500;
      economy.transportCost += 15000;
      economy.inflationRate = Number((economy.inflationRate + 1.4).toFixed(1));
      players = players.map((pl) =>
        pl.isBankrupt ? pl : { ...pl, cash: pl.cash - (pl.characterId === 'freelancer' ? 25000 : 50000), welfare: clamp(pl.welfare - 4, 0, 100) }
      );
      pulse = makePulse('price_hike', 'BBM NAIK LAGI!');
      break;

    case 'INFLASI_2_TURNS':
      economy.inflationRate = Number((economy.inflationRate + 2.4).toFixed(1));
      economy.activeModifiers.push({
        id: `ev_inf_${Date.now()}`,
        name: 'Inflasi 2 Putaran (+20%)',
        turnsRemaining: 2,
        priceMultiplier: 1.2,
        taxDelta: 0,
      });
      pulse = makePulse('price_hike', 'INFLASI +20%!');
      break;

    case 'HARGA_BERAS_MELONJAK':
      economy.foodPrice += 14000;
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const cost = pl.characterId === 'petani' ? Math.round(economy.foodPrice * 0.4) : economy.foodPrice;
        return { ...pl, cash: pl.cash - cost, welfare: clamp(pl.welfare - 4, 0, 100) };
      });
      pulse = makePulse('price_hike', 'BERAS MELONJAK!');
      break;

    case 'PROYEK_MANGKRAK':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const projectCount = ownership.filter(
          (o) => o.ownerId === pl.id && BOARD_TILES[o.tileId]?.isProjectAsset
        ).length;
        if (projectCount > 0) {
          return { ...pl, cash: pl.cash - projectCount * 95000, reputation: clamp(pl.reputation - 5, 0, 100) };
        }
        return pl;
      });
      break;

    case 'OPERASI_TANGKAP_TANGAN':
      players = players.map((pl) => {
        if (pl.isBankrupt || (!pl.corruptStatus && pl.corruptionRisk < 35)) return pl;
        pl.stats.ottCaughtCount += 1;
        return {
          ...pl,
          cash: pl.cash - 220000,
          reputation: clamp(pl.reputation - 22, 0, 100),
          welfare: clamp(pl.welfare - 10, 0, 100),
          corruptStatus: false,
          corruptionRisk: 0,
          position: 9,
          inspectionTurnsLeft: 2,
        };
      });
      pulse = makePulse('ott', 'OTT MASSAL!');
      break;

    case 'SUBSIDI_CAIR': {
      const poor = poorestPlayer();
      if (poor) {
        players = players.map((pl) => {
          if (pl.id !== poor.id) return pl;
          pl.stats.subsidiesReceived += 1;
          return { ...pl, cash: pl.cash + 180000, welfare: clamp(pl.welfare + 9, 0, 100) };
        });
        resultSummary = `${poor.name} menerima Subsidi Cair Rp180.000 dan Kesejahteraan +9!`;
        pulse = makePulse('subsidy', `SUBSIDI -> ${poor.name}`, poor.position, poor.id);
      }
      break;
    }

    case 'PHK_MASSAL':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        if (pl.characterId === 'karyawan' || pl.characterId === 'buruh') {
          return { ...pl, salaryLostTurns: pl.salaryLostTurns + 1, welfare: clamp(pl.welfare - 10, 0, 100) };
        }
        return pl;
      });
      break;

    case 'DEMO_RAKYAT':
      economy.activeModifiers.push({
        id: `ev_demo_${Date.now()}`,
        name: 'Demo Rakyat (Pajak -5%)',
        turnsRemaining: 2,
        priceMultiplier: 1.0,
        taxDelta: -5,
      });
      players = players.map((pl) =>
        pl.isBankrupt ? pl : { ...pl, welfare: clamp(pl.welfare + (pl.characterId === 'buruh' ? 8 : 4), 0, 100) }
      );
      break;

    case 'PAJAK_NAIK':
      economy.taxRate = clamp(economy.taxRate + 3, 5, 30);
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 75000 }));
      pulse = makePulse('price_hike', 'PAJAK NAIK!');
      break;

    case 'GAJI_NAIK_HARGA_NAIK':
      economy.salaryMultiplier = Number((economy.salaryMultiplier * 1.15).toFixed(2));
      economy.foodPrice = Math.round(economy.foodPrice * 1.18);
      economy.fuelPrice = Math.round(economy.fuelPrice * 1.12);
      economy.inflationRate = Number((economy.inflationRate + 2.2).toFixed(1));
      players = players.map((pl) =>
        pl.isBankrupt ? pl : { ...pl, livingCost: Math.round(pl.livingCost * 1.16) }
      );
      pulse = makePulse('price_hike', 'GAJI NAIK, HARGA IKUT NAIK!');
      break;

    case 'BAYAR_SEMUA_55K':
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 55000 }));
      break;

    case 'PUNGLI_PARKIR':
      players[activeIdx].cash -= 35000;
      players[activeIdx].welfare = clamp(players[activeIdx].welfare - 3, 0, 100);
      break;

    case 'CABAI_PEDAS':
      economy.foodPrice += 10000;
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        if (pl.characterId === 'pedagang' || pl.characterId === 'petani') {
          return { ...pl, cash: pl.cash + 70000 };
        }
        return { ...pl, cash: pl.cash - 45000 };
      });
      break;

    case 'BANSOS_NYASAR': {
      economy.activeModifiers.push({
        id: `ev_blocksub_${Date.now()}`,
        name: 'Bansos Tersendat',
        turnsRemaining: 1,
        priceMultiplier: 1.0,
        taxDelta: 0,
        subsidyBlocked: true,
      });
      const rich = richestPlayer();
      if (rich) {
        players = players.map((pl) =>
          pl.id === rich.id ? { ...pl, cash: pl.cash + 60000, reputation: clamp(pl.reputation - 8, 0, 100) } : pl
        );
      }
      break;
    }

    case 'BIAYA_KESEHATAN': {
      const target = players[activeIdx];
      if (!target.subsidyEligible) {
        target.cash -= 75000;
        target.welfare = clamp(target.welfare - 4, 0, 100);
      } else {
        target.welfare = clamp(target.welfare + 4, 0, 100);
        resultSummary = `${target.name} ditanggung Bantuan Kesehatan Rakyat! Gratis biaya perawatan.`;
      }
      break;
    }

    case 'BIAYA_PENDIDIKAN':
      players = players.map((pl) =>
        pl.isBankrupt
          ? pl
          : pl.characterId === 'guru'
          ? { ...pl, cash: pl.cash + 90000 }
          : { ...pl, cash: pl.cash - 65000 }
      );
      break;

    case 'BANJIR_TAHUNAN':
      economy.transportCost += 10000;
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const cnt = ownership.filter((o) => o.ownerId === pl.id).length;
        return { ...pl, cash: pl.cash - cnt * 20000, welfare: clamp(pl.welfare - 4, 0, 100) };
      });
      break;

    case 'DISKON_TRANSPORT': {
      economy.transportCost = Math.max(12000, economy.transportCost - 12000);
      const poor = poorestPlayer();
      if (poor) {
        players = players.map((pl) => (pl.id === poor.id ? { ...pl, welfare: clamp(pl.welfare + 8, 0, 100) } : pl));
      }
      break;
    }

    case 'BUNGA_UTANG_NAIK':
      players = players.map((pl) =>
        pl.isBankrupt || pl.debt <= 0 ? pl : { ...pl, cash: pl.cash - 60000, welfare: clamp(pl.welfare - 4, 0, 100) }
      );
      break;

    case 'VIRAL_MEDSOS':
      players[activeIdx].cash += 95000;
      players[activeIdx].reputation = clamp(players[activeIdx].reputation + 8, 0, 100);
      break;

    case 'AUDIT_MENDADAK':
      players = players.map((pl) =>
        pl.isBankrupt || pl.corruptionRisk < 40
          ? pl
          : { ...pl, cash: pl.cash - 140000, reputation: clamp(pl.reputation - 10, 0, 100) }
      );
      break;

    case 'OPERASI_PASAR_MURAH': {
      economy.foodPrice = Math.max(28000, economy.foodPrice - 8000);
      const sorted = [...activePlayers()].sort((a, b) => a.cash - b.cash).slice(0, 2);
      const ids = new Set(sorted.map((s) => s.id));
      players = players.map((pl) =>
        ids.has(pl.id) ? { ...pl, cash: pl.cash + 80000, welfare: clamp(pl.welfare + 6, 0, 100) } : pl
      );
      pulse = makePulse('subsidy', 'PASAR MURAH!');
      break;
    }

    case 'PANEN_RAYA':
      economy.inflationRate = Math.max(1.5, Number((economy.inflationRate - 1.5).toFixed(1)));
      economy.foodPrice = Math.max(25000, economy.foodPrice - 10000);
      players = players.map((pl) =>
        pl.isBankrupt || pl.characterId !== 'petani' ? pl : { ...pl, cash: pl.cash + 130000, welfare: clamp(pl.welfare + 6, 0, 100) }
      );
      break;

    case 'IMPOR_DADAKAN':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        if (pl.characterId === 'petani' || pl.characterId === 'pedagang') return { ...pl, cash: pl.cash - 70000 };
        if (pl.characterId === 'pengusaha') return { ...pl, cash: pl.cash + 110000 };
        return pl;
      });
      break;

    case 'BONUS_THR':
      players = players.map((pl) =>
        pl.isBankrupt ? pl : { ...pl, cash: pl.cash + 120000, welfare: clamp(pl.welfare + 5, 0, 100) }
      );
      break;

    case 'BUBBLE_PROPERTI':
      economy.propertyMultiplier = Number((economy.propertyMultiplier * 1.15).toFixed(2));
      pulse = makePulse('price_hike', 'HARGA TANAH +15%!');
      break;

    case 'HUJAN_DERAS':
      players = players.map((pl) =>
        pl.isBankrupt
          ? pl
          : pl.characterId === 'ojol'
          ? { ...pl, cash: pl.cash + 120000 }
          : { ...pl, cash: pl.cash - 40000 }
      );
      break;

    case 'KLIEN_GHOSTING': {
      const freelancer = players.find((pl) => !pl.isBankrupt && pl.characterId === 'freelancer') || players[activeIdx];
      players = players.map((pl) =>
        pl.id === freelancer.id ? { ...pl, cash: pl.cash - 65000, welfare: clamp(pl.welfare - 4, 0, 100) } : pl
      );
      break;
    }

    case 'PAJAK_DIGITAL':
      players[activeIdx].cash -= 60000;
      break;

    case 'GOTONG_ROYONG': {
      const topRep = [...activePlayers()].sort((a, b) => b.reputation - a.reputation)[0];
      if (topRep) {
        players = players.map((pl) =>
          pl.id === topRep.id ? { ...pl, cash: pl.cash + 130000, welfare: clamp(pl.welfare + 8, 0, 100) } : pl
        );
        resultSummary = `${topRep.name} (Reputasi tertinggi) menerima dukungan gotong royong Rp130.000!`;
      }
      break;
    }

    case 'CHAT_BOCOR':
      players = players.map((pl) =>
        pl.isBankrupt || !pl.corruptStatus
          ? pl
          : { ...pl, cash: pl.cash - 110000, reputation: clamp(pl.reputation - 15, 0, 100) }
      );
      break;

    case 'KURS_GEJOLAK':
      economy.inflationRate = Number((economy.inflationRate + 2.0).toFixed(1));
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 50000 }));
      pulse = makePulse('price_hike', 'KURS BERGEJOLAK!');
      break;

    case 'BANTUAN_KESEHATAN': {
      const poor = poorestPlayer();
      players = players.map((pl) =>
        pl.isBankrupt
          ? pl
          : {
              ...pl,
              welfare: clamp(pl.welfare + 7, 0, 100),
              cash: pl.cash + (poor && pl.id === poor.id ? 65000 : 0),
            }
      );
      pulse = makePulse('subsidy', 'KLINIK GRATIS!');
      break;
    }

    case 'PEMADAMAN_LISTRIK':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const hasIndustrial = ownership.some(
          (o) => o.ownerId === pl.id && (o.tileId === 21 || o.tileId === 22 || o.tileId === 25)
        );
        return hasIndustrial ? { ...pl, cash: pl.cash - 75000 } : pl;
      });
      break;

    case 'FESTIVAL_KULINER':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const hasCulinary = ownership.some(
          (o) => o.ownerId === pl.id && (o.tileId === 2 || o.tileId === 4 || o.tileId === 24)
        );
        return hasCulinary ? { ...pl, cash: pl.cash + 100000, welfare: clamp(pl.welfare + 4, 0, 100) } : pl;
      });
      break;

    case 'BIAYA_HIDUP_NAIK':
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, livingCost: pl.livingCost + 15000 }));
      break;

    case 'WARGA_TELADAN':
      players = players.map((pl) =>
        pl.isBankrupt || pl.corruptStatus
          ? pl
          : { ...pl, cash: pl.cash + 100000, reputation: clamp(pl.reputation + 6, 0, 100) }
      );
      break;

    case 'ADMIN_BANK':
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 40000 }));
      break;

    case 'MINYAK_LANGKA':
      economy.foodPrice += 12000;
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 60000 }));
      pulse = makePulse('price_hike', 'MINYAK LANGKA!');
      break;

    case 'RELAKSASI_UTANG':
      players = players.map((pl) =>
        pl.isBankrupt || pl.debt <= 0
          ? pl
          : { ...pl, debt: Math.round(pl.debt * 0.85), debtTurnsOverdue: 0 }
      );
      break;

    case 'PAJAK_MEWAH': {
      const rich = richestPlayer();
      if (rich) {
        players = players.map((pl) => (pl.id === rich.id ? { ...pl, cash: pl.cash - 160000 } : pl));
        resultSummary = `${rich.name} (kekayaan tertinggi) membayar Pajak Barang Mewah Rp160.000.`;
      }
      break;
    }

    case 'PELATIHAN_GRATIS':
      players[activeIdx].cash += 75000;
      players[activeIdx].welfare = clamp(players[activeIdx].welfare + 6, 0, 100);
      players[activeIdx].reputation = clamp(players[activeIdx].reputation + 4, 0, 100);
      break;

    case 'MACET_TOTAL':
      players = players.map((pl) =>
        pl.isBankrupt || pl.characterId === 'freelancer'
          ? pl
          : { ...pl, cash: pl.cash - 35000, welfare: clamp(pl.welfare - 6, 0, 100) }
      );
      break;

    case 'PENERTIBAN_IZIN': {
      const cnt = ownership.filter((o) => o.ownerId === players[activeIdx].id).length;
      if (cnt >= 2) players[activeIdx].cash -= 90000;
      break;
    }

    case 'BOOM_EKSPOR':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const hasExport = ownership.some(
          (o) => o.ownerId === pl.id && (o.tileId === 21 || o.tileId === 22 || o.tileId === 26)
        );
        return hasExport ? { ...pl, cash: pl.cash + 140000 } : pl;
      });
      break;

    case 'PROMO_TANGGAL_KEMBAR':
      economy.inflationRate = Math.max(1.5, Number((economy.inflationRate - 1.2).toFixed(1)));
      players = players.map((pl) => (pl.isBankrupt ? pl : { ...pl, cash: pl.cash + 55000 }));
      break;

    case 'SURAT_PAJAK':
      players[activeIdx].cash -= 85000;
      players[activeIdx].reputation = clamp(players[activeIdx].reputation + 4, 0, 100);
      break;

    case 'HIBAH_KOPERASI': {
      const lowestW = [...activePlayers()].sort((a, b) => a.welfare - b.welfare)[0];
      if (lowestW) {
        players = players.map((pl) =>
          pl.id === lowestW.id ? { ...pl, cash: pl.cash + 125000, welfare: clamp(pl.welfare + 10, 0, 100) } : pl
        );
        resultSummary = `${lowestW.name} menerima Hibah Koperasi Rp125.000 & Kesejahteraan +10!`;
        pulse = makePulse('subsidy', 'HIBAH KOPERASI!');
      }
      break;
    }

    case 'TARIF_TOL_NAIK':
      economy.transportCost += 8000;
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const hasTransit = ownership.some((o) => o.ownerId === pl.id && (o.tileId === 15 || o.tileId === 30));
        return hasTransit ? { ...pl, cash: pl.cash + 95000 } : pl;
      });
      break;

    case 'TARIF_AIR_NAIK':
      players = players.map((pl) =>
        pl.isBankrupt ? pl : { ...pl, cash: pl.cash - 45000, welfare: clamp(pl.welfare - 3, 0, 100) }
      );
      break;

    case 'INSENTIF_ESENSIAL':
      players = players.map((pl) =>
        pl.isBankrupt || (pl.characterId !== 'guru' && pl.characterId !== 'buruh' && pl.characterId !== 'petani')
          ? pl
          : { ...pl, cash: pl.cash + 110000, welfare: clamp(pl.welfare + 6, 0, 100) }
      );
      break;

    case 'RENOVASI_TERTUNDA':
      players = players.map((pl) => {
        if (pl.isBankrupt) return pl;
        const hasMarket = ownership.some((o) => o.ownerId === pl.id && (o.tileId === 4 || o.tileId === 6 || o.tileId === 35));
        return hasMarket ? { ...pl, cash: pl.cash - 65000 } : pl;
      });
      break;

    case 'REFORMASI_DIGITAL':
      economy.taxRate = Math.max(5, economy.taxRate - 2);
      players = players.map((pl) =>
        pl.isBankrupt
          ? pl
          : {
              ...pl,
              corruptionRisk: Math.max(0, pl.corruptionRisk - 10),
              reputation: clamp(pl.reputation + 5, 0, 100),
            }
      );
      break;

    case 'MACRO_SHOCK_10': {
      const diffParams = getDifficultyParams(state.difficulty);
      const infDelta = Number((diffParams.inflationStep * (1.2 + Math.random() * 1.4)).toFixed(1));
      economy.inflationRate = clamp(Number((economy.inflationRate + infDelta).toFixed(1)), 1.5, 45);
      economy.fuelPrice += Math.round((800 + Math.random() * 1400) / 100) * 100;
      economy.foodPrice += Math.round((4000 + Math.random() * 8000) / 1000) * 1000;
      economy.propertyMultiplier = Number((economy.propertyMultiplier * (1.03 + Math.random() * 0.08)).toFixed(2));
      economy.subsidyPoolActive = Math.random() > 0.25;
      resultSummary = `Gejolak 10 Giliran! Inflasi menjadi ${economy.inflationRate}%, BBM ${formatRupiah(economy.fuelPrice)}/L, Pangan ${formatRupiah(economy.foodPrice)}.`;
      pulse = makePulse('price_hike', 'GEJOLAK 10 GILIRAN!');
      break;
    }

    default:
      break;
  }

  // Cek bangkrut seluruh pemain setelah event
  for (let i = 0; i < players.length; i++) {
    if (!players[i].isBankrupt) {
      players[i].stats.eventsSurvived += 1;
      const check = evaluateDebtAndBankruptcy(players[i], ownership, economy, logs, state.round);
      players[i] = check.player;
      ownership = check.tilesOwnership;
      logs = check.logs;
    }
  }

  logs = pushLog(logs, makeLog(state.round, `EVENT [${card.title}]: ${resultSummary}`, 'satire'));

  return {
    ...state,
    players: updateSubsidyEligibility(players, ownership, economy),
    tilesOwnership: ownership,
    economy,
    logs,
    activeEvent: null,
    lastEventResult: resultSummary,
    phase: 'tile_action',
    pendingAction: null,
    visualPulse: pulse,
    updatedAtMs: Date.now(),
  };
}

/**
 * Mengakhiri giliran, memperbarui ekonomi makro dinamis, mengecek event acak 10 giliran,
 * serta mengecek kondisi menang/kalah.
 */
export function advanceToNextTurn(state: GameState): GameState {
  const nextTurnCount = state.turnCount + 1;
  let nextIdx = state.activePlayerIndex;
  let nextRound = state.round;
  let economy: EconomyState = {
    ...state.economy,
    activeModifiers: state.economy.activeModifiers.map((m) => ({ ...m })),
    history: [...state.economy.history],
  };
  let logs = [...state.logs];
  let activeEvent: EventCard | null = null;

  // Cek pemain tersisa
  const alivePlayers = state.players.filter((p) => !p.isBankrupt);
  if (alivePlayers.length <= 1) {
    const winner = alivePlayers[0] || state.players[0];
    return {
      ...state,
      phase: 'game_over',
      winnerId: winner?.id ?? null,
      pendingAction: null,
      activeEvent: null,
      logs: pushLog(logs, makeLog(state.round, `PERMAINAN SELESAI! ${winner?.name} memenangkan MONOPOLI RAKYAT!`, 'good')),
      updatedAtMs: Date.now(),
    };
  }

  // Cari pemain aktif berikutnya yang tidak bangkrut
  let safety = 0;
  do {
    nextIdx = (nextIdx + 1) % state.players.length;
    if (nextIdx === 0) {
      nextRound += 1;
    }
    safety += 1;
  } while (state.players[nextIdx].isBankrupt && safety < 8);

  // Pergantian putaran penuh -> fluktuasi ekonomi dinamis & simpan data grafik
  if (nextRound > state.round) {
    // Cek batas putaran (kecuali Endless mode maxRounds === 0)
    if (state.maxRounds > 0 && nextRound > state.maxRounds) {
      const ranked = [...alivePlayers].sort(
        (a, b) =>
          calculateCompositeScore(b, state.tilesOwnership, economy) -
          calculateCompositeScore(a, state.tilesOwnership, economy)
      );
      const winner = ranked[0];
      return {
        ...state,
        round: state.maxRounds,
        phase: 'game_over',
        winnerId: winner?.id ?? null,
        pendingAction: null,
        activeEvent: null,
        logs: pushLog(
          logs,
          makeLog(state.round, `Batas ${state.maxRounds} putaran tercapai! Pemenang: ${winner.name} dengan Skor ${calculateCompositeScore(winner, state.tilesOwnership, economy)}.`, 'good')
        ),
        updatedAtMs: Date.now(),
      };
    }

    // Kurangi durasi modifier aktif
    economy.activeModifiers = economy.activeModifiers
      .map((m) => ({ ...m, turnsRemaining: m.turnsRemaining - 1 }))
      .filter((m) => m.turnsRemaining > 0);

    // Fluktuasi makro dinamis setiap putaran baru
    const diffParams = getDifficultyParams(state.difficulty);
    const swing = (Math.random() - 0.34) * diffParams.inflationStep;
    economy.inflationRate = clamp(Number((economy.inflationRate + swing).toFixed(1)), 1.5, 45);
    if (Math.random() < 0.45) {
      economy.foodPrice = Math.max(25000, economy.foodPrice + Math.round((Math.random() - 0.3) * 5000 / 500) * 500);
    }
    if (Math.random() < 0.35) {
      economy.fuelPrice = Math.max(8500, economy.fuelPrice + Math.round((Math.random() - 0.3) * 900 / 100) * 100);
    }
    if (Math.random() < 0.35) {
      economy.propertyMultiplier = clamp(
        Number((economy.propertyMultiplier + (Math.random() - 0.35) * 0.05).toFixed(2)),
        0.8,
        2.5
      );
    }
    economy.subsidyPoolActive = Math.random() > 0.15;

    const avgNetWorth = Math.round(
      alivePlayers.reduce((sum, pl) => sum + calculateNetWorth(pl, state.tilesOwnership, economy), 0) /
        alivePlayers.length
    );
    const avgWelfare = Math.round(
      alivePlayers.reduce((sum, pl) => sum + pl.welfare, 0) / alivePlayers.length
    );

    economy.history.push({
      round: nextRound,
      inflationRate: economy.inflationRate,
      fuelPrice: economy.fuelPrice,
      foodPrice: economy.foodPrice,
      avgNetWorth,
      avgWelfare,
    });
    if (economy.history.length > 40) economy.history = economy.history.slice(-40);
  }

  // Event Acak Wajib setiap 10 giliran!
  let nextPhase: GameState['phase'] = 'ready_roll';
  if (nextTurnCount > 0 && nextTurnCount % 10 === 0) {
    activeEvent =
      nextTurnCount % 20 === 0
        ? EVENT_CARDS.find((e) => e.id === 'ev_gejolak_10_giliran') || drawRandomEventCard(true)
        : drawRandomEventCard(true);
    nextPhase = 'event_modal';
    logs = pushLog(logs, makeLog(nextRound, `GILIRAN KE-${nextTurnCount}: Kejutan Ekonomi Nasional muncul!`, 'satire'));
  }

  return {
    ...state,
    round: nextRound,
    turnCount: nextTurnCount,
    activePlayerIndex: nextIdx,
    phase: nextPhase,
    pendingAction: null,
    activeEvent,
    economy,
    logs,
    players: updateSubsidyEligibility(state.players, state.tilesOwnership, economy),
    updatedAtMs: Date.now(),
  };
}

/**
 * Otak AI untuk 6 kepribadian berbeda: Hemat, Agresif, Spekulan, Pedagang, Koruptif, Investor.
 */
export function decideAIAction(state: GameState): {
  action: 'buy_resmi' | 'buy_cepat' | 'upgrade' | 'jalur_resmi' | 'jalur_cepat' | 'bail' | 'loan_and_buy' | 'skip';
  loanAmount?: number;
} {
  const player = state.players[state.activePlayerIndex];
  const pending = state.pendingAction;
  if (!player || !pending) return { action: 'skip' };

  const tile = BOARD_TILES[pending.tileId];
  const pers = player.aiPersonality;

  if (pending.type === 'inspection') {
    if (player.cash > 400000 && (pers === 'agresif' || pers === 'investor' || pers === 'koruptif')) {
      return { action: 'bail' };
    }
    return { action: 'skip' };
  }

  if (pending.type === 'jalur_khusus') {
    if (pers === 'koruptif' && player.corruptionRisk < 75) return { action: 'jalur_cepat' };
    if (pers === 'spekulan' && player.cash < 300000 && player.corruptionRisk < 50) return { action: 'jalur_cepat' };
    if (pers === 'agresif' && Math.random() < 0.35 && player.corruptionRisk < 40) return { action: 'jalur_cepat' };
    return { action: 'jalur_resmi' };
  }

  if (pending.type === 'upgrade') {
    const cost = pending.amount ?? 150000;
    const reserve = pers === 'hemat' ? 450000 : pers === 'agresif' ? 120000 : 250000;
    if (player.cash - cost >= reserve) return { action: 'upgrade' };
    return { action: 'skip' };
  }

  if (pending.type === 'buy_or_skip') {
    const price = pending.amount ?? 250000;
    const isTradeTile =
      tile.buildingType === 'warung' || tile.buildingType === 'pasar' || tile.buildingType === 'umkm' || tile.buildingType === 'mall';

    if (pers === 'koruptif' && tile.allowsShortcut && player.cash >= price * 0.75 + 80000 && player.corruptionRisk < 65) {
      return { action: 'buy_cepat' };
    }
    if (pers === 'hemat') {
      return player.cash >= price + 450000 ? { action: 'buy_resmi' } : { action: 'skip' };
    }
    if (pers === 'pedagang') {
      const reserve = isTradeTile ? 100000 : 320000;
      return player.cash >= price + reserve ? { action: 'buy_resmi' } : { action: 'skip' };
    }
    if (pers === 'agresif') {
      if (player.cash >= price + 80000) return { action: 'buy_resmi' };
      if (player.debt < 500000 && price <= 500000) return { action: 'loan_and_buy', loanAmount: 300000 };
      return { action: 'skip' };
    }
    if (pers === 'spekulan') {
      if (player.cash >= price + 60000) return { action: 'buy_resmi' };
      if ((tile.isProjectAsset || price >= 400000) && player.debt < 800000) {
        return { action: 'loan_and_buy', loanAmount: 400000 };
      }
      return { action: 'skip' };
    }
    // investor
    return player.cash >= price + 220000 ? { action: 'buy_resmi' } : { action: 'skip' };
  }

  return { action: 'skip' };
}

export function getDefaultSetupPlayers(mode: GameMode): MatchSetupPlayer[] {
  const aiPersonalities: AIPersonality[] = ['hemat', 'agresif', 'koruptif', 'investor'];
  const chars: ProfessionId[] = ['karyawan', 'pengusaha', 'pedagang', 'ojol'];
  return [0, 1, 2, 3].map((i) => ({
    name: i === 0 ? 'Pemain 1' : mode === 'local' ? `Pemain ${i + 1}` : CHARACTERS.find((c) => c.id === chars[i])?.fictionalName || `AI ${i}`,
    isAI: mode === 'local' ? false : i !== 0,
    aiPersonality: aiPersonalities[i],
    characterId: chars[i],
  }));
}

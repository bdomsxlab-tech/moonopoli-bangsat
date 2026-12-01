export type GameMode = 'ai' | 'local' | 'quick' | 'endless';
export type DifficultyLevel = 'santai' | 'realistis' | 'krisis';
export type ThemeMode = 'auto' | 'light' | 'dark';

export type ProfessionId =
  | 'buruh'
  | 'pedagang'
  | 'ojol'
  | 'guru'
  | 'pengusaha'
  | 'karyawan'
  | 'freelancer'
  | 'petani';

export type AIPersonality =
  | 'hemat'
  | 'agresif'
  | 'spekulan'
  | 'pedagang'
  | 'koruptif'
  | 'investor';

export type TileCategory = 'property' | 'utility' | 'public' | 'special';

export type BuildingType =
  | 'start'
  | 'kontrakan'
  | 'warung'
  | 'pasar'
  | 'subsidi'
  | 'spbu'
  | 'terminal'
  | 'bansos'
  | 'sekolah'
  | 'pemeriksaan'
  | 'kantor_pajak'
  | 'rumah_sakit'
  | 'stasiun'
  | 'demo'
  | 'inflasi'
  | 'kantor_pemerintah'
  | 'proyek'
  | 'pabrik'
  | 'libur'
  | 'mall'
  | 'bank'
  | 'perumahan_elite'
  | 'industri'
  | 'pengadilan'
  | 'zona_pajak'
  | 'bbm_naik'
  | 'perkantoran'
  | 'umkm'
  | 'pelabuhan'
  | 'apartemen';

export interface TileData {
  id: number;
  name: string;
  shortName: string;
  category: TileCategory;
  district: string;
  color: string;
  basePrice: number;
  baseRent: number;
  upgradeCost: number;
  buildingType: BuildingType;
  allowsShortcut: boolean;
  isProjectAsset?: boolean;
  description: string;
  specialType?:
    | 'START'
    | 'BBM_NAIK'
    | 'INFLASI'
    | 'PEMERIKSAAN'
    | 'BANSOS'
    | 'LIBUR'
    | 'DEMO_RAKYAT'
    | 'ZONA_SUBSIDI'
    | 'ZONA_PAJAK'
    | 'BANK'
    | 'PENGADILAN'
    | 'EVENT';
}

export interface TileOwnership {
  tileId: number;
  ownerId: string | null;
  level: number; // 0 = dasar, 1 = renovasi, 2 = cabang, 3 = monopoli besar
}

export interface CharacterDef {
  id: ProfessionId;
  title: string;
  fictionalName: string;
  tagline: string;
  color: string;
  accentColor: string;
  baseSalary: number;
  baseLivingCost: number;
  startingWelfare: number;
  startingReputation: number;
  inflationResistance: number; // 0 - 0.35 pengurangan dampak inflasi
  passiveName: string;
  passiveDesc: string;
  tokenStyle: 'helmet_yellow' | 'apron' | 'helmet_green' | 'glasses' | 'tie' | 'lanyard' | 'headphones' | 'caping';
}

export interface PlayerStats {
  propertiesBought: number;
  jalurCepatUsed: number;
  jalurResmiUsed: number;
  ottCaughtCount: number;
  subsidiesReceived: number;
  loansTaken: number;
  assetsSeized: number;
  eventsSurvived: number;
}

export interface PlayerState {
  id: string;
  name: string;
  isAI: boolean;
  aiPersonality: AIPersonality;
  characterId: ProfessionId;
  color: string;
  position: number;
  cash: number;
  debt: number;
  debtTurnsOverdue: number;
  welfare: number; // 0..100
  reputation: number; // 0..100
  corruptionRisk: number; // 0..100
  corruptStatus: boolean;
  inspectionTurnsLeft: number;
  salaryLostTurns: number; // e.g., PHK massal
  livingCost: number;
  isBankrupt: boolean;
  subsidyEligible: boolean;
  stats: PlayerStats;
}

export interface ActiveEconomicModifier {
  id: string;
  name: string;
  turnsRemaining: number;
  priceMultiplier: number;
  taxDelta: number;
  subsidyBlocked?: boolean;
}

export interface EconomyHistoryPoint {
  round: number;
  inflationRate: number;
  fuelPrice: number;
  foodPrice: number;
  avgNetWorth: number;
  avgWelfare: number;
}

export interface EconomyState {
  inflationRate: number; // persen, misal 4.5
  fuelPrice: number; // Rp per liter, awal 10000
  foodPrice: number; // Rp paket pangan, awal 45000
  transportCost: number; // Rp biaya transport, awal 25000
  taxRate: number; // persen, awal 10
  propertyMultiplier: number; // 1.0 awal
  salaryMultiplier: number; // 1.0 awal
  subsidyPoolActive: boolean;
  activeModifiers: ActiveEconomicModifier[];
  history: EconomyHistoryPoint[];
}

export type EventCategory =
  | 'economy'
  | 'food_fuel'
  | 'corruption'
  | 'subsidy'
  | 'labor'
  | 'tax'
  | 'social'
  | 'shock';

export interface EventCard {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  satireSpeaker: 'Pak Direktur' | 'Bu Birokrat' | 'Menteri Fiktif' | 'Pejabat Kota' | 'Pengusaha Besar' | 'Warga Net';
  satireQuote: string;
  category: EventCategory;
  voiceAnnouncement?: string;
  isMacroShock?: boolean;
  effectKey: string;
}

export type TurnPhase =
  | 'setup'
  | 'ready_roll'
  | 'rolling'
  | 'moving'
  | 'tile_action'
  | 'event_modal'
  | 'jalur_khusus'
  | 'game_over';

export interface PendingTileAction {
  tileId: number;
  type: 'buy_or_skip' | 'pay_rent' | 'upgrade' | 'jalur_khusus' | 'special_info' | 'inspection';
  title: string;
  description: string;
  amount?: number;
  ownerId?: string;
  shortcutLabel?: string;
  officialLabel?: string;
  shortcutSaving?: number;
  shortcutRiskAdd?: number;
  resolved?: boolean;
}

export interface GameLogEntry {
  id: string;
  round: number;
  text: string;
  tone: 'neutral' | 'good' | 'bad' | 'warning' | 'satire';
}

export interface VisualPulseEvent {
  id: number;
  type: 'buy' | 'upgrade' | 'price_hike' | 'bankrupt' | 'ott' | 'subsidy' | 'event';
  tileId?: number;
  playerId?: string;
  label: string;
}

export interface GameState {
  version: number;
  mode: GameMode;
  difficulty: DifficultyLevel;
  maxRounds: number; // 0 = endless
  round: number;
  turnCount: number;
  activePlayerIndex: number;
  phase: TurnPhase;
  dice: [number, number];
  players: PlayerState[];
  tilesOwnership: TileOwnership[];
  economy: EconomyState;
  pendingAction: PendingTileAction | null;
  activeEvent: EventCard | null;
  lastEventResult: string | null;
  logs: GameLogEntry[];
  winnerId: string | null;
  visualPulse: VisualPulseEvent | null;
  updatedAtMs: number;
}

export interface LeaderboardEntry {
  id: string;
  uid: string;
  displayName: string;
  characterName: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  finalScore: number;
  cash: number;
  welfare: number;
  reputation: number;
  roundsSurvived: number;
  isPublic: boolean;
  createdAtMs: number;
}

export type AnalyticsEventType =
  | 'match_start'
  | 'dice_roll'
  | 'property_buy'
  | 'jalur_cepat'
  | 'jalur_resmi'
  | 'ott_caught'
  | 'loan_taken'
  | 'subsidy_received'
  | 'bankrupt'
  | 'match_end'
  | 'tutorial_complete';

export interface LocalAnalyticsSummary {
  totalSessions: number;
  totalDiceRolls: number;
  totalPropertiesBought: number;
  totalJalurCepat: number;
  totalJalurResmi: number;
  totalOttCaught: number;
  totalLoansTaken: number;
  totalSubsidies: number;
  totalBankruptcies: number;
  favoriteCharacter: string;
  recentEvents: { type: AnalyticsEventType; label: string; time: string }[];
}

import { signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  AnalyticsEventType,
  GameState,
  LeaderboardEntry,
  LocalAnalyticsSummary,
  ThemeMode,
} from '../types/game';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';

const LOCAL_SAVE_KEY = 'monopoli_rakyat_save_v1';
const LOCAL_ANALYTICS_KEY = 'monopoli_rakyat_analytics_v1';
const LOCAL_TUTORIAL_KEY = 'monopoli_rakyat_tutorial_done_v1';
const SESSION_ID = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

function detectDeviceFormFactor(): 'mobile' | 'tablet' | 'desktop' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120) || 'id_default';
}

// --- LOCAL STORAGE PROGRESS & TUTORIAL ---

export function saveGameLocally(state: GameState): void {
  try {
    localStorage.setItem(LOCAL_SAVE_KEY, JSON.stringify(state));
  } catch {
    // Abaikan kuota storage penuh
  }
}

export function loadGameLocally(): GameState | null {
  try {
    const raw = localStorage.getItem(LOCAL_SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    if (!parsed || !Array.isArray(parsed.players) || parsed.players.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearLocalSave(): void {
  try {
    localStorage.removeItem(LOCAL_SAVE_KEY);
  } catch {
    // noop
  }
}

export function hasCompletedTutorial(): boolean {
  try {
    return localStorage.getItem(LOCAL_TUTORIAL_KEY) === 'true';
  } catch {
    return false;
  }
}

export function markTutorialCompleted(): void {
  try {
    localStorage.setItem(LOCAL_TUTORIAL_KEY, 'true');
  } catch {
    // noop
  }
}

// --- GOOGLE SOCIAL LOGIN ---

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await ensureUserProfile(result.user);
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User, themeMode: ThemeMode = 'auto'): Promise<void> {
  if (!user.emailVerified) return;
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const displayName = (user.displayName || 'Warga Nusantara').slice(0, 64);
    const photoUrl = (user.photoURL || '').slice(0, 512);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        photoUrl,
        themeMode,
        gamesPlayed: 0,
        gamesWon: 0,
        bestScore: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        photoUrl,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- CLOUD SYNC (NATIVE FIRESTORE MAPS & LISTS — NO JSON.STRINGIFY) ---

export async function syncSaveToCloud(user: User, state: GameState): Promise<void> {
  if (!user.emailVerified) return;
  const path = `saves/${user.uid}`;
  try {
    const ref = doc(db, 'saves', user.uid);
    const existing = await getDoc(ref);

    // Sanitasi native payload sesuai firebase-blueprint.json & firestore.rules
    const economyNative = {
      inflationRate: Number(state.economy.inflationRate) || 5,
      fuelPrice: Math.round(state.economy.fuelPrice),
      foodPrice: Math.round(state.economy.foodPrice),
      transportCost: Math.round(state.economy.transportCost),
      taxRate: Math.round(state.economy.taxRate),
      propertyMultiplier: Number(state.economy.propertyMultiplier) || 1,
      salaryMultiplier: Number(state.economy.salaryMultiplier) || 1,
      subsidyPoolActive: Boolean(state.economy.subsidyPoolActive),
      history: state.economy.history.slice(-25).map((h) => ({
        round: h.round,
        inflationRate: h.inflationRate,
        fuelPrice: h.fuelPrice,
        foodPrice: h.foodPrice,
        avgNetWorth: h.avgNetWorth,
        avgWelfare: h.avgWelfare,
      })),
    };

    const playersNative = state.players.slice(0, 4).map((p) => ({
      id: p.id,
      name: p.name.slice(0, 40),
      isAI: p.isAI,
      aiPersonality: p.aiPersonality,
      characterId: p.characterId,
      color: p.color,
      position: p.position,
      cash: Math.round(p.cash),
      debt: Math.round(p.debt),
      debtTurnsOverdue: p.debtTurnsOverdue,
      welfare: Math.round(p.welfare),
      reputation: Math.round(p.reputation),
      corruptionRisk: Math.round(p.corruptionRisk),
      corruptStatus: p.corruptStatus,
      inspectionTurnsLeft: p.inspectionTurnsLeft,
      salaryLostTurns: p.salaryLostTurns,
      livingCost: Math.round(p.livingCost),
      isBankrupt: p.isBankrupt,
      subsidyEligible: p.subsidyEligible,
      stats: p.stats,
    }));

    const tilesNative = state.tilesOwnership.slice(0, 36).map((t) => ({
      tileId: t.tileId,
      ownerId: t.ownerId,
      level: t.level,
    }));

    const safePhase = state.phase === 'moving' || state.phase === 'rolling' ? 'ready_roll' : state.phase;

    if (!existing.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        slotVersion: 1,
        mode: state.mode,
        difficulty: state.difficulty,
        round: state.round,
        turnCount: state.turnCount,
        maxRounds: state.maxRounds,
        activePlayerIndex: state.activePlayerIndex,
        phase: safePhase,
        economy: economyNative,
        players: playersNative,
        tilesOwnership: tilesNative,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        slotVersion: 1,
        mode: state.mode,
        difficulty: state.difficulty,
        round: state.round,
        turnCount: state.turnCount,
        maxRounds: state.maxRounds,
        activePlayerIndex: state.activePlayerIndex,
        phase: safePhase,
        economy: economyNative,
        players: playersNative,
        tilesOwnership: tilesNative,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSaveFromCloud(user: User): Promise<GameState | null> {
  const path = `saves/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'saves', user.uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    const updatedTs = d.updatedAt instanceof Timestamp ? d.updatedAt.toMillis() : Date.now();
    return {
      version: d.slotVersion || 1,
      mode: d.mode || 'ai',
      difficulty: d.difficulty || 'realistis',
      maxRounds: typeof d.maxRounds === 'number' ? d.maxRounds : 30,
      round: d.round || 1,
      turnCount: d.turnCount || 0,
      activePlayerIndex: d.activePlayerIndex || 0,
      phase: d.phase === 'game_over' ? 'game_over' : 'ready_roll',
      dice: [1, 1],
      players: Array.isArray(d.players) ? d.players : [],
      tilesOwnership: Array.isArray(d.tilesOwnership) ? d.tilesOwnership : [],
      economy: {
        inflationRate: d.economy?.inflationRate ?? 5,
        fuelPrice: d.economy?.fuelPrice ?? 10000,
        foodPrice: d.economy?.foodPrice ?? 45000,
        transportCost: d.economy?.transportCost ?? 25000,
        taxRate: d.economy?.taxRate ?? 10,
        propertyMultiplier: d.economy?.propertyMultiplier ?? 1,
        salaryMultiplier: d.economy?.salaryMultiplier ?? 1,
        subsidyPoolActive: d.economy?.subsidyPoolActive ?? true,
        activeModifiers: [],
        history: Array.isArray(d.economy?.history) ? d.economy.history : [],
      },
      pendingAction: null,
      activeEvent: null,
      lastEventResult: null,
      logs: [
        {
          id: 'cloud_loaded',
          round: d.round || 1,
          text: 'Progres permainan berhasil disinkronkan dari Cloud!',
          tone: 'good',
        },
      ],
      winnerId: null,
      visualPulse: null,
      updatedAtMs: updatedTs,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

// --- REAL-TIME GLOBAL LEADERBOARD ---

export function subscribeGlobalLeaderboard(
  onUpdate: (entries: LeaderboardEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = 'leaderboard';
  const q = query(collection(db, path), where('isPublic', '==', true), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: LeaderboardEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const createdMs = d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now();
        return {
          id: docSnap.id,
          uid: String(d.uid || ''),
          displayName: String(d.displayName || 'Warga'),
          characterName: String(d.characterName || 'Buruh'),
          mode: d.mode || 'ai',
          difficulty: d.difficulty || 'realistis',
          finalScore: Number(d.finalScore) || 0,
          cash: Number(d.cash) || 0,
          welfare: Number(d.welfare) || 0,
          reputation: Number(d.reputation) || 0,
          roundsSurvived: Number(d.roundsSurvived) || 1,
          isPublic: true,
          createdAtMs: createdMs,
        };
      });
      items.sort((a, b) => b.finalScore - a.finalScore);
      onUpdate(items.slice(0, 50));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function submitLeaderboardScore(
  user: User,
  payload: Omit<LeaderboardEntry, 'id' | 'uid' | 'isPublic' | 'createdAtMs'>
): Promise<void> {
  if (!user.emailVerified) return;
  const entryId = sanitizeId(`lb_${user.uid.slice(0, 12)}_${Date.now().toString(36)}`);
  const path = `leaderboard/${entryId}`;
  try {
    await setDoc(doc(db, 'leaderboard', entryId), {
      uid: user.uid,
      displayName: (payload.displayName || user.displayName || 'Warga').slice(0, 64),
      characterName: payload.characterName.slice(0, 48),
      mode: payload.mode,
      difficulty: payload.difficulty,
      finalScore: Math.max(-100000, Math.min(5000000, Math.round(payload.finalScore))),
      cash: Math.max(-100000000, Math.min(5000000000, Math.round(payload.cash))),
      welfare: Math.max(0, Math.min(100, Math.round(payload.welfare))),
      reputation: Math.max(0, Math.min(100, Math.round(payload.reputation))),
      roundsSurvived: Math.max(1, Math.min(9999, Math.round(payload.roundsSurvived))),
      isPublic: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- USER BEHAVIOR ANALYTICS (LOCAL + FIRESTORE) ---

export function getLocalAnalyticsSummary(): LocalAnalyticsSummary {
  const empty: LocalAnalyticsSummary = {
    totalSessions: 0,
    totalDiceRolls: 0,
    totalPropertiesBought: 0,
    totalJalurCepat: 0,
    totalJalurResmi: 0,
    totalOttCaught: 0,
    totalLoansTaken: 0,
    totalSubsidies: 0,
    totalBankruptcies: 0,
    favoriteCharacter: 'Karyawan Kantor',
    recentEvents: [],
  };
  try {
    const raw = localStorage.getItem(LOCAL_ANALYTICS_KEY);
    if (!raw) return empty;
    return { ...empty, ...JSON.parse(raw) };
  } catch {
    return empty;
  }
}

export function trackAnalyticsEvent(
  eventType: AnalyticsEventType,
  label: string,
  metricValue = 1,
  user?: User | null
): void {
  // 1. Selalu perbarui analitik lokal secara instan
  const summary = getLocalAnalyticsSummary();
  if (eventType === 'match_start') {
    summary.totalSessions += 1;
    if (label) summary.favoriteCharacter = label.slice(0, 40);
  }
  if (eventType === 'dice_roll') summary.totalDiceRolls += 1;
  if (eventType === 'property_buy') summary.totalPropertiesBought += 1;
  if (eventType === 'jalur_cepat') summary.totalJalurCepat += 1;
  if (eventType === 'jalur_resmi') summary.totalJalurResmi += 1;
  if (eventType === 'ott_caught') summary.totalOttCaught += 1;
  if (eventType === 'loan_taken') summary.totalLoansTaken += 1;
  if (eventType === 'subsidy_received') summary.totalSubsidies += 1;
  if (eventType === 'bankrupt') summary.totalBankruptcies += 1;

  summary.recentEvents = [
    {
      type: eventType,
      label: label.slice(0, 80),
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
    },
    ...summary.recentEvents,
  ].slice(0, 18);

  try {
    localStorage.setItem(LOCAL_ANALYTICS_KEY, JSON.stringify(summary));
  } catch {
    // noop
  }

  // 2. Kirim ke Cloud Firestore secara non-blocking bila user terautentikasi & online
  if (user && user.emailVerified && navigator.onLine) {
    const eventId = sanitizeId(`ev_${user.uid.slice(0, 10)}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`);
    const path = `analytics_events/${eventId}`;
    setDoc(doc(db, 'analytics_events', eventId), {
      uid: user.uid,
      sessionId: SESSION_ID,
      eventType,
      label: label.slice(0, 80),
      metricValue: Math.max(-100000000, Math.min(5000000000, Number(metricValue) || 0)),
      deviceFormFactor: detectDeviceFormFactor(),
      createdAt: serverTimestamp(),
    }).catch((error) => {
      console.warn('Analytics cloud log skipped:', path, error instanceof Error ? error.message : String(error));
    });
  }
}

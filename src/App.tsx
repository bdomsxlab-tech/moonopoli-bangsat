/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { soundEngine } from './audio/soundEngine';
import { BankPortfolioSheet } from './components/BankPortfolioSheet';
import { BottomControlDock } from './components/BottomControlDock';
import { EconomyChartsSheet } from './components/EconomyChartsSheet';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameOverModal } from './components/GameOverModal';
import { InteractiveTutorial } from './components/InteractiveTutorial';
import { LeaderboardSheet } from './components/LeaderboardSheet';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SetupLobbyModal } from './components/SetupLobbyModal';
import { TileActionModal } from './components/TileActionModal';
import { TopMacroBar } from './components/TopMacroBar';
import { getCharacterById } from './data/characters';
import {
  advanceToNextTurn,
  applyActiveEventCard,
  buyTileAction,
  calculateCompositeScore,
  createInitialGameState,
  decideAIAction,
  executeDiceRoll,
  getDefaultSetupPlayers,
  MatchSetupConfig,
  payInspectionBail,
  repayBankLoanAction,
  resolveJalurKhususChoice,
  resolveLandingTile,
  sellTileAction,
  takeBankLoanAction,
  upgradeTileAction,
} from './engine/gameEngine';
import {
  ensureUserProfile,
  hasCompletedTutorial,
  loadGameLocally,
  loadSaveFromCloud,
  logoutUser,
  markTutorialCompleted,
  saveGameLocally,
  signInWithGoogle,
  syncSaveToCloud,
  trackAnalyticsEvent,
} from './services/cloudService';
import { auth } from './services/firebase';
import { BoardScene3D, CameraPresetMode } from './three/BoardScene3D';
import { GameState, ThemeMode } from './types/game';

const THEME_STORAGE_KEY = 'monopoli_rakyat_theme_v1';

function computeIsDark(mode: ThemeMode): boolean {
  if (mode === 'dark') return true;
  if (mode === 'light') return false;
  const hour = new Date().getHours();
  const isNightHour = hour >= 18 || hour < 6;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return isNightHour || prefersDark;
}

function createLobbyPreviewState(): GameState {
  const base = createInitialGameState({
    mode: 'ai',
    difficulty: 'realistis',
    players: getDefaultSetupPlayers('ai'),
  });
  return { ...base, phase: 'setup' };
}

function MonopoliRakyatApp() {
  const [savedLocalGame, setSavedLocalGame] = useState<GameState | null>(() => loadGameLocally());
  const [gameState, setGameState] = useState<GameState>(() => createLobbyPreviewState());
  const [lastSetupConfig, setLastSetupConfig] = useState<MatchSetupConfig>({
    mode: 'ai',
    difficulty: 'realistis',
    players: getDefaultSetupPlayers('ai'),
  });

  // Theme (Auto Dark Mode di malam hari / preferensi OS)
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
      return saved === 'light' || saved === 'dark' || saved === 'auto' ? saved : 'auto';
    } catch {
      return 'auto';
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => computeIsDark(themeMode));

  // Audio, Camera & UI Modals
  const [audioMuted, setAudioMuted] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraPresetMode>('cinematic');
  const [inspectedTileId, setInspectedTileId] = useState<number | null>(null);
  const [openSheet, setOpenSheet] = useState<'none' | 'bank' | 'charts' | 'leaderboard'>('none');
  const [showTutorial, setShowTutorial] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth & Cloud Sync
  const [user, setUser] = useState<User | null>(null);
  const [cloudSyncing, setCloudSyncing] = useState(false);

  const timersRef = useRef<number[]>([]);
  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const scheduleTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Sync HTML .dark class + automatic dark mode listener
  useEffect(() => {
    const updateDark = () => {
      const darkNow = computeIsDark(themeMode);
      setIsDark(darkNow);
      document.documentElement.classList.toggle('dark', darkNow);
    };
    updateDark();
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // noop
    }

    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', updateDark);
    const clockCheck = window.setInterval(updateDark, 60_000);
    return () => {
      mq.removeEventListener('change', updateDark);
      window.clearInterval(clockCheck);
    };
  }, [themeMode]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        ensureUserProfile(nextUser, themeMode).catch(() => {});
      }
    });
    return () => {
      unsub();
      clearAllTimers();
      soundEngine.stopMusic();
    };
  }, [clearAllTimers, themeMode]);

  // Auto-save locally whenever match state updates (outside setup)
  useEffect(() => {
    if (gameState.phase !== 'setup') {
      saveGameLocally(gameState);
      setSavedLocalGame(gameState);
    }
  }, [gameState]);

  const handleCycleTheme = () => {
    soundEngine.playSfx('click');
    setThemeMode((prev) => (prev === 'auto' ? 'dark' : prev === 'dark' ? 'light' : 'auto'));
  };

  const handleToggleAudio = () => {
    const nextMuted = !audioMuted;
    setAudioMuted(nextMuted);
    soundEngine.setMusicEnabled(!nextMuted);
    soundEngine.setSfxEnabled(!nextMuted);
    soundEngine.setVoiceEnabled(!nextMuted);
  };

  const handleGoogleLogin = async () => {
    try {
      const loggedUser = await signInWithGoogle();
      showToast(`Masuk sebagai ${loggedUser.displayName || 'Akun Google'}. Cloud Sync aktif!`);
    } catch (err) {
      showToast(err instanceof Error ? `Login dibatalkan: ${err.message}` : 'Gagal masuk dengan Google.');
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    showToast('Keluar dari akun Google. Mode tamu offline aktif.');
  };

  const handleSyncFromCloud = async () => {
    if (!user) return;
    setCloudSyncing(true);
    try {
      const cloudSave = await loadSaveFromCloud(user);
      if (cloudSave && cloudSave.players.length > 0) {
        clearAllTimers();
        setGameState(cloudSave);
        saveGameLocally(cloudSave);
        showToast(`Progres Putaran ${cloudSave.round} berhasil dimuat dari Cloud!`);
      } else {
        showToast('Belum ada progres tersimpan di Cloud untuk akun ini.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal sinkronisasi dari Cloud.');
    } finally {
      setCloudSyncing(false);
    }
  };

  const syncCloudInBackground = useCallback(
    (nextState: GameState) => {
      if (!user || !navigator.onLine) return;
      setCloudSyncing(true);
      syncSaveToCloud(user, nextState)
        .catch(() => {})
        .finally(() => setCloudSyncing(false));
    },
    [user]
  );

  // --- START / RESUME MATCH ---

  const handleStartMatch = (config: MatchSetupConfig) => {
    clearAllTimers();
    soundEngine.unlockAndStartMusic();
    soundEngine.playSfx('buy');
    setLastSetupConfig(config);
    const fresh = createInitialGameState(config);
    setGameState(fresh);
    setInspectedTileId(null);
    setOpenSheet('none');

    const p1Char = getCharacterById(config.players[0].characterId);
    trackAnalyticsEvent('match_start', `${p1Char.title} (${config.mode}/${config.difficulty})`, 1, user);
    syncCloudInBackground(fresh);

    if (!hasCompletedTutorial()) {
      setShowTutorial(true);
    }
  };

  const handleResumeSaved = () => {
    if (!savedLocalGame) return;
    clearAllTimers();
    soundEngine.unlockAndStartMusic();
    soundEngine.playSfx('click');
    const safeState: GameState = {
      ...savedLocalGame,
      phase:
        savedLocalGame.phase === 'moving' || savedLocalGame.phase === 'rolling'
          ? 'ready_roll'
          : savedLocalGame.phase,
    };
    setGameState(safeState);
    showToast(`Melanjutkan permainan di Putaran ${safeState.round}`);
  };

  // --- CORE TURN ACTIONS ---

  const triggerRollSequence = useCallback(() => {
    soundEngine.unlockAndStartMusic();
    soundEngine.playSfx('dice');
    setInspectedTileId(null);

    setGameState((prev) => {
      if (prev.phase !== 'ready_roll') return prev;
      return { ...prev, phase: 'rolling', pendingAction: null };
    });

    scheduleTimer(() => {
      let hopDuration = 950;
      let moveVoice: string | undefined;

      setGameState((prev) => {
        if (prev.phase !== 'rolling') return prev;
        const { nextState, steps, voiceText } = executeDiceRoll(prev);
        moveVoice = voiceText;
        hopDuration = Math.max(550, Math.min(2100, steps * 185 + 280));
        const activeP = prev.players[prev.activePlayerIndex];
        if (activeP && !activeP.isAI) {
          trackAnalyticsEvent('dice_roll', `${activeP.name} melempar ${steps}`, steps, user);
        }
        return nextState;
      });

      soundEngine.playSfx('hop');
      if (moveVoice) soundEngine.speakIndonesia(moveVoice);

      scheduleTimer(() => {
        setGameState((prev) => {
          if (prev.phase !== 'moving') return prev;
          const { nextState, voiceText } = resolveLandingTile(prev);
          if (nextState.visualPulse?.type === 'price_hike') {
            soundEngine.playSfx('hike');
          } else if (nextState.visualPulse?.type === 'ott') {
            soundEngine.playSfx('ott');
          } else if (nextState.visualPulse?.type === 'subsidy') {
            soundEngine.playSfx('subsidy');
          } else if (nextState.visualPulse?.type === 'bankrupt') {
            soundEngine.playSfx('bankrupt');
          }
          if (voiceText) soundEngine.speakIndonesia(voiceText);
          return nextState;
        });
      }, hopDuration);
    }, 820);
  }, [scheduleTimer, user]);

  const handleEndTurn = useCallback(() => {
    soundEngine.playSfx('click');
    setGameState((prev) => {
      const next = advanceToNextTurn(prev);
      if (next.phase === 'event_modal' && next.activeEvent) {
        soundEngine.playSfx('hike');
        if (next.activeEvent.voiceAnnouncement) {
          soundEngine.speakIndonesia(next.activeEvent.voiceAnnouncement);
        }
      }
      if (next.phase === 'game_over') {
        soundEngine.playSfx('win');
        const human = next.players.find((p) => !p.isAI) || next.players[0];
        const finalScore = calculateCompositeScore(human, next.tilesOwnership, next.economy);
        trackAnalyticsEvent('match_end', `Selesai Putaran ${next.round}`, finalScore, user);
      }
      syncCloudInBackground(next);
      return next;
    });
  }, [syncCloudInBackground, user]);

  const handleBuyTile = (useJalurCepat: boolean) => {
    setGameState((prev) => {
      const { nextState, voiceText, analyticsType } = buyTileAction(prev, useJalurCepat);
      if (analyticsType === 'ott_caught') {
        soundEngine.playSfx('ott');
        showToast('OTT! Transaksi Jalur Cepat ketahuan! Masuk Pemeriksaan.');
      } else {
        soundEngine.playSfx('buy');
      }
      if (voiceText) soundEngine.speakIndonesia(voiceText);
      if (analyticsType) {
        trackAnalyticsEvent(analyticsType, useJalurCepat ? 'Beli Aset Jalur Cepat' : 'Beli Aset Resmi', 1, user);
      }
      return nextState;
    });
  };

  const handleChooseJalurKhusus = (choice: 'resmi' | 'cepat') => {
    setGameState((prev) => {
      const { nextState, voiceText, analyticsType } = resolveJalurKhususChoice(prev, choice);
      if (analyticsType === 'ott_caught') {
        soundEngine.playSfx('ott');
        showToast('OPERASI TANGKAP TANGAN! Denda berat & masuk Pemeriksaan.');
      } else if (nextState.visualPulse?.type === 'subsidy') {
        soundEngine.playSfx('subsidy');
      } else {
        soundEngine.playSfx('click');
      }
      if (voiceText) soundEngine.speakIndonesia(voiceText);
      trackAnalyticsEvent(
        analyticsType,
        choice === 'cepat' ? 'Memilih Jalur Cepat' : 'Memilih Jalur Resmi',
        1,
        user
      );
      return nextState;
    });
  };

  const handleApplyEvent = () => {
    soundEngine.playSfx('click');
    setGameState((prev) => {
      const next = applyActiveEventCard(prev);
      if (next.visualPulse?.type === 'price_hike') soundEngine.playSfx('hike');
      if (next.visualPulse?.type === 'ott') soundEngine.playSfx('ott');
      if (next.visualPulse?.type === 'subsidy') soundEngine.playSfx('subsidy');
      if (next.lastEventResult) showToast(next.lastEventResult);
      return next;
    });
  };

  const handleUpgradeTile = (tileId: number) => {
    soundEngine.playSfx('buy');
    setGameState((prev) => upgradeTileAction(prev, tileId));
  };

  const handleSellTile = (tileId: number) => {
    soundEngine.playSfx('click');
    setGameState((prev) => sellTileAction(prev, tileId));
  };

  const handleTakeLoan = (amount: number) => {
    soundEngine.playSfx('click');
    setGameState((prev) => takeBankLoanAction(prev, amount));
    trackAnalyticsEvent('loan_taken', `Pinjaman Bank Rp${amount}`, amount, user);
  };

  const handleRepayLoan = (amount: number) => {
    soundEngine.playSfx('buy');
    setGameState((prev) => repayBankLoanAction(prev, amount));
  };

  const handlePayBail = () => {
    soundEngine.playSfx('click');
    setGameState((prev) => payInspectionBail(prev));
  };

  const handleDismissAction = () => {
    soundEngine.playSfx('click');
    setGameState((prev) => ({
      ...prev,
      pendingAction: null,
    }));
  };

  // --- AI AUTOMATED TURN CONTROLLER ---
  useEffect(() => {
    const activePlayer = gameState.players[gameState.activePlayerIndex];
    if (!activePlayer || !activePlayer.isAI) return;
    if (gameState.phase === 'setup' || gameState.phase === 'game_over' || showTutorial) return;

    if (gameState.phase === 'ready_roll') {
      scheduleTimer(() => {
        triggerRollSequence();
      }, 900);
      return;
    }

    if (gameState.phase === 'event_modal' && gameState.activeEvent) {
      scheduleTimer(() => {
        setGameState((prev) => applyActiveEventCard(prev));
      }, 1700);
      return;
    }

    if (gameState.phase === 'jalur_khusus' && gameState.pendingAction) {
      scheduleTimer(() => {
        const decision = decideAIAction(gameState);
        setGameState((prev) => {
          const { nextState, voiceText } = resolveJalurKhususChoice(
            prev,
            decision.action === 'jalur_cepat' ? 'cepat' : 'resmi'
          );
          if (nextState.visualPulse?.type === 'ott') soundEngine.playSfx('ott');
          if (voiceText) soundEngine.speakIndonesia(voiceText);
          return nextState;
        });
      }, 1050);
      return;
    }

    if (gameState.phase === 'tile_action') {
      scheduleTimer(() => {
        if (gameState.pendingAction && !gameState.pendingAction.resolved) {
          const decision = decideAIAction(gameState);
          setGameState((prev) => {
            if (decision.action === 'loan_and_buy' && decision.loanAmount) {
              const withLoan = takeBankLoanAction(prev, decision.loanAmount);
              return buyTileAction(withLoan, false).nextState;
            }
            if (decision.action === 'buy_resmi') return buyTileAction(prev, false).nextState;
            if (decision.action === 'buy_cepat') return buyTileAction(prev, true).nextState;
            if (decision.action === 'upgrade' && prev.pendingAction) {
              return upgradeTileAction(prev, prev.pendingAction.tileId);
            }
            if (decision.action === 'bail') return payInspectionBail(prev);
            return { ...prev, pendingAction: null };
          });
        } else {
          handleEndTurn();
        }
      }, 950);
    }
  }, [gameState, showTutorial, scheduleTimer, triggerRollSequence, handleEndTurn]);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#F6F7F9] dark:bg-[#0F141D] text-slate-900 dark:text-slate-100">
      {/* FULL-VIEWPORT 3D INDONESIAN SATIRE BOARD DIORAMA */}
      <div className="absolute inset-0 z-0">
        <BoardScene3D
          gameState={gameState}
          isDark={isDark}
          cameraMode={cameraMode}
          onSelectTile={(tileId) => {
            soundEngine.playSfx('click');
            setInspectedTileId((prev) => (prev === tileId ? null : tileId));
          }}
        />
      </div>

      {/* OFFLINE BANNER */}
      <OfflineIndicator />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-40 max-w-[90vw] px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shadow-lg text-center">
          {toast}
        </div>
      )}

      {/* TOP COMPACT MACRO HUD */}
      {gameState.phase !== 'setup' && (
        <TopMacroBar
          round={gameState.round}
          maxRounds={gameState.maxRounds}
          turnCount={gameState.turnCount}
          economy={gameState.economy}
          themeMode={themeMode}
          onCycleTheme={handleCycleTheme}
          audioMuted={audioMuted}
          onToggleAudio={handleToggleAudio}
          user={user}
          cloudSyncing={cloudSyncing}
          onGoogleLogin={handleGoogleLogin}
          onLogout={handleLogout}
          onOpenLobby={() => {
            clearAllTimers();
            setGameState((prev) => ({ ...prev, phase: 'setup' }));
          }}
        />
      )}

      {/* COLLAPSIBLE BOTTOM CONTROL DOCK */}
      {gameState.phase !== 'setup' && gameState.phase !== 'game_over' && (
        <BottomControlDock
          gameState={gameState}
          cameraMode={cameraMode}
          onToggleCameraMode={() => {
            soundEngine.playSfx('click');
            setCameraMode((m) => (m === 'cinematic' ? 'overview' : 'cinematic'));
          }}
          onRollDice={triggerRollSequence}
          onEndTurn={handleEndTurn}
          onOpenBank={() => {
            soundEngine.playSfx('click');
            setOpenSheet('bank');
          }}
          onOpenCharts={() => {
            soundEngine.playSfx('click');
            setOpenSheet('charts');
          }}
          onOpenLeaderboard={() => {
            soundEngine.playSfx('click');
            setOpenSheet('leaderboard');
          }}
          onOpenTutorial={() => {
            soundEngine.playSfx('click');
            setShowTutorial(true);
          }}
        />
      )}

      {/* TILE ACTION, JALUR KHUSUS, EVENT CARD & TILE INSPECTOR */}
      {gameState.phase !== 'setup' && gameState.phase !== 'game_over' && (
        <TileActionModal
          gameState={gameState}
          inspectedTileId={inspectedTileId}
          onCloseInspect={() => setInspectedTileId(null)}
          onBuyTile={handleBuyTile}
          onUpgradeTile={handleUpgradeTile}
          onChooseJalurKhusus={handleChooseJalurKhusus}
          onPayBail={handlePayBail}
          onApplyEvent={handleApplyEvent}
          onDismissAction={handleDismissAction}
        />
      )}

      {/* SETUP & LOBBY OVERLAY */}
      {gameState.phase === 'setup' && (
        <SetupLobbyModal
          hasSavedGame={!!savedLocalGame && savedLocalGame.phase !== 'setup'}
          savedRound={savedLocalGame?.round}
          user={user}
          onResumeSaved={handleResumeSaved}
          onStartMatch={handleStartMatch}
          onOpenTutorial={() => setShowTutorial(true)}
          onOpenLeaderboard={() => setOpenSheet('leaderboard')}
          onGoogleLogin={handleGoogleLogin}
          onSyncFromCloud={handleSyncFromCloud}
          cloudLoading={cloudSyncing}
        />
      )}

      {/* BANK & PORTFOLIO SHEET */}
      {openSheet === 'bank' && (
        <BankPortfolioSheet
          gameState={gameState}
          onClose={() => setOpenSheet('none')}
          onTakeLoan={handleTakeLoan}
          onRepayLoan={handleRepayLoan}
          onUpgradeTile={handleUpgradeTile}
          onSellTile={handleSellTile}
        />
      )}

      {/* ECONOMY FLUCTUATION CHARTS & BEHAVIOR ANALYTICS */}
      {openSheet === 'charts' && (
        <EconomyChartsSheet gameState={gameState} onClose={() => setOpenSheet('none')} />
      )}

      {/* REAL-TIME GLOBAL LEADERBOARD */}
      {openSheet === 'leaderboard' && (
        <LeaderboardSheet currentUserId={user?.uid} onClose={() => setOpenSheet('none')} />
      )}

      {/* INTERACTIVE BEGINNER TUTORIAL */}
      {showTutorial && (
        <InteractiveTutorial
          onComplete={() => {
            markTutorialCompleted();
            trackAnalyticsEvent('tutorial_complete', 'Menyelesaikan Tutorial Pemula', 1, user);
            setShowTutorial(false);
          }}
          onClose={() => setShowTutorial(false)}
        />
      )}

      {/* GAME OVER VICTORY / BANKRUPTCY MODAL */}
      {gameState.phase === 'game_over' && (
        <GameOverModal
          gameState={gameState}
          user={user}
          onGoogleLogin={handleGoogleLogin}
          onRestart={() => handleStartMatch(lastSetupConfig)}
          onBackToLobby={() => setGameState((prev) => ({ ...prev, phase: 'setup' }))}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MonopoliRakyatApp />
    </ErrorBoundary>
  );
}

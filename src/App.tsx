import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bike,
  Bluetooth,
  BluetoothConnected,
  ChevronDown,
  ChevronUp,
  Flag,
  Flame,
  Gamepad2,
  Gauge,
  HelpCircle,
  MapPin,
  Mountain,
  Play,
  RotateCcw,
  Sun,
  Zap,
} from 'lucide-react';
import { WahooKickrDriver, type KickrStatus } from './ble/wahooKickr';
import { ZwiftClickDriver, type ZwiftClickStatus } from './ble/zwiftClick';
import { ElevationMinimap } from './components/ElevationMinimap';
import { JapanRoadCanvas } from './components/JapanRoadCanvas';
import { FinishCountdown, LandmarkToast } from './components/RideCallouts';
import { QuizOverlay } from './components/QuizOverlay';
import { DETOUR_PRESETS, JLPT_N3_QUESTIONS, shuffleQuestionChoices } from './data/jlptN3Questions';
import { getSegmentAtDistance, getSmoothedGradeAtDistance, JAPAN_ROUTES } from './data/routes';
import { splitLandmark } from './utils/landmarks';
import { useWakeLock } from './hooks/useWakeLock';
import type {
  ClickButton,
  DetourState,
  GamePhase,
  JapanRoute,
  JlptQuestion,
  PendingQuizGesture,
  RideStats,
} from './types/game';
import { calculateCyclingSpeedMs, computeKickrTargetGrade } from './utils/physics';

const DOUBLE_CLICK_WINDOW_MS = 480;
const MIN_GEAR = 1;
const MAX_GEAR = 24;
const NEUTRAL_GEAR = 12;

const INITIAL_DETOUR: DetourState = {
  active: false,
  labelJp: '',
  labelEn: '',
  remainingMeters: 0,
  totalMeters: 0,
  extraGradePercent: 0,
  extraCrr: 0,
};

const INITIAL_STATS: RideStats = {
  distanceMeters: 0,
  elapsedSeconds: 0,
  elevationGainMeters: 0,
  questionsAnswered: 0,
  questionsCorrect: 0,
  currentStreak: 0,
  bestStreak: 0,
  detoursTriggered: 0,
  xp: 0,
};

export function App() {
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [selectedRoute, setSelectedRoute] = useState<JapanRoute>(JAPAN_ROUTES[0]);
  const wakeLock = useWakeLock(phase === 'riding' || phase === 'quiz');

  // Hardware & Simulator state
  const [kickrStatus, setKickrStatus] = useState<KickrStatus>('disconnected');
  const [kickrName, setKickrName] = useState<string>('');
  const [clickStatus, setClickStatus] = useState<ZwiftClickStatus>('disconnected');
  const [clickBattery, setClickBattery] = useState<number | null>(null);
  const [simMode, setSimMode] = useState<boolean>(true);
  const [bleLogs, setBleLogs] = useState<string[]>([]);
  const [showBleLog, setShowBleLog] = useState<boolean>(false);

  // Live Rider Telemetry
  const [simPower, setSimPower] = useState<number>(195);
  const [simCadence, setSimCadence] = useState<number>(84);
  const [livePower, setLivePower] = useState<number>(0);
  const [liveCadence, setLiveCadence] = useState<number>(0);
  const [virtualGear, setVirtualGear] = useState<number>(NEUTRAL_GEAR);

  // Gameplay state
  const [stats, setStats] = useState<RideStats>(INITIAL_STATS);
  const [detour, setDetour] = useState<DetourState>(INITIAL_DETOUR);
  const [activeQuestion, setActiveQuestion] = useState<JlptQuestion | null>(null);
  const [pendingGesture, setPendingGesture] = useState<PendingQuizGesture | null>(null);
  const [quizResult, setQuizResult] = useState<{ chosenIndex: number; isCorrect: boolean } | null>(null);
  const [passedCheckpoints, setPassedCheckpoints] = useState<number[]>([]);
  const [detourCheckpoints, setDetourCheckpoints] = useState<number[]>([]);

  const triggeredCheckpointsRef = useRef<Set<number>>(new Set());
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());
  const gestureTimerRef = useRef<number | null>(null);
  const pendingGestureRef = useRef<PendingQuizGesture | null>(null);
  const activeCheckpointRef = useRef<number | null>(null);

  const appendLog = useCallback((msg: string) => {
    setBleLogs((prev) => [msg, ...prev].slice(0, 30));
  }, []);

  // Quiz checkpoints along the route
  const quizCheckpoints = useMemo(() => {
    const cps: number[] = [];
    for (
      let d = selectedRoute.quizIntervalMeters;
      d < selectedRoute.totalDistanceMeters - 150;
      d += selectedRoute.quizIntervalMeters
    ) {
      cps.push(d);
    }
    return cps;
  }, [selectedRoute]);

  const currentSegment = useMemo(
    () => getSegmentAtDistance(selectedRoute, stats.distanceMeters),
    [selectedRoute, stats.distanceMeters]
  );

  const smoothedRouteGrade = useMemo(
    () => getSmoothedGradeAtDistance(selectedRoute, stats.distanceMeters, 100),
    [selectedRoute, stats.distanceMeters]
  );

  const effectivePower = kickrStatus === 'connected' ? livePower : simMode ? simPower : 0;
  const effectiveCadence = kickrStatus === 'connected' ? liveCadence : simMode ? (simPower > 0 ? simCadence : 0) : 0;

  const totalGradePercent = Math.min(
    10.0,
    smoothedRouteGrade + (detour.active ? detour.extraGradePercent : 0)
  );
  const totalCrr = 0.004 + (detour.active ? detour.extraCrr : 0);

  const speedKmh = useMemo(() => {
    const vMs = calculateCyclingSpeedMs(effectivePower, totalGradePercent, totalCrr);
    return Math.round(vMs * 3.6 * 10) / 10;
  }, [effectivePower, totalGradePercent, totalCrr]);

  // Drivers
  const kickrRef = useRef<WahooKickrDriver | null>(null);
  const clickRef = useRef<ZwiftClickDriver | null>(null);

  // Pick next JLPT N3 question
  const pickNextQuestion = useCallback((): JlptQuestion => {
    let pool = JLPT_N3_QUESTIONS.filter((q) => !usedQuestionIdsRef.current.has(q.id));
    if (pool.length === 0) {
      usedQuestionIdsRef.current.clear();
      pool = JLPT_N3_QUESTIONS;
    }
    const q = pool[Math.floor(Math.random() * pool.length)];
    usedQuestionIdsRef.current.add(q.id);
    return shuffleQuestionChoices(q);
  }, []);

  const triggerQuiz = useCallback(
    (checkpointMeters?: number) => {
      if (phase !== 'riding') return;
      activeCheckpointRef.current = checkpointMeters ?? null;
      setPendingGesture(null);
      pendingGestureRef.current = null;
      setQuizResult(null);
      setActiveQuestion(pickNextQuestion());
      setPhase('quiz');
    },
    [phase, pickNextQuestion]
  );

  const submitQuizAnswer = useCallback(
    (chosenIndex: 0 | 1 | 2 | 3) => {
      if (!activeQuestion || quizResult) return;
      if (gestureTimerRef.current) {
        window.clearTimeout(gestureTimerRef.current);
        gestureTimerRef.current = null;
      }
      pendingGestureRef.current = null;
      setPendingGesture(null);

      const isCorrect = chosenIndex === activeQuestion.correctIndex;
      setQuizResult({ chosenIndex, isCorrect });

      const cp = activeCheckpointRef.current;

      setStats((prev) => {
        const nextStreak = isCorrect ? prev.currentStreak + 1 : 0;
        return {
          ...prev,
          questionsAnswered: prev.questionsAnswered + 1,
          questionsCorrect: prev.questionsCorrect + (isCorrect ? 1 : 0),
          currentStreak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          detoursTriggered: prev.detoursTriggered + (isCorrect ? 0 : 1),
          xp: prev.xp + (isCorrect ? 100 + nextStreak * 20 : 15),
        };
      });

      if (cp !== null) {
        if (isCorrect) {
          setPassedCheckpoints((prev) => [...prev, cp]);
        } else {
          setDetourCheckpoints((prev) => [...prev, cp]);
        }
      }
      // No auto-dismiss: user must click to continue (see dismissAnswer)
    },
    [activeQuestion, quizResult]
  );

  const dismissAnswer = useCallback(() => {
    // Apply detour only now so resistance changes after the user has read the result
    if (quizResult && !quizResult.isCorrect) {
      const preset = DETOUR_PRESETS[Math.floor(Math.random() * DETOUR_PRESETS.length)];
      setDetour({
        active: true,
        labelJp: preset.labelJp,
        labelEn: preset.labelEn,
        remainingMeters: preset.distanceMeters,
        totalMeters: preset.distanceMeters,
        extraGradePercent: preset.extraGradePercent,
        extraCrr: preset.extraCrr,
      });
    }
    setActiveQuestion(null);
    setQuizResult(null);
    setPhase('riding');
  }, [quizResult]);

  // Handle Zwift Click button press (either gear shift when riding, or 1-2x answer select during quiz)
  const handleZwiftButton = useCallback(
    (button: ClickButton) => {
      if (phase === 'riding') {
        // Virtual gear shifting
        setVirtualGear((g) => {
          const next = button === 'up' ? Math.min(MAX_GEAR, g + 1) : Math.max(MIN_GEAR, g - 1);
          return next;
        });
        return;
      }

      if (phase === 'quiz' && quizResult) {
        // Result is showing — any button press dismisses it
        dismissAnswer();
        return;
      }

      if (phase === 'quiz' && !quizResult) {
        // Virtual shifting is PAUSED; 1-2 clicks on Up or Down selects A/B/C/D
        const current = pendingGestureRef.current;

        if (current && current.direction === button && current.count === 1) {
          // Second click on same button within window -> immediately select B (1) or D (3)
          if (gestureTimerRef.current) {
            window.clearTimeout(gestureTimerRef.current);
            gestureTimerRef.current = null;
          }
          const finalIndex: 0 | 1 | 2 | 3 = button === 'up' ? 1 : 3;
          submitQuizAnswer(finalIndex);
          return;
        }

        // First click (or switched direction): start/restart double-click window
        if (gestureTimerRef.current) {
          window.clearTimeout(gestureTimerRef.current);
        }

        const nextPending: PendingQuizGesture = {
          direction: button,
          count: 1,
          expiresAt: Date.now() + DOUBLE_CLICK_WINDOW_MS,
          durationMs: DOUBLE_CLICK_WINDOW_MS,
        };
        pendingGestureRef.current = nextPending;
        setPendingGesture(nextPending);

        gestureTimerRef.current = window.setTimeout(() => {
          const finalIndex: 0 | 1 | 2 | 3 = button === 'up' ? 0 : 2;
          submitQuizAnswer(finalIndex);
        }, DOUBLE_CLICK_WINDOW_MS);
      }
    },
    [phase, quizResult, submitQuizAnswer, dismissAnswer]
  );

  // Keep latest handleZwiftButton in ref for BLE callback
  const handleZwiftButtonRef = useRef(handleZwiftButton);
  useEffect(() => {
    handleZwiftButtonRef.current = handleZwiftButton;
  }, [handleZwiftButton]);

  // Initialize BLE drivers once
  useEffect(() => {
    kickrRef.current = new WahooKickrDriver({
      onStatusChange: (status, msg) => {
        setKickrStatus(status);
        if (status === 'connected' && msg) {
          setKickrName(msg);
          setSimMode(false);
        }
        if (msg) appendLog(msg);
      },
      onTelemetry: (t) => {
        setLivePower(t.powerWatts);
        setLiveCadence(t.cadenceRpm);
      },
      onLog: appendLog,
    });

    clickRef.current = new ZwiftClickDriver({
      onStatusChange: (status, msg) => {
        setClickStatus(status);
        if (msg) appendLog(msg);
      },
      onButtonPress: (btn) => {
        handleZwiftButtonRef.current(btn);
      },
      onBatteryLevel: (pct) => setClickBattery(pct),
      onLog: appendLog,
    });

    return () => {
      kickrRef.current?.disconnect();
      clickRef.current?.disconnect();
    };
  }, [appendLog]);

  // Sync simulation parameters to Wahoo Kickr whenever grade, detour, or virtual gear changes
  useEffect(() => {
    if (kickrStatus !== 'connected' || phase === 'menu' || phase === 'finished') return;
    const kickrGrade = computeKickrTargetGrade(
      smoothedRouteGrade,
      detour.active ? detour.extraGradePercent : 0,
      virtualGear,
      NEUTRAL_GEAR
    );
    void kickrRef.current?.setSimulationParameters(kickrGrade, totalCrr);
  }, [kickrStatus, phase, smoothedRouteGrade, detour.active, detour.extraGradePercent, virtualGear, totalCrr]);

  // Keyboard shortcuts for Simulator / Desk Testing & Esc to return to menu
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase !== 'menu') {
        e.preventDefault();
        if (phase === 'quiz' && quizResult) {
          // Result screen is up — Esc dismisses it (same as the Continue button)
          dismissAnswer();
          return;
        }
        if (gestureTimerRef.current) {
          window.clearTimeout(gestureTimerRef.current);
          gestureTimerRef.current = null;
        }
        pendingGestureRef.current = null;
        setPendingGesture(null);
        setActiveQuestion(null);
        setQuizResult(null);
        setPhase('menu');
        return;
      }
      if (phase !== 'riding' && phase !== 'quiz') return;
      if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZwiftButtonRef.current('up');
      } else if (e.key === 'ArrowDown' || e.key === '-') {
        e.preventDefault();
        handleZwiftButtonRef.current('down');
      } else if (phase === 'quiz' && !quizResult && ['1', '2', '3', '4'].includes(e.key)) {
        submitQuizAnswer((Number(e.key) - 1) as 0 | 1 | 2 | 3);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, quizResult, submitQuizAnswer, dismissAnswer]);

  // Main 100ms Ride Simulation Loop
  useEffect(() => {
    if (phase !== 'riding') return;

    const tickMs = 100;
    const dt = tickMs / 1000;

    const interval = window.setInterval(() => {
      const speedMs = speedKmh / 3.6;
      const deltaMeters = speedMs * dt;

      setStats((prev) => {
        const nextDist = Math.min(selectedRoute.totalDistanceMeters, prev.distanceMeters + deltaMeters);
        const climbDelta =
          currentSegment.gradePercent > 0 ? (deltaMeters * currentSegment.gradePercent) / 100 : 0;

        // Check if we crossed a quiz checkpoint
        for (const cp of quizCheckpoints) {
          if (nextDist >= cp && !triggeredCheckpointsRef.current.has(cp)) {
            triggeredCheckpointsRef.current.add(cp);
            window.setTimeout(() => triggerQuiz(cp), 0);
            break;
          }
        }

        if (nextDist >= selectedRoute.totalDistanceMeters) {
          window.setTimeout(() => setPhase('finished'), 0);
        }

        return {
          ...prev,
          distanceMeters: nextDist,
          elapsedSeconds: prev.elapsedSeconds + dt,
          elevationGainMeters: prev.elevationGainMeters + climbDelta,
          xp: prev.xp + deltaMeters * 0.1,
        };
      });

      setDetour((prev) => {
        if (!prev.active) return prev;
        const rem = prev.remainingMeters - deltaMeters;
        if (rem <= 0) {
          return INITIAL_DETOUR;
        }
        return { ...prev, remainingMeters: rem };
      });
    }, tickMs);

    return () => window.clearInterval(interval);
  }, [phase, speedKmh, selectedRoute, currentSegment.gradePercent, quizCheckpoints, triggerQuiz]);

  const startRide = () => {
    triggeredCheckpointsRef.current.clear();
    usedQuestionIdsRef.current.clear();
    setStats(INITIAL_STATS);
    setDetour(INITIAL_DETOUR);
    setPassedCheckpoints([]);
    setDetourCheckpoints([]);
    setVirtualGear(NEUTRAL_GEAR);
    setActiveQuestion(null);
    setQuizResult(null);
    setPhase('riding');
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const nextQuizDist = quizCheckpoints.find((cp) => cp > stats.distanceMeters);
  const metersToNextQuiz = nextQuizDist ? Math.max(0, Math.round(nextQuizDist - stats.distanceMeters)) : null;

  const nextLandmark = selectedRoute.segments.find((s) => s.landmark && s.startMeters > stats.distanceMeters);

  return (
    <div className={`${phase === 'menu' ? 'min-h-screen' : 'h-dvh min-h-[640px]'} bg-slate-950 text-slate-100 flex flex-col`}>
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-rose-600 flex items-center justify-center shadow-md">
            <Bike className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-white">Jitensha N3</h1>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-800 text-rose-300 font-medium">
                自転車 × JLPT N3
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {phase === 'menu'
                ? 'Cycle across Japan · Answer JLPT N3 with Zwift Click'
                : `${selectedRoute.nameEn} (${selectedRoute.nameJp}) · ${currentSegment.landmark ?? ''}`}
            </p>
          </div>
        </div>

        {/* Hardware & Sim Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {wakeLock.isLocked && (
            <span
              title="Screen Wake Lock active — display will stay awake"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-500/15 border border-emerald-500/30 text-emerald-300"
            >
              <Sun className="w-3.5 h-3.5" />
              Screen Awake
            </span>
          )}
          <button
            type="button"
            onClick={() =>
              kickrStatus === 'connected' ? kickrRef.current?.disconnect() : void kickrRef.current?.connect()
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              kickrStatus === 'connected'
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-sky-500/60'
            }`}
          >
            {kickrStatus === 'connected' ? (
              <BluetoothConnected className="w-3.5 h-3.5" />
            ) : (
              <Bluetooth className="w-3.5 h-3.5" />
            )}
            {kickrStatus === 'connected'
              ? `Kickr: ${kickrName || 'Connected'}`
              : kickrStatus === 'connecting'
              ? 'Connecting Kickr...'
              : 'Connect Wahoo Kickr'}
          </button>

          <button
            type="button"
            onClick={() =>
              clickStatus === 'connected' ? clickRef.current?.disconnect() : void clickRef.current?.connect()
            }
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              clickStatus === 'connected'
                ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-sky-500/60'
            }`}
          >
            {clickStatus === 'connected' ? (
              <BluetoothConnected className="w-3.5 h-3.5" />
            ) : (
              <Bluetooth className="w-3.5 h-3.5" />
            )}
            {clickStatus === 'connected'
              ? `Zwift Click${clickBattery !== null ? ` (${clickBattery}%)` : ''}`
              : clickStatus === 'connecting'
              ? 'Connecting Click...'
              : 'Connect Zwift Click'}
          </button>

          <button
            type="button"
            onClick={() => setSimMode((v) => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              simMode
                ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                : 'bg-slate-800 border-slate-700 text-slate-400'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Sim Mode: {simMode ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setShowBleLog((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              showBleLog
                ? 'bg-slate-700 border-slate-500 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
            }`}
          >
            BLE Log ({bleLogs.length})
          </button>

          {phase !== 'menu' && (
            <button
              type="button"
              onClick={() => setPhase('menu')}
              className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 cursor-pointer"
            >
              Routes
            </button>
          )}
        </div>
      </header>

      {/* MENU PHASE */}
      {phase === 'menu' && (
        <main className="flex-1 max-w-5xl w-full mx-auto p-6 flex flex-col gap-6">
          <div className="bg-gradient-to-br from-slate-900 to-slate-900/60 border border-slate-800 rounded-2xl p-6">
            <h2 className="text-2xl font-bold text-white mb-2">Choose Your Route Across Japan</h2>
            <p className="text-sm text-slate-300 max-w-2xl">
              Pedal on your Wahoo Kickr, shift virtual gears with your Zwift Click, and tackle JLPT N3
              checkpoints along the way. Answer with 1–2 clicks on Up (▲) or Down (▼). Miss a question and
              you’ll be forced onto an off-road detour with a temporary resistance spike!
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5">
              {JAPAN_ROUTES.map((route) => {
                const isSelected = selectedRoute.id === route.id;
                const minG = Math.min(...route.segments.map((s) => s.gradePercent));
                const maxG = Math.max(...route.segments.map((s) => s.gradePercent));
                return (
                  <button
                    key={route.id}
                    type="button"
                    onClick={() => setSelectedRoute(route)}
                    className={`text-left rounded-xl p-4 border transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'bg-slate-800/95 border-rose-500 ring-2 ring-rose-500/30'
                        : 'bg-slate-900/80 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-rose-400">{route.region}</span>
                        <span className="text-xs font-mono text-slate-400">
                          {(route.totalDistanceMeters / 1000).toFixed(1)} km
                        </span>
                      </div>
                      <div className="text-lg font-bold text-white">{route.nameEn}</div>
                      <div className="text-xs text-slate-400 mb-2">{route.nameJp}</div>
                      <p className="text-xs text-slate-300 leading-relaxed mb-3">{route.description}</p>
                    </div>
                    <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-800 text-slate-400">
                      <span>
                        Grade: {minG > 0 ? `+${minG}` : minG}% to +{maxG}%
                      </span>
                      <span>Quiz every {route.quizIntervalMeters}m</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="text-xs text-slate-400 space-y-1">
                <div>
                  <strong className="text-slate-200">Zwift Click Controls:</strong> Riding = ▲/▼ shifts
                  virtual gears (1–24) · Quiz = ▲ (A), ▲▲ (B), ▼ (C), ▼▼ (D)
                </div>
                <div>
                  <strong className="text-slate-200">Keyboard Fallback:</strong> ↑ / ↓ arrows (or 1–4
                  during quizzes)
                </div>
              </div>
              <button
                type="button"
                onClick={startRide}
                className="flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-base shadow-lg cursor-pointer transition"
              >
                <Play className="w-5 h-5" />
                Start Ride · 出発！
              </button>
            </div>
          </div>

          {bleLogs.length > 0 && (
            <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-400">
              <div className="text-slate-300 font-semibold mb-1">Bluetooth Log</div>
              {bleLogs.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
            </div>
          )}
        </main>
      )}

      {/* RIDING / QUIZ / FINISHED PHASE */}
      {phase !== 'menu' && (
        <main className="flex-1 min-h-0 flex flex-col w-full p-2 gap-2">
          {/* Viewport */}
          <div className="relative flex-1 min-h-[360px] rounded-2xl overflow-hidden border border-slate-800 shadow-2xl bg-slate-900">
            <JapanRoadCanvas
              route={selectedRoute}
              phase={phase}
              distanceMeters={stats.distanceMeters}
              speedKmh={speedKmh}
              cadenceRpm={effectiveCadence}
              gradePercent={totalGradePercent}
              detour={detour}
              quizCheckpoints={quizCheckpoints}
            />

            {/* Stays mounted behind the quiz so the announcement doesn't replay afterwards */}
            {phase !== 'finished' && currentSegment.landmark && (
              <LandmarkToast key={currentSegment.startMeters} name={currentSegment.landmark} />
            )}
            {phase === 'riding' && (
              <FinishCountdown remainingMeters={selectedRoute.totalDistanceMeters - stats.distanceMeters} />
            )}

            {/* Top HUD Overlay */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
              {/* Telemetry Strip */}
              <div className="flex flex-wrap items-center gap-2 bg-slate-950/75 backdrop-blur-xs border border-slate-800 rounded-xl px-3 py-2">
                <Metric icon={<Zap className="w-4 h-4 text-amber-400" />} label="Power" value={`${effectivePower} W`} />
                <Metric icon={<Gauge className="w-4 h-4 text-sky-400" />} label="Speed" value={`${speedKmh.toFixed(1)} km/h`} />
                <Metric icon={<RotateCcw className="w-4 h-4 text-emerald-400" />} label="Cadence" value={`${effectiveCadence} rpm`} />
                <Metric
                  icon={<Mountain className="w-4 h-4 text-rose-400" />}
                  label="Grade"
                  value={`${totalGradePercent >= 0 ? '+' : ''}${totalGradePercent.toFixed(1)}%`}
                  highlight={detour.active}
                />
                <div className="pl-2 border-l border-slate-700 flex items-center gap-1.5">
                  <span className="text-[11px] uppercase tracking-wider text-slate-400">Gear</span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/20 border border-sky-500/40 text-sky-200 font-mono font-bold text-base lg:text-xl">
                    {virtualGear}/{MAX_GEAR}
                  </span>
                </div>
              </div>

              {/* Right HUD: Streak, XP & Next Quiz */}
              <div className="flex items-center gap-2 bg-slate-950/75 backdrop-blur-xs border border-slate-800 rounded-xl px-3 py-2">
                <div className="flex items-center gap-1 text-sm lg:text-base font-semibold text-amber-300">
                  <Flame className="w-4 h-4" />
                  <span>{stats.currentStreak}</span>
                </div>
                <div className="text-sm lg:text-base font-mono text-emerald-300 pl-2 border-l border-slate-700">
                  {Math.round(stats.xp)} XP
                </div>
                <div className="text-sm lg:text-base tabular-nums text-slate-300 pl-2 border-l border-slate-700">
                  {formatTime(stats.elapsedSeconds)}
                </div>
                {nextLandmark && (
                  <div className="flex items-center gap-1 text-sm lg:text-base text-sky-200 pl-2 border-l border-slate-700">
                    <Flag className="w-3.5 h-3.5" />
                    <span>
                      {splitLandmark(nextLandmark.landmark ?? '').jp || nextLandmark.landmark} in{' '}
                      {Math.max(0, Math.round(nextLandmark.startMeters - stats.distanceMeters))}m
                    </span>
                  </div>
                )}
                {metersToNextQuiz !== null && (
                  <div className="flex items-center gap-1 text-sm lg:text-base text-rose-300 pl-2 border-l border-slate-700">
                    <MapPin className="w-3.5 h-3.5" />
                    <span>Quiz in {metersToNextQuiz}m</span>
                  </div>
                )}
              </div>
            </div>

            {/* Off-Road Detour Banner */}
            {detour.active && phase === 'riding' && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-amber-950/90 border-2 border-amber-500 rounded-xl px-4 py-2.5 flex items-center gap-3 shadow-xl">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 animate-bounce" />
                <div>
                  <div className="text-sm font-bold text-amber-200">
                    OFF-ROAD DETOUR: {detour.labelEn} ({detour.labelJp})
                  </div>
                  <div className="text-xs text-amber-300/90">
                    Resistance spike +{detour.extraGradePercent}% ·{' '}
                    <span className="font-mono font-bold">{Math.ceil(detour.remainingMeters)}m</span> left to
                    rejoin main route
                  </div>
                </div>
              </div>
            )}

            {/* Quiz Modal Overlay */}
            {phase === 'quiz' && activeQuestion && (
              <QuizOverlay
                question={activeQuestion}
                pendingGesture={pendingGesture}
                selectedResult={quizResult}
                onSelectChoice={submitQuizAnswer}
                onDismissAnswer={dismissAnswer}
              />
            )}

            {/* Finish Overlay */}
            {phase === 'finished' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-xs animate-finish-card">
                <div className="max-w-md w-full bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center shadow-2xl">
                  <Award className="w-12 h-12 text-amber-400 mx-auto mb-2" />
                  <h2 className="text-2xl font-bold text-white">完走おめでとう！Stage Complete!</h2>
                  <p className="text-sm text-slate-400 mb-4">
                    {selectedRoute.nameEn} ({selectedRoute.nameJp})
                  </p>
                  <div className="grid grid-cols-2 gap-3 text-left bg-slate-800/70 rounded-xl p-4 mb-5 text-sm">
                    <div>
                      <div className="text-xs text-slate-400">Distance</div>
                      <div className="font-bold text-white">
                        {(stats.distanceMeters / 1000).toFixed(2)} km
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Time</div>
                      <div className="font-bold text-white">{formatTime(stats.elapsedSeconds)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">JLPT N3 Accuracy</div>
                      <div className="font-bold text-emerald-300">
                        {stats.questionsCorrect}/{stats.questionsAnswered} (
                        {stats.questionsAnswered > 0
                          ? Math.round((stats.questionsCorrect / stats.questionsAnswered) * 100)
                          : 0}
                        %)
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Detours Survived</div>
                      <div className="font-bold text-amber-300">{stats.detoursTriggered}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Best Streak</div>
                      <div className="font-bold text-white">{stats.bestStreak}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-400">Total XP</div>
                      <div className="font-bold text-sky-300">{Math.round(stats.xp)} XP</div>
                    </div>
                  </div>
                  <div className="flex gap-3 justify-center">
                    <button
                      type="button"
                      onClick={startRide}
                      className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-sm cursor-pointer"
                    >
                      Ride Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhase('menu')}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
                    >
                      Choose Route
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Elevation Profile */}
          <ElevationMinimap
            route={selectedRoute}
            distanceMeters={stats.distanceMeters}
            quizCheckpoints={quizCheckpoints}
            passedCheckpoints={passedCheckpoints}
            detourCheckpoints={detourCheckpoints}
          />

          {showBleLog && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-300 max-h-36 overflow-y-auto">
              <div className="text-slate-400 font-semibold mb-1">Live BLE Log</div>
              {bleLogs.length === 0 ? (
                <div className="text-slate-500">No BLE events yet.</div>
              ) : (
                bleLogs.map((l, i) => <div key={i}>{l}</div>)
              )}
            </div>
          )}

          {/* Simulator / Zwift Click Desk Controls */}
          {simMode && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Sim Power:</span>
                  <input
                    type="range"
                    min={0}
                    max={450}
                    step={5}
                    value={simPower}
                    onChange={(e) => setSimPower(Number(e.target.value))}
                    className="w-28 accent-amber-400"
                  />
                  <span className="font-mono w-12 text-amber-300">{simPower} W</span>
                </label>

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <span>Cadence:</span>
                  <input
                    type="range"
                    min={40}
                    max={120}
                    step={2}
                    value={simCadence}
                    onChange={(e) => setSimCadence(Number(e.target.value))}
                    className="w-24 accent-emerald-400"
                  />
                  <span className="font-mono w-14 text-emerald-300">{simCadence} rpm</span>
                </label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 mr-1">Sim Zwift Click:</span>
                <button
                  type="button"
                  onClick={() => handleZwiftButton('up')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                  Up (+)
                </button>
                <button
                  type="button"
                  onClick={() => handleZwiftButton('down')}
                  className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                  Down (-)
                </button>
                {phase === 'riding' && (
                  <button
                    type="button"
                    onClick={() => triggerQuiz()}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer ml-2"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    Quiz Now
                  </button>
                )}
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}

function Metric({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center gap-1.5 pr-2 border-r border-slate-800 last:border-r-0">
      {icon}
      <div>
        <div className="text-[11px] uppercase tracking-wider text-slate-300 leading-none">{label}</div>
        <div
          className={`text-base lg:text-2xl font-mono font-bold leading-tight tabular-nums ${
            highlight ? 'text-amber-300' : 'text-white'
          }`}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

export default App;

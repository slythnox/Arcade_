/** ARCADE_ v1.2.2 */
"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { getGameBySlug, createGameInstance } from "@/games/registry";
import { GameEngine } from "@/engine/GameEngine";
import type { SessionReplay } from "@/engine/GameSession";
import type { GameStatus, GameAction, HudMetric, SessionOutcome } from "@/core/types/game";
import { seedFromDateString } from "@/core/math/random";
import { CRTOverlay } from "../environment/CRTOverlay";
import { SteamLaunchOverlay } from "./SteamLaunchOverlay";
import {
  recordGameSessionEnd,
  loadPlayerStats,
  saveBestScoreIfHigher,
  getTodayDateKey,
  saveLastReplay,
  loadLastReplay,
} from "@/lib/storage/gameProgress";
import { loadPlayerSettings, savePlayerSettings } from "@/lib/storage/settings";
import { getAudioManager } from "@/engine/audio/AudioManager";
import { track } from "@/lib/analytics/tracker";
import { formatScore } from "@/core/utils";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Home,
  Sliders,
  ChevronDown,
  ChevronUp,
  Target,
  BookOpen,
  Cpu,
  Keyboard,
  BatteryCharging,
  Wifi,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Gamepad2,
  Tv,
  Calendar,
  Film,
  Square,
  Trophy,
} from "lucide-react";

/* ─────────────── 4-Way & 8-Way Radial Directional Navigation Dial ─────────────── */
const RadialNavigationDial: React.FC<{
  onAction: (action: GameAction, isPressed: boolean) => void;
  showHints?: boolean;
}> = ({ onAction, showHints = false }) => {
  const dialRef = useRef<HTMLDivElement>(null);
  const [knobPos, setKnobPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [activeDirs, setActiveDirs] = useState<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const activeDirsRef = useRef<{ up: boolean; down: boolean; left: boolean; right: boolean }>({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const isDraggingRef = useRef(false);

  const handlePointer = useCallback(
    (clientX: number, clientY: number) => {
      if (!dialRef.current) return;
      const rect = dialRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dx = clientX - centerX;
      const dy = clientY - centerY;
      const distance = Math.hypot(dx, dy);
      const maxRadius = 32;

      const newDirs = {
        up: false,
        down: false,
        left: false,
        right: false,
      };

      if (distance > 7) {
        if (dx > 7) newDirs.right = true;
        if (dx < -7) newDirs.left = true;
        if (dy < -7) newDirs.up = true;
        if (dy > 7) newDirs.down = true;
      }

      const clampedDist = Math.min(distance, maxRadius);
      const angleRad = Math.atan2(dy, dx);
      const knobX = distance === 0 ? 0 : Math.cos(angleRad) * clampedDist;
      const knobY = distance === 0 ? 0 : Math.sin(angleRad) * clampedDist;

      setKnobPos({ x: knobX, y: knobY });

      const prev = activeDirsRef.current;
      if (newDirs.up !== prev.up) onAction("MOVE_UP", newDirs.up);
      if (newDirs.down !== prev.down) onAction("MOVE_DOWN", newDirs.down);
      if (newDirs.left !== prev.left) onAction("MOVE_LEFT", newDirs.left);
      if (newDirs.right !== prev.right) onAction("MOVE_RIGHT", newDirs.right);

      activeDirsRef.current = newDirs;
      setActiveDirs(newDirs);
    },
    [onAction]
  );

  const onPointerDown = (e: React.PointerEvent) => {
    try {
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    } catch {}
    isDraggingRef.current = true;
    handlePointer(e.clientX, e.clientY);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (isDraggingRef.current) {
      handlePointer(e.clientX, e.clientY);
    }
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (isDraggingRef.current) {
      try {
        (e.target as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
      isDraggingRef.current = false;
      setKnobPos({ x: 0, y: 0 });
      const prev = activeDirsRef.current;
      if (prev.up) onAction("MOVE_UP", false);
      if (prev.down) onAction("MOVE_DOWN", false);
      if (prev.left) onAction("MOVE_LEFT", false);
      if (prev.right) onAction("MOVE_RIGHT", false);
      const cleared = { up: false, down: false, left: false, right: false };
      activeDirsRef.current = cleared;
      setActiveDirs(cleared);
    }
  };

  const hasAnyActive = activeDirs.up || activeDirs.down || activeDirs.left || activeDirs.right;

  return (
    <div
      ref={dialRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      style={{
        position: "relative",
        width: "100px",
        height: "100px",
        borderRadius: "50%",
        backgroundColor: "#161a24",
        backgroundImage: "radial-gradient(circle at center, #242c3d 0%, #161a24 60%, #0d1017 100%)",
        border: "2px solid #2e3b52",
        boxShadow: "inset 0 2px 10px rgba(0,0,0,0.8), 0 4px 14px rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        touchAction: "none",
        cursor: "grab",
        userSelect: "none",
      }}
    >
      {/* SVG Concentric Gauge, 4 Cardinal Chevrons & Glowing Vector Line */}
      <svg
        width="100"
        height="100"
        viewBox="0 0 100 100"
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        {/* Concentric rings */}
        <circle cx="50" cy="50" r="44" fill="none" stroke="#2a384f" strokeWidth="1.2" opacity="0.6" />
        <circle cx="50" cy="50" r="34" fill="none" stroke="#32435d" strokeWidth="1" strokeDasharray="4 2" opacity="0.4" />
        <circle cx="50" cy="50" r="25" fill="none" stroke="#222f42" strokeWidth="1.5" opacity="0.8" />
        <circle cx="50" cy="50" r="16" fill="none" stroke="#182333" strokeWidth="1" opacity="0.5" />

        {/* Vector Line Indicator from center to active knob */}
        {hasAnyActive && (
          <line
            x1="50"
            y1="50"
            x2={50 + knobPos.x * 1.15}
            y2={50 + knobPos.y * 1.15}
            stroke="#ffffff"
            strokeWidth="2.0"
            strokeLinecap="round"
            filter="drop-shadow(0 0 4px #4de8e8)"
          />
        )}

        {/* Cardinal Direction Hints when switching */}
        {showHints && (
          <g fill="#ffd84d" fontSize="7" fontFamily="var(--font-mono)" fontWeight="900" textAnchor="middle">
            <text x="50" y="24">UP</text>
            <text x="50" y="82">DN</text>
            <text x="24" y="52.5">LT</text>
            <text x="76" y="52.5">RT</text>
          </g>
        )}

        {/* Top Chevron (Up) */}
        <path
          d="M 45 13 L 50 7 L 55 13"
          stroke={activeDirs.up ? "#ffffff" : "rgba(255, 255, 255, 0.45)"}
          strokeWidth={activeDirs.up ? "2.5" : "1.8"}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={activeDirs.up ? "drop-shadow(0 0 6px #4de8e8)" : undefined}
        />

        {/* Bottom Chevron (Down) */}
        <path
          d="M 45 87 L 50 93 L 55 87"
          stroke={activeDirs.down ? "#ffffff" : "rgba(255, 255, 255, 0.45)"}
          strokeWidth={activeDirs.down ? "2.5" : "1.8"}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={activeDirs.down ? "drop-shadow(0 0 6px #4de8e8)" : undefined}
        />

        {/* Left Chevron (Left) */}
        <path
          d="M 13 45 L 7 50 L 13 55"
          stroke={activeDirs.left ? "#ffffff" : "rgba(255, 255, 255, 0.45)"}
          strokeWidth={activeDirs.left ? "2.5" : "1.8"}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={activeDirs.left ? "drop-shadow(0 0 6px #4de8e8)" : undefined}
        />

        {/* Right Chevron (Right) */}
        <path
          d="M 87 45 L 93 50 L 87 55"
          stroke={activeDirs.right ? "#ffffff" : "rgba(255, 255, 255, 0.45)"}
          strokeWidth={activeDirs.right ? "2.5" : "1.8"}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter={activeDirs.right ? "drop-shadow(0 0 6px #4de8e8)" : undefined}
        />
      </svg>

      {/* Central Metallic Thumb Hub / Knob */}
      <div
        style={{
          width: "38px",
          height: "38px",
          borderRadius: "50%",
          backgroundColor: "#182030",
          backgroundImage: "radial-gradient(circle at center, #2a3854 0%, #172030 50%, #0d131f 100%)",
          border: "2px solid #3b4d6e",
          boxShadow: "0 3px 12px rgba(0,0,0,0.8), inset 0 1px 3px rgba(255,255,255,0.2)",
          transform: `translate(${knobPos.x}px, ${knobPos.y}px)`,
          transition: isDraggingRef.current ? "none" : "transform 0.15s cubic-bezier(0.2, 0.9, 0.3, 1)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        {/* Inner concentric ring with central indicator dot */}
        <div
          style={{
            width: "18px",
            height: "18px",
            borderRadius: "50%",
            backgroundColor: "#0d131f",
            border: "1px solid #233045",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              width: "5px",
              height: "5px",
              borderRadius: "50%",
              backgroundColor: hasAnyActive ? "#4de8e8" : "rgba(255,255,255,0.5)",
              boxShadow: hasAnyActive ? "0 0 6px #4de8e8" : "none",
            }}
          />
        </div>
      </div>
    </div>
  );
};

export interface GameShellProps {
  gameSlug: string;
  /** "labs" applies purple accent and LABS EXPERIMENT branding. Defaults to "arcade". */
  mode?: "arcade" | "labs";
}

export const GameShell: React.FC<GameShellProps> = ({ gameSlug, mode = "arcade" }) => {
  const game = getGameBySlug(gameSlug);
  const isLabs = mode === "labs";
  const accentColor = isLabs ? "#a879ff" : "#ffd84d";
  const accentGlow = isLabs ? "rgba(168, 121, 255, 0.3)" : "rgba(255, 216, 77, 0.3)";
  const accentBg = isLabs ? "rgba(168, 121, 255, 0.1)" : "rgba(255, 216, 77, 0.1)";
  const accentBorder = isLabs ? "rgba(168, 121, 255, 0.3)" : "rgba(255, 216, 77, 0.3)";
  const specsLabel = isLabs ? "LABS EXPERIMENT" : "CARTRIDGE SPECS";
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [status, setStatus] = useState<GameStatus>("running");
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [lines, setLines] = useState<number | undefined>(undefined);
  const [lives, setLives] = useState<number | undefined>(undefined);
  const [customMetrics, setCustomMetrics] = useState<HudMetric[]>([]);
  const [outcome, setOutcome] = useState<SessionOutcome>("none");
  const [isNewRecord, setIsNewRecord] = useState(false);
  const [isReplaying, setIsReplaying] = useState(false);
  const [savedReplay, setSavedReplay] = useState<SessionReplay | null>(null);
  const [dailyMode, setDailyMode] = useState(false);
  const [dailyBestScore, setDailyBestScore] = useState(0);
  const [activeSeed, setActiveSeed] = useState<number>(1337);
  const [showTouchOverride, setShowTouchOverride] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [crtEnabled, setCrtEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [stageSize, setStageSize] = useState<{ width: number; height: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [highScore, setHighScore] = useState(0);

  const dailyModeRef = useRef(false);
  const dailyKeyRef = useRef<string>(getTodayDateKey());
  const runRecordedRef = useRef(false);
  const [showSteamLaunch, setShowSteamLaunch] = useState(false);
  const [clockTime, setClockTime] = useState("");
  const [hasCartridgeError, setHasCartridgeError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  // Accordion state for sidebar game guide dropdown (closed by default)
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  // Mobile controller layout state ('classic' = 4-way DPad + A/B; 'dpad-4btn' = 4-way DPad + 4-button cluster)
  const [controlLayout, setControlLayout] = useState<"classic" | "dpad-4btn">("classic");
  const [isLayoutDropdownOpen, setIsLayoutDropdownOpen] = useState(false);
  const [showLayoutHint, setShowLayoutHint] = useState(false);
  const hintTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleSwitchLayout = useCallback((layout: "classic" | "dpad-4btn") => {
    setControlLayout(layout);
    setIsLayoutDropdownOpen(false);
    setShowLayoutHint(true);
    if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    hintTimerRef.current = setTimeout(() => {
      setShowLayoutHint(false);
    }, 2800);
  }, []);

  // Clock for Steam Big Picture Deck UI
  useEffect(() => {
    const updateTime = () => {
      const d = new Date();
      setClockTime(d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  // Settings & Fullscreen listener
  useEffect(() => {
    const settings = loadPlayerSettings();
    const audio = getAudioManager();
    audio.setVolume(settings.volume);
    audio.setMuted(!settings.soundEnabled);
    setIsMuted(!settings.soundEnabled);
    setCrtEnabled(settings.crtEnabled || settings.scanlinesEnabled);
    setReducedMotion(settings.reducedMotion);

    if (game) {
      const stats = loadPlayerStats();
      const todayKey = getTodayDateKey();
      dailyKeyRef.current = todayKey;
      setHighScore(stats.highScores[game.id] || 0);
      setDailyBestScore(stats.bestDailyScores?.[game.id]?.[todayKey] || 0);
      setSavedReplay(loadLastReplay(game.id));
    }

    const handleFullscreenChange = () => {
      const isFull = !!document.fullscreenElement;
      setIsFullscreen(isFull);
      if (!isFull) {
        setShowSteamLaunch(false);
      }
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", handleFullscreenChange);
  }, [game]);

  // Aspect-ratio preserving responsive stage measurement & DPR sync
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const LOGICAL_WIDTH = 600;
    const LOGICAL_HEIGHT = 700;

    const updateStageMetrics = () => {
      const cw = Math.max(1, viewport.clientWidth - 4);
      const ch = Math.max(1, viewport.clientHeight - 4);
      const scale = Math.min(cw / LOGICAL_WIDTH, ch / LOGICAL_HEIGHT);
      const fittedW = Math.max(1, Math.floor(LOGICAL_WIDTH * scale));
      const fittedH = Math.max(1, Math.floor(LOGICAL_HEIGHT * scale));
      setStageSize((prev) =>
        prev && prev.width === fittedW && prev.height === fittedH ? prev : { width: fittedW, height: fittedH }
      );

      if (engineRef.current) {
        const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
        engineRef.current.resize(LOGICAL_WIDTH, LOGICAL_HEIGHT, dpr);
      }
    };

    updateStageMetrics();

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateStageMetrics) : null;
    observer?.observe(viewport);
    window.addEventListener("resize", updateStageMetrics);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateStageMetrics);
    };
  }, [hasCartridgeError, isFullscreen, controlLayout]);

  // Instant Auto-Start on Mount
  useEffect(() => {
    if (!game || !canvasRef.current) return;
    let cancelled = false;
    setHasCartridgeError(false);

    if (engineRef.current) {
      engineRef.current.destroy();
      engineRef.current = null;
    }

    try {
      const params =
        typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
      const isDailyParam = params?.get("mode") === "daily";
      const explicitSeed = params?.get("seed");
      const todayKey = getTodayDateKey();
      dailyKeyRef.current = todayKey;

      let initialSeed = 1337;
      if (isDailyParam) {
        initialSeed = seedFromDateString(`${todayKey}:${game.id}`);
        dailyModeRef.current = true;
        setDailyMode(true);
      } else if (explicitSeed && Number.isFinite(Number(explicitSeed))) {
        initialSeed = Math.abs(Math.floor(Number(explicitSeed))) || 1337;
        dailyModeRef.current = false;
        setDailyMode(false);
      } else {
        // Fresh client-side run seed when launching interactively
        if (typeof window !== "undefined" && typeof window.crypto?.getRandomValues === "function") {
          const buf = new Uint32Array(1);
          window.crypto.getRandomValues(buf);
          initialSeed = (buf[0] % 999999) + 1;
        } else {
          initialSeed = (Date.now() % 999999) + 1;
        }
        dailyModeRef.current = false;
        setDailyMode(false);
      }

      runRecordedRef.current = false;
      setOutcome("none");
      setIsNewRecord(false);
      setActiveSeed(initialSeed);

      const engine = new GameEngine({
        canvas: canvasRef.current,
        gameId: game.id,
        seed: initialSeed,
        pixelSize: 2,
        logicalWidth: 600,
        logicalHeight: 700,
      });
      engineRef.current = engine;

      const session = engine.getSession();
      session.subscribe((s) => {
        if (cancelled) return;
        setStatus(s.status);
        setScore(s.score);
        setLevel(s.level);
        setLines(s.hasLinesMetric ? s.lines : undefined);
        setLives(s.hasLivesMetric ? s.lives : undefined);
        setCustomMetrics(s.customMetrics);
        setOutcome(s.outcome);
        setIsReplaying(s.isReplaying);
        setActiveSeed(s.seed);

        if (!s.isReplaying && s.status === "game-over" && !runRecordedRef.current) {
          runRecordedRef.current = true;
          const activeDailyKey = dailyModeRef.current ? dailyKeyRef.current : undefined;
          const resolvedOutcome = s.outcome === "none" ? "lost" : s.outcome;
          const { isNewHighScore, isNewDailyBest, stats } = recordGameSessionEnd(
            game.id,
            s.score,
            s.elapsedTime,
            resolvedOutcome,
            activeDailyKey
          );
          if (isNewHighScore) {
            setHighScore(s.score);
            setIsNewRecord(true);
          } else {
            setHighScore(stats.highScores[game.id] || 0);
          }
          if (activeDailyKey && isNewDailyBest) {
            setDailyBestScore(s.score);
          }
          const replay = s.exportReplay();
          if (replay.finalTick > 0) {
            saveLastReplay(game.id, replay);
            setSavedReplay(replay);
          }
          track("game_complete", { gameId: game.id, score: s.score, duration: s.elapsedTime });
        }
      });

      createGameInstance(game.id)
        .then((gameInstance) => {
          if (cancelled || !engineRef.current) return;
          if (gameInstance) {
            engine.loadGame(gameInstance);
            engine.start();
            track("game_start", { gameId: game.id });
          } else {
            setHasCartridgeError(true);
          }
        })
        .catch(() => {
          if (!cancelled) setHasCartridgeError(true);
        });
    } catch {
      setHasCartridgeError(true);
    }

    const unsubscribeAudio = getAudioManager().subscribeMuteChange((muted) => {
      setIsMuted(muted);
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        const nextMuted = getAudioManager().toggleMute();
        savePlayerSettings({ soundEnabled: !nextMuted });
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      cancelled = true;
      unsubscribeAudio();
      window.removeEventListener("keydown", handleKeyDown);
      if (engineRef.current) {
        const s = engineRef.current.getSession();
        if (!s.isReplaying && s.score > 0 && !runRecordedRef.current) {
          const activeDailyKey = dailyModeRef.current ? dailyKeyRef.current : undefined;
          saveBestScoreIfHigher(game.id, s.score, activeDailyKey);
          if (s.tickCount > 0) {
            saveLastReplay(game.id, s.exportReplay());
          }
        }
        engineRef.current.destroy();
        engineRef.current = null;
      }
    };
  }, [game, retryKey]);

  const handleToggleFullscreen = useCallback(() => {
    if (!containerRef.current) return;

    if (!document.fullscreenElement) {
      setShowSteamLaunch(true);
      containerRef.current.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  }, []);

  const handleTogglePause = () => {
    if (engineRef.current) {
      engineRef.current.togglePause();
      track(status === "running" ? "game_pause" : "game_start", { gameId: game?.id });
    }
  };

  const handleRestart = () => {
    if (engineRef.current && game) {
      const s = engineRef.current.getSession();
      if (!s.isReplaying && s.score > 0 && !runRecordedRef.current) {
        const activeDailyKey = dailyModeRef.current ? dailyKeyRef.current : undefined;
        const res = saveBestScoreIfHigher(game.id, s.score, activeDailyKey);
        setHighScore(res.highScore);
        if (s.tickCount > 0) {
          const rep = s.exportReplay();
          saveLastReplay(game.id, rep);
          setSavedReplay(rep);
        }
      }
      runRecordedRef.current = false;
      setOutcome("none");
      setIsNewRecord(false);
      const nextSeed = dailyModeRef.current
        ? seedFromDateString(`${dailyKeyRef.current}:${game.id}`)
        : typeof window !== "undefined" && typeof window.crypto?.getRandomValues === "function"
          ? ((() => {
              const buf = new Uint32Array(1);
              window.crypto.getRandomValues(buf);
              return (buf[0] % 999999) + 1;
            })())
          : (Date.now() % 999999) + 1;
      engineRef.current.restart(nextSeed);
      track("game_restart", { gameId: game.id });
    }
  };

  const handleToggleDailySeed = () => {
    if (!engineRef.current || !game) return;
    const nextDaily = !dailyMode;
    dailyModeRef.current = nextDaily;
    setDailyMode(nextDaily);
    runRecordedRef.current = false;
    setOutcome("none");
    setIsNewRecord(false);

    const todayKey = getTodayDateKey();
    dailyKeyRef.current = todayKey;

    const nextSeed = nextDaily
      ? seedFromDateString(`${todayKey}:${game.id}`)
      : typeof window !== "undefined" && typeof window.crypto?.getRandomValues === "function"
        ? ((() => {
            const buf = new Uint32Array(1);
            window.crypto.getRandomValues(buf);
            return (buf[0] % 999999) + 1;
          })())
        : (Date.now() % 999999) + 1;

    engineRef.current.restart(nextSeed);
  };

  const handleToggleReplay = () => {
    if (!engineRef.current || !game) return;
    if (engineRef.current.isPlayingReplay()) {
      engineRef.current.stopPlayback(false);
      setIsReplaying(false);
      return;
    }

    const liveSession = engineRef.current.getSession();
    const candidate =
      savedReplay ??
      (liveSession.tickCount > 0 && liveSession.replayInputs.length > 0
        ? liveSession.exportReplay()
        : null);
    if (!candidate) return;

    runRecordedRef.current = false;
    engineRef.current.startPlayback(candidate, () => {
      setIsReplaying(false);
    });
  };

  const handleToggleMute = () => {
    const nextMuted = getAudioManager().toggleMute();
    savePlayerSettings({ soundEnabled: !nextMuted });
  };

  // Virtual Touch Button Trigger routed through public InputManager API
  const triggerAction = (action: GameAction, isPressed: boolean) => {
    if (!engineRef.current) return;
    if (action === "PAUSE" && isPressed) {
      handleTogglePause();
      return;
    }
    if (action === "RESTART" && isPressed) {
      handleRestart();
      return;
    }

    engineRef.current.getInput().triggerAction(action, isPressed);
  };

  if (!game) {
    return <div style={{ color: "#EF4444" }}>Error: Cartridge not found.</div>;
  }

  const isPaused = status === "paused";

  return (
    <div
      ref={containerRef}
      className={`arcade-cockpit-stage ${isFullscreen ? "is-fullscreen steam-deck-mode" : ""}`}
      style={{
        width: "100%",
        maxWidth: isFullscreen ? "100vw" : "min(1920px, 98vw)",
        height: isFullscreen ? "100vh" : "calc(100vh - var(--header-height, 64px) - 16px)",
        maxHeight: isFullscreen ? "100vh" : "calc(100vh - var(--header-height, 64px) - 16px)",
        display: "flex",
        flexDirection: isFullscreen ? "column" : "row",
        justifyContent: "center",
        alignItems: "stretch",
        gap: isFullscreen ? "0" : "clamp(12px, 1.5vw, 24px)",
        padding: isFullscreen ? "0" : "0 clamp(8px, 1.5vw, 24px) 12px clamp(8px, 1.5vw, 24px)",
        boxSizing: "border-box",
        overflow: "hidden",
        backgroundColor: isFullscreen ? "#04060d" : "transparent",
      }}
    >
      {/* Mathematical Steam Big Picture Launch Overlay */}
      <SteamLaunchOverlay
        active={showSteamLaunch}
        gameTitle={game.name}
        onComplete={() => setShowSteamLaunch(false)}
      />

      {/* STEAM BIG PICTURE FULLSCREEN TOP BAR */}
      {isFullscreen && (
        <header
          style={{
            width: "100%",
            height: "44px",
            backgroundColor: "#060b18",
            borderBottom: "1px solid #1a2b4c",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 24px",
            boxSizing: "border-box",
            fontFamily: "var(--font-mono)",
            zIndex: 20,
          }}
        >
          {/* Deck OS Indicator */}
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: "#ffd84d",
                boxShadow: "0 0 10px #ffd84d",
              }}
            />
            <span style={{ fontSize: "12px", fontWeight: 900, color: "#FFFFFF", letterSpacing: "0.1em" }}>
              ARCADE DECK <span style={{ color: "#4de8e8" }}>// BIG PICTURE OS</span>
            </span>
          </div>

          {/* Center Game Status */}
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <span style={{ fontSize: "13px", fontWeight: 900, color: "#FFFFFF", letterSpacing: "0.08em" }}>
              {game.name.toUpperCase()}
            </span>
            <span
              style={{
                fontSize: "11px",
                fontWeight: 800,
                color: "#ffd84d",
                backgroundColor: "rgba(255, 216, 77, 0.1)",
                padding: "2px 8px",
                border: "1px solid rgba(255, 216, 77, 0.3)",
                borderRadius: "4px",
              }}
            >
              SCORE: {formatScore(score)}
            </span>
          </div>

          {/* Right Deck Info & Exit */}
          <div style={{ display: "flex", alignItems: "center", gap: "16px", fontSize: "12px", color: "var(--color-text-dim)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Wifi size={14} color="#4de8e8" />
              <BatteryCharging size={14} color="#4de8e8" />
            </div>
            <span style={{ color: "#FFFFFF", fontWeight: 700 }}>{clockTime}</span>
            <button
              onClick={handleToggleFullscreen}
              title="Exit Fullscreen [ESC]"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                backgroundColor: "#101b30",
                border: "1px solid #233860",
                color: "#4de8e8",
                padding: "4px 10px",
                fontSize: "11px",
                fontFamily: "var(--font-mono)",
                fontWeight: 800,
                cursor: "pointer",
                borderRadius: "4px",
              }}
            >
              <Minimize2 size={12} />
              <span>EXIT DECK</span>
            </button>
          </div>
        </header>
      )}

      {/* 1. LEFT SIDE: Info, Stats, & Dropdown Objective/Guide */}
      {!isFullscreen && (
        <aside
          className="arcade-info-box"
          style={{
            width: "clamp(240px, 18vw, 320px)",
            minWidth: "220px",
            maxWidth: "340px",
            backgroundColor: "#080e1c",
            border: "1px solid #1a2b4c",
            borderRadius: "8px",
            boxShadow: "0 8px 32px rgba(0, 0, 0, 0.6)",
            padding: "16px",
            display: "flex",
            flexDirection: "column",
            boxSizing: "border-box",
            overflowY: "auto",
            maxHeight: "100%",
          }}
        >
          {/* Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontFamily: "var(--font-mono)",
              fontSize: "11px",
              fontWeight: 900,
              color: accentColor,
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              marginBottom: "14px",
              borderBottom: "1px solid #1a2b4c",
              paddingBottom: "8px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Sliders size={13} color={accentColor} />
              <span>{specsLabel}</span>
            </div>
            <span
              style={{
                fontSize: "9px",
                color: accentColor,
                backgroundColor: accentBg,
                padding: "2px 6px",
                border: `1px solid ${accentBorder}`,
                borderRadius: "3px",
              }}
            >
              {(game.subcategory || game.genre).toUpperCase().replace("-", " ")}
            </span>
          </div>

          {/* Go to Home Page Button */}
          <Link
            href="/"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              width: "100%",
              padding: "10px 14px",
              backgroundColor: "#101b30",
              color: "#FFFFFF",
              border: "1px solid #233860",
              boxShadow: "0 2px 10px rgba(0, 0, 0, 0.3)",
              fontFamily: "var(--font-mono)",
              fontSize: "11px",
              fontWeight: 800,
              letterSpacing: "0.05em",
              textDecoration: "none",
              marginBottom: "14px",
              borderRadius: "6px",
              transition: "all 0.15s ease",
            }}
          >
            <Home size={14} color="#ffd84d" />
            <span>EXPLORE CARTRIDGES</span>
          </Link>

          {/* Scoreboard Metrics */}
          <div
            style={{
              backgroundColor: "rgba(6, 11, 24, 0.8)",
              border: "1px solid #1a2b4c",
              borderRadius: "6px",
              padding: "12px",
              marginBottom: "14px",
              fontFamily: "var(--font-mono)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "2px" }}>
              <span style={{ fontSize: "10px", color: "var(--color-text-dim)", textTransform: "uppercase" }}>
                CURRENT SCORE
              </span>
              {outcome !== "none" && (
                <span
                  data-testid="session-outcome-badge"
                  style={{
                    fontSize: "9px",
                    fontWeight: 900,
                    padding: "1px 6px",
                    borderRadius: "3px",
                    color: outcome === "won" ? "#04060d" : "#ffffff",
                    backgroundColor: outcome === "won" ? "#4ade80" : "#ff5c8a",
                    letterSpacing: "0.06em",
                  }}
                >
                  {outcome === "won" ? "VICTORY" : "GAME OVER"}
                </span>
              )}
            </div>
            <div
              data-testid="sidebar-score"
              style={{
                fontSize: "26px",
                fontWeight: 900,
                color: accentColor,
                letterSpacing: "0.05em",
                textShadow: `0 0 12px ${accentGlow}`,
                lineHeight: 1.1,
                marginBottom: "8px",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span>{formatScore(score)}</span>
              {isNewRecord && (
                <span
                  style={{
                    fontSize: "9px",
                    color: "#04060d",
                    backgroundColor: "#ffd84d",
                    padding: "2px 5px",
                    borderRadius: "3px",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "3px",
                  }}
                >
                  <Trophy size={9} /> BEST
                </span>
              )}
            </div>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "10px 14px",
                justifyContent: "space-between",
                fontSize: "12px",
                borderTop: "1px solid #1a2b4c",
                paddingTop: "8px",
              }}
            >
              <div>
                <span style={{ color: "var(--color-text-dim)", fontSize: "10px", display: "block" }}>BEST</span>
                <span style={{ color: "#FFFFFF", fontWeight: 700 }}>{formatScore(Math.max(score, highScore))}</span>
              </div>
              <div>
                <span style={{ color: "var(--color-text-dim)", fontSize: "10px", display: "block" }}>LEVEL</span>
                <span style={{ color: "#4de8e8", fontWeight: 700 }}>{level}</span>
              </div>
              {lines !== undefined && (
                <div>
                  <span style={{ color: "var(--color-text-dim)", fontSize: "10px", display: "block" }}>LINES</span>
                  <span style={{ color: "#ff5c8a", fontWeight: 700 }}>{lines}</span>
                </div>
              )}
              {lives !== undefined && (
                <div>
                  <span style={{ color: "var(--color-text-dim)", fontSize: "10px", display: "block" }}>LIVES</span>
                  <span style={{ color: "#ff5c8a", fontWeight: 700 }}>{lives}</span>
                </div>
              )}
              {customMetrics.map((metric) => {
                const metricColor =
                  metric.accent === "pink"
                    ? "#ff5c8a"
                    : metric.accent === "yellow"
                      ? "#ffd84d"
                      : metric.accent === "purple"
                        ? "#a879ff"
                        : metric.accent === "green"
                          ? "#4ade80"
                          : "#4de8e8";
                return (
                  <div key={metric.label}>
                    <span style={{ color: "var(--color-text-dim)", fontSize: "10px", display: "block" }}>
                      {metric.label.toUpperCase()}
                    </span>
                    <span style={{ color: metricColor, fontWeight: 700 }}>{metric.value}</span>
                  </div>
                );
              })}
            </div>

            {/* Daily Seed & Deterministic Replay Controls */}
            <div
              style={{
                borderTop: "1px solid #1a2b4c",
                marginTop: "10px",
                paddingTop: "8px",
                display: "flex",
                flexDirection: "column",
                gap: "6px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "10px" }}>
                <span style={{ color: "#94a3b8" }} data-testid="active-seed-label">
                  SEED <strong style={{ color: dailyMode ? "#4de8e8" : "#cbd5e1" }}>#{activeSeed}</strong>
                </span>
                {dailyMode && (
                  <span style={{ color: "#4de8e8", fontSize: "9px", fontWeight: 700 }}>
                    DAILY BEST: {formatScore(Math.max(score, dailyBestScore))}
                  </span>
                )}
              </div>
              <div style={{ display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  onClick={handleToggleDailySeed}
                  aria-label="Toggle Daily Seed"
                  aria-pressed={dailyMode}
                  style={{
                    flex: 1,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "5px",
                    padding: "5px 8px",
                    fontSize: "10px",
                    fontWeight: 800,
                    fontFamily: "var(--font-mono)",
                    borderRadius: "4px",
                    cursor: "pointer",
                    backgroundColor: dailyMode ? "rgba(77, 232, 232, 0.16)" : "#101b30",
                    color: dailyMode ? "#4de8e8" : "#cbd5e1",
                    border: `1px solid ${dailyMode ? "#4de8e8" : "#233860"}`,
                  }}
                >
                  <Calendar size={11} />
                  <span>{dailyMode ? "DAILY ON" : "DAILY SEED"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleReplay}
                  disabled={!isReplaying && !savedReplay && status === "idle"}
                  aria-label={isReplaying ? "Stop Replay" : "Watch Replay"}
                  style={{
                    flex: 1,
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "5px",
                    padding: "5px 8px",
                    fontSize: "10px",
                    fontWeight: 800,
                    fontFamily: "var(--font-mono)",
                    borderRadius: "4px",
                    cursor: !isReplaying && !savedReplay && status === "idle" ? "not-allowed" : "pointer",
                    opacity: !isReplaying && !savedReplay && status === "idle" ? 0.45 : 1,
                    backgroundColor: isReplaying ? "rgba(255, 92, 138, 0.2)" : "#101b30",
                    color: isReplaying ? "#ff5c8a" : "#ffd84d",
                    border: `1px solid ${isReplaying ? "#ff5c8a" : "#233860"}`,
                  }}
                >
                  {isReplaying ? <Square size={10} /> : <Film size={11} />}
                  <span>{isReplaying ? "STOP REPLAY" : "REPLAY"}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Interactive Dropdown: Game Guide & Mission Objective */}
          <div
            style={{
              backgroundColor: "rgba(6, 11, 24, 0.8)",
              border: "1px solid #1a2b4c",
              borderRadius: "6px",
              overflow: "hidden",
              marginBottom: "14px",
            }}
          >
            <button
              onClick={() => setIsGuideOpen(!isGuideOpen)}
              style={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "10px 12px",
                backgroundColor: "#101b30",
                border: "none",
                color: "#FFFFFF",
                cursor: "pointer",
                fontFamily: "var(--font-mono)",
                fontSize: "11px",
                fontWeight: 800,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Target size={13} color="#ff5c8a" />
                <span>MISSION & PURPOSE</span>
              </div>
              {isGuideOpen ? <ChevronUp size={14} color="#4de8e8" /> : <ChevronDown size={14} color="#4de8e8" />}
            </button>

            {isGuideOpen && (
              <div
                style={{
                  padding: "12px",
                  fontSize: "12px",
                  color: "var(--color-text-dim)",
                  lineHeight: 1.5,
                  maxHeight: "220px",
                  overflowY: "auto",
                  borderTop: "1px solid #1a2b4c",
                }}
              >
                {/* Tagline / Purpose */}
                <div style={{ marginBottom: "10px" }}>
                  <div style={{ color: "#ffd84d", fontWeight: 800, fontSize: "11px", textTransform: "uppercase", marginBottom: "3px", display: "flex", alignItems: "center", gap: "4px" }}>
                    <BookOpen size={11} /> Primary Objective:
                  </div>
                  <p style={{ margin: 0, color: "#e2e8f0", fontSize: "12px" }}>
                    {game.tagline}
                  </p>
                </div>

                {/* Detailed Description */}
                <div style={{ marginBottom: "10px" }}>
                  <div style={{ color: "#4de8e8", fontWeight: 800, fontSize: "11px", textTransform: "uppercase", marginBottom: "3px" }}>
                    How to Play:
                  </div>
                  <p style={{ margin: 0, color: "#94a3b8", fontSize: "11px" }}>
                    {game.description}
                  </p>
                </div>

                {/* Mathematical Concept */}
                {game.math && (
                  <div style={{ borderTop: "1px solid #1a2b4c", paddingTop: "8px" }}>
                    <div style={{ color: "#a879ff", fontWeight: 800, fontSize: "11px", textTransform: "uppercase", marginBottom: "3px", display: "flex", alignItems: "center", gap: "4px" }}>
                      <Cpu size={11} /> Math Foundation:
                    </div>
                    <div style={{ color: "#cbd5e1", fontSize: "11px", fontWeight: 700 }}>
                      {game.math.title}
                    </div>
                    <p style={{ margin: 0, color: "#64748b", fontSize: "10px" }}>
                      {game.math.summary}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Key Bindings Cheatsheet */}
          <div style={{ fontFamily: "var(--font-mono)", flex: "1 0 auto" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "10px",
                color: "#94a3b8",
                textTransform: "uppercase",
                marginBottom: "8px",
              }}
            >
              <Keyboard size={12} color="#ffd84d" />
              <span>KEYBOARD CONTROLS</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", fontSize: "11px" }}>
              {game.controls.keyboard.map((c, idx) => (
                <div key={idx} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <kbd
                    style={{
                      color: "#ffd84d",
                      backgroundColor: "#060b18",
                      padding: "2px 6px",
                      border: "1px solid #1a2b4c",
                      borderRadius: "3px",
                      fontSize: "10px",
                      fontWeight: 800,
                    }}
                  >
                    {c.key}
                  </kbd>
                  <span style={{ color: "var(--color-text-dim)", fontSize: "11px" }}>
                    {c.description.replace("Change Snake Heading", "Move").replace("Move Grid Cursor", "Move")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Footer info */}
          <div
            style={{
              borderTop: "1px solid #1a2b4c",
              paddingTop: "10px",
              marginTop: "12px",
              fontSize: "10px",
              fontFamily: "var(--font-mono)",
              color: "#64748b",
              textAlign: "center",
            }}
          >
            {game.name.toUpperCase()} • ARCADE EDITION
          </div>
        </aside>
      )}

      {/* 2. CENTER STAGE: Game Monitor, Icon Sub-Bar, & Mobile Touch Controls */}
      <main
        className="arcade-center-main"
        style={{
          flex: 1,
          width: isFullscreen ? "100%" : "auto",
          maxWidth: isFullscreen ? "100%" : "min(1360px, 100%)",
          height: isFullscreen ? "calc(100vh - 84px)" : "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          boxSizing: "border-box",
          minWidth: 0,
        }}
      >
        {/* Top Control Sub-Bar: Clean Icon-Only with Hover Tooltips */}
        <div
          style={{
            width: "100%",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            backgroundColor: "#080e1c",
            border: "1px solid #1a2b4c",
            borderRadius: "6px",
            boxShadow: "0 4px 20px rgba(0, 0, 0, 0.6)",
            padding: "8px 14px",
            marginBottom: "8px",
            fontFamily: "var(--font-mono)",
            boxSizing: "border-box",
          }}
        >
          {/* Left: Title, Live Level, Replay & Mobile Telemetry Pill */}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", minWidth: 0 }}>
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: isReplaying ? "#ff5c8a" : dailyMode ? "#4de8e8" : "#ffd84d",
                boxShadow: `0 0 8px ${isReplaying ? "#ff5c8a" : dailyMode ? "#4de8e8" : "#ffd84d"}`,
                flexShrink: 0,
              }}
            />
            <span
              style={{
                fontSize: "14px",
                fontWeight: 900,
                color: "#FFFFFF",
                letterSpacing: "0.06em",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {game.name.toUpperCase()}
            </span>
            <span
              style={{
                fontSize: "10px",
                fontWeight: 700,
                color: "#4de8e8",
                borderLeft: "1px solid #1a2b4c",
                paddingLeft: "8px",
                flexShrink: 0,
              }}
            >
              LVL {level}
            </span>
            <span
              className="arcade-mobile-score-pill"
              style={{
                display: "none",
                fontSize: "10px",
                fontWeight: 800,
                color: "#ffd84d",
                borderLeft: "1px solid #1a2b4c",
                paddingLeft: "8px",
                flexShrink: 0,
              }}
            >
              {formatScore(score)}
              {lines !== undefined ? ` • ${lines}L` : ""}
              {lives !== undefined ? ` • ${lives}♥` : ""}
            </span>
            {isReplaying && (
              <span
                data-testid="replay-active-badge"
                style={{
                  fontSize: "9px",
                  fontWeight: 900,
                  color: "#04060d",
                  backgroundColor: "#ff5c8a",
                  padding: "2px 6px",
                  borderRadius: "3px",
                  letterSpacing: "0.05em",
                  flexShrink: 0,
                }}
              >
                REPLAY
              </span>
            )}
          </div>

          {/* Right: Icon-Only Action Buttons with Hover Tooltips */}
          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
            <button
              type="button"
              onClick={() => setShowTouchOverride((prev) => !prev)}
              title={showTouchOverride ? "Hide On-Screen Touch Pad" : "Show On-Screen Touch Pad"}
              aria-label="Toggle Touch Controls"
              className="arcade-icon-btn arcade-touch-toggle-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: showTouchOverride ? "#1e355c" : "#101b30",
                color: showTouchOverride ? "#4de8e8" : "#94a3b8",
                border: `1px solid ${showTouchOverride ? "#4de8e8" : "#233860"}`,
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <Gamepad2 size={16} />
            </button>
            <button
              onClick={handleTogglePause}
              title={isPaused ? "Resume Game (P)" : "Pause Game (P)"}
              aria-label={isPaused ? "Resume" : "Pause"}
              className="arcade-icon-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: isPaused ? "#ffd84d" : "#101b30",
                color: isPaused ? "#04060d" : "#FFFFFF",
                border: `1px solid ${isPaused ? "#ffd84d" : "#233860"}`,
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {isPaused ? <Play size={16} fill="currentColor" /> : <Pause size={16} />}
            </button>

            <button
              onClick={handleRestart}
              title="Restart Cartridge (R)"
              aria-label="Restart"
              className="arcade-icon-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: "#101b30",
                color: "#e2e8f0",
                border: "1px solid #233860",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <RotateCcw size={16} />
            </button>

            <button
              onClick={handleToggleFullscreen}
              title={isFullscreen ? "Exit Fullscreen (ESC)" : "Enter Fullscreen (F)"}
              aria-label="Toggle Fullscreen"
              className="arcade-icon-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: isFullscreen ? "#1e355c" : "#101b30",
                color: isFullscreen ? "#ffd84d" : "#e2e8f0",
                border: "1px solid #233860",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>

            <button
              onClick={() => {
                setCrtEnabled((prev) => {
                  const next = !prev;
                  savePlayerSettings({ crtEnabled: next, scanlinesEnabled: next });
                  return next;
                });
              }}
              title={crtEnabled ? "Disable CRT Scanlines" : "Enable CRT Scanlines"}
              aria-label="Toggle CRT Scanlines"
              className="arcade-icon-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: crtEnabled ? "#1e355c" : "#101b30",
                color: crtEnabled ? "#4de8e8" : "#64748b",
                border: `1px solid ${crtEnabled ? "#4de8e8" : "#233860"}`,
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <Tv size={16} />
            </button>

            <button
              onClick={handleToggleMute}
              title={isMuted ? "Unmute Synthesizer Audio (M)" : "Mute Synthesizer Audio (M)"}
              aria-label="Toggle Audio"
              className="arcade-icon-btn"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: "34px",
                height: "34px",
                backgroundColor: "#101b30",
                color: isMuted ? "#64748b" : "#4de8e8",
                border: "1px solid #233860",
                borderRadius: "6px",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          </div>
        </div>

        {/* Dynamic Responsive CRT Canvas Stage (Aspect-Preserving Logical Scale) */}
        <div
          ref={viewportRef}
          className="arcade-canvas-viewport"
          style={{
            position: "relative",
            width: "100%",
            height: "100%",
            flex: "1 1 0%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "0",
            overflow: "hidden",
          }}
        >
          {hasCartridgeError ? (
            <div
              style={{
                width: "100%",
                height: "100%",
                backgroundColor: "#080c16",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "24px",
                textAlign: "center",
                borderRadius: "4px",
                border: "2px solid #ef4444",
                boxSizing: "border-box",
              }}
            >
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: "18px",
                  fontWeight: "900",
                  color: "#ef4444",
                  letterSpacing: "0.1em",
                  marginBottom: "12px",
                }}
              >
                CARTRIDGE ERROR
              </div>
              <p
                style={{
                  fontFamily: "var(--font-sans)",
                  fontSize: "14px",
                  color: "#94a3b8",
                  maxWidth: "320px",
                  marginBottom: "20px",
                  lineHeight: "1.5",
                }}
              >
                This cartridge could not be initialized. Please retry or return to the arcade floor.
              </p>
              <div style={{ display: "flex", gap: "12px" }}>
                <button
                  type="button"
                  onClick={() => setRetryKey((k) => k + 1)}
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#ffd84d",
                    color: "#050914",
                    fontWeight: "800",
                    fontSize: "12px",
                    fontFamily: "var(--font-mono)",
                    border: "none",
                    borderRadius: "4px",
                    cursor: "pointer",
                  }}
                >
                  RETRY
                </button>
                <Link
                  href="/games"
                  style={{
                    padding: "8px 16px",
                    backgroundColor: "#1e293b",
                    color: "#f8fafc",
                    fontWeight: "800",
                    fontSize: "12px",
                    fontFamily: "var(--font-mono)",
                    border: "1px solid #334155",
                    borderRadius: "4px",
                    textDecoration: "none",
                    display: "inline-flex",
                    alignItems: "center",
                  }}
                >
                  BACK TO ARCADE
                </Link>
              </div>
            </div>
          ) : (
            <CRTOverlay
              enabled={true}
              scanlines={crtEnabled}
              flicker={crtEnabled && !reducedMotion}
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <canvas
                ref={canvasRef}
                width={600}
                height={700}
                style={{
                  display: "block",
                  width: stageSize ? `${stageSize.width}px` : "auto",
                  height: stageSize ? `${stageSize.height}px` : "100%",
                  maxWidth: "100%",
                  maxHeight: "100%",
                  aspectRatio: "600 / 700",
                  imageRendering: "pixelated",
                  backgroundColor: "#050914",
                  borderRadius: "4px",
                }}
              />
            </CRTOverlay>
          )}
        </div>

        {/* MOBILE CONTROLLER BAR (Exact 75-25 screen ratio on mobile screens, or when toggled) */}
        <div
          className={`arcade-mobile-controller ${showTouchOverride ? "force-visible" : ""}`}
          style={{
            width: "100%",
            backgroundColor: "#080e1c",
            border: "1px solid #1a2b4c",
            borderRadius: "8px",
            padding: "28px 10px 8px 10px",
            boxSizing: "border-box",
            display: showTouchOverride ? "flex" : "none",
            justifyContent: "space-between",
            alignItems: "center",
            touchAction: "none",
            userSelect: "none",
            position: "relative",
          }}
        >
          {/* TOP-MIDDLE: CONTROL LAYOUT SWITCHER DROPDOWN */}
          <div style={{ position: "absolute", top: "4px", left: "50%", transform: "translateX(-50%)", zIndex: 40 }}>
            <button
              onClick={() => setIsLayoutDropdownOpen(!isLayoutDropdownOpen)}
              className="virtual-layout-toggle-btn"
              title="Switch Touch Control Layout"
            >
              <Gamepad2 size={11} color="#4de8e8" />
              <span>{controlLayout === "classic" ? "CLASSIC D-PAD ▾" : "RADIAL DIAL ▾"}</span>
            </button>

            {isLayoutDropdownOpen && (
              <div className="virtual-layout-menu">
                <button
                  onClick={() => handleSwitchLayout("classic")}
                  className={`virtual-layout-menu-item ${controlLayout === "classic" ? "active" : ""}`}
                >
                  🎮 Layout 1: Classic D-Pad (A/B)
                </button>
                <button
                  onClick={() => handleSwitchLayout("dpad-4btn")}
                  className={`virtual-layout-menu-item ${controlLayout === "dpad-4btn" ? "active" : ""}`}
                >
                  🕹️ Layout 2: Radial 4-Way Dial + Buttons
                </button>
              </div>
            )}
          </div>

          {/* TOP OVERVIEW HUD BANNER (Displays for 2.8s after switching) */}
          {showLayoutHint && (
            <div className="layout-hud-banner">
              {controlLayout === "classic"
                ? "🎮 D-PAD [MOVE] · [A] ACTION · [B] ROTATE"
                : "🕹️ RADIAL [DRAG/TAP] · [X] ROTATE · [Y] HOLD · [A] FIRE · [B] DROP"}
            </div>
          )}

          {/* LEFT: DIRECTIONAL CONTROLS */}
          <div style={{ position: "relative" }}>
            {controlLayout === "classic" ? (
              /* Classic 3x3 D-Pad (44px comfortable touch targets) */
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 44px)",
                  gridTemplateRows: "repeat(3, 44px)",
                  gap: "3px",
                }}
              >
                <div />
                <button
                  onPointerDown={() => triggerAction("MOVE_UP", true)}
                  onPointerUp={() => triggerAction("MOVE_UP", false)}
                  onPointerLeave={() => triggerAction("MOVE_UP", false)}
                  onPointerCancel={() => triggerAction("MOVE_UP", false)}
                  aria-label="Up"
                  className="virtual-dpad-btn"
                  style={{ position: "relative" }}
                >
                  <ArrowUp size={18} />
                  {showLayoutHint && <span className="btn-hint-tag">UP</span>}
                </button>
                <div />

                <button
                  onPointerDown={() => triggerAction("MOVE_LEFT", true)}
                  onPointerUp={() => triggerAction("MOVE_LEFT", false)}
                  onPointerLeave={() => triggerAction("MOVE_LEFT", false)}
                  onPointerCancel={() => triggerAction("MOVE_LEFT", false)}
                  aria-label="Left"
                  className="virtual-dpad-btn"
                  style={{ position: "relative" }}
                >
                  <ArrowLeft size={18} />
                  {showLayoutHint && <span className="btn-hint-tag">LEFT</span>}
                </button>
                <div style={{ backgroundColor: "#0f1a30", borderRadius: "4px" }} />
                <button
                  onPointerDown={() => triggerAction("MOVE_RIGHT", true)}
                  onPointerUp={() => triggerAction("MOVE_RIGHT", false)}
                  onPointerLeave={() => triggerAction("MOVE_RIGHT", false)}
                  onPointerCancel={() => triggerAction("MOVE_RIGHT", false)}
                  aria-label="Right"
                  className="virtual-dpad-btn"
                  style={{ position: "relative" }}
                >
                  <ArrowRight size={18} />
                  {showLayoutHint && <span className="btn-hint-tag">RIGHT</span>}
                </button>

                <div />
                <button
                  onPointerDown={() => triggerAction("MOVE_DOWN", true)}
                  onPointerUp={() => triggerAction("MOVE_DOWN", false)}
                  onPointerLeave={() => triggerAction("MOVE_DOWN", false)}
                  onPointerCancel={() => triggerAction("MOVE_DOWN", false)}
                  aria-label="Down"
                  className="virtual-dpad-btn"
                  style={{ position: "relative" }}
                >
                  <ArrowDown size={18} />
                  {showLayoutHint && <span className="btn-hint-tag">DOWN</span>}
                </button>
                <div />
              </div>
            ) : (
              /* Layout 2: Radial 4-Way Navigation Dial from Reference Image */
              <RadialNavigationDial onAction={triggerAction} showHints={showLayoutHint} />
            )}
          </div>

          {/* CENTER: SYSTEM CONTROLS (PAUSE & RESTART) */}
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "center", position: "relative" }}>
            <button
              onPointerDown={() => triggerAction("PAUSE", true)}
              onPointerUp={() => triggerAction("PAUSE", false)}
              className="virtual-sys-btn"
              style={{ position: "relative" }}
            >
              {isPaused ? "RESUME" : "PAUSE"}
              {showLayoutHint && <span className="btn-hint-tag">PAUSE</span>}
            </button>
            <button
              onPointerDown={() => triggerAction("RESTART", true)}
              onPointerUp={() => triggerAction("RESTART", false)}
              className="virtual-sys-btn"
              style={{ position: "relative" }}
            >
              RESTART
              {showLayoutHint && <span className="btn-hint-tag">RESET</span>}
            </button>
          </div>

          {/* RIGHT: ACTION BUTTONS */}
          <div style={{ position: "relative" }}>
            {controlLayout === "classic" ? (
              /* Layout 1: Dual A & B Buttons */
              <div style={{ display: "flex", alignItems: "center", gap: "10px", position: "relative" }}>
                {/* Button B (Secondary / Rotate) */}
                <button
                  onPointerDown={() => {
                    triggerAction("ACTION_SECONDARY", true);
                    triggerAction("ROTATE", true);
                  }}
                  onPointerUp={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("ROTATE", false);
                  }}
                  onPointerLeave={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("ROTATE", false);
                  }}
                  onPointerCancel={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("ROTATE", false);
                  }}
                  className="virtual-action-btn action-b"
                  aria-label="Action B"
                  style={{ position: "relative" }}
                >
                  <span>B</span>
                  {showLayoutHint && <span className="btn-hint-tag">ROTATE</span>}
                </button>

                {/* Button A (Primary Action) */}
                <button
                  onPointerDown={() => triggerAction("ACTION_PRIMARY", true)}
                  onPointerUp={() => triggerAction("ACTION_PRIMARY", false)}
                  onPointerLeave={() => triggerAction("ACTION_PRIMARY", false)}
                  onPointerCancel={() => triggerAction("ACTION_PRIMARY", false)}
                  className="virtual-action-btn action-a"
                  aria-label="Action A"
                  style={{ position: "relative" }}
                >
                  <span>A</span>
                  {showLayoutHint && <span className="btn-hint-tag">ACTION</span>}
                </button>
              </div>
            ) : (
              /* Layout 2: 4-Button Diamond Action Cluster (38px touch targets) */
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 38px)",
                  gridTemplateRows: "repeat(3, 38px)",
                  gap: "3px",
                  alignItems: "center",
                  justifyItems: "center",
                  position: "relative",
                }}
              >
                <div />
                {/* Top: X (Rotate / Alt Action) */}
                <button
                  onPointerDown={() => triggerAction("ROTATE", true)}
                  onPointerUp={() => triggerAction("ROTATE", false)}
                  onPointerLeave={() => triggerAction("ROTATE", false)}
                  onPointerCancel={() => triggerAction("ROTATE", false)}
                  className="virtual-action-btn-sm action-x"
                  aria-label="Rotate / X"
                  title="Rotate / Action X"
                  style={{ position: "relative" }}
                >
                  <span>X</span>
                  {showLayoutHint && <span className="btn-hint-tag-sm">ROTATE</span>}
                </button>
                <div />

                {/* Left: Y (Hold / Secondary Action) */}
                <button
                  onPointerDown={() => triggerAction("ACTION_SECONDARY", true)}
                  onPointerUp={() => triggerAction("ACTION_SECONDARY", false)}
                  onPointerLeave={() => triggerAction("ACTION_SECONDARY", false)}
                  onPointerCancel={() => triggerAction("ACTION_SECONDARY", false)}
                  className="virtual-action-btn-sm action-y"
                  aria-label="Hold / Y"
                  title="Secondary / Action Y"
                  style={{ position: "relative" }}
                >
                  <span>Y</span>
                  {showLayoutHint && <span className="btn-hint-tag-sm">HOLD</span>}
                </button>
                <div />
                {/* Right: B (Secondary / Drop / Back) */}
                <button
                  onPointerDown={() => {
                    triggerAction("ACTION_SECONDARY", true);
                    triggerAction("MOVE_DOWN", true);
                  }}
                  onPointerUp={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("MOVE_DOWN", false);
                  }}
                  onPointerLeave={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("MOVE_DOWN", false);
                  }}
                  onPointerCancel={() => {
                    triggerAction("ACTION_SECONDARY", false);
                    triggerAction("MOVE_DOWN", false);
                  }}
                  className="virtual-action-btn-sm action-b"
                  aria-label="Action B"
                  title="Action B"
                  style={{ position: "relative" }}
                >
                  <span>B</span>
                  {showLayoutHint && <span className="btn-hint-tag-sm">DROP</span>}
                </button>

                <div />
                {/* Bottom: A (Primary / Confirm / Jump) */}
                <button
                  onPointerDown={() => triggerAction("ACTION_PRIMARY", true)}
                  onPointerUp={() => triggerAction("ACTION_PRIMARY", false)}
                  onPointerLeave={() => triggerAction("ACTION_PRIMARY", false)}
                  onPointerCancel={() => triggerAction("ACTION_PRIMARY", false)}
                  className="virtual-action-btn-sm action-a"
                  aria-label="Action A"
                  title="Primary Action A"
                  style={{ position: "relative" }}
                >
                  <span>A</span>
                  {showLayoutHint && <span className="btn-hint-tag-sm">FIRE</span>}
                </button>
                <div />
              </div>
            )}
          </div>
        </div>
      </main>

      {/* STEAM BIG PICTURE FULLSCREEN BOTTOM DECK ACTION BAR */}
      {isFullscreen && (
        <footer
          style={{
            width: "100%",
            height: "40px",
            backgroundColor: "#060b18",
            borderTop: "1px solid #1a2b4c",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "24px",
            fontFamily: "var(--font-mono)",
            fontSize: "11px",
            color: "var(--color-text-dim)",
            zIndex: 20,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <kbd style={{ backgroundColor: "#101b30", color: "#ffd84d", padding: "1px 5px", border: "1px solid #233860", borderRadius: "3px" }}>P</kbd>
            <span>PAUSE / RESUME</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <kbd style={{ backgroundColor: "#101b30", color: "#ffd84d", padding: "1px 5px", border: "1px solid #233860", borderRadius: "3px" }}>R</kbd>
            <span>RESTART</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <kbd style={{ backgroundColor: "#101b30", color: "#ffd84d", padding: "1px 5px", border: "1px solid #233860", borderRadius: "3px" }}>M</kbd>
            <span>MUTE</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <kbd style={{ backgroundColor: "#101b30", color: "#ffd84d", padding: "1px 5px", border: "1px solid #233860", borderRadius: "3px" }}>ESC</kbd>
            <span>EXIT DECK</span>
          </div>
        </footer>
      )}

      <style jsx global>{`
        .arcade-icon-btn:hover {
          background-color: #1e355c !important;
          border-color: #4de8e8 !important;
          box-shadow: 0 0 10px rgba(77, 232, 232, 0.3) !important;
        }

        .virtual-dpad-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          background-color: #101b30;
          color: #4de8e8;
          border: 1px solid #233860;
          border-radius: 6px;
          cursor: pointer;
          user-select: none;
          touch-action: manipulation;
        }
        .virtual-dpad-btn:active {
          background-color: #4de8e8;
          color: #04060d;
        }

        .virtual-cross-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          background-color: #101d36;
          color: #ffd84d;
          border: 1px solid #2a4374;
          border-radius: 4px;
          cursor: pointer;
          user-select: none;
          touch-action: manipulation;
        }
        .virtual-cross-btn:active {
          background-color: #ffd84d;
          color: #04060d;
        }

        .virtual-layout-toggle-btn {
          display: flex;
          align-items: center;
          gap: 5px;
          background-color: rgba(77, 232, 232, 0.1);
          color: #4de8e8;
          border: 1px solid rgba(77, 232, 232, 0.3);
          padding: 3px 8px;
          font-family: var(--font-mono);
          font-size: 9px;
          font-weight: 800;
          border-radius: 12px;
          cursor: pointer;
          touch-action: manipulation;
          transition: all 0.15s ease;
        }
        .virtual-layout-toggle-btn:active {
          background-color: rgba(77, 232, 232, 0.25);
        }

        .virtual-layout-menu {
          position: absolute;
          top: calc(100% + 4px);
          left: 50%;
          transform: translateX(-50%);
          background-color: #0b1528;
          border: 1px solid #233860;
          border-radius: 6px;
          padding: 4px;
          display: flex;
          flex-direction: column;
          gap: 3px;
          min-width: 190px;
          z-index: 100;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.8);
        }

        .virtual-layout-menu-item {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-family: var(--font-mono);
          font-size: 9px;
          font-weight: 700;
          padding: 6px 8px;
          text-align: left;
          border-radius: 4px;
          cursor: pointer;
          white-space: nowrap;
        }
        .virtual-layout-menu-item.active {
          background-color: rgba(77, 232, 232, 0.15);
          color: #4de8e8;
          font-weight: 900;
        }

        .virtual-sys-btn {
          background-color: #101b30;
          color: #94a3b8;
          border: 1px solid #233860;
          padding: 4px 8px;
          font-family: var(--font-mono);
          font-size: 9px;
          font-weight: 800;
          border-radius: 4px;
          cursor: pointer;
          touch-action: manipulation;
        }
        .virtual-sys-btn:active {
          background-color: #ffd84d;
          color: #04060d;
        }

        .virtual-action-btn {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-pixel);
          font-size: 15px;
          font-weight: 900;
          cursor: pointer;
          user-select: none;
          touch-action: manipulation;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
          transition: transform 0.05s ease;
        }
        .virtual-action-btn:active {
          transform: scale(0.92);
        }

        .virtual-action-btn-sm {
          width: 38px;
          height: 38px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-pixel);
          font-size: 11px;
          font-weight: 900;
          cursor: pointer;
          user-select: none;
          touch-action: manipulation;
          box-shadow: 0 3px 10px rgba(0, 0, 0, 0.5);
          transition: transform 0.05s ease;
        }
        .virtual-action-btn-sm:active {
          transform: scale(0.92);
        }

        .btn-hint-tag {
          position: absolute;
          inset: 0;
          background: rgba(6, 12, 26, 0.95);
          color: #ffd84d;
          border: 1.5px solid #ffd84d;
          border-radius: inherit;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-mono);
          font-size: 8.5px;
          font-weight: 900;
          letter-spacing: 0.03em;
          pointer-events: none;
          z-index: 50;
          box-shadow: 0 0 10px rgba(255, 216, 77, 0.5);
          animation: hintTagAnim 2.8s ease-in-out forwards;
        }

        .btn-hint-tag-sm {
          position: absolute;
          inset: 0;
          background: rgba(6, 12, 26, 0.95);
          color: #4de8e8;
          border: 1.5px solid #4de8e8;
          border-radius: inherit;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: var(--font-mono);
          font-size: 7px;
          font-weight: 900;
          letter-spacing: 0.02em;
          pointer-events: none;
          z-index: 50;
          box-shadow: 0 0 8px rgba(77, 232, 232, 0.5);
          animation: hintTagAnim 2.8s ease-in-out forwards;
        }

        .layout-hud-banner {
          position: absolute;
          top: 26px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(4, 8, 18, 0.95);
          color: #ffd84d;
          border: 1px solid rgba(255, 216, 77, 0.6);
          padding: 2px 10px;
          border-radius: 10px;
          font-family: var(--font-mono);
          font-size: 8px;
          font-weight: 800;
          letter-spacing: 0.04em;
          white-space: nowrap;
          pointer-events: none;
          z-index: 45;
          box-shadow: 0 2px 12px rgba(0, 0, 0, 0.9);
          animation: hintTagAnim 2.8s ease-in-out forwards;
        }

        @keyframes hintTagAnim {
          0% {
            opacity: 0;
            transform: scale(0.92);
          }
          10% {
            opacity: 1;
            transform: scale(1);
          }
          85% {
            opacity: 1;
            transform: scale(1);
          }
          100% {
            opacity: 0;
            transform: scale(0.92);
          }
        }

        .action-a {
          background: linear-gradient(180deg, #ffd84d 0%, #f59e0b 100%);
          color: #04060d;
          border: 2px solid #fffbeb;
        }
        .action-b {
          background: linear-gradient(180deg, #ff5c8a 0%, #e11d48 100%);
          color: #ffffff;
          border: 2px solid #ffe4e6;
        }
        .action-x {
          background: linear-gradient(180deg, #4de8e8 0%, #0284c7 100%);
          color: #04060d;
          border: 2px solid #e0f2fe;
        }
        .action-y {
          background: linear-gradient(180deg, #a879ff 0%, #7c3aed 100%);
          color: #ffffff;
          border: 2px solid #f3e8ff;
        }

        /* Medium screens (861px - 1080px): Compact sidebar to prioritize play area */
        @media (max-width: 1080px) and (min-width: 861px) {
          .arcade-info-box {
            width: 220px !important;
            min-width: 220px !important;
            padding: 10px !important;
          }
        }

        /* 75-25 Mobile Ratio Optimization */
        @media (max-width: 860px) {
          .arcade-info-box {
            display: none !important;
          }
          .arcade-mobile-score-pill {
            display: inline-block !important;
          }
          .arcade-touch-toggle-btn {
            display: none !important;
          }
          .arcade-cockpit-stage {
            height: calc(100dvh - var(--header-height, 64px) - 8px) !important;
            max-height: calc(100dvh - var(--header-height, 64px) - 8px) !important;
            padding: 2px 6px 6px 6px !important;
            gap: 4px !important;
          }
          .arcade-center-main {
            height: 100% !important;
            max-height: 100% !important;
            gap: 4px !important;
          }
          .arcade-canvas-viewport {
            flex: 3 1 0% !important; /* 75% screen ratio */
            min-height: 0 !important;
          }
          .arcade-mobile-controller {
            display: flex !important;
            flex: 1 0 auto !important; /* 25% screen ratio */
            padding: 24px 10px 8px 10px !important;
            margin-top: 0 !important;
            max-height: 25vh !important;
          }
        }

        /* Large & Ultra-Wide Displays (1440p / 4K / Ultrawides) */
        @media (min-width: 1600px) {
          .arcade-cockpit-stage {
            max-height: calc(100vh - var(--header-height, 64px) - 20px) !important;
          }
        }
      `}</style>
    </div>
  );
};

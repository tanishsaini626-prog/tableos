"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Flame, Swords, Trophy, Users, X, XCircle } from "lucide-react";
import type { FloorTable, GameSession } from "@/lib/types";

interface QuizQuestion {
  q: string;
  options: string[];
  answerIndex: number;
}

const SPICE_QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    q: "Which spice gives Kashmiri curries their vibrant red color without extreme heat?",
    options: ["Ghost Pepper", "Kashmiri Mirch", "Black Cardamom", "Star Anise"],
    answerIndex: 1,
  },
  {
    q: "What is the traditional temperature inside a blazing clay tandoor oven?",
    options: ["180°C", "260°C", "480°C", "90°C"],
    answerIndex: 2,
  },
  {
    q: "Which Italian cheese is authentically used in classic Cacio e Pepe?",
    options: ["Pecorino Romano", "Mozzarella", "Gorgonzola", "Ricotta"],
    answerIndex: 0,
  },
  {
    q: "What is the world's most expensive spice by weight?",
    options: ["Vanilla Bean", "Cardamom", "Saffron", "Cloves"],
    answerIndex: 2,
  },
  {
    q: "Which herb gives Dal Makhani and Paneer Makhani their signature aroma?",
    options: ["Kasuri Methi", "Oregano", "Tarragon", "Mint"],
    answerIndex: 0,
  },
];

interface SpiceQuizModalProps {
  open: boolean;
  restaurantId: string;
  currentTable: FloorTable;
  allTables: FloorTable[];
  guestName: string;
  gameSessions: GameSession[];
  onClose: () => void;
  onStartSession: (opponentTableId: string | null) => Promise<GameSession>;
  onSubmitScore: (payload: {
    sessionId: string;
    participantKey: string;
    playerName: string;
    score: number;
    streak: number;
    answered: number;
    status: "active" | "completed";
  }) => Promise<void>;
}

export function SpiceQuizModal({
  open,
  currentTable,
  allTables,
  guestName,
  gameSessions,
  onClose,
  onStartSession,
  onSubmitScore,
}: SpiceQuizModalProps) {
  const [mode, setMode] = useState<"same-table" | "table-vs-table">("same-table");
  const [opponentId, setOpponentId] = useState<string>("");
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [qIndex, setQIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  if (!open) return null;

  const otherTables = allTables.filter((t) => t.id !== currentTable.id);
  const liveSession =
    gameSessions.find((s) => s.id === activeSessionId) ??
    gameSessions.find(
      (s) =>
        s.status !== "completed" &&
        (s.table_id === currentTable.id || s.opponent_table_id === currentTable.id)
    ) ??
    null;

  const participantKey =
    mode === "same-table"
      ? `${currentTable.id}:${guestName}`
      : currentTable.id;
  const participantLabel =
    mode === "same-table"
      ? `${guestName} (T${currentTable.table_number})`
      : `Table ${currentTable.table_number}`;

  const handleLaunch = async () => {
    const targetOpponent =
      mode === "table-vs-table" ? opponentId || otherTables[0]?.id || null : null;
    const session = await onStartSession(targetOpponent);
    setActiveSessionId(session.id);
    setQIndex(0);
    setScore(0);
    setStreak(0);
    setSelectedOpt(null);
    setFinished(false);
  };

  const handleAnswer = async (optIndex: number) => {
    if (selectedOpt !== null || !liveSession) return;
    setSelectedOpt(optIndex);

    const currentQ = SPICE_QUIZ_QUESTIONS[qIndex];
    const correct = optIndex === currentQ.answerIndex;
    const nextStreak = correct ? streak + 1 : 0;
    const nextScore = correct ? score + 100 + streak * 25 : score;
    const answeredCount = qIndex + 1;
    const isLast = answeredCount >= SPICE_QUIZ_QUESTIONS.length;

    setScore(nextScore);
    setStreak(nextStreak);

    await onSubmitScore({
      sessionId: liveSession.id,
      participantKey,
      playerName: participantLabel,
      score: nextScore,
      streak: nextStreak,
      answered: answeredCount,
      status: isLast ? "completed" : "active",
    });

    setTimeout(() => {
      if (isLast) {
        setFinished(true);
      } else {
        setQIndex((i) => i + 1);
        setSelectedOpt(null);
      }
    }, 700);
  };

  const leaderboard = liveSession
    ? Object.entries(liveSession.scores_json)
        .map(([key, val]) => ({
          key,
          name: val.playerName ?? key,
          score: val.score,
          streak: val.streak ?? 0,
        }))
        .sort((a, b) => b.score - a.score)
    : [];

  const question = SPICE_QUIZ_QUESTIONS[qIndex];

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4">
        <div className="fixed inset-0" onClick={onClose} />

        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          className="relative z-10 max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-surface-border bg-surface-card p-6 shadow-2xl sm:rounded-3xl"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Flame className="h-5 w-5 text-brand-accent" />
              <h2 className="text-base font-extrabold">Spice Quiz Live</h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-ink-muted hover:bg-surface-muted"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!activeSessionId ? (
            <div className="mt-5 space-y-4">
              <p className="text-xs text-ink-secondary">
                Play culinary trivia while your food cooks. Scores sync live across guests!
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setMode("same-table")}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    mode === "same-table"
                      ? "border-brand-accent bg-brand-accent-soft"
                      : "border-surface-border bg-surface-canvas"
                  }`}
                >
                  <Users className="h-4 w-4 text-brand-accent" />
                  <p className="mt-2 text-xs font-bold">Same Table</p>
                  <p className="mt-0.5 text-[10px] text-ink-secondary">
                    Compete with friends at T{currentTable.table_number}
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setMode("table-vs-table")}
                  className={`rounded-2xl border p-3.5 text-left transition ${
                    mode === "table-vs-table"
                      ? "border-brand-accent bg-brand-accent-soft"
                      : "border-surface-border bg-surface-canvas"
                  }`}
                >
                  <Swords className="h-4 w-4 text-brand-accent" />
                  <p className="mt-2 text-xs font-bold">Table vs Table</p>
                  <p className="mt-0.5 text-[10px] text-ink-secondary">
                    Challenge another table live
                  </p>
                </button>
              </div>

              {mode === "table-vs-table" && otherTables.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-ink-secondary">
                    Pick Opponent Table
                  </label>
                  <select
                    value={opponentId || otherTables[0].id}
                    onChange={(e) => setOpponentId(e.target.value)}
                    className="w-full rounded-xl border border-surface-border bg-surface-canvas px-3 py-2.5 text-xs font-semibold outline-none focus:border-brand-accent"
                  >
                    {otherTables.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label} ({t.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleLaunch()}
                className="w-full rounded-2xl py-3.5 text-sm font-bold text-white shadow-glow-orange"
                style={{ backgroundColor: "var(--brand-accent)" }}
              >
                Start Spice Quiz
              </button>
            </div>
          ) : finished ? (
            <div className="mt-6 space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-accent-soft text-brand-accent">
                <Trophy className="h-7 w-7" />
              </div>
              <div>
                <p className="text-lg font-extrabold">Final Score: {score} pts</p>
                <p className="text-xs text-ink-secondary">
                  Live leaderboard synced with your restaurant
                </p>
              </div>

              {leaderboard.length > 0 && (
                <div className="space-y-2 text-left">
                  {leaderboard.map((entry, idx) => (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between rounded-xl border border-surface-border bg-surface-canvas px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-bold">
                        #{idx + 1} {entry.name}
                      </span>
                      <span className="tabular-mono font-extrabold text-brand-accent">
                        {entry.score} pts
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setActiveSessionId(null)}
                className="w-full rounded-2xl border border-surface-border py-2.5 text-xs font-bold"
              >
                Play Again
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="tabular-mono font-semibold text-ink-secondary">
                  Question {qIndex + 1} / {SPICE_QUIZ_QUESTIONS.length}
                </span>
                <span className="tabular-mono rounded-full bg-brand-accent-soft px-2.5 py-0.5 font-extrabold text-brand-accent">
                  {score} pts
                </span>
              </div>

              <p className="text-sm font-bold leading-snug text-ink-primary">
                {question.q}
              </p>

              <div className="space-y-2">
                {question.options.map((opt, idx) => {
                  const isPicked = selectedOpt === idx;
                  const isCorrect = idx === question.answerIndex;
                  let cls =
                    "border-surface-border bg-surface-canvas text-ink-primary hover:border-brand-accent";
                  if (selectedOpt !== null) {
                    if (isCorrect) {
                      cls = "border-status-live bg-status-live/15 text-status-live";
                    } else if (isPicked) {
                      cls = "border-status-alert bg-status-alert/15 text-status-alert";
                    }
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      disabled={selectedOpt !== null}
                      onClick={() => void handleAnswer(idx)}
                      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-xs font-semibold transition ${cls}`}
                    >
                      <span>{opt}</span>
                      {selectedOpt !== null && isCorrect && (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      {selectedOpt !== null && isPicked && !isCorrect && (
                        <XCircle className="h-4 w-4" />
                      )}
                    </button>
                  );
                })}
              </div>

              {leaderboard.length > 0 && (
                <div className="border-t border-surface-border pt-3">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                    Live Scores
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {leaderboard.map((entry) => (
                      <span
                        key={entry.key}
                        className="rounded-lg bg-surface-muted px-2.5 py-1 text-[11px] font-semibold"
                      >
                        {entry.name}:{" "}
                        <span className="tabular-mono font-bold text-brand-accent">
                          {entry.score}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}

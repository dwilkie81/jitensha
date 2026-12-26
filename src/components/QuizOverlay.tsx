import React from 'react';
import type { JlptQuestion, PendingQuizGesture } from '../types/game';

interface QuizOverlayProps {
  question: JlptQuestion;
  pendingGesture: PendingQuizGesture | null;
  selectedResult: {
    chosenIndex: number;
    isCorrect: boolean;
  } | null;
  onSelectChoice: (index: 0 | 1 | 2 | 3) => void;
  onDismissAnswer: () => void;
}

const CHOICE_META = [
  { label: 'A', gesture: '▲ 1× Up' },
  { label: 'B', gesture: '▲▲ 2× Up' },
  { label: 'C', gesture: '▼ 1× Down' },
  { label: 'D', gesture: '▼▼ 2× Down' },
] as const;

export const QuizOverlay: React.FC<QuizOverlayProps> = ({
  question,
  pendingGesture,
  selectedResult,
  onSelectChoice,
  onDismissAnswer,
}) => {
  const pendingIndex =
    pendingGesture === null
      ? null
      : pendingGesture.direction === 'up'
      ? pendingGesture.count === 1
        ? 0
        : 1
      : pendingGesture.count === 1
      ? 2
      : 3;

  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-between p-4 sm:p-6 md:p-8 bg-slate-950/95 backdrop-blur-md text-slate-100 overflow-y-auto">
      <div className="w-full max-w-6xl mx-auto flex-1 flex flex-col justify-between gap-4">

        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="px-4 py-1.5 text-sm sm:text-base font-bold uppercase tracking-wider rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
            JLPT N3 · {question.category}
          </span>
          <span className="px-4 py-1.5 text-sm sm:text-base font-medium rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
            Virtual Shifting Paused · Use Zwift Click (or 1–4 / Esc)
          </span>
        </div>

        {/* Question */}
        <div className="flex flex-col gap-3">
          <p className="text-lg sm:text-2xl text-slate-300 font-medium">{question.prompt}</p>
          {question.sentenceJp && (
            <div className="bg-slate-900 border-2 border-slate-700 rounded-2xl px-6 py-5 sm:py-7 shadow-inner">
              <p className="text-2xl sm:text-4xl md:text-5xl font-bold tracking-wide text-white leading-snug">
                {question.sentenceJp}
              </p>
            </div>
          )}
        </div>

        {selectedResult ? (
          /* ── Result screen (correct or wrong) ── */
          <div className="flex flex-col gap-5 flex-1">

            {/* Outcome + correct answer */}
            <div
              className={`border-2 rounded-2xl px-6 py-5 ${
                selectedResult.isCorrect
                  ? 'bg-emerald-500/20 border-emerald-400'
                  : 'bg-rose-500/20 border-rose-400'
              }`}
            >
              <p
                className={`text-sm sm:text-base font-semibold uppercase tracking-wider mb-2 ${
                  selectedResult.isCorrect ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {selectedResult.isCorrect
                  ? '正解！ Correct — Smooth sailing on the main route!'
                  : '不正解… Wrong — Off-Road Detour resistance spike ahead!'}
              </p>
              <p
                className={`text-3xl sm:text-4xl md:text-5xl font-bold leading-snug ${
                  selectedResult.isCorrect ? 'text-emerald-100' : 'text-rose-100'
                }`}
              >
                {question.choices[question.correctIndex]}
              </p>
            </div>

            {/* Explanation panel */}
            <div
              className={`border-2 rounded-2xl px-6 py-6 flex flex-col gap-3 flex-1 ${
                selectedResult.isCorrect
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-amber-500/10 border-amber-500/50'
              }`}
            >
              {question.readingHint && (
                <p className="text-lg sm:text-2xl text-slate-200">
                  <span className="font-semibold text-slate-400">Reading: </span>
                  {question.readingHint}
                </p>
              )}
              <p className="text-lg sm:text-2xl text-slate-200">
                <span className="font-semibold text-slate-400">Meaning: </span>
                {question.englishMeaning}
              </p>
              <p className="text-xl sm:text-3xl md:text-4xl font-semibold text-slate-100 leading-snug mt-1">
                {question.explanation}
              </p>
            </div>

            {/* Dismiss */}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onDismissAnswer}
                className={`flex-1 rounded-2xl border-2 transition-colors px-6 py-4 text-xl sm:text-2xl font-bold ${
                  selectedResult.isCorrect
                    ? 'border-emerald-500 bg-emerald-500/20 hover:bg-emerald-500/35 active:bg-emerald-500/50 text-emerald-200'
                    : 'border-sky-500 bg-sky-500/20 hover:bg-sky-500/35 active:bg-sky-500/50 text-sky-200'
                }`}
              >
                Continue riding →
              </button>
              <div className="flex items-center justify-center sm:w-48 rounded-2xl border-2 border-slate-700 bg-slate-900/60 px-5 py-4 text-sm sm:text-base font-mono text-slate-400 text-center">
                Esc · Zwift Click
              </div>
            </div>
          </div>
        ) : (
          /* ── Answering: 4 choice buttons ── */
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
              {question.choices.map((choice, idx) => {
                const meta = CHOICE_META[idx];
                const isPending = pendingIndex === idx;

                const cardStyle = isPending
                  ? 'bg-sky-500/25 border-sky-400 ring-4 ring-sky-400/50'
                  : 'bg-slate-900 border-slate-700 hover:border-sky-400/80 hover:bg-slate-800';

                return (
                  <button
                    key={meta.label}
                    type="button"
                    onClick={() => onSelectChoice(idx as 0 | 1 | 2 | 3)}
                    className={`text-left rounded-2xl border-2 p-5 sm:p-6 transition-all cursor-pointer flex flex-col justify-between min-h-[110px] ${cardStyle}`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-base sm:text-lg font-bold px-3 py-1 rounded-lg bg-slate-950/70 text-slate-200">
                        {meta.label}
                      </span>
                      <span className="text-sm sm:text-base font-mono font-semibold text-sky-300">
                        {meta.gesture}
                      </span>
                    </div>
                    <div className="text-2xl sm:text-3xl md:text-4xl font-bold text-white leading-snug">
                      {choice}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Pending gesture helper */}
            {pendingGesture && (
              <div className="text-center text-base sm:text-xl font-semibold text-sky-300 animate-pulse py-1">
                {pendingGesture.direction === 'up'
                  ? '▲ Up ×1 detected — click ▲ again for B, or wait to confirm A...'
                  : '▼ Down ×1 detected — click ▼ again for D, or wait to confirm C...'}
              </div>
            )}
          </>
        )}

      </div>
    </div>
  );
};

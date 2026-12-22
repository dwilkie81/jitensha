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

        {/* 4 Answer Choices */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
          {question.choices.map((choice, idx) => {
            const meta = CHOICE_META[idx];
            const isPending = pendingIndex === idx && !selectedResult;
            const isChosen = selectedResult?.chosenIndex === idx;
            const isCorrectChoice = idx === question.correctIndex;

            let cardStyle =
              'bg-slate-900 border-slate-700 hover:border-sky-400/80 hover:bg-slate-800';
            if (selectedResult) {
              if (isCorrectChoice) {
                cardStyle = 'bg-emerald-500/25 border-emerald-400 text-emerald-100';
              } else if (isChosen && !selectedResult.isCorrect) {
                cardStyle = 'bg-rose-500/25 border-rose-400 text-rose-100';
              } else {
                cardStyle = 'bg-slate-900/40 border-slate-800 opacity-55';
              }
            } else if (isPending) {
              cardStyle = 'bg-sky-500/25 border-sky-400 ring-4 ring-sky-400/50';
            }

            return (
              <button
                key={meta.label}
                type="button"
                disabled={Boolean(selectedResult)}
                onClick={() => onSelectChoice(idx as 0 | 1 | 2 | 3)}
                className={`text-left rounded-2xl border-2 p-5 sm:p-6 transition-all cursor-pointer disabled:cursor-default flex flex-col justify-between min-h-[110px] ${cardStyle}`}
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

        {/* Pending gesture helper or Result feedback */}
        {!selectedResult && pendingGesture && (
          <div className="text-center text-base sm:text-xl font-semibold text-sky-300 animate-pulse py-1">
            {pendingGesture.direction === 'up'
              ? '▲ Up ×1 detected — click ▲ again for B, or wait to confirm A...'
              : '▼ Down ×1 detected — click ▼ again for D, or wait to confirm C...'}
          </div>
        )}

        {selectedResult && (
          <div
            className={`rounded-2xl p-4 sm:p-5 border-2 ${
              selectedResult.isCorrect
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-200'
                : 'bg-amber-500/15 border-amber-500/50 text-amber-200'
            }`}
          >
            <div className="font-bold text-lg sm:text-2xl mb-1">
              {selectedResult.isCorrect
                ? '正解！ Correct — Smooth sailing on the main route!'
                : '不正解… Wrong! Off-Road Detour triggered — resistance spike ahead!'}
            </div>
            {question.readingHint && (
              <div className="text-sm sm:text-lg text-slate-200">Reading: {question.readingHint}</div>
            )}
            <div className="text-sm sm:text-lg text-slate-200">Meaning: {question.englishMeaning}</div>
            <div className="text-sm sm:text-lg text-slate-100 mt-1 font-medium">
              {question.explanation}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
